import { create } from 'axios';

import { API_BASE_URL, API_TIMEOUT } from '@/src/constants/api';
import type { ReissueResponse } from '@/src/types/auth';

// 재발급 실패의 401이 다시 재발급으로 이어지지 않도록 전용 클라이언트를 사용한다.
const refreshClient = create({ baseURL: API_BASE_URL, timeout: API_TIMEOUT });
let reissue: { sessionId: number; accessTokenPromise: Promise<string> } | null = null;

export function refreshSession(
  sessionId: number,
  refreshToken: string,
  save: (tokens: ReissueResponse) => Promise<void>,
): Promise<string> {
  // 같은 세션의 동시 401은 토큰 저장까지 끝나는 하나의 작업을 기다린다.
  if (reissue?.sessionId === sessionId) return reissue.accessTokenPromise;

  const response = refreshClient
    .post<ReissueResponse>('/api/auth/reissue', { refreshToken })
    .then(({ data }) => data)
    .catch(() => {
      throw new Error('인증을 갱신하지 못했습니다.');
    });
  const accessTokenPromise = response
    .then(async (tokens) => {
      await save(tokens);
      return tokens.accessToken;
    })
    .finally(() => {
      // 이전 작업의 종료가 새 재발급 기록을 지우지 않게 한다.
      if (reissue?.accessTokenPromise === accessTokenPromise) reissue = null;
    });
  reissue = { sessionId, accessTokenPromise };
  return accessTokenPromise;
}
