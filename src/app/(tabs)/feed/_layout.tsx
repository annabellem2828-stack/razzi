import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { Pressable } from 'react-native';

import { backArrow } from '../../../components/BackArrow';
import { colors } from '../../../components/ui';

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
        headerLeft: backArrow,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Screen
        name="index"
        options={{
          title: 'Feed',
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/search')}
              accessibilityLabel="Search people"
              hitSlop={10}
              style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="search" size={18} color={colors.accentText} />
            </Pressable>
          ),
        }}
      />
      <Stack.Screen name="user/[username]" options={{ title: '' }} />
    </Stack>
  );
}
