import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '../lib/haptics';
import { Icon } from './Icon';
import { colors } from './ui';

export type ProfileTab = 'photos' | 'snapped';
export type ProfileFilter = 'all' | 'razzis' | 'rolls';

const FILTERS: ProfileFilter[] = ['all', 'razzis', 'rolls'];
/** What each tab says: spotted (photos of them, plus their rolls) and snapped (photos they took). */
const TAB_LABEL: Record<ProfileTab, string> = { photos: 'spotted', snapped: 'snapped' };

/**
 * Under a profile's bio: "spotted" (razzis of them and their rolls) and "snapped"
 * (photos they took), with a small filter pill on the right for photos.
 * While rolls are being moved, it shows a hint and a done button instead.
 */
export function ProfileFilterBar({
  tab,
  onTab,
  filter,
  onFilter,
  showFilter = true,
  moving,
  onDoneMoving,
}: {
  tab: ProfileTab;
  onTab: (t: ProfileTab) => void;
  filter: ProfileFilter;
  onFilter: (f: ProfileFilter) => void;
  /** Hidden when there's nothing to filter (no rolls on someone else's profile). */
  showFilter?: boolean;
  moving?: boolean;
  onDoneMoving?: () => void;
}) {
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const pill = useRef<ComponentRef<typeof View>>(null);

  if (moving) {
    return (
      <View style={s.row}>
        <Text style={s.hint}>drag a roll anywhere</Text>
        <Pressable onPress={onDoneMoving} accessibilityRole="button" style={[s.pill, s.pillOn]} hitSlop={8}>
          <Text style={[s.pillText, { color: colors.bg }]}>done</Text>
        </Pressable>
      </View>
    );
  }

  function openMenu() {
    haptics.tap();
    pill.current?.measureInWindow((x, y, w, h) => {
      // measureInWindow gives the pill's place on screen; the menu hangs under it, right edges lined up.
      setMenu({ top: y + h + 6, right: x + w });
    });
  }

  return (
    <View style={s.row}>
      <View style={s.tabs} accessibilityRole="tablist">
        {(['photos', 'snapped'] as const).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            hitSlop={8}
            onPress={() => {
              if (t !== tab) haptics.select();
              onTab(t);
            }}
            style={[s.tab, tab === t && s.tabOn]}>
            <Text style={[s.tabText, tab === t && { color: colors.ink }]}>{TAB_LABEL[t]}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'photos' && showFilter ? (
        <View ref={pill} collapsable={false}>
          <Pressable
            onPress={openMenu}
            accessibilityRole="button"
            accessibilityLabel={`Filter: ${filter}`}
            hitSlop={8}
            style={[s.pill, filter !== 'all' && s.pillOn]}>
            <Icon name="filter" size={12} color={filter !== 'all' ? colors.bg : '#5A5A55'} />
            <Text style={[s.pillText, filter !== 'all' && { color: colors.bg }]}>{filter}</Text>
            <Icon name="chevron-down" size={10} color={filter !== 'all' ? colors.bg : '#5A5A55'} />
          </Pressable>
        </View>
      ) : null}
      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(null)} accessibilityLabel="Close filter" />
        {menu ? (
          <View style={[s.menu, { top: menu.top, left: menu.right - 160 }]}>
            {FILTERS.map((f) => (
              <Pressable
                key={f}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: f === filter }}
                onPress={() => {
                  if (f !== filter) haptics.select();
                  onFilter(f);
                  setMenu(null);
                }}
                style={({ pressed }) => [s.item, f === filter && s.itemOn, pressed && { opacity: 0.7 }]}>
                <Text style={[s.itemText, f === filter && { fontWeight: '600', color: colors.ink }]}>{f}</Text>
                {f === filter ? <Icon name="checkmark" size={14} color={colors.ink} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 12, minHeight: 30 },
  tabs: { flexDirection: 'row', gap: 22 },
  tab: { paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.ink },
  tabText: { fontSize: 14, color: '#9A9C95' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999, backgroundColor: '#ECE7E0', marginTop: -6 },
  pillOn: { backgroundColor: colors.ink },
  pillText: { fontSize: 13, color: '#5A5A55' },
  hint: { fontSize: 12, color: '#8A847C', fontFamily: 'Menlo' },
  menu: {
    position: 'absolute',
    width: 160,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 9 },
  itemOn: { backgroundColor: '#F2EEE8' },
  itemText: { fontSize: 15, color: '#3B3B3B' },
});
