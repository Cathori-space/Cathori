import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { useAndroidReviewPolicyStore as AndroidStore } from '@/src/features/reviews/store/useAndroidReviewPolicyStore';
import type { useIosReviewPolicyStore as IosStore } from '@/src/features/reviews/store/useIosReviewPolicyStore';

// 앱 재실행을 흉내 낸다: 저장소에 값이 남아 있는 상태에서 스토어 모듈을 새로 불러온다.
const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  jest.mocked(AsyncStorage.getItem).mockImplementation(async (key: string) => storage.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key: string, value: string) => {
    storage.set(key, value);
  });
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function loadAndroidStore(): typeof AndroidStore {
  let store!: typeof AndroidStore;
  jest.isolateModules(() => {
    store = jest.requireActual<typeof import('@/src/features/reviews/store/useAndroidReviewPolicyStore')>(
      '@/src/features/reviews/store/useAndroidReviewPolicyStore',
    ).useAndroidReviewPolicyStore;
  });
  return store;
}

function loadIosStore(): typeof IosStore {
  let store!: typeof IosStore;
  jest.isolateModules(() => {
    store = jest.requireActual<typeof import('@/src/features/reviews/store/useIosReviewPolicyStore')>(
      '@/src/features/reviews/store/useIosReviewPolicyStore',
    ).useIosReviewPolicyStore;
  });
  return store;
}

// 스토어 생성 시 자동으로 시작되는 하이드레이션(실제 앱 경로)을 검증한다 — persist.rehydrate()를 따로 부르지 않는다.
describe('리뷰 정책 저장값은 앱을 다시 켜도 유지된다 (#293)', () => {
  it('Android: 마지막 노출 시각과 나중에 횟수를 복원한다', async () => {
    storage.set(
      'cathori-android-review-policy',
      JSON.stringify({
        state: { lastShownAt: 1_700_000_000_000, dismissCount: 1, automaticRequestDisabled: false, disabledReason: null },
        version: 0,
      }),
    );

    const store = loadAndroidStore();
    await flush();

    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().lastShownAt).toBe(1_700_000_000_000);
    expect(store.getState().dismissCount).toBe(1);
  });

  it('Android: 리뷰 남기기로 꺼진 자동 요청이 다시 켜지지 않는다', async () => {
    storage.set(
      'cathori-android-review-policy',
      JSON.stringify({
        state: { lastShownAt: 1_700_000_000_000, dismissCount: 0, automaticRequestDisabled: true, disabledReason: 'review-pressed' },
        version: 0,
      }),
    );

    const store = loadAndroidStore();
    await flush();

    expect(store.getState().automaticRequestDisabled).toBe(true);
    expect(store.getState().disabledReason).toBe('review-pressed');
  });

  it('iOS: 요청 시도 시각을 복원한다', async () => {
    storage.set(
      'cathori-ios-review-policy',
      JSON.stringify({ state: { requestAttemptedAt: 1_700_000_000_000 }, version: 0 }),
    );

    const store = loadIosStore();
    await flush();

    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().requestAttemptedAt).toBe(1_700_000_000_000);
  });
});
