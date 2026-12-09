/**
 * 비밀번호 규칙 — 가입·변경·재설정 공통 (비밀번호 ADR D3)
 *
 * 서버 `@ValidPassword`와 같은 규칙이다. 서버가 최종 검사하고, 앱은 버튼을 누르기 전에 미리 알려 준다.
 *  - 8~64자 (UTF-16 길이 — 서버 Java String.length()와 같은 기준)
 *  - 영문·숫자·특수문자(영문·숫자가 아닌 문자) 각 1자 이상
 *  - 앞뒤 공백 없음 — JS `\s`도 NBSP·전각 공백을 포함해 서버 `(?U)\s`와 거의 같다(드문 문자 몇 개는 다르지만 서버가 최종 판정).
 *    로그인 화면은 비밀번호를 trim()해서 보내므로, 앞뒤 공백을 허용하면 로그인할 수 없게 된다.
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

/** 입력칸 위에 보여 주는 규칙 안내 */
export const PASSWORD_RULE_TEXT = '8~64자, 영문·숫자·특수문자 포함 (앞뒤 공백 불가)';

/** 규칙 위반 안내 (서버 INVALID_INPUT 문구와 같은 뜻) */
export const PASSWORD_RULE_ERROR = '비밀번호는 8~64자, 영문·숫자·특수문자를 모두 포함해야 해요.';

export const isValidPassword = (pw: string) =>
  pw.length >= PASSWORD_MIN_LENGTH &&
  pw.length <= PASSWORD_MAX_LENGTH &&
  /[a-zA-Z]/.test(pw) &&
  /[0-9]/.test(pw) &&
  /[^a-zA-Z0-9]/.test(pw) &&
  !/^\s|\s$/.test(pw);
