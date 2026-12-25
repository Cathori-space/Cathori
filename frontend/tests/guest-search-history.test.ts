import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';

import apiClient from '@/src/services/api';
import { useAuthStore } from '@/src/store/useAuthStore';
import { useGuestSearchHistoryStore, useSearchHistoryStore } from '@/src/store/useSearchHistoryStore';
import { cleanup, deferred, member, rejectStatus, transport } from './helpers';

const MEMBER_KEY = 'cathori-search-history';
const GUEST_KEY = 'cathori-guest-search-history';
const GUEST_SELECTION_KEY = 'cathori.auth.guest-selected';
const A = { ...member, refreshToken: 'header.member-a.signature' };
const B = { ...member, userId: 2, accessToken: 'B-access', refreshToken: 'header.member-b.signature' };
let storage: Map<string, string>;

beforeEach(async () => {
  await cleanup();
  storage = new Map();
  jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => storage.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => { storage.set(key, value); });
  jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => { storage.delete(key); });
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => storage.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => { storage.set(key, value); });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => { storage.delete(key); });
});

afterEach(async () => {
  await cleanup();
  jest.mocked(AsyncStorage.getItem).mockReset().mockResolvedValue(null);
  jest.mocked(AsyncStorage.setItem).mockReset().mockResolvedValue();
  jest.mocked(AsyncStorage.removeItem).mockReset().mockResolvedValue();
  jest.mocked(SecureStore.getItemAsync).mockReset().mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockReset().mockResolvedValue();
  jest.mocked(SecureStore.deleteItemAsync).mockReset().mockResolvedValue();
});

function restartStores() {
  let stores!: typeof import('@/src/store/useSearchHistoryStore');
  let auth!: typeof useAuthStore;
  jest.isolateModules(() => {
    stores = jest.requireActual<typeof stores>('@/src/store/useSearchHistoryStore');
    auth = jest.requireActual<typeof import('@/src/store/useAuthStore')>('@/src/store/useAuthStore').useAuthStore;
  });
  return { ...stores, auth };
}

async function restart() {
  const restarted = restartStores();
  await restarted.auth.persist.rehydrate();
  await restarted.auth.getState().initializeAuth();
  // 인증 복원에서 시작된 비동기 검색 기록 복원이 완료될 때까지 기다린다.
  await Promise.resolve();
  await Promise.resolve();
  return restarted;
}

function persistedHistory(key: string) {
  const value = storage.get(key);
  return value ? JSON.parse(value).state.history : [];
}

describe('최근 검색어 저장과 세션 격리', () => {
  it('앱 재실행 후 동일한 게스트 세션의 검색어를 복원한다', async () => {
    await useAuthStore.getState().enterGuest();
    useGuestSearchHistoryStore.getState().addEntry('장학');
    const restarted = await restart();
    expect(restarted.auth.getState().status).toBe('guest');
    expect(restarted.useGuestSearchHistoryStore.getState().history).toEqual(['장학']);
    expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
  });

  it('앱 재실행 후 동일한 회원 세션의 검색어를 복원한다', async () => {
    await useAuthStore.getState().setAuth(A);
    useSearchHistoryStore.getState().addEntry('컴퓨터정보공학부');
    const restarted = await restart();
    expect(restarted.auth.getState().status).toBe('authenticated');
    expect(restarted.useSearchHistoryStore.getState().history).toEqual(['컴퓨터정보공학부']);
    expect(restarted.useGuestSearchHistoryStore.getState().history).toEqual([]);
    expect(storage.get(MEMBER_KEY)).not.toContain(A.refreshToken);
  });

  it('중복을 맨 앞으로 옮기고 최대 10개만 보관한다', async () => {
    await useAuthStore.getState().enterGuest();
    const guest = useGuestSearchHistoryStore.getState();
    for (let i = 0; i < 11; i++) guest.addEntry(`공지${i}`);
    guest.addEntry('  공지5  ');
    guest.addEntry('   ');
    const history = useGuestSearchHistoryStore.getState().history;
    expect(history).toHaveLength(10);
    expect(history[0]).toBe('공지5');
    expect(history.filter((keyword) => keyword === '공지5')).toHaveLength(1);
    expect(history).not.toContain('공지0');
    expect(useSearchHistoryStore.getState().history).toEqual([]);
  });

  it('개별 삭제와 전체 삭제는 재실행 뒤에도 유지된다', async () => {
    await useAuthStore.getState().enterGuest();
    const guest = useGuestSearchHistoryStore.getState();
    guest.addEntry('장학');
    guest.addEntry('학사');
    guest.removeEntry('장학');
    const restarted = await restart();
    expect(restarted.useGuestSearchHistoryStore.getState().history).toEqual(['학사']);
    restarted.useGuestSearchHistoryStore.getState().clearAll();
    const cleared = await restart();
    expect(cleared.useGuestSearchHistoryStore.getState().history).toEqual([]);
  });

  it('게스트 → A → 로그아웃 → 게스트 → B 전환 시 이전 검색어를 넘기지 않는다', async () => {
    await useAuthStore.getState().enterGuest();
    useGuestSearchHistoryStore.getState().addEntry('게스트 검색');
    await useAuthStore.getState().setAuth(A);
    expect(useGuestSearchHistoryStore.getState().history).toEqual([]);
    expect(useSearchHistoryStore.getState().history).toEqual([]);
    useSearchHistoryStore.getState().addEntry('A 검색');
    await useAuthStore.getState().clearAuth();
    await useAuthStore.getState().enterGuest();
    expect(useGuestSearchHistoryStore.getState().history).toEqual([]);
    expect(useSearchHistoryStore.getState().history).toEqual([]);
    useGuestSearchHistoryStore.getState().addEntry('새 게스트 검색');
    await useAuthStore.getState().setAuth(B);
    expect(useGuestSearchHistoryStore.getState().history).toEqual([]);
    expect(useSearchHistoryStore.getState().history).toEqual([]);
    expect(persistedHistory(MEMBER_KEY)).toEqual([]);
    expect(persistedHistory(GUEST_KEY)).toEqual([]);
  });

  it('로그인 API 실패 시 게스트 검색 기록을 유지한다', async () => {
    await useAuthStore.getState().enterGuest();
    useGuestSearchHistoryStore.getState().addEntry('장학');
    transport.mockImplementation((config) => rejectStatus(config, 401));
    await expect(apiClient.post('/api/auth/login', {})).rejects.toBeDefined();
    expect(useGuestSearchHistoryStore.getState().history).toEqual(['장학']);
  });

  it('검색 기록 삭제 및 저장 실패가 로그인·로그아웃·게스트 진입을 막지 않는다', async () => {
    await useAuthStore.getState().enterGuest();
    const removeItem = jest.mocked(AsyncStorage.removeItem).getMockImplementation()!;
    const setItem = jest.mocked(AsyncStorage.setItem).getMockImplementation()!;
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
      if (key === MEMBER_KEY || key === GUEST_KEY) throw new Error('검색 기록 삭제 실패');
      await removeItem(key);
    });
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      if (key === MEMBER_KEY || key === GUEST_KEY) throw new Error('검색 기록 저장 실패');
      await setItem(key, value);
    });
    useGuestSearchHistoryStore.getState().addEntry('이전 검색');
    await useAuthStore.getState().setAuth(A);
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(SecureStore.setItemAsync).toHaveBeenCalled();
    useSearchHistoryStore.getState().addEntry('새 검색');
    expect(useSearchHistoryStore.getState().history).toEqual(['새 검색']);
    await useAuthStore.getState().clearAuth();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    await useAuthStore.getState().enterGuest();
    expect(useAuthStore.getState().status).toBe('guest');
  });

  it.each([B, { ...A, refreshToken: 'header.member-a-new-login.signature' }])(
    '삭제가 실패해도 새 회원 세션은 이전 검색 기록을 재실행 후 복원하지 않는다 ($refreshToken)',
    async (nextMember) => {
      await useAuthStore.getState().setAuth(A);
      useSearchHistoryStore.getState().addEntry('A 검색');
      const removeItem = jest.mocked(AsyncStorage.removeItem).getMockImplementation()!;
      jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
        if (key === MEMBER_KEY) throw new Error('삭제 실패');
        await removeItem(key);
      });
      await useAuthStore.getState().clearAuth();
      await useAuthStore.getState().setAuth(nextMember);
      expect(persistedHistory(MEMBER_KEY)).toEqual(['A 검색']);
      const restarted = await restart();
      expect(restarted.auth.getState().status).toBe('authenticated');
      expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
    },
  );

  it('새 게스트 진입 시 삭제에 실패한 이전 게스트 검색 기록은 복원하지 않는다', async () => {
    await useAuthStore.getState().enterGuest();
    const oldSelection = storage.get(GUEST_SELECTION_KEY);
    useGuestSearchHistoryStore.getState().addEntry('이전 게스트 검색');
    const removeItem = jest.mocked(AsyncStorage.removeItem).getMockImplementation()!;
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
      if (key === GUEST_KEY) throw new Error('삭제 실패');
      await removeItem(key);
    });
    await useAuthStore.getState().clearAuth();
    await useAuthStore.getState().enterGuest();
    expect(storage.get(GUEST_SELECTION_KEY)).not.toBe(oldSelection);
    expect(persistedHistory(GUEST_KEY)).toEqual(['이전 게스트 검색']);
    const restarted = await restart();
    expect(restarted.useGuestSearchHistoryStore.getState().history).toEqual([]);
  });

  it('소유 세션을 확인할 수 없는 이전 버전 기록은 복원하지 않는다', async () => {
    await useAuthStore.getState().setAuth(A);
    storage.set(MEMBER_KEY, JSON.stringify({ state: { history: ['소유자 불명'] }, version: 0 }));
    const restarted = await restart();
    expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
  });

  it('토큰 재발급 시 현재 회원의 검색 기록을 유지하고 재실행 후에도 복원한다', async () => {
    await useAuthStore.getState().setAuth(A);
    useSearchHistoryStore.getState().addEntry('장학');
    await useAuthStore.getState().setTokens({ accessToken: 'new-access', refreshToken: 'header.member-a-renewed.signature' });
    expect(useSearchHistoryStore.getState().history).toEqual(['장학']);
    const restarted = await restart();
    expect(restarted.useSearchHistoryStore.getState().history).toEqual(['장학']);
  });

  it('검색 기록 읽기 실패가 인증 복원을 막지 않는다', async () => {
    await useAuthStore.getState().setAuth(A);
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => {
      if (key === MEMBER_KEY) throw new Error('검색 기록 읽기 실패');
      return storage.get(key) ?? null;
    });
    const restarted = await restart();
    expect(restarted.auth.getState().status).toBe('authenticated');
    expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
  });

  it('같은 세션에서 전체 삭제 후 늦은 초기 복원이 삭제한 기록을 되살리지 않는다', async () => {
    await useAuthStore.getState().setAuth(A);
    const gate = deferred<string | null>();
    const started = deferred<void>();
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => {
      if (key !== MEMBER_KEY) return storage.get(key) ?? null;
      started.resolve();
      return gate.promise;
    });
    const restarted = restartStores();
    await restarted.auth.getState().initializeAuth();
    await started.promise;
    restarted.useSearchHistoryStore.getState().clearAll();
    gate.resolve(JSON.stringify({ state: { scope: 'member-a', history: ['삭제한 검색'] }, version: 0 }));
    await gate.promise;
    await Promise.resolve();
    expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
  });

  it('세션 정리 후 늦게 도착한 초기 복원 결과는 이전 회원 기록을 되살리지 않는다', async () => {
    await useAuthStore.getState().setAuth(A);
    const gate = deferred<string | null>();
    const started = deferred<void>();
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => {
      if (key !== MEMBER_KEY) return storage.get(key) ?? null;
      started.resolve();
      return gate.promise;
    });
    const restarted = restartStores();
    await restarted.auth.getState().initializeAuth();
    await started.promise;
    await restarted.auth.getState().clearAuth();
    await restarted.auth.getState().setAuth(B);
    gate.resolve(JSON.stringify({ state: { scope: 'member-a', history: ['이전 회원 검색'] }, version: 0 }));
    await gate.promise;
    await Promise.resolve();
    expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
  });

  it('지연된 검색어 저장을 기다리지 않고 로그인하며, 늦게 저장된 이전 세션 기록은 복원하지 않는다', async () => {
    await useAuthStore.getState().setAuth(A);
    const gate = deferred<void>();
    const started = deferred<void>();
    const setItem = jest.mocked(AsyncStorage.setItem).getMockImplementation()!;
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      if (key === MEMBER_KEY && JSON.parse(value).state.history.includes('이전 검색')) {
        started.resolve();
        await gate.promise;
      }
      await setItem(key, value);
    });
    useSearchHistoryStore.getState().addEntry('이전 검색');
    await started.promise;
    try {
      await useAuthStore.getState().setAuth(B);
      expect(useAuthStore.getState().status).toBe('authenticated');
    } finally {
      gate.resolve();
    }
    await gate.promise;
    await Promise.resolve();
    expect(persistedHistory(MEMBER_KEY)).toEqual(['이전 검색']);
    const restarted = await restart();
    expect(restarted.useSearchHistoryStore.getState().history).toEqual([]);
  });
});
