import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { colors } from './ui';
import { Icon } from './Icon';

/** The back button on every screen: a left arrow, no "Back" text. */
export function backArrow({ canGoBack }: { canGoBack?: boolean }) {
  if (!canGoBack) return null;
  return (
    <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={12}>
      <Icon name="chevron-back" size={24} color={colors.text} />
    </Pressable>
  );
}
