import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '../lib/haptics';
import { Icon, type IconName } from './Icon';
import { colors, fonts } from './ui';

/**
 * The tabs on a profile (and chats): words ("of me.", "by me.", "rolls.") with a
 * small count. The chosen one gets a lilac highlight that sweeps across it.
 */
export function ProfileTabs<T extends string>({
  options,
  value,
  onChange,
  spread,
  accentCount,
}: {
  options: { value: T; label: string; short: string; count?: number | null; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
  /** Spread the tabs across the full width (first left, last right). */
  spread?: boolean;
  /** Show counts in lilac, like an unread count. */
  accentCount?: boolean;
}) {
  if (options.every((o) => o.icon)) {
    return (
      <View style={[s.row, { gap: 0 }]} accessibilityRole="tablist">
        {options.map((o) => (
          <IconTab
            key={o.value}
            on={o.value === value}
            label={o.label}
            icon={o.icon!}
            count={o.count}
            onPress={() => {
              if (o.value !== value) haptics.select();
              onChange(o.value);
            }}
          />
        ))}
      </View>
    );
  }
  return (
    <View style={[s.row, spread && { justifyContent: 'space-between' }]} accessibilityRole="tablist">
      {options.map((o) => (
        <Tab
          key={o.value}
          on={o.value === value}
          label={o.label}
          short={o.short}
          count={o.count}
          accentCount={accentCount}
          onPress={() => {
            if (o.value !== value) haptics.select();
            onChange(o.value);
          }}
        />
      ))}
    </View>
  );
}

/** An icon with its count; a dark line grows under the chosen one. */
function IconTab({ on, label, icon, count, onPress }: { on: boolean; label: string; icon: IconName; count?: number | null; onPress: () => void }) {
  const grow = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(grow, { toValue: on ? 1 : 0, duration: 380, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [on, grow]);
  const color = on ? colors.text : '#9A9C94';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      style={s.iconTab}>
      <Icon name={icon} size={23} color={color} />
      {count ? <Text style={s.iconCount}>{count}</Text> : null}
      <Animated.View style={[s.iconLine, { transform: [{ scaleX: grow }] }]} />
    </Pressable>
  );
}

function Tab({ on, label, short, count, accentCount, onPress }: { on: boolean; label: string; short: string; count?: number | null; accentCount?: boolean; onPress: () => void }) {
  const sweep = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(sweep, { toValue: on ? 1 : 0, duration: 380, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false }).start();
  }, [on, sweep]);
  const width = sweep.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      hitSlop={6}
      style={s.tab}>
      <View>
        <Animated.View style={[s.highlight, { width }]} />
        <Text style={[s.word, { color: on ? colors.text : '#9A9C94' }]}>
          {short}
          <Text style={[s.dot, { color: on ? '#A99BCB' : 'transparent' }]}>.</Text>
        </Text>
        <Animated.View style={[s.underline, { width }]} />
      </View>
      {count ? <Text style={[s.count, accentCount && { color: '#7A64C0' }]}>{count}</Text> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 22, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: '#E6E0D8' },
  tab: { flexDirection: 'row', alignItems: 'flex-start', gap: 3, paddingTop: 4 },
  highlight: { position: 'absolute', left: -3, bottom: 13, height: 11, borderRadius: 3, backgroundColor: '#DDD3F3' },
  word: { fontFamily: fonts.serifItalic, fontSize: 24, lineHeight: 32, letterSpacing: -0.6, paddingBottom: 8 },
  dot: { fontFamily: fonts.serif },
  count: { color: '#9A9C94', fontSize: 11, fontWeight: '700', marginTop: 4 },
  iconTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 8, paddingBottom: 12 },
  iconCount: { color: '#9A9C94', fontSize: 13, fontWeight: '700' },
  iconLine: { position: 'absolute', left: '22%', right: '22%', bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.text },
  underline: { position: 'absolute', left: 0, bottom: -1, height: 2, backgroundColor: colors.text },
});
