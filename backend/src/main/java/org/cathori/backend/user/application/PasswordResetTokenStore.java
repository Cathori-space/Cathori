package org.cathori.backend.user.application;

import java.util.Optional;

/** 1회용 비밀번호 재설정 토큰 저장소 — 토큰 원문이 아니라 해시를 키로 쓴다 (비밀번호 ADR D2). */
public interface PasswordResetTokenStore {

    /** 저장하면 같은 이메일의 이전 토큰은 무효가 된다 — 마지막 인증만 유효 (#248 결정). */
    void save(String tokenHash, String email);

    /** 토큰을 꺼내면서 지운다. 없거나 만료됐으면 비어 있다. 한 토큰은 한 번만 꺼낼 수 있다. */
    Optional<String> consume(String tokenHash);
}
