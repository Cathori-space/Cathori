/**
 * 비밀번호 재설정 TanStack Query mutation 훅 (비밀번호 ADR D2)
 *
 * POST /api/auth/password/reset { resetToken, newPassword } → 204
 *  - 성공: 서버가 모든 기기를 로그아웃시킨다. 완료 안내 후 로그인 화면으로.
 *  - USER_RESET_TOKEN_INVALID: 토큰이 만료·사용됨 → 처음부터 다시 하도록 로그인 화면으로.
 *  - INVALID_INPUT: 규칙 위반, 토큰은 그대로라 고쳐서 다시 보낼 수 있다.
 *
 * 이 화면은 로그인에서 push로만 들어온다. replace를 쓰면 스택이 [login, login]이 되므로
 * dismissTo로 스택에 있는 로그인 화면까지 돌아간다.
 */

import { useMutation } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { PASSWORD_RULE_ERROR } from '@/src/features/auth/passwordPolicy';
import { resetPassword } from '@/src/services/auth';
import type { PasswordResetRequest } from '@/src/types/auth';

interface ApiErrorResponse {
  code: string;
  message: string;
}

const RESET_TOKEN_INVALID_MESSAGE = '인증 시간이 만료됐어요. 처음부터 다시 진행해 주세요.';

function toErrorMessage(error: AxiosError<ApiErrorResponse>): string {
  const data = error.response?.data;
  if (data?.code === 'USER_RESET_TOKEN_INVALID') return RESET_TOKEN_INVALID_MESSAGE;
  if (data?.code === 'INVALID_INPUT') return data.message || PASSWORD_RULE_ERROR;
  return '비밀번호를 재설정하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

export function usePasswordReset() {
  const mutation = useMutation<void, AxiosError<ApiErrorResponse>, PasswordResetRequest>({
    mutationFn: resetPassword,
    onSuccess: () => {
      Alert.alert('비밀번호를 재설정했어요', '새 비밀번호로 로그인해 주세요.');
      router.dismissTo('/login');
    },
    onError: (error) => {
      if (error.response?.data?.code === 'USER_RESET_TOKEN_INVALID') {
        Alert.alert('다시 진행해 주세요', RESET_TOKEN_INVALID_MESSAGE);
        router.dismissTo('/login');
      }
    },
  });

  return {
    resetPassword: mutation.mutate,
    isLoading: mutation.isPending,
    errorMessage: mutation.error ? toErrorMessage(mutation.error) : null,
    resetError: mutation.reset,
  };
}
