import { useFocusEffect } from 'expo-router';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomTabBar, Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, headerTitleStyle } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { getFollowState, getPendingForMe } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import { Icon, type IconName } from '../../components/Icon';
import { Tour } from '../../components/Tour';

/** A tab icon, filled when its tab is open. */
const icon = (name: IconName, filled: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View style={{ alignItems: 'center', gap: 4, paddingTop: 6 }}>
        <Icon name={focused ? filled : name} size={24} color={focused ? colors.ink : colors.muted} />
      </View>
    );
  };

/** The camera tab: a black circle that stands out, like a shutter. */
function CameraTabIcon({ focused }: { focused: boolean }) {
  return (
    <View style={[tab.camera, focused && tab.cameraOn]}>
      <Icon name="camera-outline" size={22} color="#FFFFFF" />
    </View>
  );
}

/** Inbox tab: a tray, with a lilac count of what's waiting for you. */
function inboxIcon(count: number) {
  return function InboxIcon({ focused }: { focused: boolean }) {
    return (
      <View style={{ alignItems: 'center', gap: 4, paddingTop: 6 }}>
        <View>
          <Icon name={focused ? 'file-tray' : 'file-tray-outline'} size={24} color={focused ? colors.ink : colors.muted} />
          {count ? (
            <View style={tab.badge}>
              <Text style={tab.badgeText}>{count > 99 ? '99+' : count}</Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  };
}

const tab = StyleSheet.create({
  indicator: { position: 'absolute', left: 0, bottom: 42, width: 18, height: 4, borderRadius: 2, backgroundColor: colors.lilac },
  camera: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    borderWidth: 3,
    borderColor: colors.bg,
  },
  cameraOn: { borderColor: colors.primary },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.lilac,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});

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

/** The tab bar, with one lilac bar that glides to the open tab (hidden on the camera). */
function TabBar(props: BottomTabBarProps) {
  const { width } = useWindowDimensions();
  const index = props.state.index;
  const x = useRef(new Animated.Value(index)).current;
  const show = useRef(new Animated.Value(index === 0 ? 0 : 1)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(x, { toValue: index, duration: 420, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }),
      Animated.timing(show, { toValue: index === 0 ? 0 : 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [index, x, show]);
  // On the camera the bar fades to black, so it reads as one piece with the viewfinder.
  const dark = useRef(new Animated.Value(index === 0 ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(dark, { toValue: index === 0 ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [index, dark]);
  const slot = width / props.state.routes.length;
  const [barHeight, setBarHeight] = useState(0);
  return (
    <Animated.View onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)} style={{ backgroundColor: dark.interpolate({ inputRange: [0, 1], outputRange: [colors.bg, '#141414'] }) }}>
      <BottomTabBar {...props} />
      <Animated.View
        pointerEvents="none"
        style={[tab.indicator, { opacity: show, transform: [{ translateX: Animated.add(Animated.multiply(x, slot), slot / 2 - 9) }] }]}
      />
      <Tour slot={slot} barHeight={barHeight} />
    </Animated.View>
  );
}

export default function TabLayout() {
  const approve = useApproveCount();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenListeners={{ focus: approve.refresh, tabPress: haptics.select }}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle,
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: 'transparent', borderTopWidth: 0, elevation: 0, height: 88, paddingTop: 8 },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarShowLabel: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Snap', headerShown: false, tabBarIcon: CameraTabIcon }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', headerShown: false, tabBarIcon: inboxIcon(approve.count) }} />
      <Tabs.Screen
        name="feed"
        // Feed has its own stack, so a profile opened from it stays here when you switch tabs.
        options={{ title: 'Feed', headerShown: false, tabBarIcon: icon('home-outline', 'home') }}
      />
      <Tabs.Screen name="chats" options={{ title: 'Chats', headerShown: false, tabBarIcon: icon('chatbubble-outline', 'chatbubble') }} />
      <Tabs.Screen name="profile" options={{ title: 'Me', headerShown: false, tabBarIcon: icon('person-outline', 'person') }} />
    </Tabs>
  );
}
