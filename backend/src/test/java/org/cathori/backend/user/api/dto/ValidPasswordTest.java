package org.cathori.backend.user.api.dto;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("비밀번호 규칙 (@ValidPassword)")
class ValidPasswordTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @ParameterizedTest
    @ValueSource(strings = {"abcdef1!", "Password123!", "한글도특수문자a1"})
    @DisplayName("8~64자에 영문·숫자·특수문자가 모두 있으면 통과")
    void acceptsValidPassword(String password) {
        // given
        ChangePasswordRequest request = new ChangePasswordRequest("current", password);

        // when
        var violations = validator.validate(request);

        // then
        assertThat(violations).isEmpty();
    }

    @Test
    @DisplayName("64자는 통과, 65자는 거부")
    void lengthUpperBound() {
        // given
        String base = "a1!" + "a".repeat(61);

        // when
        var at64 = validator.validate(new ChangePasswordRequest("current", base));
        var at65 = validator.validate(new ChangePasswordRequest("current", base + "a"));

        // then
        assertThat(base).hasSize(64);
        assertThat(at64).isEmpty();
        assertThat(at65).isNotEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "abcde1!",       // 7자
            "abcdefgh!",     // 숫자 없음
            "12345678!",     // 영문 없음
            "abcdefg12",     // 특수문자 없음
            " abcdef1!",     // 앞 공백
            "abcdef1! ",     // 뒤 공백
            "abcdef1! " // 뒤 NBSP — 앱 로그인의 trim()이 잘라내 로그인할 수 없게 된다
    })
    @DisplayName("규칙 위반이면 규칙 안내 메시지 하나로 거부")
    void rejectsInvalidPassword(String password) {
        // given
        ChangePasswordRequest request = new ChangePasswordRequest("current", password);

        // when
        var violations = validator.validate(request);

        // then
        assertThat(violations).singleElement()
                .extracting(v -> v.getMessage())
                .isEqualTo("비밀번호는 8~64자, 영문·숫자·특수문자를 모두 포함해야 해요");
    }

    @Test
    @DisplayName("회원가입 요청에도 같은 규칙이 적용된다")
    void registerUsesSameRule() {
        // given
        RegisterRequest request = new RegisterRequest("user@catholic.ac.kr", "abcdefg12", "컴퓨터정보공학부", null, 2, "재학");

        // when
        var violations = validator.validate(request);

        // then
        assertThat(violations).singleElement()
                .extracting(v -> v.getPropertyPath().toString())
                .isEqualTo("password");
    }
}
