/**
 * 로그인 화면
 *
 * 레이아웃:
 *  - 상단: DCU Blue 배경 + 블러 장식 + 브랜드 로고 — 폼이 차지하고 남는 공간만큼(#299)
 *  - 하단: 흰색 Auth Sheet (cornerRadius 24) + 로그인 폼 + 비밀번호 찾기·회원가입 링크
 *  - 우측 상단 '게스트로 둘러보기'(게스트는 좌측 상단 '게스트 화면으로 돌아가기') — 스크롤 없이 항상 보이게 둔다
 */

import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/src/store/useAuthStore';
import { Colors } from '@/src/constants/colors';
import { useLogin } from '@/src/features/auth/hooks';

/** 상단 바로가기(둘러보기·돌아가기) 줄 높이 — 로고 영역은 이 아래에서 시작한다. */
const TOP_BAR_HEIGHT = 56;

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isGuest = useAuthStore((s) => s.status === 'guest');
  /** 이미 게스트면 보던 화면(예: 설정)으로 돌아간다 — 새로 진입하는 게 아니라 뒤로 가는 동작이다. */
  const returnToGuest = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  const enterGuest = async () => {
    try {
      await useAuthStore.getState().enterGuest();
      if (useAuthStore.getState().status === 'guest') router.replace('/(tabs)');
    } catch {
      Alert.alert('진입 실패', '잠시 후 다시 시도해주세요.');
    }
  };

  // Android는 edge-to-edge라 키보드가 떠도 창이 줄지 않고, KeyboardAvoidingView는 키보드를 닫은 뒤 여백을 남긴다.
  // 키보드 높이를 직접 받아 화면 아래를 비운다 — 로고 영역(flex)이 줄고 폼은 키보드 위에 남는다.
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => setAndroidKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setAndroidKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // ── 폼 상태 ──
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // ── 로그인 mutation ──
  const { login, isLoading, errorMessage, resetError } = useLogin();

  /** 이메일/비밀번호 기본 유효성 (빈 값 방지) */
  const isFormValid = email.trim().length > 0 && password.trim().length > 0;

  /** 로그인 버튼 터치 핸들러 */
  const handleLogin = () => {
    if (!isFormValid || isLoading) return;
    resetError(); // 이전 에러 초기화
    login({ email: email.trim(), password: password.trim() });
  };

  return (
    // iOS: 화면 전체를 감싼 KeyboardAvoidingView가 키보드 높이만큼 아래를 비운다. Android는 위 키보드 높이로 처리.
    <KeyboardAvoidingView
      style={[styles.container, { paddingBottom: androidKeyboardHeight }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* ── 상단: 브랜딩 영역 (DCU Blue) — 남는 공간만큼 ── */}
      <View style={[styles.headerSection, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        {/* 장식용 블러 원 — 시안의 Background Decorative Element */}
        <View style={styles.decorCircle} />
        <View style={styles.decorCircleSmall} />

        {/* 브랜드 아이콘 + 텍스트 — 공간이 줄면(키보드) 상단 바로가기와 겹치지 않고 이 영역 안에서 잘린다 */}
        <View style={styles.brandArea}>
          <View style={styles.brandContainer}>
            {/* 노란 아이콘 배경 — 시안의 64x64 노란 사각형 */}
            <View style={styles.iconWrapper}>
              <Feather name="bell" size={28} color="#00175B" />
            </View>

            <Text style={styles.logoText}>Cathori</Text>
            <Text style={styles.taglineText}>
              관심 공지를 편하게, 놓치지 않고
            </Text>
          </View>
        </View>
      </View>

      {/* ── 상단 바로가기: 비회원은 우측 '게스트로 둘러보기'(진입), 게스트는 좌측 '게스트 화면으로 돌아가기'(복귀) ── */}
      {isGuest ? (
        <TouchableOpacity
          onPress={returnToGuest}
          disabled={isLoading}
          style={[styles.topAction, styles.topActionLeft, { top: insets.top }]}
          accessibilityRole="button"
          hitSlop={8}
        >
          <Feather name="chevron-left" size={20} color={Colors.onPrimary} />
          <Text style={styles.topActionText}>게스트 화면으로 돌아가기</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={enterGuest}
          disabled={isLoading}
          style={[styles.topAction, styles.topActionRight, { top: insets.top }]}
          accessibilityRole="button"
          hitSlop={8}
        >
          <Text style={styles.topActionText}>게스트로 둘러보기</Text>
          <Feather name="chevron-right" size={20} color={Colors.onPrimary} />
        </TouchableOpacity>
      )}

      {/* ── 하단 60%: Auth Sheet ── */}
      <View style={styles.sheetSection}>
        {/* 상단 핸들 — 시안의 Accessibility Notch */}
        <View style={styles.sheetHandle} />

        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={[
            styles.sheetContent,
            {
              paddingBottom: 14 + insets.bottom,
            }
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── 폼 섹션 ── */}
          <View style={styles.formSection}>
            {/* 이메일 입력 */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>UNIVERSITY EMAIL</Text>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  placeholder="@catholic.ac.kr"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="email-address" // 이메일 전용 키보드 타입
                  autoCapitalize="none"
                  autoCorrect={false} // 자동교정 해제
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    if (errorMessage) resetError();
                  }}
                  editable={!isLoading}
                  returnKeyType="next" // 키보드에서 다음으로 버튼 클릭 시
                />
              </View>
            </View>

            {/* 비밀번호 입력 */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PASSWORD</Text>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  placeholder="••••••••"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) resetError();
                  }}
                  editable={!isLoading}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
              </View>
            </View>

            {/* 에러 메시지 */}
            {errorMessage && (
              <View style={styles.errorContainer}>
                <Feather name="alert-circle" size={14} color="#EF4444" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            {/* 로그인 CTA 버튼 */}
            <TouchableOpacity
              style={[
                styles.loginButton,
                (!isFormValid || isLoading) && styles.loginButtonDisabled,
              ]}
              activeOpacity={0.85}
              disabled={!isFormValid || isLoading}
              onPress={handleLogin}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.loginButtonText}>로그인</Text>
              )}
            </TouchableOpacity>

            {/* 비밀번호 찾기 (PRD F-02) · 회원가입 — 주 동작(로그인)보다 가볍게 한 줄 링크 */}
            <View style={styles.linkRow}>
              <TouchableOpacity
                activeOpacity={0.6}
                disabled={isLoading}
                hitSlop={8}
                onPress={() => router.push('/password-reset' as never)}
              >
                <Text style={styles.linkText}>비밀번호 찾기</Text>
              </TouchableOpacity>
              <Text style={styles.linkSeparator}>·</Text>
              <TouchableOpacity
                activeOpacity={0.6}
                disabled={isLoading}
                hitSlop={8}
                onPress={() => router.push('/register' as never)}
              >
                <Text style={styles.linkText}>회원가입</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primary, // #00288C
  },

  // ─── 상단 브랜딩 영역 ─────────────────────────────────
  headerSection: {
    flex: 1,
    overflow: 'hidden',
  },
  brandArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  decorCircle: {
    position: 'absolute',
    width: 384,
    height: 384,
    borderRadius: 9999,
    backgroundColor: '#00288C',
    left: -80,
    bottom: -50,
    opacity: 0.3,
  },
  decorCircleSmall: {
    position: 'absolute',
    width: 192,
    height: 192,
    borderRadius: 9999,
    backgroundColor: '#FCC00610',
    right: -48,
    top: 80,
    opacity: 0.5,
  },
  brandContainer: {
    alignItems: 'center',
  },
  iconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#FCC006', // 시안: Ginkgo Yellow
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    // 시안의 그림자 효과
    ...Platform.select({
      android: { elevation: 8 }, // Android only
      ios: {
        shadowColor: '#1E3A8A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 12,
      },
    }),
  },
  logoText: {
    fontFamily: 'Pretendard',
    fontSize: 36,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -1.8,
    marginBottom: 8,
  },
  taglineText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '500',
    color: '#DBEAFEE5', // 시안: 흰색 90% opacity
    letterSpacing: -0.35,
    textAlign: 'center',
  },

  // ─── 상단 바로가기 ────────────────────────────────────
  topAction: {
    position: 'absolute',
    height: TOP_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  topActionLeft: {
    left: 16,
  },
  topActionRight: {
    right: 20,
  },
  topActionText: {
    fontFamily: 'Pretendard',
    fontSize: 17,
    fontWeight: '700',
    color: Colors.onPrimary,
  },

  // ─── 하단 Auth Sheet ──────────────────────────────────
  // 폼 높이만큼만 차지하고, 키보드 등으로 공간이 부족하면 줄어들며 스크롤된다.
  sheetSection: {
    flexShrink: 1,
    backgroundColor: '#F9F9F9', // 시안: Auth Sheet 배경
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    // 시안의 그림자 효과
    ...Platform.select({
      android: { elevation: 16 }, // Android only
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -12 },
        shadowOpacity: 0.1,
        shadowRadius: 35,
      },
    }),
  },
  sheetHandle: {
    width: 40,
    height: 6,
    borderRadius: 9999,
    backgroundColor: '#C5C5D433', // 시안: separator 20%
    alignSelf: 'center',
    marginTop: 12,
  },
  sheetScroll: {
    flexGrow: 0,
  },
  sheetContent: {
    paddingHorizontal: 32,
    paddingTop: 28,
    paddingBottom: 14,
  },

  // ─── 폼 섹션 ──────────────────────────────────────────
  formSection: {
    gap: 16,
    marginBottom: 16,
  },
  inputGroup: {
    gap: 0, // 라벨이 인풋 위에 겹치는 구조 (layout: none)
  },
  inputLabel: {
    fontFamily: 'Pretendard',
    fontSize: 10,
    fontWeight: '700',
    color: '#444652', // 시안: textSecondary
    letterSpacing: 1,
    lineHeight: 15,
    marginLeft: 4,
    marginBottom: 4,
  },
  inputContainer: {
    height: 56,
    borderRadius: 12,
    backgroundColor: '#F3F3F3', // 시안: Input 배경
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  textInput: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textPrimary,
  },
  loginButton: {
    height: 56,
    borderRadius: 12,
    backgroundColor: Colors.primary, // #00288C
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    // 시안의 그림자
    ...Platform.select({
      android: { elevation: 6 }, // Android only
      ios: {
        shadowColor: '#1E3A8A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 13,
      },
    }),
  },
  loginButtonDisabled: {
    opacity: 0.5,
  },
  loginButtonText: {
    fontFamily: 'Pretendard',
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 28,
  },

  // ─── 에러 메시지 ──────────────────────────────────────
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  errorText: {
    fontFamily: 'Pretendard',
    fontSize: 13,
    fontWeight: '500',
    color: '#EF4444',
    lineHeight: 18,
  },

  // ─── 보조 링크 (비밀번호 찾기 · 회원가입) ─────────────
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  linkText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    paddingVertical: 4,
  },
  linkSeparator: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.formLabel,
  },
});
