import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { usePushNotifications } from '@/src/features/notifications';
import { useReviewSessionTimer } from '@/src/features/reviews';
import { queryClient } from '@/src/lib/queryClient';
import { useAuthStore } from '@/src/store/useAuthStore';

// 인증 정보 복원이 끝날 때까지 스플래시를 유지한다.
SplashScreen.preventAutoHideAsync();

// 뒤로 가기 시, 탭으로 이동되도록 설정
export const unstable_settings = {
  anchor: '(tabs)',
};

/**
 * 인증 상태 기반 라우팅 가드
 *
 * - accessToken이 있으면 메인(tabs) 진입 허용
 * - 없으면 로그인 화면으로 리다이렉트
 * - 로그인 화면에서 토큰이 생기면 메인으로 이동
 */
function useProtectedRoute() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // 현재 경로가 인증 화면(login/register)인지 확인
    // Expo Router typed routes 캐시 갱신 전까지 string 캐스팅 필요
    const currentSegment = segments[0] as string;
    const inAuthGroup = currentSegment === 'login' || currentSegment === 'register';

    if (!accessToken && !inAuthGroup) {
      // 토큰 없음 + 인증 화면 밖 → 로그인으로
      router.replace('/login' as never);
    } else if (accessToken && inAuthGroup) {
      // 토큰 있음 + 인증 화면 안 → 메인으로
      router.replace('/(tabs)');
    }
  }, [accessToken, segments, router]);
}

export default function RootLayout() {
  const [isRehydrated, setIsRehydrated] = useState(false);

  useEffect(() => {
    let initializationStarted = false;

    const initialize = () => {
      if (initializationStarted) return;
      initializationStarted = true;

      void useAuthStore
        .getState()
        .initializeAuth()
        .catch((error) => {
          console.warn('[auth] Failed to restore tokens:', error);
        })
        .finally(() => {
          setIsRehydrated(true);
        });
    };

    // persist 복원이 인증 초기화 결과를 덮어쓰지 않도록,
    // 사용자 정보·태그 복원이 끝난 뒤 SecureStore 토큰을 읽는다.
    const unsubscribe = useAuthStore.persist.onFinishHydration(initialize);

    // 이미 복원됐다면 완료 이벤트를 기다리지 않고 인증 초기화를 시작한다.
    if (useAuthStore.persist.hasHydrated()) {
      initialize();
    }

    return unsubscribe;
  }, []); // 초기 렌더링 한 번에만

  useEffect(() => {
    if (isRehydrated) {
      SplashScreen.hideAsync();
    }
  }, [isRehydrated]);

  // 인증 복원 전에 화면이 먼저 노출되지 않도록 한다.
  if (!isRehydrated) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const sessionId = useAuthStore((s) => s.sessionId);
  // SafeAreaProvider — react-native-safe-area-context의 inset 컨텍스트를 트리에 주입.
  // 트리 상단에 Provider가 없으면 useSafeAreaInsets() - SafeAreaView가 inset을 0으로
  // 계산하여 갤럭시(Android)의 OS 네비바 영역을 침범한다.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AppNavigator key={sessionId} />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppNavigator() {
  // 인증 상태 기반 라우팅 가드 활성화
  useProtectedRoute();
  useReviewSessionTimer();
  // 푸시 토큰 동기화(로그인 시 등록) + 알림 탭 → 공지 상세 네비게이션
  usePushNotifications();

  return (
    <>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* 공지 상세 화면 */}
        <Stack.Screen
          name="notice/[id]"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        {/* 알림 리스트 화면 */}
        <Stack.Screen
          name="notification/index"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        {/* 북마크 목록 화면 */}
        <Stack.Screen
          name="bookmark/index"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        {/* 인증 화면 — 로그인 */}
        <Stack.Screen
          name="login"
          options={{ headerShown: false, animation: 'fade' }}
        />
        {/* 인증 화면 — 회원가입 */}
        <Stack.Screen
          name="register"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        {/* 설정 — 관심 키워드 화면 */}
        <Stack.Screen
          name="settings/keywords"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
      </Stack>
      {/* Android only: 상태바 스타일 */}
      <StatusBar style="light" backgroundColor="transparent" translucent />
    </>
  );
}
