/**
 * 회원가입 화면
 *
 * 레이아웃:
 *  - SubHeader: 뒤로 가기 + "회원가입" 타이틀 (blur 배경, absolute)
 *  - Main: 노란 안내 카드 + 폼 6섹션 (스크롤)
 *  - BottomNavBar: 이전 + 완료 버튼 (blur 배경, absolute)
 */

import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/src/store/useAuthStore';
import { Colors } from '@/src/constants/colors';
import { useEmailVerification, useRegister } from '@/src/features/auth/hooks';
import { getDepartmentOptions, NO_SECOND_MAJOR } from '@/src/features/auth/utils/departmentOptions';
import {
  PASSWORD_RULE_ERROR,
  PASSWORD_RULE_TEXT,
  isValidPassword,
} from '@/src/features/auth/passwordPolicy';
import { SubHeader } from '@/src/shared/components';

/** 가입 가능한 학교 이메일 도메인 (서버 auth.email.allowed-domains와 같다) */
const SCHOOL_EMAIL_DOMAIN = '@catholic.ac.kr';

/** 학년 옵션 */
const GRADE_OPTIONS = [1, 2, 3, 4] as const;

/** 재학 상태 옵션 */
const STATUS_OPTIONS = ['재학', '휴학'] as const;

export default function RegisterScreen() {
  const router = useRouter();
  const handleBack = () => {
    if (useAuthStore.getState().status === 'guest') router.dismissTo('/(tabs)');
    else if (router.canGoBack()) router.back();
    else router.replace('/login');
  };
  const insets = useSafeAreaInsets();

  // ── 폼 상태 ──
  // 아이디만 입력받고 학교 도메인은 고정 — 가입은 @catholic.ac.kr만 허용된다
  const [emailId, setEmailId] = useState('');
  const email = emailId ? `${emailId}${SCHOOL_EMAIL_DOMAIN}` : '';
  const [verificationCode, setVerificationCode] = useState('');
  const [password, setPassword] = useState('');
  const [major1, setMajor1] = useState('');
  const [major2, setMajor2] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<number>(1);
  const [selectedStatus, setSelectedStatus] = useState<string>('재학');
  const [passwordError, setPasswordError] = useState('');
  const [dropdownTarget, setDropdownTarget] = useState<'major1' | 'major2' | null>(null);
  const [departmentQuery, setDepartmentQuery] = useState('');
  const departmentOptions = getDepartmentOptions(departmentQuery, dropdownTarget === 'major2');

  const flatListRef = useRef<FlatList<string>>(null);
  const dropdownScrollIdx = useRef(0);

  // ── 훅 ──
  const emailVerification = useEmailVerification(); // TODO: 구조 할당 분해 문법으로 변경 예정
  const { register, isLoading: isRegistering, errorMessage: registerError, resetError: resetRegisterError } = useRegister();

  /** 인증번호 전송 핸들러 */
  const handleSendVerification = () => {
    if (!email.trim()) return;
    // 재발송이면 이전 번호와 "5회 초과" 같은 지난 안내를 지운다
    setVerificationCode('');
    emailVerification.resetErrors();
    emailVerification.sendVerification({ email: email.trim() });
  };

  /** 인증번호 검증 핸들러 (6자리 입력 완료 시 자동 검증) */
  const handleVerify = (code: string) => {
    setVerificationCode(code);
    if (code.length === 6) {
      emailVerification.verify({ email: email.trim(), code });
    }
  };

  /** 비밀번호 실시간 유효성 검증 핸들러 */
  const handlePasswordChange = (text: string) => {
    setPassword(text);
    if (text.length > 0 && !isValidPassword(text)) {
      setPasswordError(PASSWORD_RULE_ERROR);
    } else {
      setPasswordError('');
    }
  };

  const openDropdown = (target: 'major1' | 'major2') => {
    const list = getDepartmentOptions('', target === 'major2');
    const current = target === 'major1' ? major1 : major2;
    const search = target === 'major2' && current === '' ? NO_SECOND_MAJOR : current;
    const idx = list.indexOf(search);
    dropdownScrollIdx.current = Math.max(0, idx);
    setDepartmentQuery('');
    setDropdownTarget(target);
  };

  const closeDropdown = () => {
    Keyboard.dismiss();
    setDropdownTarget(null);
  };

  const handleDepartmentSearch = (query: string) => {
    dropdownScrollIdx.current = 0;
    setDepartmentQuery(query);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const scrollToSelectedDepartment = () => {
    if (departmentOptions.length === 0) return;
    flatListRef.current?.scrollToIndex({
      index: Math.min(dropdownScrollIdx.current, departmentOptions.length - 1),
      animated: false,
    });
  };

  /** 완료 버튼 — 회원가입 + 자동 로그인 */
  const handleComplete = () => {
    if (isRegistering) return;
    if (!emailVerification.isVerified) {
      Alert.alert('알림', '이메일 인증을 먼저 완료해주세요.');
      return;
    }
    if (!isValidPassword(password)) {
      Alert.alert('알림', PASSWORD_RULE_ERROR);
      return;
    }
    if (!major1.trim()) {
      Alert.alert('알림', '주전공을 입력해주세요.');
      return;
    }

    resetRegisterError();
    register({
      email: email.trim(),
      password,
      major1: major1.trim(),
      major2: major2.trim() || null,
      grade: selectedGrade,
      status: selectedStatus,
    });
  };

  /** 폼 전체 유효성 */
  const isFormValid =
    emailVerification.isVerified &&
    isValidPassword(password) &&
    major1.trim().length > 0;

  return (
    <View style={styles.container}>
      {/* ── SubHeader (absolute) ── */}
      <SubHeader onBack={handleBack} title="회원가입" />

      {/* ── Main (스크롤) ── */}
      <KeyboardAvoidingView
        style={styles.mainContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: insets.top + 64 + 16,
              paddingBottom: insets.bottom + 82 + 16
            }
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 노란 안내 카드 — 시안: Section - Academic Brief */}
          <View style={styles.briefCard}>
            <Text style={styles.briefTitle}>
              가톨릭대 학생 인증 및 회원가입
            </Text>
            <Text style={styles.briefSubtitle}>
              학교 메일 인증을 통해 서비스를 시작하세요.
            </Text>
          </View>

          {/* ── 폼 섹션 (gap: 39) ── */}
          <View style={styles.formContainer}>
            {/* 1. 학교 이메일 섹션 */}
            <View style={styles.sectionGroup}>
              <View style={styles.labelContainer}>
                <Text style={styles.sectionLabel}>학교 이메일</Text>
              </View>
              <View style={styles.emailRow}>
                <View style={[styles.inputContainer, styles.emailInput]}>
                  <TextInput
                    style={[styles.textInput, styles.emailIdInput]}
                    placeholder="이메일 아이디"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={emailId}
                    // 전체 주소를 붙여 넣어도 @ 앞의 아이디만 남긴다
                    onChangeText={(text) => setEmailId(text.split('@')[0].replace(/\s/g, ''))}
                    editable={!emailVerification.isVerified && !emailVerification.isSending}
                  />
                  <Text style={styles.emailDomain}>{SCHOOL_EMAIL_DOMAIN}</Text>
                </View>
              </View>
              {/* 인증번호 전송 버튼 */}
              <TouchableOpacity
                style={[
                  styles.verifyButton,
                  (emailVerification.isVerified || !email.trim()) && styles.buttonDisabled,
                ]}
                activeOpacity={0.85}
                disabled={emailVerification.isVerified || !email.trim() || emailVerification.isSending || emailVerification.isVerifying}
                onPress={handleSendVerification}
              >
                {emailVerification.isSending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.verifyButtonText}>
                    {emailVerification.isSent ? '재발송' : '인증번호 전송'}
                  </Text>
                )}
              </TouchableOpacity>
              {/* 발송 에러 메시지 */}
              {emailVerification.sendErrorMessage && (
                <View style={styles.errorContainer}>
                  <Feather name="alert-circle" size={14} color="#EF4444" />
                  <Text style={styles.errorText}>{emailVerification.sendErrorMessage}</Text>
                </View>
              )}
            </View>

            {/* 2. 인증번호 섹션 */}
            {emailVerification.isSent && (
              <View style={styles.sectionGroup}>
                <View style={styles.labelContainer}>
                  <Text style={styles.sectionLabel}>인증번호</Text>
                </View>
                <View style={styles.codeInputRow}>
                  <View style={[styles.inputContainer, { flex: 1 }]}>
                    <TextInput
                      style={styles.textInput}
                      placeholder="인증 번호 6자리 입력"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={verificationCode}
                      onChangeText={handleVerify}
                      editable={
                        !emailVerification.isVerified
                        && !emailVerification.isVerifying
                        && !emailVerification.isExpired
                      }
                    />
                  </View>
                  {/* 타이머 표시 */}
                  {!emailVerification.isVerified && (
                    <Text style={[
                      styles.timerText,
                      emailVerification.isExpired && styles.timerExpired,
                    ]}>
                      {emailVerification.formattedTime}
                    </Text>
                  )}
                </View>
                {/* 인증 성공 표시 */}
                {emailVerification.isVerified && (
                  <View style={styles.successContainer}>
                    <Feather name="check-circle" size={14} color="#10B981" />
                    <Text style={styles.successText}>인증이 완료되었습니다</Text>
                  </View>
                )}
                {/* 검증 에러 메시지 */}
                {emailVerification.verifyErrorMessage && (
                  <View style={styles.errorContainer}>
                    <Feather name="alert-circle" size={14} color="#EF4444" />
                    <Text style={styles.errorText}>{emailVerification.verifyErrorMessage}</Text>
                  </View>
                )}
              </View>
            )}

            {/* 3. 비밀번호 섹션 */}
            <View style={styles.sectionGroup}>
              <View style={styles.labelContainer}>
                <Text style={styles.sectionLabel}>비밀번호</Text>
              </View>
              <View style={styles.passwordRulesContainer}>
                <Text style={styles.passwordRule}>
                  • {PASSWORD_RULE_TEXT}
                </Text>
              </View>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  placeholder="비밀번호 입력"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry
                  value={password}
                  onChangeText={handlePasswordChange}
                />
              </View>
              {passwordError ? (
                <View style={styles.errorContainer}>
                  <Feather name="alert-circle" size={14} color="#EF4444" />
                  <Text style={styles.errorText}>{passwordError}</Text>
                </View>
              ) : null}
            </View>

            {/* 4. 전공 선택 섹션 */}
            <View style={styles.sectionGroup}>
              {/* 주전공 */}
              <View style={styles.subsection}>
                <View style={styles.labelContainer}>
                  <Text style={styles.sectionLabel}>전공 선택</Text>
                </View>
                <TouchableOpacity
                  style={styles.selectButton}
                  activeOpacity={0.7}
                  onPress={() => openDropdown('major1')}
                >
                  <Text style={major1 ? styles.selectValue : styles.selectPlaceholder}>
                    {major1 || '전공을 선택하세요'}
                  </Text>
                  <Feather name="chevron-down" size={16} color="#9CA3AF" />
                </TouchableOpacity>
              </View>
              {/* 복수/부전공 */}
              <View style={styles.subsection}>
                <View style={styles.labelContainer}>
                  <Text style={styles.sectionLabel}>
                    복수 · 부전공 선택 (선택사항)
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.selectButton}
                  activeOpacity={0.7}
                  onPress={() => openDropdown('major2')}
                >
                  <Text style={major2 ? styles.selectValue : styles.selectPlaceholder}>
                    {major2 || '선택 안 함'}
                  </Text>
                  <Feather name="chevron-down" size={16} color="#9CA3AF" />
                </TouchableOpacity>
                <View style={styles.helperContainer}>
                  <Text style={styles.helperText}>
                    추후 마이페이지에서 변경 가능합니다
                  </Text>
                </View>
              </View>
            </View>

            {/* 5. 학년 선택 섹션 — 시안: 4개 pill 버튼 */}
            <View style={styles.sectionGroup}>
              <View style={styles.labelContainer}>
                <Text style={styles.sectionLabel}>학년 선택</Text>
              </View>
              <View style={styles.gradeRow}>
                {GRADE_OPTIONS.map((grade) => {
                  const isSelected = grade === selectedGrade;
                  return (
                    <TouchableOpacity
                      key={grade}
                      style={[
                        styles.gradePill,
                        isSelected && styles.gradePillSelected,
                      ]}
                      activeOpacity={0.7}
                      onPress={() => setSelectedGrade(grade)}
                    >
                      <Text
                        style={[
                          styles.gradePillText,
                          isSelected && styles.gradePillTextSelected,
                        ]}
                      >
                        {grade}학년
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 6. 재학 상태 섹션 — 시안: 토글 (재학 / 휴학) */}
            <View style={styles.sectionGroup}>
              <View style={styles.labelContainer}>
                <Text style={styles.sectionLabel}>재학 상태</Text>
              </View>
              <View style={styles.statusToggleContainer}>
                {STATUS_OPTIONS.map((status) => {
                  const isSelected = status === selectedStatus;
                  return (
                    <TouchableOpacity
                      key={status}
                      style={[
                        styles.statusToggle,
                        isSelected && styles.statusToggleSelected,
                      ]}
                      activeOpacity={0.7}
                      onPress={() => setSelectedStatus(status)}
                    >
                      <Text
                        style={[
                          styles.statusToggleText,
                          isSelected && styles.statusToggleTextSelected,
                        ]}
                      >
                        {status}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          {/* 회원가입 에러 메시지 */}
          {registerError && (
            <View style={styles.errorContainer}>
              <Feather name="alert-circle" size={14} color="#EF4444" />
              <Text style={styles.errorText}>{registerError}</Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 전공 선택 드롭다운 모달 */}
      <Modal
        visible={dropdownTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={closeDropdown}
        onShow={scrollToSelectedDepartment}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={closeDropdown}
            accessibilityRole="button"
            accessibilityLabel="학과 선택 닫기"
          />
          <View style={styles.dropdownContainer}>
            <View style={styles.departmentSearch}>
              <Feather name="search" size={18} color={Colors.textSecondary} />
              <TextInput
                style={styles.departmentSearchInput}
                value={departmentQuery}
                onChangeText={handleDepartmentSearch}
                placeholder="학과명 검색"
                accessibilityLabel="학과 검색"
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {departmentQuery.length > 0 && (
                <TouchableOpacity
                  style={styles.departmentSearchClear}
                  onPress={() => handleDepartmentSearch('')}
                  accessibilityRole="button"
                  accessibilityLabel="학과 검색어 지우기"
                >
                  <Feather name="x" size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
            <FlatList
              ref={flatListRef}
              data={departmentOptions}
              keyExtractor={(item) => item}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              ListEmptyComponent={<Text style={styles.departmentEmpty}>검색 결과가 없어요</Text>}
              getItemLayout={(_, index) => ({ length: 48, offset: 48 * index, index })}
              renderItem={({ item }) => {
                const isSelected =
                  dropdownTarget === 'major1'
                    ? item === major1
                    : item === NO_SECOND_MAJOR
                    ? major2 === ''
                    : item === major2;
                return (
                  <TouchableOpacity
                    style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      if (dropdownTarget === 'major1') {
                        setMajor1(item);
                      } else {
                        setMajor2(item === NO_SECOND_MAJOR ? '' : item);
                      }
                      closeDropdown();
                    }}
                  >
                    <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── BottomNavBar (absolute) ── */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <View style={styles.bottomBarContent}>
          {/* 이전 버튼 */}
          <TouchableOpacity
            style={styles.prevButton}
            activeOpacity={0.7}
            onPress={handleBack}
          >
            <Feather name="chevron-left" size={18} color="#444652" />
            <Text style={styles.prevButtonText}>이전</Text>
          </TouchableOpacity>

          {/* 완료 버튼 */}
          <TouchableOpacity
            style={[
              styles.completeButton,
              (!isFormValid || isRegistering) && styles.buttonDisabled,
            ]}
            activeOpacity={0.85}
            disabled={!isFormValid || isRegistering}
            onPress={handleComplete}
          >
            {isRegistering ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.completeButtonText}>완료</Text>
                <Feather name="check" size={18} color="#FFFFFF" />
              </>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9F9F9', // 시안: 메인 배경
  },


  // ─── Main (스크롤) ────────────────────────────────────────
  mainContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 96, // SubHeader 높이 (64) + SafeArea + 여유
    paddingHorizontal: 24,
    paddingBottom: 144, // BottomNavBar 높이 + 여유
    gap: 39, // 시안: Main gap
  },

  // ─── 노란 안내 카드 ───────────────────────────────────
  briefCard: {
    backgroundColor: '#FCC006', // 시안: Ginkgo Yellow
    borderRadius: 16,
    padding: 24,
    gap: 8,
    // 시안의 그림자
    ...Platform.select({
      android: { elevation: 2 }, // Android only
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
    }),
  },
  briefTitle: {
    fontFamily: 'Pretendard',
    fontSize: 20,
    fontWeight: '700',
    color: '#6C5000', // 시안: highlightText 계열
    lineHeight: 25,
  },
  briefSubtitle: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '400',
    color: '#6C5000CC', // 시안: 80% opacity
    lineHeight: 20,
  },

  // ─── 폼 컨테이너 ──────────────────────────────────────
  formContainer: {
    gap: 39, // 시안: Form gap
  },
  sectionGroup: {
    gap: 16, // 시안: 각 Section 내부 gap
  },
  subsection: {
    gap: 16,
  },
  labelContainer: {
    paddingHorizontal: 4,
  },
  sectionLabel: {
    fontFamily: 'Pretendard',
    fontSize: 11,
    fontWeight: '700',
    color: '#757684', // 시안: 라벨 색상
    letterSpacing: 1.1,
    lineHeight: 17,
  },

  // ─── 인풋 공통 ────────────────────────────────────────
  inputContainer: {
    borderRadius: 12,
    backgroundColor: '#F3F3F3', // 시안: Input 배경
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 17,
  },
  textInput: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textPrimary,
    padding: 0,
  },
  emailRow: {
    gap: 12,
  },
  emailInput: {
    // 이메일 입력은 전체 너비 — 아이디 입력 + 고정 도메인
    flexDirection: 'row',
    alignItems: 'center',
  },
  emailIdInput: {
    flex: 1,
  },
  emailDomain: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textSecondary,
  },
  codeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timerText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
    minWidth: 44,
    textAlign: 'right',
  },
  timerExpired: {
    color: '#EF4444',
  },

  // ─── 인증번호 전송 버튼 ───────────────────────────────
  verifyButton: {
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: Colors.primary, // 시안: gradient 간소화
  },
  verifyButtonText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  buttonDisabled: {
    opacity: 0.5,
  },

  // ─── 에러/성공 메시지 ──────────────────────────────────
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
  successContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  successText: {
    fontFamily: 'Pretendard',
    fontSize: 13,
    fontWeight: '500',
    color: '#10B981',
    lineHeight: 18,
  },

  // ─── 비밀번호 규칙 ────────────────────────────────────
  passwordRulesContainer: {
    paddingHorizontal: 4,
  },
  passwordRule: {
    fontFamily: 'Pretendard',
    fontSize: 12,
    color: '#757684',
    lineHeight: 18,
  },

  // ─── 전공 선택 드롭다운 ───────────────────────────────
  selectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    backgroundColor: '#F3F3F3',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  selectPlaceholder: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: '#9CA3AF',
  },
  helperContainer: {
    paddingHorizontal: 4,
  },
  helperText: {
    fontFamily: 'Pretendard',
    fontSize: 11,
    color: '#9CA3AF',
    lineHeight: 16,
  },

  // ─── 학년 pill 버튼 ──────────────────────────────────
  gradeRow: {
    flexDirection: 'row',
    gap: 0,
  },
  gradePill: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#E2E2E2', // 시안: 미선택 배경
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradePillSelected: {
    backgroundColor: '#00175B', // 시안: 선택 배경 (Dark Blue)
  },
  gradePillText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '600',
    color: '#444652', // 시안: 미선택 텍스트
  },
  gradePillTextSelected: {
    color: '#FFFFFF',
  },

  // ─── 재학 상태 토글 ──────────────────────────────────
  statusToggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#F3F3F3', // 시안: 토글 배경
    borderRadius: 16,
    padding: 4,
  },
  statusToggle: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusToggleSelected: {
    backgroundColor: '#FFFFFF',
    // 시안의 그림자
    ...Platform.select({
      android: { elevation: 1 }, // Android only
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
    }),
  },
  statusToggleText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '600',
    color: '#757684', // 시안: 미선택 텍스트
  },
  statusToggleTextSelected: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },

  // ─── BottomNavBar ─────────────────────────────────────
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFFCC', // 시안: 80% 흰색 + blur
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    // 시안의 그림자
    ...Platform.select({
      android: { elevation: 12 }, // Android only
      ios: {
        shadowColor: '#00175B',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.06,
        shadowRadius: 35,
      },
    }),
  },
  bottomBarContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 60,
    paddingBottom: 32,
  },
  prevButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: -1,
    paddingVertical: 8,
    paddingHorizontal: 32,
  },
  prevButtonText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '600',
    color: '#444652',
  },
  completeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: -1,
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 32,
    // 시안의 그림자
    ...Platform.select({
      android: { elevation: 6 }, // Android only
      ios: {
        shadowColor: '#00288C',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 13,
      },
    }),
  },
  completeButtonText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },

  // ─── 드롭다운 모달 (신규) ─────────────────────────────
  selectValue: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textPrimary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  dropdownContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    maxHeight: 320,
    flexShrink: 1,
    overflow: 'hidden',
  },
  departmentSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.separator,
  },
  departmentSearchInput: {
    flex: 1,
    minHeight: 52,
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textPrimary,
  },
  departmentSearchClear: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  departmentEmpty: {
    padding: 24,
    textAlign: 'center',
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textSecondary,
  },
  dropdownItem: {
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  dropdownItemSelected: {
    backgroundColor: '#F0F4FF',
  },
  dropdownItemText: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    color: Colors.textPrimary,
  },
  dropdownItemTextSelected: {
    fontWeight: '700',
    color: Colors.primary,
  },
});
