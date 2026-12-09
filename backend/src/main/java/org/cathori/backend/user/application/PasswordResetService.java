package org.cathori.backend.user.application;

import org.cathori.backend.common.exception.BusinessException;
import org.cathori.backend.security.TokenHasher;
import org.cathori.backend.user.UserErrorCode;
import org.cathori.backend.user.application.email.VerificationPurpose;
import org.cathori.backend.user.domain.User;
import org.cathori.backend.user.domain.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Base64;

/**
 * 비밀번호 찾기(재설정) — 인증번호를 확인한 기기에만 1회용 토큰을 주고, 그 토큰으로만 재설정한다 (비밀번호 ADR D2).
 * 이메일 기준 "인증 완료 상태"로 재설정하면 이메일만 아는 사람이 피해자가 인증한 직후 먼저 바꿀 수 있다.
 * 그래서 인증 시 남는 {@code VerifiedEmailStore}의 PASSWORD_RESET 상태는 읽지 않는다 — 재설정 허용에 쓰지 말 것.
 * <p>
 * 토큰은 메모리에서 꺼내는 순간 지워지므로, 재설정이 DB에서 실패하면 토큰도 사라진다(안전한 쪽으로 실패 — 인증부터 다시).
 */
@Service
public class PasswordResetService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final EmailVerificationService emailVerificationService;
    private final PasswordResetTokenStore resetTokenStore;
    private final TokenHasher tokenHasher;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokenRepository;

    public PasswordResetService(EmailVerificationService emailVerificationService,
                                PasswordResetTokenStore resetTokenStore, TokenHasher tokenHasher,
                                UserRepository userRepository, PasswordEncoder passwordEncoder,
                                RefreshTokenRepository refreshTokenRepository) {
        this.emailVerificationService = emailVerificationService;
        this.resetTokenStore = resetTokenStore;
        this.tokenHasher = tokenHasher;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    /** 재설정 인증번호를 확인하고 1회용 토큰을 발급한다. 서버에는 해시만 남긴다. */
    public String verifyAndIssueToken(String email, String code) {
        emailVerificationService.verifyCode(VerificationPurpose.PASSWORD_RESET, email, code);
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        resetTokenStore.save(tokenHasher.hash(token), email);
        return token;
    }

    /** 토큰을 한 번 쓰고 지운 뒤 새 비밀번호를 저장하고, refresh 토큰을 전부 지워 모든 기기를 로그아웃한다. */
    @Transactional
    public void reset(String token, String newPassword) {
        String email = resetTokenStore.consume(tokenHasher.hash(token))
                .orElseThrow(() -> new BusinessException(UserErrorCode.USER_RESET_TOKEN_INVALID));
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USER_RESET_TOKEN_INVALID));
        user.changePassword(passwordEncoder.encode(newPassword));
        refreshTokenRepository.deleteByUserId(user.getId());
    }
}
