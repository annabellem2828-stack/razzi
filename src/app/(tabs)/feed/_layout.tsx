import { Stack } from 'expo-router';

import { backArrow } from '../../../components/BackArrow';
import { colors, headerTitleStyle } from '../../../components/ui';

/**
 * The Feed tab's own stack. Profiles opened from the feed stay inside this tab, so
 * leaving for another tab and coming back puts you where you were. Tapping the Feed
 * tab again goes back to the feed page you were on (and once more, to Friends).
 */
export default function FeedStack() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle,
        headerShadowVisible: false,
        headerLeft: backArrow,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Screen name="index" options={{ title: 'Feed', headerShown: false }} />
      <Stack.Screen name="user/[username]" options={{ title: '' }} />
    </Stack>
  );
}
