/**
 * 비밀번호 변경 TanStack Query mutation 훅
 *
 * 흐름 (비밀번호 ADR D1 — 현재 기기 포함 모든 기기 로그아웃):
 *  1. PATCH /api/users/me/password → 204 (서버가 refresh token을 전부 지운다)
 *  2. 푸시 토큰 반납 → 로컬 인증 삭제 — 로그아웃과 같은 정리. 반납은 access token이 남아 있을 때 먼저 한다.
 *  3. 완료 안내 후 로그인 화면으로 — 인증이 지워지면 라우트 가드가 화면을 내리므로,
 *     화면의 mutate 콜백이 아니라 여기(useMutation onSuccess)에서 처리한다.
 *
 * 에러 (모두 400 — 401이 아니라서 앱이 로그아웃되지 않는다):
 *  - USER_CURRENT_PASSWORD_MISMATCH → 현재 비밀번호 틀림
 *  - USER_PASSWORD_SAME_AS_CURRENT → 현재와 같은 비밀번호
 *  - INVALID_INPUT → 규칙 위반, 서버 문구를 그대로 보여 준다
 */

import { useMutation } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { PASSWORD_RULE_ERROR } from '@/src/features/auth/passwordPolicy';
import { changePassword } from '@/src/services/auth';
import { unregisterDeviceToken } from '@/src/services/pushToken';
import { useAuthStore } from '@/src/store/useAuthStore';
import type { ChangePasswordRequest } from '@/src/types/auth';

interface ApiErrorResponse {
  code: string;
  message: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  USER_CURRENT_PASSWORD_MISMATCH: '현재 비밀번호가 일치하지 않아요.',
  USER_PASSWORD_SAME_AS_CURRENT: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.',
};

function toErrorMessage(error: AxiosError<ApiErrorResponse>): string {
  const data = error.response?.data;
  if (data?.code && ERROR_MESSAGES[data.code]) return ERROR_MESSAGES[data.code];
  if (data?.code === 'INVALID_INPUT') return data.message || PASSWORD_RULE_ERROR;
  return '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
}

export function usePasswordChange() {
  const clearAuth = useAuthStore((state) => state.clearAuth);

  const mutation = useMutation<void, AxiosError<ApiErrorResponse>, ChangePasswordRequest>({
    mutationFn: async (req) => {
      await changePassword(req);
      // 여기부터는 이미 비밀번호가 바뀐 상태 — 정리가 실패해도 로그아웃은 진행한다.
      try {
        await unregisterDeviceToken();
      } catch (e) {
        console.warn('[push] 토큰 반납 실패:', e);
      }
      try {
        await clearAuth();
      } catch (e) {
        console.warn('[auth] 로컬 토큰 삭제 실패:', e);
      }
    },
    onSuccess: () => {
      Alert.alert('비밀번호를 바꿨어요', '새 비밀번호로 다시 로그인해 주세요.');
      router.replace('/login');
    },
  });

  return {
    changePassword: mutation.mutate,
    isLoading: mutation.isPending,
    errorMessage: mutation.error ? toErrorMessage(mutation.error) : null,
    resetError: mutation.reset,
  };
}
