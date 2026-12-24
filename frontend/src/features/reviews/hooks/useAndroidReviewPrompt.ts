import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, type AppStateStatus } from 'react-native';

import { openAndroidReviewPage } from '@/src/features/reviews/services/openAndroidReviewPage';
import {
  canShowAndroidReviewPrompt,
  useAndroidReviewPolicyStore,
} from '@/src/features/reviews/store/useAndroidReviewPolicyStore';
import { useReviewSessionStore } from '@/src/features/reviews/store/useReviewSessionStore';

/** 팝업이 뜬 경로 — 뒤로가기로 뜬 경우에만 '종료하기'를 보여 준다(#298). */
export type AndroidReviewPromptTrigger = 'usage' | 'back';

/** ReviewPrompt.android.tsx 전용 리뷰 상태와 메인 피드 포커스 처리를 관리한다. */
export function useAndroidReviewPrompt() {
  const isFocused = useIsFocused();
  const [appState, setAppState] = useState<AppStateStatus>(AppState.currentState);
  const hasReachedMinimumUsage = useReviewSessionStore(
    (state) => state.hasReachedMinimumUsage,
  );
  const hasHydrated = useAndroidReviewPolicyStore(
    (state) => state.hasHydrated,
  );
  const automaticRequestDisabled = useAndroidReviewPolicyStore(
    (state) => state.automaticRequestDisabled,
  );
  const hasShownThisSession = useAndroidReviewPolicyStore(
    (state) => state.hasShownThisSession,
  );

  const [visible, setVisible] = useState(false);
  const [trigger, setTrigger] = useState<AndroidReviewPromptTrigger>('usage');
  const visibleRef = useRef(false);
  const reviewPressInFlightRef = useRef(false);

  const tryShowPrompt = useCallback((source: AndroidReviewPromptTrigger = 'usage'): boolean => {
    if (appState !== 'active' || !isFocused || visibleRef.current) {
      return false;
    }

    const policy = useAndroidReviewPolicyStore.getState();
    const now = Date.now();
    if (!canShowAndroidReviewPrompt(policy, now)) return false;

    policy.markShown(now);
    visibleRef.current = true;
    setTrigger(source);
    setVisible(true);
    return true;
  }, [appState, isFocused]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  const handleDismiss = useCallback(() => {
    if (!visibleRef.current) return;

    visibleRef.current = false;
    setVisible(false);
    useAndroidReviewPolicyStore.getState().recordDismiss();
  }, []);

  // 뒤로가기로 뜬 팝업의 '종료하기' — 닫기(X·뒤로가기)와 달리 사용자가 하려던 종료를 이어 간다.
  const handleExit = useCallback(() => {
    handleDismiss();
    BackHandler.exitApp();
  }, [handleDismiss]);

  const handleReviewPress = useCallback(async () => {
    if (!visibleRef.current || reviewPressInFlightRef.current) return;

    reviewPressInFlightRef.current = true;
    useAndroidReviewPolicyStore.getState().recordReviewPress();
    visibleRef.current = false;
    setVisible(false);

    try {
      await openAndroidReviewPage();
    } catch {
      Alert.alert(
        '스토어를 열 수 없습니다',
        '잠시 후 다시 시도해 주세요.',
      );
    } finally {
      reviewPressInFlightRef.current = false;
    }
  }, []);

  // 초기 조건 충족·피드 복귀·foreground 전환 시에만 검사한다. 쿨다운 만료를 기다리는 타이머는 두지 않는다.
  useEffect(() => {
    if (
      appState !== 'active' ||
      !isFocused ||
      !hasReachedMinimumUsage ||
      !hasHydrated ||
      automaticRequestDisabled ||
      hasShownThisSession
    ) {
      return;
    }

    tryShowPrompt();
  }, [
    appState,
    automaticRequestDisabled,
    hasHydrated,
    hasReachedMinimumUsage,
    hasShownThisSession,
    isFocused,
    tryShowPrompt,
  ]);

  // 메인 피드에서 더 돌아갈 화면이 없을 때의 Android 시스템 뒤로가기만 처리한다.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => tryShowPrompt('back'),
      );

      return () => subscription.remove();
    }, [tryShowPrompt]),
  );

  return {
    visible,
    trigger,
    handleDismiss,
    handleExit,
    handleReviewPress,
  };
}
