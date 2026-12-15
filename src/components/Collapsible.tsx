import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './ui';

/** A one-line summary that opens to show its list, so long lists don't push everything else down. */
export function Collapsible({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.summary} numberOfLines={1}>
            {summary}
          </Text>
        </View>
        <Text style={s.toggle}>{open ? 'Hide' : 'Show'}</Text>
      </Pressable>
      {open ? <View style={{ marginTop: 8 }}>{children}</View> : null}
    </View>
  );
}

/** "Noor, Ellie and 3 more" */
export function namesSummary(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

const s = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  title: { color: colors.text, fontWeight: '700', fontSize: 15 },
  summary: { color: colors.muted, fontSize: 13, marginTop: 2 },
  toggle: { color: colors.accentText, fontWeight: '700', fontSize: 13 },
});
