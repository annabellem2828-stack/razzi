import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { colors } from './ui';

/** The back button on every screen: a left arrow, no "Back" text. */
export function backArrow({ canGoBack }: { canGoBack?: boolean }) {
  if (!canGoBack) return null;
  return (
    <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={12}>
      <Ionicons name="arrow-back" size={24} color={colors.text} />
    </Pressable>
  );
}
