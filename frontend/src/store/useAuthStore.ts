/**
 * 토큰은 SecureStore에, 사용자 정보·태그만 AsyncStorage에 영속화한다.
 * 로그인·로그아웃·게스트 진입은 세션을 바꾸고, 토큰 재발급은 현재 세션을 유지한다.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { queryClient } from '@/src/lib/queryClient';
import { clearGuestSelection, getGuestSelection, saveGuestSelection } from '@/src/services/guestSelectionStorage';
import { assertCurrentSession, getSessionId, rotateSession } from '@/src/services/session';
import { clearTokens, getTokens, saveTokens } from '@/src/services/tokenStorage';
import { useMembershipPromptStore } from '@/src/store/useMembershipPromptStore';
import { useGuestSearchHistoryStore, useSearchHistoryStore } from '@/src/store/useSearchHistoryStore';
import type { AuthUser, LoginResponse, ReissueResponse, UserTag } from '@/src/types/auth';

export type AuthStatus = 'initializing' | 'unauthenticated' | 'guest' | 'authenticated';

interface AuthState {
  status: AuthStatus;
  sessionId: number;
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  tags: UserTag[];
  setAuth: (response: LoginResponse, expectedSession?: number) => Promise<void>;
  setTokens: (tokens: ReissueResponse, expectedSession?: number) => Promise<void>;
  clearAuth: () => Promise<void>;
  enterGuest: () => Promise<void>;
  initializeAuth: () => Promise<void>;
  updateTags: (tags: UserTag[]) => void;
}

const EMPTY_AUTH = { accessToken: null, refreshToken: null, user: null, tags: [] as UserTag[] };

// 이전 인증 정보의 저장·삭제 및 실패 후 정리가
// 새로운 로그인 토큰 저장과 겹치지 않도록 실행 순서를 보장한다.
let storageTask: Promise<unknown> = Promise.resolve();
function enqueueStorage<T>(task: () => Promise<T>): Promise<T> {
  const next = storageTask.then(task);
  // 실패해도 후속 작업은 이어가고, 반환하는 next로 호출자에게 오류를 전달한다.
  storageTask = next.catch(() => {});
  return next;
}

function resetSession() {
  const id = rotateSession();
  void queryClient.cancelQueries();
  queryClient.clear();
  useMembershipPromptStore.getState().close();
  useSearchHistoryStore.resetSession();
  useGuestSearchHistoryStore.resetSession();
  return id;
}

function memberHistoryScope(refreshToken: string): string | null {
  // JWT payload에는 발급마다 고유한 jti가 포함된다. 서명과 토큰 원문은 저장하지 않는다.
  const parts = refreshToken.split('.');
  return parts.length === 3 && parts[1] ? parts[1] : null;
}

export const useAuthStore = create<AuthState>()(
  persist<AuthState, [], [], Pick<AuthState, 'user' | 'tags'>>(
    (set, get) => ({
      ...EMPTY_AUTH,
      status: 'initializing',
      sessionId: getSessionId(),

      setAuth: async (response, expectedSession = getSessionId()) => {
        assertCurrentSession(expectedSession);
        const id = resetSession();
        set({ ...EMPTY_AUTH, status: 'initializing', sessionId: id });
        try {
          await enqueueStorage(async () => {
            // 대기 중 세션이 바뀌면 이전 로그인 결과를 저장하지 않는다.
            assertCurrentSession(id);
            await clearGuestSelection();
            await saveTokens(response);
          });
          // 저장 중 로그아웃한 세션을 다시 인증하지 않는다.
          assertCurrentSession(id);
          useSearchHistoryStore.startSession(memberHistoryScope(response.refreshToken));
          set({
            status: 'authenticated',
            accessToken: response.accessToken,
            refreshToken: response.refreshToken,
            user: {
              userId: response.userId,
              email: response.email,
              major: response.major,
              secondMajor: response.secondMajor,
              grade: response.grade,
              enrollmentStatus: response.enrollmentStatus,
            },
            tags: response.tags,
          });
        } catch (error) {
          if (getSessionId() === id) set({ ...EMPTY_AUTH, status: 'unauthenticated' });
          throw error;
        }
      },

      setTokens: async (tokens, expectedSession = getSessionId()) => {
        await enqueueStorage(async () => {
          assertCurrentSession(expectedSession);
          if (get().status !== 'authenticated') throw new Error('회원 인증이 필요합니다.');
          await saveTokens(tokens);
        });
        assertCurrentSession(expectedSession);
        useSearchHistoryStore.renewSession(memberHistoryScope(tokens.refreshToken));
        set(tokens);
      },

      clearAuth: async () => {
        const id = resetSession();
        // 저장소 삭제가 실패해도 회원 기능을 이용하지 못하도록 메모리 인증을 먼저 종료한다.
        set({ ...EMPTY_AUTH, status: 'unauthenticated', sessionId: id });
        return enqueueStorage(async () => {
          try {
            await clearTokens();
          } finally {
            await clearGuestSelection();
          }
        });
      },

      enterGuest: async () => {
        if (get().status === 'guest') return;
        if (get().status !== 'unauthenticated') return;
        const id = resetSession();
        set({ ...EMPTY_AUTH, status: 'initializing', sessionId: id });
        try {
          const selection = await enqueueStorage(async () => {
            await clearTokens();
            return saveGuestSelection();
          });
          assertCurrentSession(id);
          useGuestSearchHistoryStore.startSession(selection);
          set({ status: 'guest' });
        } catch (error) {
          if (getSessionId() === id) set({ status: 'unauthenticated' });
          throw error;
        }
      },

      initializeAuth: async () => {
        const id = getSessionId();
        try {
          const restored = await enqueueStorage(async () => {
            const tokens = await getTokens();
            if (tokens) {
              await clearGuestSelection();
              return { state: { ...tokens, status: 'authenticated' as const }, guestSelection: null };
            }
            const guestSelected = await getGuestSelection();
            return {
              state: { ...EMPTY_AUTH, status: guestSelected ? 'guest' as const : 'unauthenticated' as const },
              guestSelection: guestSelected,
            };
          });
          assertCurrentSession(id);
          if (restored.state.status === 'authenticated') {
            useGuestSearchHistoryStore.resetSession();
            useSearchHistoryStore.restoreSession(memberHistoryScope(restored.state.refreshToken));
          } else if (restored.guestSelection) {
            useSearchHistoryStore.resetSession();
            useGuestSearchHistoryStore.restoreSession(restored.guestSelection);
          } else {
            useSearchHistoryStore.resetSession();
            useGuestSearchHistoryStore.resetSession();
          }
          set(restored.state);
        } catch (error) {
          if (getSessionId() === id) set({ ...EMPTY_AUTH, status: 'unauthenticated' });
          throw error;
        }
      },

      updateTags: (tags) => {
        if (get().status === 'authenticated') set({ tags });
      },
    }),
    {
      name: 'cathori-auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ user, tags }) => ({ user, tags }),
    },
  ),
);

export function requireMember() {
  if (useAuthStore.getState().status !== 'authenticated') {
    throw new Error('회원 전용 기능입니다.');
  }
  return getSessionId();
}
