import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MembershipPrompt } from '@/src/features/auth/components/MembershipPrompt';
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

/** 로그인 완료 후 홈으로 이동하고, 화면 접근과 인증 화면 이력 정리는 Stack.Protected에 맡긴다. */
function useAuthNavigation() {
    const status = useAuthStore((state) => state.status);
    const previousStatus = useRef(status);
    const router = useRouter();

    useEffect(() => {
        const loggedIn = previousStatus.current !== 'authenticated' && status === 'authenticated';
        previousStatus.current = status;
        // 저장된 인증으로 앱을 시작할 때는 기존 딥링크를 유지한다.
        if (loggedIn) router.dismissTo('/(tabs)');
    }, [status, router]);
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
    // 화면과 인증 스토어가 같은 QueryClient를 사용한다.
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <QueryClientProvider client={queryClient}>
                    <AppNavigator />
                </QueryClientProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}

function AppNavigator() {
    const status = useAuthStore((state) => state.status);

    useAuthNavigation();
    useReviewSessionTimer();
    usePushNotifications();

    return (
        <>
            <Stack>
                <Stack.Protected
                    guard={status === 'guest' || status === 'authenticated'}
                >
                    <Stack.Screen
                        name="(tabs)"
                        options={{ headerShown: false }}
                    />

                    {/* 공지 상세 화면 */}
                    <Stack.Screen
                        name="notice/[id]"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />
                </Stack.Protected>

                <Stack.Protected guard={status === 'authenticated'}>
                    {/* 알림 리스트 화면 */}
                    <Stack.Screen
                        name="notification/index"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />

                    {/* 북마크 목록 화면 */}
                    <Stack.Screen
                        name="bookmark/index"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />
                </Stack.Protected>

                <Stack.Protected guard={status !== 'authenticated'}>
                    {/* 인증 화면 — 로그인 */}
                    <Stack.Screen
                        name="login"
                        options={{
                            headerShown: false,
                            animation: 'fade',
                        }}
                    />

                    {/* 인증 화면 — 회원가입 */}
                    <Stack.Screen
                        name="register"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />

                    {/* 인증 화면 — 비밀번호 찾기 */}
                    <Stack.Screen
                        name="password-reset"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />
                </Stack.Protected>

                <Stack.Protected guard={status === 'authenticated'}>
                    {/* 설정 — 관심 키워드 화면 */}
                    <Stack.Screen
                        name="settings/keywords"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />

                    {/* 설정 — 비밀번호 변경 화면 */}
                    <Stack.Screen
                        name="settings/password"
                        options={{
                            headerShown: false,
                            animation: 'slide_from_right',
                        }}
                    />
                </Stack.Protected>
            </Stack>

            <MembershipPrompt />

            {/* Android only: 상태바 스타일 */}
            <StatusBar
                style="light"
                backgroundColor="transparent"
                translucent
            />
        </>
    );
}