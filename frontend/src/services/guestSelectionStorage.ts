import AsyncStorage from '@react-native-async-storage/async-storage';

const GUEST_SELECTION_KEY = 'cathori.auth.guest-selected';

export async function saveGuestSelection(): Promise<string> {
  const selection = `guest:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  await AsyncStorage.setItem(GUEST_SELECTION_KEY, selection);
  return selection;
}

export async function getGuestSelection(): Promise<string | null> {
  const selection = await AsyncStorage.getItem(GUEST_SELECTION_KEY);
  // 기존 버전에서 저장한 게스트 선택도 복원한다.
  return selection === 'true' || selection?.startsWith('guest:') ? selection : null;
}

export async function clearGuestSelection(): Promise<void> {
  await AsyncStorage.removeItem(GUEST_SELECTION_KEY);
}
