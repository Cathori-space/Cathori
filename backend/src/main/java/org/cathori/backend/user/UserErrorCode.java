package org.cathori.backend.user;

import org.cathori.backend.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum UserErrorCode implements ErrorCode {
    USER_EMAIL_DUPLICATE(HttpStatus.CONFLICT, "USER_EMAIL_DUPLICATE", "이미 사용중인 이메일입니다"),
    USER_EMAIL_DOMAIN_NOT_ALLOWED(HttpStatus.BAD_REQUEST, "USER_EMAIL_DOMAIN_NOT_ALLOWED", "가톨릭대학교 이메일(@catholic.ac.kr)만 사용할 수 있어요"),
    USER_INVALID_VERIFY_CODE(HttpStatus.BAD_REQUEST, "USER_INVALID_VERIFY_CODE", "인증번호가 올바르지 않습니다"),
    USER_VERIFY_CODE_EXPIRED(HttpStatus.BAD_REQUEST, "USER_VERIFY_CODE_EXPIRED", "인증번호가 만료되었습니다"),
    USER_VERIFY_ATTEMPTS_EXCEEDED(HttpStatus.BAD_REQUEST, "USER_VERIFY_ATTEMPTS_EXCEEDED", "인증번호를 5회 잘못 입력했어요. 인증번호를 다시 받아 주세요"),
    EMAIL_SEND_TOO_FREQUENT(HttpStatus.TOO_MANY_REQUESTS, "EMAIL_SEND_TOO_FREQUENT", "잠시 후 다시 시도해 주세요"),
    EMAIL_SEND_FAILED(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_SEND_FAILED", "메일 발송에 실패했어요. 잠시 후 다시 시도해 주세요"),
    EMAIL_SEND_LIMIT_EXCEEDED(HttpStatus.TOO_MANY_REQUESTS, "EMAIL_SEND_LIMIT_EXCEEDED", "인증번호 요청 횟수를 초과했어요. 잠시 후 다시 시도해 주세요"),
    USER_NOT_VERIFIED(HttpStatus.FORBIDDEN, "USER_NOT_VERIFIED", "이메일 인증이 완료되지 않았습니다"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "존재하지 않는 사용자입니다"),
    USER_INVALID_PASSWORD(HttpStatus.UNAUTHORIZED, "USER_INVALID_PASSWORD", "비밀번호가 올바르지 않습니다"),
    // 로그인 상태의 요청이라 401이 아니라 400 — 401이면 앱 인터셉터가 재발급·로그아웃을 시도한다.
    USER_CURRENT_PASSWORD_MISMATCH(HttpStatus.BAD_REQUEST, "USER_CURRENT_PASSWORD_MISMATCH", "현재 비밀번호가 일치하지 않아요"),
    USER_RESET_TOKEN_INVALID(HttpStatus.BAD_REQUEST, "USER_RESET_TOKEN_INVALID", "인증 시간이 만료됐어요. 처음부터 다시 진행해 주세요"),
    USER_PASSWORD_SAME_AS_CURRENT(HttpStatus.BAD_REQUEST, "USER_PASSWORD_SAME_AS_CURRENT", "현재 비밀번호와 다른 비밀번호를 입력해 주세요"),
    REFRESH_TOKEN_INVALID(HttpStatus.UNAUTHORIZED, "REFRESH_TOKEN_INVALID", "유효하지 않거나 만료된 리프레시 토큰입니다");

    private final HttpStatus status;
    private final String code;
    private final String message;

    UserErrorCode(HttpStatus status, String code, String message) {
        this.status = status;
        this.code = code;
        this.message = message;
    }

    @Override
    public HttpStatus getStatus() {
        return status;
    }

    @Override
    public String getCode() {
        return code;
    }

    @Override
    public String getMessage() {
        return message;
    }
}
