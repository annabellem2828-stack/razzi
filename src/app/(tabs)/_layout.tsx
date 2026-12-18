import { useFocusEffect } from 'expo-router';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Tabs } from 'expo-router/tabs';
import { Text, View } from 'react-native';

import { colors, headerTitleStyle } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { getFollowState, getPendingForMe } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import { Icon, type IconName } from '../../components/Icon';

const icon = (name: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    const n = focused ? (name.replace('-outline', '') as IconName) : name;
    return <Icon name={n} size={24} color={focused ? colors.accent : colors.muted} />;
  };

/** Approve tab icon: the number waiting inside a circle, or a check mark when nothing is waiting. */
function approveIcon(count: number) {
  return function ApproveIcon({ focused }: { focused: boolean }) {
    const c = focused ? colors.accent : colors.muted;
    if (!count) return <Icon name={focused ? 'checkmark-circle' : 'checkmark-circle-outline'} size={24} color={c} />;
    return (
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c, fontSize: count > 9 ? 9 : 12, fontWeight: '800' }}>{count > 99 ? '99+' : count}</Text>
      </View>
    );
  };
}

/** Number shown on the Approve tab: follow requests plus photos waiting for you. */
function useApproveCount() {
  const myId = useMyId();
  const [count, setCount] = useState(0);
  const refresh = useCallback(() => {
    Promise.all([getPendingForMe(myId), getFollowState(myId)]).then(
      ([photos, follows]) => setCount(photos.length + follows.requests.length),
      () => {},
    );
  }, [myId]);
  useFocusEffect(refresh);
  useEffect(() => {
    const t = setInterval(refresh, 60_000);
    return () => clearInterval(t);
  }, [refresh]);
  return { count, refresh };
}

export default function TabLayout() {
  const approve = useApproveCount();
  return (
    <Tabs
      screenListeners={{ focus: approve.refresh, tabPress: haptics.select }}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle,
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopWidth: 0, elevation: 0, height: 88, paddingTop: 8 },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarShowLabel: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Snap', headerShown: false, tabBarIcon: icon('camera-outline') }} />
      <Tabs.Screen name="inbox" options={{ title: 'Approve', tabBarIcon: approveIcon(approve.count) }} />
      <Tabs.Screen
        name="feed"
        // Feed has its own stack, so a profile opened from it stays here when you switch tabs.
        options={{ title: 'Feed', headerShown: false, tabBarIcon: icon('home-outline') }}
      />
      <Tabs.Screen name="chats" options={{ title: 'Chats', tabBarIcon: icon('chatbubbles-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Me', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
