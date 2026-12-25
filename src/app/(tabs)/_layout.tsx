import { useFocusEffect } from 'expo-router';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomTabBar, Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, headerTitleStyle } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { getFollowState, getPendingForMe } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import { Icon, type IconName } from '../../components/Icon';
import { Tour } from '../../components/Tour';
import { TAB_PILL } from '../../components/ui';

/** A tab icon, filled when its tab is open. */
const icon = (name: IconName, filled: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View style={{ alignItems: 'center' }}>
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
      <View style={{ alignItems: 'center' }}>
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
  indicator: { position: 'absolute', left: 0, bottom: 6, width: 16, height: 3, borderRadius: 2, backgroundColor: colors.lilac },
  pill: {
    position: 'absolute',
    left: TAB_PILL.side,
    right: TAB_PILL.side,
    height: TAB_PILL.height,
    borderRadius: 999,
    overflow: 'hidden',
  },
  shadow: {
    position: 'absolute',
    left: TAB_PILL.side,
    right: TAB_PILL.side,
    height: TAB_PILL.height,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  camera: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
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

/**
 * The tab bar: a floating, see-through oval near the bottom of the screen, so the page shows around it.
 * One lilac bar glides to the open tab (hidden on the camera), and on the camera the oval turns dark.
 */
function TabBar(props: BottomTabBarProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bottom = tabPillBottom(insets.bottom);
  const index = props.state.index;
  const onCamera = index === 0;
  const x = useRef(new Animated.Value(index)).current;
  const show = useRef(new Animated.Value(onCamera ? 0 : 1)).current;
  const dark = useRef(new Animated.Value(onCamera ? 1 : 0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(x, { toValue: index, duration: 420, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }),
      Animated.timing(show, { toValue: onCamera ? 0 : 1, duration: 200, useNativeDriver: true }),
      Animated.timing(dark, { toValue: onCamera ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [index, onCamera, x, show, dark]);
  const slot = (width - TAB_PILL.side * 2) / props.state.routes.length;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: TAB_PILL.height + bottom }}>
      <View pointerEvents="none" style={[tab.shadow, { bottom, backgroundColor: colors.bg }]} />
      <View style={[tab.pill, { bottom }]}>
        <BlurView intensity={40} tint={onCamera ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.62)' }]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(30,30,30,0.78)', opacity: dark }]} />
        <BottomTabBar {...props} insets={{ ...props.insets, bottom: 0, left: 0, right: 0 }} />
        <Animated.View
          pointerEvents="none"
          style={[tab.indicator, { opacity: show, transform: [{ translateX: Animated.add(Animated.multiply(x, slot), slot / 2 - 8) }] }]}
        />
      </View>
      {/* The walkthrough gets the whole screen above the bar, so its card can sit at the bottom or up at the top. */}
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', left: TAB_PILL.side, right: TAB_PILL.side, top: -(height - TAB_PILL.height - bottom), bottom: TAB_PILL.height + bottom }}>
        <Tour slot={slot} tabIndex={index} />
      </View>
    </View>
  );
}

/** How far the oval sits above the bottom edge: a little into the home-indicator area, so it takes less room. */
function tabPillBottom(safeBottom: number) {
  return safeBottom > 0 ? Math.max(10, safeBottom - 14) : 12;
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
        tabBarStyle: { backgroundColor: 'transparent', borderTopWidth: 0, elevation: 0, height: TAB_PILL.height, paddingTop: 0, paddingBottom: 0 },
        tabBarItemStyle: { justifyContent: 'center', alignItems: 'center', paddingTop: 0, paddingBottom: 0, height: TAB_PILL.height },
        tabBarIconStyle: { flex: 1 },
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
