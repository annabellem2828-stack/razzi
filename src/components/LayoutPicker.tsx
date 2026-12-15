import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PROFILE_LAYOUTS, type ProfileLayout } from '../lib/types';
import { colors } from './ui';

/** Grid / Big / Stack buttons for choosing how a profile shows photos. */
export function LayoutPicker({ value, onChange }: { value: ProfileLayout; onChange: (v: ProfileLayout) => void }) {
  return (
    <View style={s.row}>
      <Text style={s.label}>Layout</Text>
      {PROFILE_LAYOUTS.map((l) => {
        const on = l.value === value;
        return (
          <Pressable
            key={l.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(l.value)}
            style={[s.pill, on && s.pillOn]}>
            <Text style={[s.pillText, on && { color: colors.primaryText }]}>{l.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  pill: { backgroundColor: colors.card, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, minHeight: 40 },
  pillOn: { backgroundColor: colors.primary },
  pillText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
});
