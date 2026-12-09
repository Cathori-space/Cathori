package org.cathori.backend.user.infra;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("CaffeinePasswordResetTokenStore")
class CaffeinePasswordResetTokenStoreTest {

    @Test
    @DisplayName("유효시간이 지난 토큰은 꺼낼 수 없다")
    void expiredTokenCannotBeConsumed() throws Exception {
        // given — 유효시간 1ms로 저장했다
        CaffeinePasswordResetTokenStore store = new CaffeinePasswordResetTokenStore(Duration.ofMillis(1));
        store.save("hash", "reset@catholic.ac.kr");

        // when
        Thread.sleep(50);

        // then
        assertThat(store.consume("hash")).isEmpty();
    }

    @Test
    @DisplayName("같은 이메일로 다시 발급하면 이전 토큰은 쓸 수 없다 (마지막 인증만 유효)")
    void reissueInvalidatesPreviousToken() {
        // given — 같은 이메일로 두 번 인증해 토큰을 두 번 받았다
        CaffeinePasswordResetTokenStore store = new CaffeinePasswordResetTokenStore(Duration.ofMinutes(10));
        store.save("first", "reset@catholic.ac.kr");
        store.save("second", "reset@catholic.ac.kr");

        // when
        var first = store.consume("first");
        var second = store.consume("second");

        // then
        assertThat(first).isEmpty();
        assertThat(second).contains("reset@catholic.ac.kr");
    }
}
