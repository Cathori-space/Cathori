package org.cathori.backend.user.api;

import org.cathori.backend.IntegrationTestBase;
import org.cathori.backend.notification.domain.AlertHistory;
import org.cathori.backend.notification.infra.AlertHistoryJpaRepository;
import org.cathori.backend.bookmark.domain.Bookmark;
import org.cathori.backend.bookmark.infra.BookmarkJpaRepository;
import org.cathori.backend.notice.application.crawling.CrawledNotice;
import org.cathori.backend.notice.model.Notice;
import org.cathori.backend.notice.model.NoticeRepository;
import org.cathori.backend.security.JwtUtil;
import org.cathori.backend.tag.domain.Tag;
import org.cathori.backend.tag.infra.TagJpaRepository;
import org.cathori.backend.user.api.dto.RegisterRequest;
import org.cathori.backend.user.application.AuthService;
import org.cathori.backend.user.application.NotificationPort;
import org.cathori.backend.user.application.RefreshTokenRepository;
import org.cathori.backend.user.application.email.VerificationPurpose;
import org.cathori.backend.user.application.email.VerifiedEmailStore;
import org.cathori.backend.user.domain.RefreshToken;
import org.cathori.backend.user.infra.RefreshTokenJpaRepository;
import org.cathori.backend.user.infra.UserJpaRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("User integration test")
class UserIntegrationTest extends IntegrationTestBase {

    @Autowired MockMvc mockMvc;
    @Autowired AuthService authService;
    @Autowired VerifiedEmailStore verifiedEmailStore;
    @Autowired UserJpaRepository userJpaRepository;
    @Autowired TagJpaRepository tagJpaRepository;
    @Autowired BookmarkJpaRepository bookmarkJpaRepository;
    @Autowired AlertHistoryJpaRepository alertHistoryJpaRepository;
    @Autowired RefreshTokenJpaRepository refreshTokenJpaRepository;
    @Autowired NoticeRepository noticeRepository;
    @Autowired JwtUtil jwtUtil;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired EntityManager entityManager;
    @MockitoBean NotificationPort notificationPort;
    @MockitoSpyBean RefreshTokenRepository refreshTokenRepository;

    private static final String EMAIL = "withdraw@catholic.ac.kr";
    private static final String PASSWORD = "password123!";
    private static final String NEW_PASSWORD = "newPassword456!";

    private Long userId;
    private String accessToken;

    @BeforeEach
    void setUp() {
        verifiedEmailStore.markVerified(VerificationPurpose.SIGNUP, EMAIL);
        authService.register(new RegisterRequest(EMAIL, PASSWORD, "ComputerScience", null, 2, "ENROLLED"));
        userId = userJpaRepository.findByEmail(EMAIL).orElseThrow().getId();
        accessToken = jwtUtil.generateAccessToken(userId);
    }

    @AfterEach
    void cleanup() {
        alertHistoryJpaRepository.deleteAll();
        bookmarkJpaRepository.deleteAll();
        tagJpaRepository.deleteAll();
        refreshTokenJpaRepository.deleteAll();
        noticeRepository.deleteAll();
        userJpaRepository.findByEmail(EMAIL).ifPresent(userJpaRepository::delete);
        verifiedEmailStore.remove(VerificationPurpose.SIGNUP, EMAIL);
    }

    @Test
    @DisplayName("U-1: withdraw deletes user-owned rows before deleting user")
    void withdraw_deletesUserOwnedRows() throws Exception {
        Notice notice = saveNotice();
        tagJpaRepository.save(Tag.create(userId, "backend"));
        bookmarkJpaRepository.save(Bookmark.create(userId, notice.getId()));
        alertHistoryJpaRepository.save(AlertHistory.create(userId, notice.getId(), "backend"));
        refreshTokenJpaRepository.save(RefreshToken.create(userId, "refresh-" + UUID.randomUUID(), 86_400_000));

        mockMvc.perform(delete("/api/users/me")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isNoContent());

        assertThat(userJpaRepository.findById(userId)).isEmpty();
        assertThat(tagJpaRepository.findAllByUserId(userId)).isEmpty();
        assertThat(bookmarkJpaRepository.findAll())
                .noneMatch(bookmark -> bookmark.getUserId().equals(userId));
        assertThat(alertHistoryJpaRepository.findAll())
                .noneMatch(history -> history.getUserId().equals(userId));
        assertThat(refreshTokenJpaRepository.findAll())
                .noneMatch(refreshToken -> refreshToken.getUserId().equals(userId));
        assertThat(noticeRepository.findById(notice.getId())).isPresent();
    }

    @Test
    @DisplayName("토큰 반납이 완료되면 DB의 FCM 토큰이 삭제됨")
    void clearDeviceToken_persistsDeletion() throws Exception {
        mockMvc.perform(put("/api/users/device-token")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceToken\":\"registered-device\"}"))
                .andExpect(status().isNoContent());
        assertThat(userJpaRepository.findById(userId).orElseThrow().getDeviceToken())
                .isEqualTo("registered-device");

        mockMvc.perform(delete("/api/users/device-token")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isNoContent());

        assertThat(userJpaRepository.findById(userId).orElseThrow().getDeviceToken()).isNull();
    }

    @Test
    @DisplayName("U-2: 비밀번호 변경 성공 시 204, 새 비밀번호로 바뀌고 refresh 토큰이 전부 지워진다")
    void changePassword_success() throws Exception {
        // given
        refreshTokenJpaRepository.save(RefreshToken.create(userId, "refresh-" + UUID.randomUUID(), 86_400_000));

        // when
        mockMvc.perform(changePassword(PASSWORD, NEW_PASSWORD))
                .andExpect(status().isNoContent());

        // then
        String stored = userJpaRepository.findById(userId).orElseThrow().getPassword();
        assertThat(passwordEncoder.matches(NEW_PASSWORD, stored)).isTrue();
        assertThat(refreshTokenJpaRepository.findAll())
                .noneMatch(refreshToken -> refreshToken.getUserId().equals(userId));
    }

    @Test
    @DisplayName("U-3: 현재 비밀번호가 틀리면 401이 아니라 400 USER_CURRENT_PASSWORD_MISMATCH, 비밀번호는 그대로")
    void changePassword_currentMismatch() throws Exception {
        // given — setUp에서 PASSWORD로 가입

        // when
        mockMvc.perform(changePassword("wrongPassword1!", NEW_PASSWORD))
                // then
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("USER_CURRENT_PASSWORD_MISMATCH"));
        String stored = userJpaRepository.findById(userId).orElseThrow().getPassword();
        assertThat(passwordEncoder.matches(PASSWORD, stored)).isTrue();
    }

    @Test
    @DisplayName("U-4: 새 비밀번호가 현재와 같으면 400 USER_PASSWORD_SAME_AS_CURRENT")
    void changePassword_sameAsCurrent() throws Exception {
        // given — setUp에서 PASSWORD로 가입

        // when
        mockMvc.perform(changePassword(PASSWORD, PASSWORD))
                // then
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("USER_PASSWORD_SAME_AS_CURRENT"));
    }

    @Test
    @DisplayName("U-5: refresh 토큰 삭제 중 예외가 나면 비밀번호 변경도 롤백된다 (기존 비밀번호·refresh 토큰 유지)")
    void changePassword_refreshDeleteFails_rollsBack() throws Exception {
        // given — 다른 기기에 로그인돼 있고, refresh 삭제가 DB에 반영된 직후 실패한다
        refreshTokenJpaRepository.save(RefreshToken.create(userId, "refresh-" + UUID.randomUUID(), 86_400_000));
        doAnswer(invocation -> {
            invocation.callRealMethod();
            entityManager.flush(); // 비밀번호 UPDATE·refresh DELETE를 DB에 보낸 뒤 실패시켜, 롤백으로 되돌아오는지 본다
            throw new IllegalStateException("refresh 토큰 삭제 실패");
        }).when(refreshTokenRepository).deleteByUserId(anyLong());

        // when
        mockMvc.perform(changePassword(PASSWORD, NEW_PASSWORD))
                // then
                .andExpect(status().isInternalServerError());
        String stored = userJpaRepository.findById(userId).orElseThrow().getPassword();
        assertThat(passwordEncoder.matches(PASSWORD, stored)).isTrue();
        assertThat(refreshTokenJpaRepository.findAll())
                .anyMatch(refreshToken -> refreshToken.getUserId().equals(userId));
    }

    private MockHttpServletRequestBuilder changePassword(String current, String next) {
        return patch("/api/users/me/password")
                .header("Authorization", "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}");
    }

    private Notice saveNotice() {
        CrawledNotice crawled = CrawledNotice.builder()
                .articleNo(UUID.randomUUID().toString().replace("-", "").substring(0, 10))
                .sourceType("MAIN")
                .sourceId(null)
                .category("GENERAL")
                .title("Test notice")
                .department("NoticeTeam")
                .postedAt(LocalDate.now().toString())
                .url("https://example.com/" + UUID.randomUUID())
                .bodyText("")
                .imageUrls(List.of())
                .build();
        return noticeRepository.save(Notice.from(crawled));
    }
}
