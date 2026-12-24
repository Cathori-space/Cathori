/**
 * 로그아웃 정리 — 푸시 토큰 반납 → 서버 refresh token 폐기 → 로컬 인증 삭제
 *
 * 반납(DELETE)은 JWT가 남아 있을 때 먼저 해야 하고, 서버 호출이 실패해도 로컬 로그아웃은 진행한다.
 * 다른 세션으로 전환되면 중단한다. API가 세션 만료로 인증을 지운 경우는 완료로 처리한다.
 * 화면 이동은 반환된 종료 세션이 여전히 현재 세션인지 확인한 뒤 호출자가 정한다.
 */

import { logout } from '@/src/services/auth';
import { unregisterDeviceToken } from '@/src/services/pushToken';
import { getSessionId, isCurrentSession } from '@/src/services/session';
import { useAuthStore } from '@/src/store/useAuthStore';

/** 종료 세션 ID를 반환한다. 다른 회원·게스트 세션으로 바뀌면 null. */
export async function signOut(expectedSession = getSessionId()): Promise<number | null> {
  if (!isCurrentSession(expectedSession)) return null;

  let endingSessionId: number | null = null;
  let superseded = false;
  // 최종 상태만 보면 회원·게스트로 전환했다가 다시 로그아웃한 경우를 놓친다.
  const unsubscribe = useAuthStore.subscribe((state, previous) => {
    if (state.sessionId === previous.sessionId) return;
    if (previous.sessionId === expectedSession && state.status === 'unauthenticated') {
      endingSessionId = state.sessionId;
    } else {
      superseded = true;
    }
  });
  const completedSession = () =>
    !superseded && endingSessionId !== null && isCurrentSession(endingSessionId)
      ? endingSessionId
      : null;

  try {
    try {
      await unregisterDeviceToken();
    } catch (e) {
      console.warn('[push] 토큰 반납 실패:', e);
    }
    if (!isCurrentSession(expectedSession)) return completedSession();

    try {
      await logout();
    } catch (e) {
      console.warn('[auth] 서버 로그아웃 실패:', e);
    }
    if (!isCurrentSession(expectedSession)) return completedSession();

    try {
      await useAuthStore.getState().clearAuth();
    } catch (e) {
      console.warn('[auth] 로컬 토큰 삭제 실패:', e);
    }
    return completedSession();
  } finally {
    unsubscribe();
  }
}
