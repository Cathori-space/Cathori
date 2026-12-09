package org.cathori.backend.user.api.dto;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 비밀번호 규칙 — 가입·변경·재설정 공통 (비밀번호 ADR D3).
 * 8~64자, 영문·숫자·특수문자(영문·숫자가 아닌 문자) 각 1자 이상, 앞뒤 공백 없음. 앱 가입 화면과 같은 기준이다.
 * null은 통과시키므로 필드에 {@code @NotBlank}를 함께 붙인다.
 * <p>
 * (?U): 전각 공백·NBSP도 공백으로 본다 — 앱 로그인은 비밀번호를 trim()해서 보내므로, 이런 공백이 끝에 붙은 채 저장되면 로그인할 수 없다.
 * <p>
 * 용인한 예외: 길이는 글자 수로 센다. BCrypt는 72바이트를 넘으면 예외를 던지므로 한글 등을 약 24자 이상 섞으면 500이 난다.
 * 실제로 생길 가능성이 거의 없어 막지 않는다 (#247 결정).
 */
@Size(min = 8, max = 64)
@Pattern(regexp = "(?U)(?=.*[A-Za-z])(?=.*[0-9])(?=.*[^A-Za-z0-9])\\S.*\\S")
@ReportAsSingleViolation
@Constraint(validatedBy = {})
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidPassword {
    String message() default "비밀번호는 8~64자, 영문·숫자·특수문자를 모두 포함해야 해요";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
