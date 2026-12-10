import { act } from 'react';
import { afterEach, beforeEach, expect, it } from '@jest/globals';
import { CanceledError, type InternalAxiosRequestConfig } from 'axios';

import { useDeleteTag, useRefreshTags } from '@/src/features/settings/hooks/useTags';
import { useAuthStore } from '@/src/store/useAuthStore';
import { cleanup, deferred, member, renderHook, response, transport } from './helpers';

beforeEach(cleanup);
afterEach(cleanup);

it('태그 새로고침 도중 다른 회원이 로그인하면 이전 응답으로 태그를 덮지 않는다', async () => {
  await useAuthStore.getState().setAuth(member);
  const started = deferred<InternalAxiosRequestConfig>();
  const gate = deferred<ReturnType<typeof response>>();
  transport.mockImplementation((config) => { started.resolve(config); return gate.promise; });
  const h = await renderHook(useRefreshTags);

  await act(async () => {
    const pending = h.current.refreshTags();
    const config = await started.promise;
    try {
      await useAuthStore.getState().clearAuth();
      await useAuthStore.getState().setAuth({ ...member, userId: 2, tags: [{ tagId: 2, tagName: '회원 B 태그' }] });
      gate.resolve(response(config, [{ tagId: 1, tagName: '회원 A 태그' }]));
      await pending;
    } finally {
      gate.resolve(response(config, [{ tagId: 1, tagName: '회원 A 태그' }]));
      await pending;
    }
  });

  expect(useAuthStore.getState().tags).toEqual([{ tagId: 2, tagName: '회원 B 태그' }]);
});

it('태그 삭제 중 로그아웃한 뒤 다른 회원이 로그인하면 이전 태그를 롤백하지 않는다', async () => {
  await useAuthStore.getState().setAuth(member);
  const started = deferred<InternalAxiosRequestConfig>();
  const gate = deferred<ReturnType<typeof response>>();
  transport.mockImplementation((config) => {
    // 실제 전송처럼 abort 신호를 받으면 응답 대기 중에도 즉시 종료한다.
    const canceled = deferred<ReturnType<typeof response>>();
    const cancel = () => {
      const error = new CanceledError('요청 취소');
      error.config = config;
      canceled.reject(error);
    };
    if (config.signal?.aborted) cancel();
    else config.signal?.addEventListener?.('abort', cancel);
    started.resolve(config);
    return Promise.race([gate.promise, canceled.promise]).finally(() => {
      config.signal?.removeEventListener?.('abort', cancel);
    });
  });
  const h = await renderHook(useDeleteTag);
  let pending!: Promise<unknown>;
  await act(async () => {
    pending = h.current.mutateAsync(1).catch((error: unknown) => error);
    await started.promise;
  });
  const config = await started.promise;
  try {
    await act(async () => {
      await useAuthStore.getState().clearAuth();
      h.tree.unmount();
    });
    await act(async () => {
      await useAuthStore.getState().setAuth({ ...member, userId: 2, tags: [{ tagId: 2, tagName: '회원 B 태그' }] });
    });
    gate.resolve(response(config, {}));
    await act(async () => { await pending; });
    expect(useAuthStore.getState().tags).toEqual([{ tagId: 2, tagName: '회원 B 태그' }]);
  } finally {
    gate.resolve(response(config, {}));
    await act(async () => { await pending; });
  }
});
