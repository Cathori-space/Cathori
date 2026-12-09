/**
 * 비밀번호 찾기(재설정) 화면 — 로그인 → 비밀번호를 잊으셨나요? (PRD F-02)
 *
 * 가입 화면처럼 한 화면에서: 가입한 이메일 → 인증번호(10분 타이머) → 새 비밀번호.
 *  - 학교 메일로 고정하지 않는다 — 기존 Gmail·Naver 회원의 복구 경로다.
 *  - 인증 응답의 resetToken은 이 화면 상태에만 둔다 (라우트 params·저장소로 넘기지 않는다, #249 결정).
 *  - 비로그인 화면이라 _layout 라우트 가드의 인증 화면 목록에 있다.
 */

import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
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

import { Colors } from '@/src/constants/colors';
import { FieldError, NewPasswordFields, isNewPasswordReady } from '@/src/features/auth/components';
import { useEmailVerification, usePasswordReset } from '@/src/features/auth/hooks';
import { SubHeader } from '@/src/shared/components';

export default function PasswordResetScreen() {
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const verification = useEmailVerification();
  const { resetPassword, isLoading, errorMessage, resetError } = usePasswordReset();

  const trimmedEmail = email.trim();
  const isVerified = verification.isVerified && resetToken !== null;

  const handleSend = () => {
    if (!trimmedEmail) return;
    // 재발송이면 이전 번호와 지난 안내를 지운다
    setCode('');
    verification.resetErrors();
    verification.sendVerification({ email: trimmedEmail, purpose: 'PASSWORD_RESET' });
  };

  /** 6자리를 채우면 바로 검증한다 */
  const handleCodeChange = (text: string) => {
    setCode(text);
    if (text.length === 6) {
      verification.verify(
        { email: trimmedEmail, code: text, purpose: 'PASSWORD_RESET' },
        { onSuccess: (response) => setResetToken(response.resetToken ?? null) },
      );
    }
  };

  const isFormValid = isVerified && isNewPasswordReady(newPassword, confirm);

  const handleSubmit = () => {
    if (!isFormValid || isLoading || !resetToken) return;
    resetError();
    resetPassword({ resetToken, newPassword });
  };

  return (
    <View style={styles.container}>
      <SubHeader title="비밀번호 찾기" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + 64 + 16, paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.notice}>
            가입한 이메일로 인증하면 새 비밀번호를 설정할 수 있어요. 재설정하면 모든 기기에서 로그아웃돼요.
          </Text>

          {/* 1. 이메일 */}
          <View style={styles.sectionGroup}>
            <Text style={styles.label}>가입한 이메일</Text>
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.textInput}
                placeholder="이메일 입력"
                placeholderTextColor={Colors.inputPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={email}
                onChangeText={(text) => setEmail(text.replace(/\s/g, ''))}
                editable={!verification.isVerified && !verification.isSending}
              />
            </View>
            <TouchableOpacity
              style={[
                styles.primaryButton,
                (verification.isVerified || !trimmedEmail) && styles.buttonDisabled,
              ]}
              activeOpacity={0.85}
              disabled={
                verification.isVerified
                || !trimmedEmail
                || verification.isSending
                || verification.isVerifying
              }
              onPress={handleSend}
            >
              {verification.isSending ? (
                <ActivityIndicator size="small" color={Colors.onPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {verification.isSent ? '재발송' : '인증번호 전송'}
                </Text>
              )}
            </TouchableOpacity>
            {verification.sendErrorMessage && <FieldError message={verification.sendErrorMessage} />}
          </View>

          {/* 2. 인증번호 */}
          {verification.isSent && (
            <View style={styles.sectionGroup}>
              <Text style={styles.label}>인증번호</Text>
              <View style={styles.codeRow}>
                <View style={[styles.inputContainer, styles.flex]}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="인증 번호 6자리 입력"
                    placeholderTextColor={Colors.inputPlaceholder}
                    keyboardType="number-pad"
                    maxLength={6}
                    value={code}
                    onChangeText={handleCodeChange}
                    editable={
                      !verification.isVerified
                      && !verification.isVerifying
                      && !verification.isExpired
                    }
                  />
                </View>
                {!verification.isVerified && (
                  <Text style={[styles.timerText, verification.isExpired && styles.timerExpired]}>
                    {verification.formattedTime}
                  </Text>
                )}
              </View>
              {isVerified && (
                <View style={styles.successContainer}>
                  <Feather name="check-circle" size={14} color={Colors.success} />
                  <Text style={styles.successText}>인증이 완료되었습니다</Text>
                </View>
              )}
              {verification.verifyErrorMessage && (
                <FieldError message={verification.verifyErrorMessage} />
              )}
            </View>
          )}

          {/* 3. 새 비밀번호 — 인증을 마친 뒤에만 */}
          {isVerified && (
            <>
              <NewPasswordFields
                password={newPassword}
                onChangePassword={setNewPassword}
                confirm={confirm}
                onChangeConfirm={setConfirm}
                editable={!isLoading}
              />

              {errorMessage && <FieldError message={errorMessage} />}

              <TouchableOpacity
                style={[styles.primaryButton, (!isFormValid || isLoading) && styles.buttonDisabled]}
                activeOpacity={0.85}
                disabled={!isFormValid || isLoading}
                onPress={handleSubmit}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color={Colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>비밀번호 재설정</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    gap: 28,
  },
  notice: {
    fontFamily: 'Pretendard',
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 20,
    paddingHorizontal: 4,
  },
  sectionGroup: {
    gap: 12,
  },
  label: {
    fontFamily: 'Pretendard',
    fontSize: 11,
    fontWeight: '700',
    color: Colors.formLabel,
    letterSpacing: 1.1,
    lineHeight: 17,
    paddingHorizontal: 4,
  },
  inputContainer: {
    borderRadius: 12,
    backgroundColor: Colors.inputBg,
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
  codeRow: {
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
    color: Colors.error,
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
    color: Colors.success,
    lineHeight: 18,
  },
  primaryButton: {
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: Colors.primary,
  },
  primaryButtonText: {
    fontFamily: 'Pretendard',
    fontSize: 15,
    fontWeight: '700',
    color: Colors.onPrimary,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
