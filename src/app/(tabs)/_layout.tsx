import { Tabs } from 'expo-router/tabs';
import { Text } from 'react-native';

import { colors } from '../../components/ui';

const icon = (emoji: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>;
  };

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Snap', headerShown: false, tabBarIcon: icon('📸') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: icon('🏠') }} />
      <Tabs.Screen name="inbox" options={{ title: 'Approve', tabBarIcon: icon('✅') }} />
      <Tabs.Screen name="chats" options={{ title: 'Chats', tabBarIcon: icon('💬') }} />
      <Tabs.Screen name="profile" options={{ title: 'Me', tabBarIcon: icon('🙂') }} />
    </Tabs>
  );
}
