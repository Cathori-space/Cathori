import { act } from 'react';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import type { AxiosInstance } from 'axios';

import { useRefreshTags } from '@/src/features/settings/hooks/useTags';
import { useAuthStore } from '@/src/store/useAuthStore';
import { cleanup, deferred, member, renderHook, response, transport } from './helpers';

jest.mock('@/src/services/session', () => {
  const actual = jest.requireActual<typeof import('@/src/services/session')>('@/src/services/session');
  let waitForTags: (() => Promise<void>) | undefined;
  return {
    ...actual,
    pauseTagsResponse: (wait: () => Promise<void>) => { waitForTags = wait; },
    installRequestCancellation: (client: AxiosInstance) => {
      // 전송 후 취소 검사까지 끝난 응답을 지연해, 응답 처리 사이의 회원 전환을 재현한다.
      client.interceptors.response.use(async (result) => {
        if (result.config.url === '/api/tags') await waitForTags?.();
        return result;
      });
      actual.installRequestCancellation(client);
    },
  };
});

beforeEach(cleanup);
afterEach(cleanup);

it('전송 완료 후 회원이 바뀌어도 이전 태그 조회가 새 회원 태그를 덮지 않는다', async () => {
  await useAuthStore.getState().setAuth(member);
  const started = deferred<void>();
  const gate = deferred<void>();
  const sessionMock = jest.requireMock('@/src/services/session') as {
    pauseTagsResponse: (wait: () => Promise<void>) => void;
  };
  sessionMock.pauseTagsResponse(() => { started.resolve(); return gate.promise; });
  transport.mockImplementation(async (config) => response(config, [{ tagId: 1, tagName: '회원 A 태그' }]));
  const h = await renderHook(useRefreshTags);

  await act(async () => {
    const pending = h.current.refreshTags();
    try {
      await started.promise;
      await useAuthStore.getState().clearAuth();
      await useAuthStore.getState().setAuth({ ...member, userId: 2, tags: [{ tagId: 2, tagName: '회원 B 태그' }] });
      gate.resolve();
      await pending;
    } finally {
      gate.resolve();
      await pending;
    }
  });

  expect(useAuthStore.getState().tags).toEqual([{ tagId: 2, tagName: '회원 B 태그' }]);
});
