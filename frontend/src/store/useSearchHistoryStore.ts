/**
 * 검색 기록 Zustand 스토어 (AsyncStorage 영속화)
 *
 * 정책:
 *  - 최대 10건 보관
 *  - 동일 키워드가 들어오면 기존 항목을 제거하고 최상단에 재추가 (이력 갱신)
 *  - 빈 문자열/공백만 입력은 무시
 *  - 엔터/제출 또는 결과 카드 탭 시점에 addEntry를 호출 (호출자 책임)
 *
 * 영속화:
 *  - zustand/middleware persist + createJSONStorage(() => AsyncStorage)
 *  - 회원 키: 'cathori-search-history', 게스트 키: 'cathori-guest-search-history'
 *  - 인증 복원 후 동일 세션의 검색 기록만 복원 (복원 전에는 history = [])
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** 검색 기록 최대 보관 건수 */
// TODO: 설정에서 변경 가능하도록 하고, constant에 상수로 추가
const MAX_HISTORY = 10;

interface SearchHistoryState {
  history: string[];
  /** 검색어를 기록에 추가. 중복은 최상단으로 이동, 빈 문자열은 무시 */
  addEntry: (keyword: string) => void;
  /** 특정 검색어 1건 삭제 */
  removeEntry: (keyword: string) => void;
  /** 전체 검색 기록 삭제 */
  clearAll: () => void;
}

function createSearchHistoryStore(name: string) {
  let changedSinceCreation = false;
  let scope: string | null = null;

  const store = create<SearchHistoryState>()(
    persist( // 영속화 설정 미들웨어
      (set) => ({
        history: [],

        addEntry: (keyword) => {
          const trimmed = keyword.trim();
          if (!trimmed) return;
          changedSinceCreation = true;
          set((state) => {
            // 중복 키워드는 일단 제거한 뒤 최상단에 재삽입
            const deduped = state.history.filter((k) => k !== trimmed);
            return {
              history: [trimmed, ...deduped].slice(0, MAX_HISTORY),
            };
          });
        },

        removeEntry: (keyword) => {
          changedSinceCreation = true;
          set((state) => ({
            history: state.history.filter((k) => k !== keyword),
          }));
        },

        clearAll: () => {
          changedSinceCreation = true;
          set({ history: [] });
        },
      }),
      {
        name,
        skipHydration: true,
        storage: createJSONStorage(() => ({
          getItem: (key) => AsyncStorage.getItem(key),
          setItem: async (key, value) => {
            if (scope === null) return;
            try {
              await AsyncStorage.setItem(key, value);
            } catch {
              // 검색 기록은 저장 실패 시에도 메모리에서 사용할 수 있다.
            }
          },
          removeItem: async (key) => {
            try {
              await AsyncStorage.removeItem(key);
            } catch {
              // 이전 세션의 기록은 복원 시 범위 검사로 차단한다.
            }
          },
        })),
        partialize: ({ history }) => ({ history, scope }),
        merge: (persisted, current) => {
          // 늦은 복원이나 이전 세션의 기록이 현재 검색 기록을 덮지 않는다.
          if (changedSinceCreation || scope === null ||
              (persisted as { scope?: string } | undefined)?.scope !== scope) return current;
          const history = (persisted as Partial<SearchHistoryState> | undefined)?.history;
          return {
            ...current,
            history: Array.isArray(history)
              ? history.filter((entry): entry is string => typeof entry === 'string').slice(0, MAX_HISTORY)
              : [],
          };
        },
      },
    ),
  );
  return Object.assign(store, {
    resetSession: () => {
      scope = null;
      store.getState().clearAll();
      store.persist.clearStorage();
    },
    startSession: (nextScope: string | null) => {
      scope = nextScope;
    },
    restoreSession: (nextScope: string | null) => {
      if (scope === nextScope && scope !== null) return;
      scope = null;
      store.getState().clearAll();
      scope = nextScope;
      changedSinceCreation = false;
      if (scope !== null) void store.persist.rehydrate();
    },
    renewSession: (nextScope: string | null) => {
      if (scope === nextScope) return;
      scope = nextScope;
      changedSinceCreation = true;
      store.setState({ history: store.getState().history });
    },
  });
}

export const useSearchHistoryStore = createSearchHistoryStore('cathori-search-history');
export const useGuestSearchHistoryStore = createSearchHistoryStore('cathori-guest-search-history');
