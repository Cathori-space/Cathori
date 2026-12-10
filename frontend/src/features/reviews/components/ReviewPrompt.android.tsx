import { useAndroidReviewPrompt } from '../hooks/useAndroidReviewPrompt';

import { AndroidReviewPromptModal } from './AndroidReviewPromptModal';

/** 메인 피드의 포커스를 사용하고 리뷰 모달 상태를 이 컴포넌트에 한정한다. */
export function ReviewPrompt() {
  const { visible, trigger, handleDismiss, handleExit, handleReviewPress } = useAndroidReviewPrompt();

  return (
    <AndroidReviewPromptModal
      visible={visible}
      onDismiss={handleDismiss}
      onExit={trigger === 'back' ? handleExit : undefined}
      onReviewPress={handleReviewPress}
    />
  );
}
