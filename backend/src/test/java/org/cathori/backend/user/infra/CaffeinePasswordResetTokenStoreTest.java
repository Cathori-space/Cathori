package org.cathori.backend.user.infra;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("CaffeinePasswordResetTokenStore 만료")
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
}
