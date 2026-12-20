import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '../lib/haptics';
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
  options: { value: T; label: string; short: string; count?: number | null }[];
  value: T;
  onChange: (v: T) => void;
  /** Spread the tabs across the full width (first left, last right). */
  spread?: boolean;
  /** Show counts in lilac, like an unread count. */
  accentCount?: boolean;
}) {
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
  underline: { position: 'absolute', left: 0, bottom: -1, height: 2, backgroundColor: colors.text },
});
