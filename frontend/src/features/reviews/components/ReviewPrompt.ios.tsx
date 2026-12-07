import { useIosReviewPrompt } from '../hooks/useIosReviewPrompt';

/** iOS에서만 네이티브 리뷰 모듈을 로드한다. */
export function ReviewPrompt() {
  useIosReviewPrompt();
  return null;
}
