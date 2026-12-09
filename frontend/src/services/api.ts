import {
  create,
  isAxiosError,
  CanceledError,
  type InternalAxiosRequestConfig,
} from 'axios';
import { router } from 'expo-router';

import { API_BASE_URL, API_TIMEOUT } from '@/src/constants/api';
import { refreshSession } from '@/src/services/authRefresh';
import {
  assertCurrentSession,
  getSessionId,
  installRequestCancellation,
  isCurrentSession,
} from '@/src/services/session';
import { useAuthStore } from '@/src/store/useAuthStore';

const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/email/send',
  '/api/auth/email/verify',
  '/api/auth/password/reset',
]);

type MemberRequestConfig = InternalAxiosRequestConfig & {
  sessionId?: number;
  _retry?: boolean;
};

const apiClient = create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config: MemberRequestConfig) => {
  const { status, accessToken } = useAuthStore.getState();
  if (PUBLIC_AUTH_ENDPOINTS.has(config.url ?? '')) {
    config.headers.delete('Authorization');
  } else {
    // 401과 재시도는 최초 회원 요청의 세션에 속한다. 현재 세션으로 덮지 않는다.
    if (config.sessionId === undefined) {
      config.sessionId = getSessionId();
    } else {
      // 재발급 완료 후 전송을 기다리는 동안 회원이 바뀐 경우도 차단한다.
      assertCurrentSession(config.sessionId);
    }
    if (status !== 'authenticated' || !accessToken) {
      const blocked = new CanceledError('회원 전용 요청을 차단했습니다.');
      blocked.config = config;
      throw blocked;
    }
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});
// 요청 인터셉터는 역순, 응답 인터셉터는 등록순으로 실행된다.
installRequestCancellation(apiClient, PUBLIC_AUTH_ENDPOINTS);

async function expireSession(id: number) {
  if (!isCurrentSession(id)) return;
  try {
    await useAuthStore.getState().clearAuth();
  } finally {
    if (useAuthStore.getState().status === 'unauthenticated') router.replace('/login');
  }
}

apiClient.interceptors.response.use(
  (response) => {
    // 태그 새로고침처럼 응답을 직접 상태에 반영하는 회원 호출부를 보호한다.
    const config = response.config as MemberRequestConfig;
    if (config.sessionId !== undefined) assertCurrentSession(config.sessionId);
    return response;
  },
  async (error) => {
    if (!isAxiosError(error) || error.response?.status !== 401) throw error;
    const original = error.config as MemberRequestConfig | undefined;
    if (!original || PUBLIC_AUTH_ENDPOINTS.has(original.url ?? '')) throw error;

    // 세션을 식별할 수 없는 요청을 현재 회원의 토큰으로 재발급하지 않는다.
    const id = original.sessionId;
    if (id === undefined) throw error;
    assertCurrentSession(id);
    const { status, accessToken, refreshToken } = useAuthStore.getState();
    if (status !== 'authenticated' || !accessToken) throw error;

    if (original._retry || !refreshToken) {
      await expireSession(id);
      throw error;
    }
    original._retry = true;
    try {
      const token = await refreshSession(
        id,
        refreshToken,
        (tokens) => useAuthStore.getState().setTokens(tokens, id),
      );
      original.headers.Authorization = `Bearer ${token}`;
      return apiClient(original);
    } catch (refreshError) {
      await expireSession(id);
      throw refreshError;
    }
  },
);

export default apiClient;
