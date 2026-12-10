import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler } from 'react-native';

import { ANDROID_REVIEW_COOLDOWN_MS } from '@/src/features/reviews/constants';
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
  const hasReachedMinimumUsage = useReviewSessionStore(
    (state) => state.hasReachedMinimumUsage,
  );
  const hasHydrated = useAndroidReviewPolicyStore(
    (state) => state.hasHydrated,
  );
  const lastShownAt = useAndroidReviewPolicyStore(
    (state) => state.lastShownAt,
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
    if (!isFocused || visibleRef.current) {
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
  }, [isFocused]);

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

  // 3분 사용 조건을 다른 화면에서 충족했다면 메인 피드 복귀 시 실행된다.
  useEffect(() => {
    if (
      !isFocused ||
      !hasReachedMinimumUsage ||
      !hasHydrated ||
      automaticRequestDisabled ||
      hasShownThisSession
    ) {
      return;
    }

    const now = Date.now();
    if (canShowAndroidReviewPrompt(useAndroidReviewPolicyStore.getState(), now)) {
      tryShowPrompt();
      return;
    }

    if (lastShownAt == null) return;

    const remainingCooldownMs =
      ANDROID_REVIEW_COOLDOWN_MS - (now - lastShownAt);
    if (remainingCooldownMs <= 0) {
      tryShowPrompt();
      return;
    }

    const timer = setTimeout(() => tryShowPrompt('usage'), remainingCooldownMs);
    return () => clearTimeout(timer);
  }, [
    automaticRequestDisabled,
    hasHydrated,
    hasReachedMinimumUsage,
    hasShownThisSession,
    isFocused,
    lastShownAt,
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
