import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SectionLabel } from './PersonRow';
import { colors } from './ui';

/**
 * A heading with a count, the newest item, and "Show more (n)" for the rest,
 * so long lists don't push everything else down.
 */
export function ShowMore<T>({
  title,
  items,
  render,
}: {
  title: string;
  items: T[];
  render: (item: T) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  const shown = open ? items : items.slice(0, 1);
  return (
    <>
      <View style={s.head}>
        <SectionLabel>{`${title} · ${items.length}`}</SectionLabel>
        {items.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((o) => !o)}
            hitSlop={10}>
            <Text style={s.moreText}>{open ? 'Show less' : 'See all'}</Text>
          </Pressable>
        ) : null}
      </View>
      {shown.map(render)}
    </>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moreText: { color: colors.accent, fontWeight: '700', fontSize: 15, marginTop: 8 },
});
