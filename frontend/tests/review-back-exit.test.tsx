import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act } from 'react-test-renderer';

import { AndroidReviewPromptModal } from '@/src/features/reviews/components/AndroidReviewPromptModal';
import { useAndroidReviewPrompt } from '@/src/features/reviews/hooks/useAndroidReviewPrompt';
import { useAndroidReviewPolicyStore } from '@/src/features/reviews/store/useAndroidReviewPolicyStore';
import { cleanup, flush, pressText, render, renderHook } from './helpers';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { useIsFocused: () => true, useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]) };
});

// 공용 react-native mock에는 BackHandler가 없어 이 파일에서만 붙인다.
type BackListener = () => boolean;
const backListeners: BackListener[] = [];
const exitApp = jest.fn();
Object.assign(jest.requireMock<Record<string, unknown>>('react-native'), {
  BackHandler: {
    addEventListener: (_event: string, listener: BackListener) => {
      backListeners.push(listener);
      return { remove: () => backListeners.splice(backListeners.indexOf(listener), 1) };
    },
    exitApp,
  },
});

const pressBack = () => act(() => { backListeners.at(-1)?.(); });
const hasText = (tree: Awaited<ReturnType<typeof render>>, label: string) =>
  tree.root.findAll((n) => String(n.type) === 'Text' && n.children.join('') === label).length > 0;

beforeEach(async () => {
  backListeners.length = 0;
  await useAndroidReviewPolicyStore.persist.rehydrate();
  useAndroidReviewPolicyStore.setState({
    lastShownAt: null, dismissCount: 0, automaticRequestDisabled: false, disabledReason: null, hasShownThisSession: false,
  });
});
afterEach(cleanup);

describe('뒤로가기로 뜬 리뷰 팝업 (#298)', () => {
  it('뒤로가기로 뜨면 진입 경로가 back으로 기록된다', async () => {
    const prompt = await renderHook(() => useAndroidReviewPrompt());
    await pressBack();
    await flush();
    expect(prompt.current.visible).toBe(true);
    expect(prompt.current.trigger).toBe('back');
  });

  it('종료하기는 팝업을 닫고 앱을 종료한다', async () => {
    const prompt = await renderHook(() => useAndroidReviewPrompt());
    await pressBack();
    await act(() => { prompt.current.handleExit(); });
    expect(prompt.current.visible).toBe(false);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  it('닫기(X·뒤로가기)는 팝업만 닫고 앱을 종료하지 않는다', async () => {
    const prompt = await renderHook(() => useAndroidReviewPrompt());
    await pressBack();
    await act(() => { prompt.current.handleDismiss(); });
    expect(prompt.current.visible).toBe(false);
    expect(exitApp).not.toHaveBeenCalled();
  });
});

describe('리뷰 팝업 버튼 문구', () => {
  it('onExit가 있으면 나중에 대신 종료하기를 보여 주고 누르면 onExit를 부른다', async () => {
    const onExit = jest.fn();
    const onDismiss = jest.fn();
    const tree = await render(<AndroidReviewPromptModal visible onDismiss={onDismiss} onExit={onExit} onReviewPress={jest.fn()} />);
    expect(hasText(tree, '나중에')).toBe(false);
    await pressText(tree, '종료하기');
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('onExit가 없으면(3분 사용 경로) 나중에를 그대로 보여 준다', async () => {
    const tree = await render(<AndroidReviewPromptModal visible onDismiss={jest.fn()} onReviewPress={jest.fn()} />);
    expect(hasText(tree, '나중에')).toBe(true);
    expect(hasText(tree, '종료하기')).toBe(false);
  });
});
