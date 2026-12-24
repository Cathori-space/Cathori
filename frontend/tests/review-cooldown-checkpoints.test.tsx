import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, type AppStateStatus } from 'react-native';

import { ANDROID_REVIEW_COOLDOWN_MS } from '@/src/features/reviews/constants';
import { useAndroidReviewPrompt } from '@/src/features/reviews/hooks/useAndroidReviewPrompt';
import { useAndroidReviewPolicyStore } from '@/src/features/reviews/store/useAndroidReviewPolicyStore';
import { REVIEW_MINIMUM_ACTIVE_TIME_MS, useReviewSessionStore } from '@/src/features/reviews/store/useReviewSessionStore';

let mockIsFocused = true;
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useIsFocused: () => mockIsFocused,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
Object.assign(jest.requireMock<Record<string, unknown>>('react-native'), {
  BackHandler: { addEventListener: jest.fn(() => ({ remove: jest.fn() })), exitApp: jest.fn() },
});

const NOW = 1_800_000_000_000;
const listeners = new Set<(state: AppStateStatus) => void>();
let tree: ReactTestRenderer | undefined;
let prompt: ReturnType<typeof useAndroidReviewPrompt>;
function Harness() { prompt = useAndroidReviewPrompt(); return null; }
async function mount() {
  await act(async () => { tree = create(<Harness />); });
}
async function focus(value: boolean) {
  mockIsFocused = value;
  await act(async () => { tree!.update(<Harness />); });
}
async function changeAppState(value: AppStateStatus) {
  Object.assign(AppState, { currentState: value });
  await act(async () => { listeners.forEach((listener) => listener(value)); });
}
const elapsedCases = [
  { label: '24시간 직전', elapsed: ANDROID_REVIEW_COOLDOWN_MS - 1, expected: false },
  { label: '정확히 24시간', elapsed: ANDROID_REVIEW_COOLDOWN_MS, expected: true },
  { label: '24시간 이후', elapsed: ANDROID_REVIEW_COOLDOWN_MS + 1, expected: true },
];

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
  jest.setSystemTime(NOW);
  mockIsFocused = true;
  listeners.clear();
  Object.assign(AppState, { currentState: 'active' });
  jest.mocked(AppState.addEventListener).mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => { listeners.delete(listener); } };
  });
  await useAndroidReviewPolicyStore.persist.rehydrate();
  useAndroidReviewPolicyStore.setState({
    lastShownAt: null, dismissCount: 0, automaticRequestDisabled: false,
    disabledReason: null, hasShownThisSession: false, hasHydrated: true,
  });
  useReviewSessionStore.setState({ activeElapsedMs: REVIEW_MINIMUM_ACTIVE_TIME_MS, hasReachedMinimumUsage: true });
});
afterEach(async () => {
  await act(async () => { tree?.unmount(); });
  tree = undefined;
  jest.useRealTimers();
});

describe('리뷰 쿨다운 확인 시점 (#300)', () => {
  it.each(elapsedCases)('앱 재실행 후 복원·사용 조건 충족: $label', async ({ elapsed, expected }) => {
    useAndroidReviewPolicyStore.setState({ lastShownAt: NOW - elapsed, hasHydrated: false });
    useReviewSessionStore.setState({ activeElapsedMs: 0, hasReachedMinimumUsage: false });
    await mount();
    expect(prompt.visible).toBe(false);
    await act(async () => { useAndroidReviewPolicyStore.getState().setHasHydrated(true); });
    expect(prompt.visible).toBe(false);
    await act(async () => { useReviewSessionStore.getState().addActiveElapsedTime(REVIEW_MINIMUM_ACTIVE_TIME_MS); });
    expect(prompt.visible).toBe(expected);
  });

  it.each(elapsedCases)('피드 복귀: $label', async ({ elapsed, expected }) => {
    mockIsFocused = false;
    useAndroidReviewPolicyStore.setState({ lastShownAt: NOW - elapsed });
    await mount();
    expect(prompt.visible).toBe(false);
    await focus(true);
    expect(prompt.visible).toBe(expected);
  });

  it.each(elapsedCases)('foreground 복귀: $label', async ({ elapsed, expected }) => {
    Object.assign(AppState, { currentState: 'background' });
    useAndroidReviewPolicyStore.setState({ lastShownAt: NOW - elapsed });
    await mount();
    expect(prompt.visible).toBe(false);
    await changeAppState('active');
    expect(prompt.visible).toBe(expected);
  });

  it('피드에 머문 채 쿨다운이 지나도 표시하지 않고 다음 피드 복귀에서 표시한다', async () => {
    useAndroidReviewPolicyStore.setState({ lastShownAt: NOW - ANDROID_REVIEW_COOLDOWN_MS + 1_000 });
    await mount();
    await act(async () => { jest.advanceTimersByTime(1_000); });
    expect(prompt.visible).toBe(false);
    expect(useAndroidReviewPolicyStore.getState().lastShownAt).toBe(NOW - ANDROID_REVIEW_COOLDOWN_MS + 1_000);
    await focus(false);
    await focus(true);
    expect(prompt.visible).toBe(true);
    expect(useAndroidReviewPolicyStore.getState().lastShownAt).toBe(NOW + 1_000);
  });

  it('쿨다운이 background에서 지나면 foreground 복귀 시 현재 시각으로 재확인한다', async () => {
    useAndroidReviewPolicyStore.setState({ lastShownAt: NOW - ANDROID_REVIEW_COOLDOWN_MS + 1_000 });
    await mount();
    await changeAppState('background');
    await act(async () => { jest.advanceTimersByTime(1_000); });
    expect(prompt.visible).toBe(false);
    await changeAppState('active');
    expect(prompt.visible).toBe(true);
  });

  it('다른 화면에서 foreground로 돌아오면 표시하지 않고 피드 복귀까지 기다린다', async () => {
    mockIsFocused = false;
    Object.assign(AppState, { currentState: 'background' });
    await mount();
    await changeAppState('active');
    expect(prompt.visible).toBe(false);
    await focus(true);
    expect(prompt.visible).toBe(true);
  });

  it('background에서 사용 조건을 충족해도 표시하지 않고 active 전환까지 기다린다', async () => {
    Object.assign(AppState, { currentState: 'background' });
    useReviewSessionStore.setState({ activeElapsedMs: 0, hasReachedMinimumUsage: false });
    await mount();
    await act(async () => { useReviewSessionStore.getState().addActiveElapsedTime(REVIEW_MINIMUM_ACTIVE_TIME_MS); });
    expect(prompt.visible).toBe(false);
    await changeAppState('active');
    expect(prompt.visible).toBe(true);
  });

  it.each(['disabled', 'shown'] as const)('%s 정책이면 피드·foreground 복귀에서도 다시 표시하지 않는다', async (restriction) => {
    useAndroidReviewPolicyStore.setState({ automaticRequestDisabled: restriction === 'disabled', hasShownThisSession: restriction === 'shown' });
    await mount();
    await focus(false);
    await focus(true);
    await changeAppState('background');
    await changeAppState('active');
    expect(prompt.visible).toBe(false);
  });

  it('팝업을 닫은 뒤에는 시간이 지나고 foreground로 돌아와도 세션당 한 번 제한을 유지한다', async () => {
    await mount();
    expect(prompt.visible).toBe(true);
    await act(async () => { prompt.handleDismiss(); });
    await act(async () => { jest.advanceTimersByTime(ANDROID_REVIEW_COOLDOWN_MS); });
    await changeAppState('background');
    await changeAppState('active');
    expect(prompt.visible).toBe(false);
    expect(useAndroidReviewPolicyStore.getState().dismissCount).toBe(1);
  });

  it('언마운트 시 앱 상태 리스너를 해제한다', async () => {
    mockIsFocused = false;
    await mount();
    expect(listeners.size).toBe(1);
    await act(async () => { tree!.unmount(); });
    tree = undefined;
    expect(listeners.size).toBe(0);
  });
});
