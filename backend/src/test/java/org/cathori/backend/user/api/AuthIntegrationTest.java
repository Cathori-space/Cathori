package org.cathori.backend.user.api;

import org.cathori.backend.IntegrationTestBase;
import org.cathori.backend.security.JwtUtil;
import org.cathori.backend.user.application.AuthService;
import org.cathori.backend.user.application.NotificationPort;
import org.cathori.backend.user.application.email.SendRateLimiter;
import org.cathori.backend.user.application.email.VerificationCodeStore;
import org.cathori.backend.user.application.email.VerificationPurpose;
import org.cathori.backend.user.application.email.VerifiedEmailStore;
import org.cathori.backend.user.api.dto.LoginRequest;
import org.cathori.backend.user.api.dto.RegisterRequest;
import org.cathori.backend.user.api.dto.ReissueRequest;
import org.cathori.backend.user.api.dto.UpdateDeviceTokenRequest;
import org.cathori.backend.user.infra.UserJpaRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Auth 통합 테스트")
class AuthIntegrationTest extends IntegrationTestBase {

    @Autowired MockMvc mockMvc;
    @Autowired
    ObjectMapper objectMapper;
    @Autowired AuthService authService;
    @Autowired VerifiedEmailStore verifiedEmailStore;
    @Autowired VerificationCodeStore verificationCodeStore;
    @Autowired SendRateLimiter sendRateLimiter;
    @Autowired UserJpaRepository userJpaRepository;
    @Autowired JwtUtil jwtUtil;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean
    NotificationPort notificationPort;

    private static final String EMAIL    = "test@catholic.ac.kr";
    private static final String PASSWORD = "password123!";
    private static final String MAJOR    = "컴퓨터정보공학부";
    private static final int    GRADE    = 2;
    private static final String STATUS   = "재학";

    @AfterEach
    void cleanup() {
        userJpaRepository.findByEmail(EMAIL).ifPresent(userJpaRepository::delete);
        verifiedEmailStore.remove(VerificationPurpose.SIGNUP, EMAIL);
        verificationCodeStore.remove(VerificationPurpose.SIGNUP, EMAIL);
        sendRateLimiter.clear(EMAIL);
    }

    private void createVerifiedUser(String email, String password) {
        verifiedEmailStore.markVerified(VerificationPurpose.SIGNUP, email);
        authService.register(new RegisterRequest(email, password, MAJOR, null, GRADE, STATUS));
    }

    @Test
    @DisplayName("A-1: 이메일 인증 완료 후 회원가입 성공 시 201과 userId/email 반환")
    void register_success() throws Exception {
        verifiedEmailStore.markVerified(VerificationPurpose.SIGNUP, EMAIL);

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new RegisterRequest(EMAIL, PASSWORD, MAJOR, null, GRADE, STATUS))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value(EMAIL))
                .andExpect(jsonPath("$.userId").isNumber());

    }

    @Test
    @DisplayName("A-2: 이메일 인증 없이 회원가입 시 403 USER_NOT_VERIFIED 반환")
    void register_emailNotVerified() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new RegisterRequest(EMAIL, PASSWORD, MAJOR, null, GRADE, STATUS))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("USER_NOT_VERIFIED"));
    }

    @Test
    @DisplayName("A-3: 이미 가입된 이메일로 재가입 시 409 USER_EMAIL_DUPLICATE 반환")
    void register_duplicateEmail() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);

        verifiedEmailStore.markVerified(VerificationPurpose.SIGNUP, EMAIL);
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new RegisterRequest(EMAIL, PASSWORD, MAJOR, null, GRADE, STATUS))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("USER_EMAIL_DUPLICATE"));
    }

    @Test
    @DisplayName("A-4: 올바른 이메일/비밀번호로 로그인 시 200과 JWT 토큰 반환")
    void login_success() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(EMAIL, PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isString())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.email").value(EMAIL))
                .andExpect(jsonPath("$.userId").isNumber());
    }

    @Test
    @DisplayName("A-5: 잘못된 비밀번호로 로그인 시 401 USER_INVALID_PASSWORD 반환")
    void login_wrongPassword() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(EMAIL, "wrongPassword!"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("USER_INVALID_PASSWORD"));
    }

    @Test
    @DisplayName("A-6: 존재하지 않는 이메일로 로그인 시 404 USER_NOT_FOUND 반환")
    void login_userNotFound() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("nobody@catholic.ac.kr", PASSWORD))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
    }

    @Test
    @DisplayName("A-7: 정상 refreshToken으로 재발급 요청 시 200과 새 accessToken/refreshToken 반환")
    void reissue_success() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);
        String refreshToken = loginAndGetRefreshToken();

        mockMvc.perform(post("/api/auth/reissue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReissueRequest(refreshToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isString())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty());
    }

    @Test
    @DisplayName("A-8: accessToken을 refreshToken 자리에 보내면 (type 불일치) 401 REFRESH_TOKEN_INVALID 반환")
    void reissue_rejectsAccessTokenAsRefreshToken() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);
        String accessToken = loginAndGetAccessToken();

        mockMvc.perform(post("/api/auth/reissue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReissueRequest(accessToken))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("REFRESH_TOKEN_INVALID"));
    }

    @Test
    @DisplayName("A-9: DB에 저장되지 않은 refreshToken으로 재발급 시도 시 401 REFRESH_TOKEN_INVALID 반환")
    void reissue_rejectsUnknownRefreshToken() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);
        Long userId = userJpaRepository.findByEmail(EMAIL).orElseThrow().getId();
        String unstoredRefreshToken = jwtUtil.generateRefreshToken(userId);

        mockMvc.perform(post("/api/auth/reissue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReissueRequest(unstoredRefreshToken))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("REFRESH_TOKEN_INVALID"));
    }

    @Test
    @DisplayName("A-10: 선행 토큰 반납 없이 로그아웃하면 FCM과 Refresh Token을 함께 삭제")
    void logout_success() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);
        MvcResult loginResult = login();
        String accessToken = extractField(loginResult, "accessToken");
        String refreshToken = extractField(loginResult, "refreshToken");
        Long userId = userJpaRepository.findByEmail(EMAIL).orElseThrow().getId();

        mockMvc.perform(put("/api/users/device-token")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateDeviceTokenRequest("registered-device"))))
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT device_token FROM users WHERE id = ?", String.class, userId))
                .isEqualTo("registered-device");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_tokens WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(1);

        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isNoContent());

        assertThat(jdbc.queryForObject("SELECT device_token FROM users WHERE id = ?", String.class, userId)).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_tokens WHERE user_id = ?", Integer.class, userId))
                .isZero();

        mockMvc.perform(post("/api/auth/reissue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReissueRequest(refreshToken))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("REFRESH_TOKEN_INVALID"));
    }

    @Test
    @DisplayName("Refresh Token 삭제 실패 시 FCM 토큰도 함께 롤백")
    void logout_rollsBackDeviceTokenWhenRefreshDeletionFails() throws Exception {
        createVerifiedUser(EMAIL, PASSWORD);
        String accessToken = extractField(login(), "accessToken");
        Long userId = userJpaRepository.findByEmail(EMAIL).orElseThrow().getId();

        mockMvc.perform(put("/api/users/device-token")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateDeviceTokenRequest("registered-device"))))
                .andExpect(status().isNoContent());
        String refreshHash = jdbc.queryForObject("SELECT token FROM refresh_tokens WHERE user_id = ?", String.class, userId);

        try {
            jdbc.execute("""
                    CREATE FUNCTION reject_test_refresh_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
                    BEGIN
                        IF OLD.user_id = %d THEN
                            RAISE EXCEPTION 'synthetic logout failure';
                        END IF;
                        RETURN OLD;
                    END;
                    $$
                    """.formatted(userId));
            jdbc.execute("""
                    CREATE TRIGGER reject_test_refresh_deletion BEFORE DELETE ON refresh_tokens
                    FOR EACH ROW EXECUTE FUNCTION reject_test_refresh_deletion()
                    """);

            mockMvc.perform(post("/api/auth/logout")
                            .header("Authorization", "Bearer " + accessToken))
                    .andExpect(status().isInternalServerError());

            assertThat(jdbc.queryForObject("SELECT device_token FROM users WHERE id = ?", String.class, userId))
                    .isEqualTo("registered-device");
            assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_tokens WHERE user_id = ?", Integer.class, userId))
                    .isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT token FROM refresh_tokens WHERE user_id = ?", String.class, userId))
                    .isEqualTo(refreshHash);
        } finally {
            jdbc.execute("DROP TRIGGER IF EXISTS reject_test_refresh_deletion ON refresh_tokens");
            jdbc.execute("DROP FUNCTION IF EXISTS reject_test_refresh_deletion()");
            jdbc.update("DELETE FROM refresh_tokens WHERE user_id = ?", userId);
        }
    }

    @Test
    @DisplayName("A-11: 인증 없이 로그아웃 요청 시 401 반환")
    void logout_unauthorized() throws Exception {
        mockMvc.perform(post("/api/auth/logout"))
                .andExpect(status().isUnauthorized());
    }

    private String loginAndGetRefreshToken() throws Exception {
        return extractField(login(), "refreshToken");
    }

    private String loginAndGetAccessToken() throws Exception {
        return extractField(login(), "accessToken");
    }

    private MvcResult login() throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(EMAIL, PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
    }

    private String extractField(MvcResult result, String field) throws Exception {
        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        return root.get(field).asText();
    }

    @Test
    @DisplayName("purpose 없이(1.0.1 앱) 비학교 도메인으로 인증번호 요청 시 400 USER_EMAIL_DOMAIN_NOT_ALLOWED")
    void sendCode_nonSchoolDomainWithoutPurpose_rejected() throws Exception {
        // given — purpose 필드가 없는 구버전 요청 본문
        String body = "{\"email\":\"someone@gmail.com\"}";

        // when & then — SIGNUP으로 처리되어 도메인 제한에 걸린다
        mockMvc.perform(post("/api/auth/email/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("USER_EMAIL_DOMAIN_NOT_ALLOWED"));
    }

    @Test
    @DisplayName("1분 안에 4번째 인증번호 요청은 429 EMAIL_SEND_TOO_FREQUENT")
    void sendCode_fourthWithinMinute_tooManyRequests() throws Exception {
        // given — 1분 안에 3번 보냈다
        String body = "{\"email\":\"" + EMAIL + "\"}";
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/auth/email/send")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isOk());
        }

        // when & then
        mockMvc.perform(post("/api/auth/email/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("EMAIL_SEND_TOO_FREQUENT"));
    }
}
