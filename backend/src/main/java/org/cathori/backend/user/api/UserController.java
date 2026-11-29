package org.cathori.backend.user.api;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.cathori.backend.security.CustomUserDetails;
import org.cathori.backend.user.api.dto.ChangePasswordRequest;
import org.cathori.backend.user.api.dto.UpdateDeviceTokenRequest;
import org.cathori.backend.user.application.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @PutMapping("/device-token")
    public ResponseEntity<Void> updateDeviceToken(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody @Valid UpdateDeviceTokenRequest request) {
        userService.updateDeviceToken(userDetails.getUserId(), request.deviceToken());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/me/password")
    public ResponseEntity<Void> changePassword(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody @Valid ChangePasswordRequest request) {
        userService.changePassword(userDetails.getUserId(), request.currentPassword(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/me")
    public ResponseEntity<Void> withdraw(@AuthenticationPrincipal CustomUserDetails userDetails) {
        userService.withdraw(userDetails.getUserId());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/device-token")
    public ResponseEntity<Void> clearDeviceToken(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        userService.clearDeviceToken(userDetails.getUserId());
        return ResponseEntity.noContent().build();
    }
}
