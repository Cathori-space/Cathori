/**
 * 이메일 인증 TanStack Query mutation 훅
 *
 * 두 단계:
 *  1. sendVerification — 인증번호 발송 + 10분 타이머 시작
 *  2. verify — 인증번호 검증, 성공 시 isVerified = true
 *
 * 타이머:
 *  - 인증번호 발송 성공 시 600초 카운트다운 시작 (서버 auth.email.code-ttl과 같다)
 *  - 0초 도달 시 자동 만료 표시
 *  - 재발송 시 타이머 리셋
 *  - 서버가 만료·5회 초과로 답하면 번호가 지워진 것이므로 타이머를 끝내 재발송을 유도한다
 *  - 재발송이 EMAIL_SEND_FAILED로 끝나도 타이머를 끝낸다 — 서버는 새 번호를 저장한 뒤 발송하므로 이전 번호는 이미 무효다
 */

import { useMutation } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  sendVerificationEmail,
  verifyEmail,
} from '@/src/services/auth';
import type {
  EmailSendRequest,
  EmailSendResponse,
  EmailVerifyRequest,
  EmailVerifyResponse,
} from '@/src/types/auth';

/** 인증번호 유효 시간 (초) */
const VERIFICATION_TTL_SECONDS = 600;

/** 백엔드 에러 응답 공통 형태 */
interface ApiErrorResponse {
  code: string;
  message: string;
}

/** 이메일 인증 에러 코드 */
type EmailVerificationErrorCode =
  | 'INVALID_INPUT'
  | 'INTERNAL_ERROR'
  | 'USER_EMAIL_DOMAIN_NOT_ALLOWED'
  | 'USER_EMAIL_DUPLICATE'
  | 'EMAIL_SEND_TOO_FREQUENT'
  | 'EMAIL_SEND_LIMIT_EXCEEDED'
  | 'EMAIL_SEND_FAILED'
  | 'USER_VERIFY_CODE_EXPIRED'
  | 'USER_INVALID_VERIFY_CODE'
  | 'USER_VERIFY_ATTEMPTS_EXCEEDED'
  | 'USER_NOT_FOUND'
  | 'UNKNOWN';

/** 에러 메시지 매핑 */
const ERROR_MESSAGES: Record<EmailVerificationErrorCode, string> = {
  INVALID_INPUT: '올바른 이메일 형식이 아닙니다.',
  INTERNAL_ERROR: '메일 발송에 실패했습니다. 잠시 후 다시 시도해주세요.',
  USER_EMAIL_DOMAIN_NOT_ALLOWED: '가톨릭대학교 이메일(@catholic.ac.kr)만 사용할 수 있어요.',
  USER_EMAIL_DUPLICATE: '이미 가입된 이메일이에요. 로그인하거나 비밀번호를 찾아 주세요.',
  EMAIL_SEND_TOO_FREQUENT: '인증번호를 너무 자주 요청했어요. 1분 후 다시 시도해 주세요.',
  EMAIL_SEND_LIMIT_EXCEEDED: '인증번호 요청 횟수를 초과했어요. 1시간 후 다시 시도해 주세요.',
  EMAIL_SEND_FAILED: '메일 발송에 실패했어요. 잠시 후 다시 시도해 주세요.',
  USER_VERIFY_CODE_EXPIRED: '인증번호가 만료되었습니다. 재발송해주세요.',
  USER_INVALID_VERIFY_CODE: '인증번호가 올바르지 않습니다.',
  USER_VERIFY_ATTEMPTS_EXCEEDED: '인증번호를 5회 잘못 입력했어요. 인증번호를 다시 받아 주세요.',
  // 비밀번호 찾기 발송 — 가입되지 않은 이메일이면 메일을 보내지 않는다 (비밀번호 ADR D5)
  USER_NOT_FOUND: '가입되지 않은 이메일이에요.',
  UNKNOWN: '인증 중 오류가 발생했습니다.',
};

function extractErrorCode(
  error: AxiosError<ApiErrorResponse>,
): EmailVerificationErrorCode {
  const code = error.response?.data?.code;
  if (code && code in ERROR_MESSAGES) {
    return code as EmailVerificationErrorCode;
  }
  return 'UNKNOWN';
}

export function useEmailVerification() {
  // ── 인증 상태 ──
  const [isVerified, setIsVerified] = useState(false);
  const [isSent, setIsSent] = useState(false);

  // ── 10분 타이머 ──
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /** 타이머 시작 */
  const startTimer = useCallback(() => {
    // 기존 타이머 정리
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    setRemainingSeconds(VERIFICATION_TTL_SECONDS);

    timerRef.current = setInterval(() => {
      setRemainingSeconds((prev) => { // 매 1초마다 previous state 갱신
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  /** 타이머를 0으로 끝낸다 (서버에서 번호가 지워진 경우) */
  const expireTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRemainingSeconds(0);
  }, []);

  /** 타이머 정리 (언마운트 시) */
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  /** 남은 시간 포맷 (MM:SS) */
  const formattedTime = `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`;

  /** 타이머 만료 여부 */
  const isExpired = isSent && remainingSeconds === 0;

  // ── 인증번호 발송 mutation ──
  const sendMutation = useMutation<
    EmailSendResponse,
    AxiosError<ApiErrorResponse>,
    EmailSendRequest
  >({
    mutationFn: sendVerificationEmail,
    onSuccess: () => {
      setIsSent(true);
      setIsVerified(false);
      startTimer();
    },
    onError: (error) => {
      // 번호가 바뀐 게 확실한 건 EMAIL_SEND_FAILED뿐이다. 429는 저장 전에 거절되고,
      // 네트워크·기타 5xx는 서버 상태를 알 수 없어 이전 번호를 그대로 둔다
      if (extractErrorCode(error) === 'EMAIL_SEND_FAILED') {
        expireTimer();
      }
    },
  });

  // ── 인증번호 검증 mutation ──
  const verifyMutation = useMutation<
    EmailVerifyResponse,
    AxiosError<ApiErrorResponse>,
    EmailVerifyRequest
  >({
    mutationFn: verifyEmail,
    onSuccess: () => {
      setIsVerified(true);
      // 인증 성공 시 타이머 정지
      if (timerRef.current) clearInterval(timerRef.current);
    },
    onError: (error) => {
      const code = extractErrorCode(error);
      if (code === 'USER_VERIFY_ATTEMPTS_EXCEEDED' || code === 'USER_VERIFY_CODE_EXPIRED') {
        expireTimer();
      }
    },
  });

  // ── 에러 메시지 파생 ──
  const sendErrorCode: EmailVerificationErrorCode | null = sendMutation.error
    ? extractErrorCode(sendMutation.error)
    : null;

  const verifyErrorCode: EmailVerificationErrorCode | null = verifyMutation.error
    ? extractErrorCode(verifyMutation.error)
    : null;

  const sendErrorMessage = sendErrorCode ? ERROR_MESSAGES[sendErrorCode] : null;
  const verifyErrorMessage = verifyErrorCode ? ERROR_MESSAGES[verifyErrorCode] : null;

  return {
    // ── 발송 ──
    /** 인증번호 발송 */
    sendVerification: sendMutation.mutate,
    /** 발송 로딩 */
    isSending: sendMutation.isPending,
    /** 발송 에러 메시지 */
    sendErrorMessage,
    /** 발송 완료 여부 */
    isSent,

    // ── 검증 ──
    /** 인증번호 검증 */
    verify: verifyMutation.mutate,
    /** 검증 로딩 */
    isVerifying: verifyMutation.isPending,
    /** 검증 에러 메시지 */
    verifyErrorMessage,
    /** 인증 성공 여부 */
    isVerified,

    // ── 타이머 ──
    /** 남은 초 */
    remainingSeconds,
    /** 포맷된 시간 (MM:SS) */
    formattedTime,
    /** 타이머 만료 여부 */
    isExpired,

    // ── 유틸 ──
    /** 에러 상태 초기화 */
    resetErrors: () => {
      sendMutation.reset();
      verifyMutation.reset();
    },
  };
}
