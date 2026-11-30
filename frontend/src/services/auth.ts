/**
 * 인증 서비스 레이어 — /api/auth/* fetcher
 *
 * 엔드포인트:
 *   POST /api/auth/login         — 이메일/비밀번호 로그인, JWT + 사용자 정보 반환
 *   POST /api/auth/register      — 회원가입 (JWT 미포함!)
 *   POST /api/auth/email/send    — 이메일 인증번호 발송
 *   POST /api/auth/email/verify  — 이메일 인증번호 검증
 *   POST /api/auth/logout        — 서버에 저장된 refresh token 폐기
 *   PATCH /api/users/me/password — 비밀번호 변경 (204, 모든 기기 로그아웃)
 *   POST /api/auth/password/reset — 1회용 토큰으로 비밀번호 재설정 (204, 모든 기기 로그아웃)
 *
 * 주의:
 *   - logout을 제외한 인증 API는 공개 엔드포인트 (JWT 불필요)
 *   - 회원가입 응답에 JWT가 없으므로 가입 후 자동 로그인은
 *     프론트에서 동일 자격증명으로 login을 별도 호출해야 함 (트랩 #7)
 */

import apiClient from '@/src/services/api';
import type {
  ChangePasswordRequest,
  EmailSendRequest,
  EmailSendResponse,
  EmailVerifyRequest,
  EmailVerifyResponse,
  LoginRequest,
  LoginResponse,
  PasswordResetRequest,
  RegisterRequest,
  RegisterResponse,
} from '@/src/types/auth';

/**
 * 로그인 — JWT + 사용자 정보 + 태그 한 번에 반환
 */
export async function login(req: LoginRequest): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>(
    '/api/auth/login',
    req,
  );
  return data;
}

/**
 * 회원가입 — JWT 미포함 응답. 가입 후 자동 로그인은 login 별도 호출 필요
 */
export async function register(req: RegisterRequest): Promise<RegisterResponse> {
  const { data } = await apiClient.post<RegisterResponse>(
    '/api/auth/register',
    req,
  );
  return data;
}

/**
 * 이메일 인증번호 발송 — 6자리 인증번호를 이메일로 전송 (유효 3분)
 */
export async function sendVerificationEmail(
  req: EmailSendRequest,
): Promise<EmailSendResponse> {
  const { data } = await apiClient.post<EmailSendResponse>(
    '/api/auth/email/send',
    req,
  );
  return data;
}

/**
 * 이메일 인증번호 검증 — SIGNUP은 백엔드에 "인증 완료" 상태 기록, PASSWORD_RESET은 resetToken 응답
 */
export async function verifyEmail(
  req: EmailVerifyRequest,
): Promise<EmailVerifyResponse> {
  const { data } = await apiClient.post<EmailVerifyResponse>(
    '/api/auth/email/verify',
    req,
  );
  return data;
}

/**
 * 로그아웃 — 서버에 저장된 refresh token 폐기
 */
export async function logout(): Promise<void> {
  await apiClient.post('/api/auth/logout');
}

/**
 * 비밀번호 변경 — 성공하면 서버가 refresh token을 전부 지운다. 앱은 로컬 인증을 지우고 로그인 화면으로 보낸다
 */
export async function changePassword(req: ChangePasswordRequest): Promise<void> {
  await apiClient.patch('/api/users/me/password', req);
}

/**
 * 비밀번호 재설정 — PASSWORD_RESET 인증 응답의 resetToken을 담는다. 토큰은 한 번만 쓸 수 있다
 */
export async function resetPassword(req: PasswordResetRequest): Promise<void> {
  await apiClient.post('/api/auth/password/reset', req);
}

/**
 * 회원탈퇴 — 계정 및 관련 데이터(태그/북마크/알림/토큰) 전체 삭제
 */
export async function withdraw(): Promise<void> {
  await apiClient.delete('/api/users/me');
}
