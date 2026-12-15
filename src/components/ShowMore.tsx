import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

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
      <SectionLabel>{`${title} · ${items.length}`}</SectionLabel>
      {shown.map(render)}
      {items.length > 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((o) => !o)}
          style={s.more}>
          <Text style={s.moreText}>{open ? 'Show less' : `Show more (${items.length - 1})`}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  more: { alignSelf: 'flex-start', paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
  moreText: { color: colors.accent, fontWeight: '700', fontSize: 14 },
});
