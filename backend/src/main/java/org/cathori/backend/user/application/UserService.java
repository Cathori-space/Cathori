package org.cathori.backend.user.application;

import org.cathori.backend.common.exception.BusinessException;
import org.cathori.backend.notification.domain.AlertHistoryRepository;
import org.cathori.backend.bookmark.domain.BookmarkRepository;
import org.cathori.backend.tag.domain.TagRepository;
import org.cathori.backend.user.UserErrorCode;
import org.cathori.backend.user.api.dto.RegisterRequest;
import org.cathori.backend.user.domain.User;
import org.cathori.backend.user.domain.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TagRepository tagRepository;
    private final BookmarkRepository bookmarkRepository;
    private final AlertHistoryRepository alertHistoryRepository;
    private final RefreshTokenRepository refreshTokenRepository;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                       TagRepository tagRepository, BookmarkRepository bookmarkRepository,
                       AlertHistoryRepository alertHistoryRepository,
                       RefreshTokenRepository refreshTokenRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tagRepository = tagRepository;
        this.bookmarkRepository = bookmarkRepository;
        this.alertHistoryRepository = alertHistoryRepository;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    public boolean existsByEmail(String email) {
        return userRepository.existsByEmail(email);
    }

    public Optional<User> findByEmail(String email) {
        return userRepository.findByEmail(email);
    }

    public Optional<User> findById(Long userId) {
        return userRepository.findById(userId);
    }

    @Transactional
    public User save(RegisterRequest request) {
        String encoded = passwordEncoder.encode(request.password());
        return userRepository.save(
                User.create(request.email(), encoded,
                        request.major1(), request.major2(),
                        request.grade(), request.status())
        );
    }

    @Transactional
    public void updateDeviceToken(Long userId, String deviceToken) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
        user.updateDeviceToken(deviceToken);
    }

    /**
     * 비밀번호 변경 — 성공하면 refresh 토큰을 전부 지워 현재 기기까지 로그아웃한다 (비밀번호 ADR D1).
     * 다른 기기의 access 토큰은 만료(최대 1시간)까지 남는다 (D4).
     */
    @Transactional
    public void changePassword(Long userId, String currentPassword, String newPassword) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BusinessException(UserErrorCode.USER_CURRENT_PASSWORD_MISMATCH);
        }
        if (passwordEncoder.matches(newPassword, user.getPassword())) {
            throw new BusinessException(UserErrorCode.USER_PASSWORD_SAME_AS_CURRENT);
        }
        user.changePassword(passwordEncoder.encode(newPassword));
        refreshTokenRepository.deleteByUserId(userId);
    }

    @Transactional
    public void withdraw(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));

        tagRepository.deleteByUserId(userId);
        bookmarkRepository.deleteByUserId(userId);
        alertHistoryRepository.deleteByUserId(userId);
        refreshTokenRepository.deleteByUserId(userId);
        userRepository.delete(user);
    }

    @Transactional
    public void clearDeviceToken(Long userId) {
        clearDeviceTokenInTransaction(userId);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void clearDeviceTokenInTransaction(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
        user.clearDeviceToken();
    }
}
