/**
 * 비밀번호 변경 화면 — 설정 → 비밀번호 변경 (PRD F-01)
 *
 * 현재 비밀번호 + 새 비밀번호 + 새 비밀번호 확인.
 * 성공하면 이 기기를 포함한 모든 기기가 로그아웃되고 로그인 화면으로 간다 (usePasswordChange).
 * 실패(400)는 로그아웃 없이 문구만 보여 준다.
 */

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
import { usePasswordChange } from '@/src/features/auth/hooks';
import { SubHeader } from '@/src/shared/components';

export default function PasswordChangeScreen() {
  const insets = useSafeAreaInsets();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const { changePassword, isLoading, errorMessage, resetError } = usePasswordChange();

  const isFormValid = currentPassword.length > 0 && isNewPasswordReady(newPassword, confirm);

  const handleSubmit = () => {
    if (!isFormValid || isLoading) return;
    resetError();
    changePassword({ currentPassword, newPassword });
  };

  return (
    <View style={styles.container}>
      <SubHeader title="비밀번호 변경" />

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
            비밀번호를 바꾸면 이 기기를 포함한 모든 기기에서 로그아웃돼요.
          </Text>

          <View style={styles.sectionGroup}>
            <Text style={styles.label}>현재 비밀번호</Text>
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.textInput}
                placeholder="현재 비밀번호 입력"
                placeholderTextColor={Colors.inputPlaceholder}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                editable={!isLoading}
              />
            </View>
          </View>

          <NewPasswordFields
            password={newPassword}
            onChangePassword={setNewPassword}
            confirm={confirm}
            onChangeConfirm={setConfirm}
            editable={!isLoading}
          />

          {errorMessage && <FieldError message={errorMessage} />}

          <TouchableOpacity
            style={[styles.submitButton, (!isFormValid || isLoading) && styles.buttonDisabled]}
            activeOpacity={0.85}
            disabled={!isFormValid || isLoading}
            onPress={handleSubmit}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={Colors.onPrimary} />
            ) : (
              <Text style={styles.submitButtonText}>비밀번호 변경</Text>
            )}
          </TouchableOpacity>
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
  submitButton: {
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: Colors.primary,
  },
  submitButtonText: {
    fontFamily: 'Pretendard',
    fontSize: 15,
    fontWeight: '700',
    color: Colors.onPrimary,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
