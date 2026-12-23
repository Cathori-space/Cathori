/**
 * 새 비밀번호 + 새 비밀번호 확인 입력 — 회원가입·비밀번호 변경·재설정 화면 공용
 *
 * 입력하는 동안 규칙 충족 여부와 확인 일치 여부를 바로 보여 준다 (PRD F-03 P1).
 * 회원가입은 showConfirmation={false}로 확인 입력을 숨긴다.
 */

import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors } from '@/src/constants/colors';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_RULE_ERROR,
  PASSWORD_RULE_TEXT,
  isValidPassword,
} from '@/src/features/auth/passwordPolicy';

type NewPasswordFieldsProps = {
  password: string;
  onChangePassword: (text: string) => void;
  editable?: boolean;
} & (
  | { showConfirmation: false; confirm?: never; onChangeConfirm?: never }
  | { showConfirmation?: true; confirm: string; onChangeConfirm: (text: string) => void }
);

/** 새 비밀번호가 규칙을 지키고 확인 칸과 같은지 */
export const isNewPasswordReady = (password: string, confirm: string) =>
  isValidPassword(password) && password === confirm;

export function NewPasswordFields({
  password,
  onChangePassword,
  confirm = '',
  onChangeConfirm,
  showConfirmation = true,
  editable = true,
}: NewPasswordFieldsProps) {
  const showRuleError = password.length > 0 && !isValidPassword(password);
  const showMismatch = showConfirmation && confirm.length > 0 && confirm !== password;

  return (
    <View style={styles.sectionGroup}>
      <Text style={styles.label}>새 비밀번호</Text>
      <Text style={styles.rule}>• {PASSWORD_RULE_TEXT}</Text>
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          placeholder="새 비밀번호 입력"
          placeholderTextColor={Colors.inputPlaceholder}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={PASSWORD_MAX_LENGTH + 1}
          value={password}
          onChangeText={onChangePassword}
          editable={editable}
        />
      </View>
      {showRuleError && <FieldError message={PASSWORD_RULE_ERROR} />}

      {showConfirmation && (
        <>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="새 비밀번호 확인"
              placeholderTextColor={Colors.inputPlaceholder}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={PASSWORD_MAX_LENGTH + 1}
              value={confirm}
              onChangeText={onChangeConfirm}
              editable={editable}
            />
          </View>
          {showMismatch && <FieldError message="새 비밀번호가 서로 달라요." />}
        </>
      )}
    </View>
  );
}

/** 입력칸 아래 오류 한 줄 — 비밀번호 화면 공용 */
export function FieldError({ message }: { message: string }) {
  return (
    <View style={styles.errorContainer}>
      <Feather name="alert-circle" size={14} color={Colors.error} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  rule: {
    fontFamily: 'Pretendard',
    fontSize: 12,
    color: Colors.formLabel,
    lineHeight: 18,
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
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  errorText: {
    flex: 1,
    fontFamily: 'Pretendard',
    fontSize: 13,
    fontWeight: '500',
    color: Colors.error,
    lineHeight: 18,
  },
});
