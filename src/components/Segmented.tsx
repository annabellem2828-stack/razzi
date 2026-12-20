import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '../lib/haptics';

import { colors } from './ui';
import { Icon, type IconName } from './Icon';

/**
 * Two or three tabs in a rounded pill. Each shows its label, or, when given an
 * icon, the icon and a count (the label is still read out by VoiceOver).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: IconName; count?: number | string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: index, duration: 340, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [index, x]);
  const itemW = w ? (w - 8) / options.length : 0;
  return (
    <View style={s.wrap} accessibilityRole="tablist" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {itemW ? (
        <Animated.View
          pointerEvents="none"
          style={[s.knob, { width: itemW, transform: [{ translateX: Animated.multiply(x, itemW) }] }]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.icon ? (o.count ? `${o.label}, ${o.count}` : o.label) : undefined}
            onPress={() => {
              if (!on) haptics.select();
              onChange(o.value);
            }}
            style={s.item}>
            {o.icon ? (
              <View style={s.iconRow}>
                <Icon name={o.icon} size={17} color={on ? colors.primaryText : colors.muted} />
                {/* No number at all when there are none (or while loading). */}
                {o.count ? <Text style={[s.count, on && { color: colors.primaryText }]}>{o.count}</Text> : null}
              </View>
            ) : (
              <View style={s.iconRow}>
                <Text style={[s.text, on && { color: colors.primaryText }]}>{o.label}</Text>
                {o.count !== undefined && o.count !== '' ? (
                  <View style={s.pill}>
                    <Text style={s.pillText}>{o.count}</Text>
                  </View>
                ) : null}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 14, padding: 4 },
  item: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 11, minHeight: 40 },
  knob: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 11, backgroundColor: colors.bg, shadowColor: '#1D1F1A', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  text: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  count: { color: colors.muted, fontWeight: '800', fontSize: 15 },
  pill: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: '#7A64C0', alignItems: 'center', justifyContent: 'center' },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
