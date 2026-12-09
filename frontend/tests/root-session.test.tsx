import React, { act, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BaseNavigationContainer, type NavigationContainerRefWithCurrent, type ParamListBase } from '@react-navigation/core';
import { AppState } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactTestRenderer } from 'react-test-renderer';

import RootLayout from '@/app/_layout';
import { queryClient } from '@/src/lib/queryClient';
import apiClient from '@/src/services/api';
import { useAuthStore } from '@/src/store/useAuthStore';
import { cleanup, member, rejectStatus, render, transport } from './helpers';

jest.mock('@/src/features/notifications', () => ({ usePushNotifications: jest.fn() }));
jest.mock('@/src/features/reviews', () => ({
  useReviewSessionTimer: jest.requireActual<typeof import('@/src/features/reviews/hooks/useReviewSessionTimer')>(
    '@/src/features/reviews/hooks/useReviewSessionTimer',
  ).useReviewSessionTimer,
}));

// Expo의 파일 기반 화면 연결만 대체하고, 이력 변경과 화면의 마운트·해제는 실제 React Navigation에 맡긴다.
jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const core = jest.requireActual<typeof import('@react-navigation/core')>('@react-navigation/core');
  const { StackRouter, StackActions, CommonActions } = jest.requireActual<typeof import('@react-navigation/routers')>('@react-navigation/routers');
  const ref = core.createNavigationContainerRef();

  function ScreenContent({ route }: { route: { name: string } }) {
    const [draft, setDraft] = React.useState('');
    return React.createElement('TestScreen', { name: route.name, draft, onChangeDraft: setDraft });
  }

  function Navigator({ children }: { children: ReactNode }) {
    const { state, descriptors, NavigationContent } = core.useNavigationBuilder(StackRouter, {
      children,
    });
    return React.createElement(NavigationContent, null, state.routes.map((route) => (
      React.createElement(React.Fragment, { key: route.key }, descriptors[route.key].render())
    )));
  }
  const navigationStack = core.createNavigatorFactory(Navigator)();
  function Protected(_props: { guard: boolean; children?: ReactNode }) { return null; }
  function Stack({ children }: { children?: ReactNode }) {
    const screens: ReactNode[] = [];
    function collect(child: ReactNode, allowed = true) {
      if (!React.isValidElement<{ guard: boolean; children?: ReactNode; component?: typeof ScreenContent }>(child)) return;
      if (child.type === Protected) {
        React.Children.forEach(child.props.children, (nested) => collect(nested, allowed && child.props.guard));
      } else if (allowed) {
        screens.push(React.cloneElement(child, { component: ScreenContent }));
      }
    }
    React.Children.forEach(children, (child) => collect(child));
    return React.createElement(navigationStack.Navigator, null, screens);
  }

  const route = (path: string) => path.startsWith('/notice/')
    ? { name: 'notice/[id]', params: { id: path.split('/').at(-1) } }
    : { name: path.slice(1), params: undefined };
  // Expo의 명령 큐처럼 인증 상태 변경이 렌더에 반영된 뒤 화면 이동을 처리한다.
  const dispatch = (action: import('@react-navigation/routers').NavigationAction) => {
    setImmediate(() => ref.dispatch(action));
  };
  const router = {
    push: jest.fn((path: string) => { const { name, params } = route(path); dispatch(StackActions.push(name, params)); }),
    replace: jest.fn((path: string) => { const { name, params } = route(path); dispatch(StackActions.replace(name, params)); }),
    dismissTo: jest.fn((path: string) => { const { name, params } = route(path); dispatch(StackActions.popTo(name, params)); }),
    back: jest.fn(() => dispatch(CommonActions.goBack())),
    canGoBack: jest.fn(() => ref.canGoBack()),
  };
  return {
    Stack: Object.assign(Stack, { Screen: navigationStack.Screen, Protected }),
    router, useRouter: () => router, __navigation: { ref },
  };
});

const { __navigation: navigation } = jest.requireMock('expo-router') as {
  __navigation: { ref: NavigationContainerRefWithCurrent<ParamListBase> };
};

beforeEach(cleanup);
afterEach(cleanup);

async function renderRoot(initialState?: React.ComponentProps<typeof BaseNavigationContainer>['initialState']) {
  return render(
    <BaseNavigationContainer ref={navigation.ref} initialState={initialState}>
      <RootLayout />
    </BaseNavigationContainer>,
  );
}
const history = () => navigation.ref.getRootState().routes.map((route) => route.name);
const screens = (tree: ReactTestRenderer, name: string) => tree.root.findAll((screen) => String(screen.type) === 'TestScreen' && screen.props.name === name);
async function push(path: string) { await act(async () => { router.push(path as never); }); }
async function signIn(response = member) { await act(async () => { await useAuthStore.getState().setAuth(response); }); }

describe('인증 전환 후 화면과 뒤로가기', () => {
  it('회원가입 후 홈으로 이동하면 이전 로그인·가입 폼이 이력과 함께 사라진다', async () => {
    const tree = await renderRoot();
    await act(async () => { screens(tree, 'login')[0].props.onChangeDraft('이전 로그인 입력'); });
    await push('/register');
    await act(async () => { screens(tree, 'register')[0].props.onChangeDraft('이전 가입 입력'); });
    expect(history()).toEqual(['login', 'register']);

    await signIn();

    expect(history()).toEqual(['(tabs)']);
    expect(screens(tree, 'login')).toHaveLength(0);
    expect(screens(tree, 'register')).toHaveLength(0);
    expect(navigation.ref.canGoBack()).toBe(false);
    expect(router.dismissTo).toHaveBeenCalledTimes(1);
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)');
    expect(router.replace).not.toHaveBeenCalled();

    await act(async () => { await useAuthStore.getState().clearAuth(); });
    expect(history()).toEqual(['login']);
    expect(screens(tree, 'login')[0].props.draft).toBe('');
  });

  it.each([
    ['같은 회원', member],
    ['다른 회원', { ...member, userId: 2, email: 'member-b@catholic.ac.kr', accessToken: 'access-b', refreshToken: 'refresh-b', tags: [] }],
  ])('로그아웃 후 %s으로 로그인해도 이전 회원의 화면·캐시로 돌아가지 않는다', async (_name, nextMember) => {
    const tree = await renderRoot();
    await signIn();
    await push('/notice/213');
    await push('/settings/keywords');
    await act(async () => { screens(tree, 'settings/keywords')[0].props.onChangeDraft('회원 A 입력'); });
    const screenCache = tree.root.findAllByType(QueryClientProvider).at(-1)!.props.client;
    expect(screenCache).toBe(queryClient);
    screenCache.setQueryData(['member-private-data'], { userId: member.userId });

    await act(async () => { await useAuthStore.getState().clearAuth(); });

    expect(history()).toEqual(['login']);
    expect(screens(tree, 'notice/[id]')).toHaveLength(0);
    expect(screens(tree, 'settings/keywords')).toHaveLength(0);
    expect(queryClient.getQueryData(['member-private-data'])).toBeUndefined();

    await signIn(nextMember);

    expect(history()).toEqual(['(tabs)']);
    expect(navigation.ref.canGoBack()).toBe(false);
    expect(useAuthStore.getState().user?.userId).toBe(nextMember.userId);
    expect(queryClient.getQueryData(['member-private-data'])).toBeUndefined();
    await push('/settings/keywords');
    expect(screens(tree, 'settings/keywords')[0].props.draft).toBe('');
  });

  it('게스트가 공지 상세에서 로그인하면 홈으로 돌아가고 리뷰 타이머를 다시 시작하지 않는다', async () => {
    const tree = await renderRoot();
    await act(async () => {
      await useAuthStore.getState().enterGuest();
      router.replace('/(tabs)');
    });
    await push('/notice/213');
    await push('/login');
    const subscription = jest.mocked(AppState.addEventListener).mock.results[0].value as ReturnType<typeof AppState.addEventListener>;

    await signIn();

    expect(history()).toEqual(['(tabs)']);
    expect(screens(tree, 'login')).toHaveLength(0);
    expect(navigation.ref.canGoBack()).toBe(false);
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)');
    expect(AppState.addEventListener).toHaveBeenCalledTimes(1);
    expect(subscription.remove).not.toHaveBeenCalled();
  });

  it('공지 상세에서 재발급에 실패하면 로그인으로 이동하고 재로그인 후 이전 상세로 돌아가지 않는다', async () => {
    const tree = await renderRoot();
    await signIn();
    await push('/notice/213');
    transport.mockImplementation((config) => rejectStatus(config, 401));

    await act(async () => { await expect(apiClient.get('/api/notices/213')).rejects.toBeDefined(); });

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(history()).toEqual(['login']);
    expect(screens(tree, 'notice/[id]')).toHaveLength(0);

    await signIn();

    expect(history()).toEqual(['(tabs)']);
    expect(navigation.ref.canGoBack()).toBe(false);
  });

  it('저장된 회원 인증으로 공지 딥링크를 열면 로그인 완료 이동으로 덮어쓰지 않는다', async () => {
    await useAuthStore.getState().setAuth(member);
    await renderRoot({
      index: 1,
      routes: [{ name: '(tabs)' }, { name: 'notice/[id]', params: { id: '213' } }],
    });

    expect(navigation.ref.getCurrentRoute()).toMatchObject({ name: 'notice/[id]', params: { id: '213' } });
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
