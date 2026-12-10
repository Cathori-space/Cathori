package org.cathori.backend.user.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

public record PasswordResetRequest(
        @Schema(description = "PASSWORD_RESET 인증 응답의 resetToken")
        @NotBlank(message = "재설정 토큰이 없습니다")
        String resetToken,

        @Schema(example = "newPassword456!")
        @NotBlank(message = "새 비밀번호를 입력해 주세요")
        @ValidPassword
        String newPassword
) {}
