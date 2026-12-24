import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { InternalAxiosRequestConfig } from 'axios';
import type { RefreshControlProps } from 'react-native';
import type { ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(tabs)/index';
import BookmarkScreen from '@/app/bookmark/index';
import * as tagsHooks from '@/src/features/settings/hooks/useTags';
import { queryClient } from '@/src/lib/queryClient';
import { useAuthStore } from '@/src/store/useAuthStore';
import { cleanup, deferred, flush, member, pressText, publicNotice, rejectStatus, render, response, textOf, transport } from './helpers';

const page = {
  content: [{ ...publicNotice, isBookmarked: true }],
  page: 0,
  size: 20,
  hasNext: false,
};
const noticesPath = '/api/notices';
const bookmarksPath = '/api/notices/bookmarks';
const tagsPath = '/api/tags';

function defaultResponse(config: InternalAxiosRequestConfig) {
  if (config.url === noticesPath || config.url === bookmarksPath) return response(config, page);
  if (config.url === tagsPath) return response(config, member.tags);
  if (config.url === '/api/notifications/unread-exists') return response(config, { hasUnread: false });
  throw new Error('예상하지 않은 요청: ' + config.url);
}

const releases: (() => void)[] = [];
let restoreTagsHook: (() => void) | undefined;

// 실제 Query는 유지하고 전송 응답만 지연시켜 재조회 중인 상태를 명확하게 검증한다.
function delayedResponse(data: unknown) {
  const started = deferred<void>();
  const result = deferred<boolean>();
  const complete = (success = true) => result.resolve(success);
  releases.push(() => complete());

  return {
    started: started.promise,
    complete,
    async respond(config: InternalAxiosRequestConfig) {
      started.resolve();
      return await result.promise ? response(config, data) : rejectStatus(config, 500);
    },
  };
}

type DelayedResponse = ReturnType<typeof delayedResponse>;

function delayRequests(routes: Record<string, DelayedResponse>) {
  transport.mockImplementation(async (config) => {
    const pending = routes[config.url ?? ''];
    return pending ? pending.respond(config) : defaultResponse(config);
  });
}

// 공용 FlatList mock은 RefreshControl을 prop으로 전달하므로 실제 화면에서 넘긴 값을 확인한다.
function refreshControl(tree: ReactTestRenderer): RefreshControlProps {
  const lists = tree.root.findAll((node) => String(node.type) === 'FlatList');
  expect(lists).toHaveLength(1);
  const control = lists[0].props.refreshControl as React.ReactElement<RefreshControlProps>;
  expect(control).toBeDefined();
  return control.props;
}

async function beginRefresh(tree: ReactTestRenderer, ...requests: DelayedResponse[]) {
  const onRefresh = refreshControl(tree).onRefresh;
  if (!onRefresh) throw new Error('수동 새로고침 핸들러가 없습니다.');

  let pending!: Promise<void>;
  await act(async () => {
    pending = Promise.resolve(onRefresh());
    // 예기치 않은 rejection도 이후 검증에서 확인할 수 있도록 처리한다.
    void pending.catch(() => {});
    await Promise.all(requests.map((request) => request.started));
  });
  await flush();
  return { pending };
}

beforeEach(async () => {
  await cleanup();
  await act(async () => { await useAuthStore.getState().setAuth(member); });
  transport.mockImplementation(async (config) => defaultResponse(config));
});

afterEach(async () => {
  // 단언 실패 시에도 지연 응답을 해제하여 다음 테스트에 영향을 주지 않는다.
  try {
    await act(async () => { releases.splice(0).forEach((release) => release()); });
    await cleanup();
  } finally {
    restoreTagsHook?.();
    restoreTagsHook = undefined;
  }
});

describe('#281 수동 새로고침 상태 관리', () => {
  it('홈과 북마크의 백그라운드 재조회 중에는 인디케이터를 활성화하지 않는다', async () => {
    const home = await render(<HomeScreen />);
    const bookmark = await render(<BookmarkScreen />);
    expect(refreshControl(home).refreshing).toBe(false);
    expect(refreshControl(bookmark).refreshing).toBe(false);

    const notices = delayedResponse(page);
    const bookmarks = delayedResponse(page);
    delayRequests({ [noticesPath]: notices, [bookmarksPath]: bookmarks });

    let pending!: Promise<unknown>;
    await act(async () => {
      // 북마크 mutation의 onSettled와 같은 Query 무효화 경로를 사용한다.
      pending = Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notices'] }),
        queryClient.invalidateQueries({ queryKey: ['bookmarkedNotices'] }),
      ]);
      await Promise.all([notices.started, bookmarks.started]);
    });
    await flush();

    expect(queryClient.isFetching({ queryKey: ['notices'] })).toBe(1);
    expect(queryClient.isFetching({ queryKey: ['bookmarkedNotices'] })).toBe(1);
    expect(refreshControl(home).refreshing).toBe(false);
    expect(refreshControl(bookmark).refreshing).toBe(false);

    await act(async () => {
      notices.complete();
      bookmarks.complete();
      await pending;
    });
    await flush();
    expect(refreshControl(home).refreshing).toBe(false);
    expect(refreshControl(bookmark).refreshing).toBe(false);
  });

  it('홈에서 공지와 태그의 수동 새로고침이 모두 종료될 때까지 인디케이터를 유지한다', async () => {
    const home = await render(<HomeScreen />);
    const notices = delayedResponse(page);
    const tags = delayedResponse(member.tags);
    delayRequests({ [noticesPath]: notices, [tagsPath]: tags });

    const { pending } = await beginRefresh(home, notices, tags);
    expect(refreshControl(home).refreshing).toBe(true);

    await act(async () => { notices.complete(); });
    await flush();
    expect(queryClient.isFetching({ queryKey: ['notices'] })).toBe(0);
    expect(refreshControl(home).refreshing).toBe(true);

    await act(async () => { tags.complete(); await pending; });
    await flush();
    expect(refreshControl(home).refreshing).toBe(false);
  });

  it('홈에서 한 새로고침 작업이 실패해도 다른 작업이 종료될 때까지 인디케이터를 유지한다', async () => {
    // 일반 API 오류는 훅 내부에서 처리되므로 여기서는 Promise rejection도 발생할 수 있는
    // 훅 경계에서 실패를 발생시켜 Promise.allSettled의 동작을 직접 확인한다.
    const refreshTags = jest.fn(async () => { throw new Error('태그 새로고침 실패'); });
    const spy = jest.spyOn(tagsHooks, 'useRefreshTags').mockReturnValue({ refreshTags, isRefreshing: false });
    restoreTagsHook = () => spy.mockRestore();
    const home = await render(<HomeScreen />);
    const notices = delayedResponse(page);
    delayRequests({ [noticesPath]: notices });

    const { pending } = await beginRefresh(home, notices);
    expect(refreshTags).toHaveBeenCalledTimes(1);
    expect(queryClient.isFetching({ queryKey: ['notices'] })).toBe(1);
    expect(refreshControl(home).refreshing).toBe(true);

    await act(async () => { notices.complete(); await expect(pending).resolves.toBeUndefined(); });
    await flush();
    expect(refreshControl(home).refreshing).toBe(false);
  });

  it('북마크 수동 새로고침은 조회 중 인디케이터를 표시하고 종료 후 끈다', async () => {
    const bookmark = await render(<BookmarkScreen />);
    const bookmarks = delayedResponse(page);
    delayRequests({ [bookmarksPath]: bookmarks });

    const { pending } = await beginRefresh(bookmark, bookmarks);
    expect(queryClient.isFetching({ queryKey: ['bookmarkedNotices'] })).toBe(1);
    expect(refreshControl(bookmark).refreshing).toBe(true);

    await act(async () => { bookmarks.complete(); await pending; });
    await flush();
    expect(refreshControl(bookmark).refreshing).toBe(false);
  });

  it('북마크 수동 새로고침 실패 후 다시 조회하면 인디케이터 상태가 초기화되어 있다', async () => {
    const bookmark = await render(<BookmarkScreen />);
    const bookmarks = delayedResponse(page);
    delayRequests({ [bookmarksPath]: bookmarks });

    const { pending } = await beginRefresh(bookmark, bookmarks);
    expect(refreshControl(bookmark).refreshing).toBe(true);

    await act(async () => { bookmarks.complete(false); await pending; });
    await flush();
    expect(queryClient.getQueryState(['bookmarkedNotices'])?.status).toBe('error');
    expect(textOf(bookmark)).toContain('북마크 목록을 불러오지 못했습니다');

    // 실패 시 FlatList 대신 오류 화면이 나오므로 다시 시도 후 상태가 초기화됐는지 확인한다.
    transport.mockImplementation(async (config) => defaultResponse(config));
    await pressText(bookmark, '다시 시도');
    expect(refreshControl(bookmark).refreshing).toBe(false);
  });
});
