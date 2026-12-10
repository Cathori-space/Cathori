package org.cathori.backend.user.infra;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.cathori.backend.user.application.PasswordResetTokenStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Optional;

/**
 * 재설정 토큰 저장소 — Caffeine, {@code expireAfterWrite} 기본 10분.
 * 메모리라 서버를 재시작하면 진행 중인 재설정은 처음부터 다시 한다. 서버 1대 전제 (#215 저장소와 같음).
 */
@Component
public class CaffeinePasswordResetTokenStore implements PasswordResetTokenStore {

    private final Cache<String, String> cache;

    public CaffeinePasswordResetTokenStore(@Value("${auth.password.reset-token-ttl:PT10M}") Duration ttl) {
        this.cache = Caffeine.newBuilder()
                .expireAfterWrite(ttl)
                .build();
    }

    @Override
    public void save(String tokenHash, String email) {
        // 키가 토큰 해시라 같은 이메일의 이전 토큰을 직접 지운다. 10분 안에 살아 있는 토큰은 적어서 전체를 훑어도 된다.
        cache.asMap().values().removeIf(email::equals);
        cache.put(tokenHash, email);
    }

    @Override
    public Optional<String> consume(String tokenHash) {
        // 꺼내기와 지우기를 한 번에 — 같은 토큰으로 동시에 와도 하나만 성공한다.
        return Optional.ofNullable(cache.asMap().remove(tokenHash));
    }
}
