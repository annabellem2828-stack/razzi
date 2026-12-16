import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './ui';

/**
 * Two or three tabs in a rounded pill. Each shows its label, or, when given an
 * icon, the icon and a count (the label is still read out by VoiceOver).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: ComponentProps<typeof Ionicons>['name']; count?: number | string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.wrap} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.icon ? (o.count ? `${o.label}, ${o.count}` : o.label) : undefined}
            onPress={() => onChange(o.value)}
            style={[s.item, on && s.itemOn]}>
            {o.icon ? (
              <View style={s.iconRow}>
                <Ionicons name={o.icon} size={17} color={on ? colors.primaryText : colors.muted} />
                {/* No number at all when there are none (or while loading). */}
                {o.count ? <Text style={[s.count, on && { color: colors.primaryText }]}>{o.count}</Text> : null}
              </View>
            ) : (
              <Text style={[s.text, on && { color: colors.primaryText }]}>{o.label}</Text>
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
  itemOn: { backgroundColor: colors.bg },
  text: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  count: { color: colors.muted, fontWeight: '800', fontSize: 15 },
});
