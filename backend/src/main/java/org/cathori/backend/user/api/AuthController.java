package org.cathori.backend.user.api;

import jakarta.validation.Valid;
import org.cathori.backend.security.CustomUserDetails;
import org.cathori.backend.user.api.dto.*;
import org.cathori.backend.user.application.AuthService;
import org.cathori.backend.user.application.EmailVerificationService;
import org.cathori.backend.user.application.PasswordResetService;
import org.cathori.backend.user.application.email.VerificationPurpose;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;


@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final EmailVerificationService emailVerificationService;
    private final AuthService authService;
    private final PasswordResetService passwordResetService;

    public AuthController(EmailVerificationService emailVerificationService, AuthService authService,
                          PasswordResetService passwordResetService) {
        this.emailVerificationService = emailVerificationService;
        this.authService = authService;
        this.passwordResetService = passwordResetService;
    }

    @PostMapping("/email/send")
    public ResponseEntity<EmailSendResponse> sendVerificationEmail(
            @RequestBody @Valid EmailSendRequest request) {
        emailVerificationService.sendCode(request.purpose(), request.email());
        return ResponseEntity.ok(new EmailSendResponse(request.email()));
    }

    @PostMapping("/email/verify")
    public ResponseEntity<EmailVerifyResponse> verifyCode(
            @RequestBody @Valid EmailVerifyRequest request) {
        if (request.purpose() == VerificationPurpose.PASSWORD_RESET) {
            String resetToken = passwordResetService.verifyAndIssueToken(request.email(), request.code());
            return ResponseEntity.ok(new EmailVerifyResponse(request.email(), resetToken));
        }
        emailVerificationService.verifyCode(request.purpose(), request.email(), request.code());
        return ResponseEntity.ok(new EmailVerifyResponse(request.email(), null));
    }

    @PostMapping("/password/reset")
    public ResponseEntity<Void> resetPassword(@RequestBody @Valid PasswordResetRequest request) {
        passwordResetService.reset(request.resetToken(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/register")
    public ResponseEntity<RegisterResponse> register(
            @RequestBody @Valid RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@RequestBody @Valid LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/reissue")
    public ResponseEntity<ReissueResponse> reissue(@RequestBody @Valid ReissueRequest request) {
        return ResponseEntity.ok(authService.reissue(request));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal CustomUserDetails userDetails) {
        authService.logout(userDetails.getUserId());
        return ResponseEntity.noContent().build();
    }
}
