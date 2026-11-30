/**
 * Cathori 인증 도메인 타입 정의
 * 백엔드 API 명세 기반
 */

// ─── 사용자 태그 ──────────────────────────────────────────────────────

/** 사용자 태그 — 로그인 응답에 포함되는 태그 정보 */
export interface UserTag {
  tagId: number;
  tagName: string;
}

// ─── 로그인 ──────────────────────────────────────────────────────────

/** 로그인 요청 */
export interface LoginRequest {
  email: string;
  password: string;
}

/**
 * 로그인 응답
 * JWT 2종 + 사용자 정보 + 태그 한 번에 반환
 */
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  userId: number;
  email: string;
  /** 주전공 */
  major: string;
  /** 복수/부전공 (없으면 null) */
  secondMajor: string | null;
  /** 학년 (1~4) */
  grade: number;
  /** 재학 상태 */
  enrollmentStatus: string;
  /** 사용자가 등록한 태그 목록 */
  tags: UserTag[];
}

/** 토큰 재발급 요청 */
export interface ReissueRequest {
  refreshToken: string;
}

/** 토큰 재발급 응답 */
export interface ReissueResponse {
  accessToken: string;
  refreshToken: string;
}

// ─── 회원가입 ────────────────────────────────────────────────────────

/** 회원가입 요청 */
export interface RegisterRequest {
  email: string;
  password: string;
  /** 주전공 */
  major1: string;
  /** 복수/부전공 (없으면 null) */
  major2: string | null;
  /** 학년 (1~4) */
  grade: number;
  /** 재학 상태 (재학 / 휴학) */
  status: string;
}

/** 회원가입 응답 — JWT 미포함! 가입 후 자동 로그인은 프론트에서 login 별도 호출 */
export interface RegisterResponse {
  userId: number;
  email: string;
}

// ─── 이메일 인증 ─────────────────────────────────────────────────────

/** 인증 목적 — 생략하면 서버가 SIGNUP으로 처리한다 */
export type VerificationPurpose = 'SIGNUP' | 'PASSWORD_RESET';

/** 이메일 인증번호 발송 요청 */
export interface EmailSendRequest {
  email: string;
  purpose?: VerificationPurpose;
}

/** 이메일 인증번호 발송 응답 */
export interface EmailSendResponse {
  email: string;
}

/** 이메일 인증번호 검증 요청 */
export interface EmailVerifyRequest {
  email: string;
  code: string;
  purpose?: VerificationPurpose;
}

/** 이메일 인증번호 검증 응답 */
export interface EmailVerifyResponse {
  email: string;
  /** PASSWORD_RESET 인증일 때만 — 1회용 재설정 토큰(10분). 화면 상태에만 두고 저장·전달하지 않는다 */
  resetToken?: string;
}

// ─── 비밀번호 변경·재설정 ─────────────────────────────────────────────

/** 비밀번호 변경 요청 — PATCH /api/users/me/password (성공 204, 모든 기기 로그아웃) */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/** 비밀번호 재설정 요청 — POST /api/auth/password/reset (성공 204, 모든 기기 로그아웃) */
export interface PasswordResetRequest {
  resetToken: string;
  newPassword: string;
}

// ─── 인증 스토어용 사용자 정보 ────────────────────────────────────────

/**
 * useAuthStore에 저장되는 사용자 프로필 정보
 * LoginResponse에서 토큰·태그를 제외한 순수 사용자 정보
 */
export interface AuthUser {
  userId: number;
  email: string;
  major: string;
  secondMajor: string | null;
  grade: number;
  enrollmentStatus: string;
}
