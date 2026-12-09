package org.cathori.backend.user.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/** 인증 응답. {@code resetToken}은 PASSWORD_RESET일 때만 실린다 — SIGNUP 응답은 {@code {"email"}} 그대로. */
public record EmailVerifyResponse(
        String email,
        @JsonInclude(JsonInclude.Include.NON_NULL) String resetToken
) {}
