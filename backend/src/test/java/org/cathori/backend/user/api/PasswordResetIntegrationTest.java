package org.cathori.backend.user.api;

import org.cathori.backend.IntegrationTestBase;
import org.cathori.backend.user.application.AuthService;
import org.cathori.backend.user.application.NotificationPort;
import org.cathori.backend.user.application.RefreshTokenRepository;
import org.cathori.backend.user.application.email.SendRateLimiter;
import org.cathori.backend.user.application.email.VerificationCodeStore;
import org.cathori.backend.user.application.email.VerificationPurpose;
import org.cathori.backend.user.application.email.VerifiedEmailStore;
import org.cathori.backend.user.api.dto.RegisterRequest;
import org.cathori.backend.user.domain.RefreshToken;
import org.cathori.backend.user.infra.RefreshTokenJpaRepository;
import org.cathori.backend.user.infra.UserJpaRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("비밀번호 찾기(재설정) 통합 테스트")
class PasswordResetIntegrationTest extends IntegrationTestBase {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired AuthService authService;
    @Autowired VerifiedEmailStore verifiedEmailStore;
    @Autowired VerificationCodeStore verificationCodeStore;
    @Autowired SendRateLimiter sendRateLimiter;
    @Autowired UserJpaRepository userJpaRepository;
    @Autowired RefreshTokenJpaRepository refreshTokenJpaRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired EntityManager entityManager;
    @MockitoBean NotificationPort notificationPort;
    @MockitoSpyBean RefreshTokenRepository refreshTokenRepository;

    private static final String EMAIL = "reset@catholic.ac.kr";
    private static final String PASSWORD = "password123!";
    private static final String NEW_PASSWORD = "newPassword456!";

    private Long userId;

    @BeforeEach
    void setUp() {
        verifiedEmailStore.markVerified(VerificationPurpose.SIGNUP, EMAIL);
        authService.register(new RegisterRequest(EMAIL, PASSWORD, "컴퓨터정보공학부", null, 2, "재학"));
        userId = userJpaRepository.findByEmail(EMAIL).orElseThrow().getId();
    }

    @AfterEach
    void cleanup() {
        refreshTokenJpaRepository.deleteAll();
        userJpaRepository.findByEmail(EMAIL).ifPresent(userJpaRepository::delete);
        for (VerificationPurpose purpose : VerificationPurpose.values()) {
            verifiedEmailStore.remove(purpose, EMAIL);
            verificationCodeStore.remove(purpose, EMAIL);
        }
        sendRateLimiter.clear(EMAIL);
    }

    @Test
    @DisplayName("발송 → 인증 → resetToken으로 재설정 204, 새 비밀번호 저장 · refresh 전부 삭제, 같은 토큰은 두 번 못 쓴다")
    void resetFlow_success_andTokenIsSingleUse() throws Exception {
        // given — 다른 기기에 로그인돼 있고, 재설정 인증을 마쳤다
        refreshTokenJpaRepository.save(RefreshToken.create(userId, "refresh-" + UUID.randomUUID(), 86_400_000));
        String resetToken = verifyAndGetResetToken();

        // when
        reset(resetToken, NEW_PASSWORD).andExpect(status().isNoContent());

        // then
        String stored = userJpaRepository.findById(userId).orElseThrow().getPassword();
        assertThat(passwordEncoder.matches(NEW_PASSWORD, stored)).isTrue();
        assertThat(refreshTokenJpaRepository.findAll())
                .noneMatch(refreshToken -> refreshToken.getUserId().equals(userId));
        reset(resetToken, "another789!")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("USER_RESET_TOKEN_INVALID"));
    }

    @Test
    @DisplayName("refresh 토큰 삭제 중 예외가 나면 비밀번호·refresh 토큰은 그대로고, 이미 쓴 재설정 토큰은 되살아나지 않는다")
    void reset_refreshDeleteFails_rollsBack_tokenStaysConsumed() throws Exception {
        // given — 다른 기기에 로그인돼 있고, 재설정 인증을 마쳤고, refresh 삭제가 DB에 반영된 직후 실패한다
        refreshTokenJpaRepository.save(RefreshToken.create(userId, "refresh-" + UUID.randomUUID(), 86_400_000));
        String resetToken = verifyAndGetResetToken();
        doAnswer(invocation -> {
            invocation.callRealMethod();
            entityManager.flush(); // 비밀번호 UPDATE·refresh DELETE를 DB에 보낸 뒤 실패시켜, 롤백으로 되돌아오는지 본다
            throw new IllegalStateException("refresh 토큰 삭제 실패");
        }).when(refreshTokenRepository).deleteByUserId(anyLong());

        // when
        reset(resetToken, NEW_PASSWORD).andExpect(status().isInternalServerError());

        // then — DB 변경은 롤백되고, 메모리에서 꺼낸 재설정 토큰은 복원되지 않는다(인증부터 다시)
        String stored = userJpaRepository.findById(userId).orElseThrow().getPassword();
        assertThat(passwordEncoder.matches(PASSWORD, stored)).isTrue();
        assertThat(refreshTokenJpaRepository.findAll())
                .anyMatch(refreshToken -> refreshToken.getUserId().equals(userId));
        reset(resetToken, NEW_PASSWORD)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("USER_RESET_TOKEN_INVALID"));
    }

    @Test
    @DisplayName("발급하지 않은 토큰으로는 재설정할 수 없다 (400 USER_RESET_TOKEN_INVALID)")
    void reset_forgedToken_rejected() throws Exception {
        // given — 인증 없이 지어낸 토큰

        // when
        ResultActions result = reset("forged-token", NEW_PASSWORD);

        // then
        result.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("USER_RESET_TOKEN_INVALID"));
        String stored = userJpaRepository.findById(userId).orElseThrow().getPassword();
        assertThat(passwordEncoder.matches(PASSWORD, stored)).isTrue();
    }

    @Test
    @DisplayName("SIGNUP 인증 응답에는 resetToken이 없다 (목적 분리)")
    void signupVerify_hasNoResetToken() throws Exception {
        // given — 가입되지 않은 학교 메일로 가입 인증번호를 받았다
        String email = "signup-" + UUID.randomUUID().toString().substring(0, 8) + "@catholic.ac.kr";
        send(VerificationPurpose.SIGNUP, email);
        String code = sentCode(VerificationPurpose.SIGNUP, email);

        // when
        ResultActions result = verifyCode(VerificationPurpose.SIGNUP, email, code);

        // then
        result.andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.resetToken").doesNotExist());
        verifiedEmailStore.remove(VerificationPurpose.SIGNUP, email);
        sendRateLimiter.clear(email);
    }

    private String verifyAndGetResetToken() throws Exception {
        send(VerificationPurpose.PASSWORD_RESET, EMAIL);
        String code = sentCode(VerificationPurpose.PASSWORD_RESET, EMAIL);
        String body = verifyCode(VerificationPurpose.PASSWORD_RESET, EMAIL, code)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("resetToken").asText();
    }

    private void send(VerificationPurpose purpose, String email) throws Exception {
        mockMvc.perform(post("/api/auth/email/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"purpose\":\"" + purpose + "\"}"))
                .andExpect(status().isOk());
    }

    private String sentCode(VerificationPurpose purpose, String email) {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(notificationPort).sendVerificationCode(eq(purpose), eq(email), code.capture());
        return code.getValue();
    }

    private ResultActions verifyCode(VerificationPurpose purpose, String email, String code) throws Exception {
        return mockMvc.perform(post("/api/auth/email/verify")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"code\":\"" + code + "\",\"purpose\":\"" + purpose + "\"}"));
    }

    private ResultActions reset(String resetToken, String newPassword) throws Exception {
        return mockMvc.perform(post("/api/auth/password/reset")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"resetToken\":\"" + resetToken + "\",\"newPassword\":\"" + newPassword + "\"}"));
    }
}
