/**
 * 로그아웃 정리 — 푸시 토큰 반납 → 서버 refresh token 폐기 → 로컬 인증 삭제
 *
 * 설정 탭 로그아웃과 같은 순서다. 반납(DELETE)은 JWT가 남아 있을 때 먼저 해야 하고,
 * 서버 호출이 실패해도 로컬 로그아웃은 진행한다. 화면 이동은 부르는 쪽이 정한다.
 */

import { logout } from '@/src/services/auth';
import { unregisterDeviceToken } from '@/src/services/pushToken';
import { useAuthStore } from '@/src/store/useAuthStore';

export async function signOut(): Promise<void> {
  try {
    await unregisterDeviceToken();
  } catch (e) {
    console.warn('[push] 토큰 반납 실패:', e);
  }
  try {
    await logout();
  } catch (e) {
    console.warn('[auth] 서버 로그아웃 실패:', e);
  }
  try {
    await useAuthStore.getState().clearAuth();
  } catch (e) {
    console.warn('[auth] 로컬 토큰 삭제 실패:', e);
  }
}
