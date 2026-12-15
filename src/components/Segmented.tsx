import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './ui';

/** Two or three tabs in a rounded pill, e.g. "Photos of me" / "Taken by me". */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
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
            onPress={() => onChange(o.value)}
            style={[s.item, on && s.itemOn]}>
            <Text style={[s.text, on && { color: colors.primaryText }]}>{o.label}</Text>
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
});
