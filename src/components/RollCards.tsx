import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import type { Roll } from '../lib/api';
import { colors, fonts } from './ui';
import { Handle } from './Mentions';

export function rollMeta(r: Pick<Roll, 'camera' | 'shotDate'>): string {
  return [r.camera, r.shotDate].filter(Boolean).join(' · ');
}

/** Four frames of a roll on a strip of film, with sprocket holes. */
export function FilmStrip({ covers, frameHeight = 66, count = 4, style }: { covers: (string | number)[]; frameHeight?: number; count?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.strip, style]}>
      <Holes />
      <View style={s.frames}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={[s.frame, { height: frameHeight }]}>
            {covers[i] ? <Image source={typeof covers[i] === 'string' ? { uri: covers[i] as string } : (covers[i] as number)} style={StyleSheet.absoluteFill} transition={180} /> : null}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,170,90,0.08)' }]} />
          </View>
        ))}
      </View>
      <Holes />
    </View>
  );
}

function Holes() {
  return (
    <View style={s.holes}>
      {Array.from({ length: 22 }, (_, i) => (
        <View key={i} style={s.hole} />
      ))}
    </View>
  );
}

/** A roll on a profile: the strip, its name and how many photos. */
export function RollCard({ roll, compact }: { roll: Roll; compact?: boolean }) {
  const meta = rollMeta(roll);
  return (
    <Pressable
      onPress={() => router.push(`/roll/${roll.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Open roll ${roll.name || 'untitled'}`}
      style={({ pressed }) => [{ gap: compact ? 4 : 6, opacity: pressed ? 0.85 : 1 }]}>
      <FilmStrip covers={roll.covers} frameHeight={compact ? 35 : 66} />
      <View style={s.nameRow}>
        <Text style={[s.name, compact && { fontSize: 17 }]} numberOfLines={1}>
          {roll.name || 'untitled roll'}
        </Text>
        {compact ? (
          !roll.opened ? <View style={s.newDot} /> : null
        ) : (
          <Text style={s.muted}>{roll.photoCount} photos</Text>
        )}
      </View>
      {compact ? (
        <Text style={s.muted} numberOfLines={1}>
          <Handle username={roll.owner.username} />
          {meta ? ` · ${meta}` : ''}
        </Text>
      ) : meta ? (
        <Text style={[s.muted, { marginTop: -4 }]}>{meta}</Text>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  strip: { backgroundColor: '#1F1D1B', borderRadius: 6, paddingHorizontal: 4, overflow: 'hidden' },
  holes: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 2 },
  hole: { width: 5, height: 4, borderRadius: 1, backgroundColor: 'rgba(245,242,238,0.75)' },
  frames: { flexDirection: 'row', gap: 3 },
  frame: { flex: 1, borderRadius: 2, overflow: 'hidden', backgroundColor: '#3A3632' },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingHorizontal: 2 },
  name: { flexShrink: 1, fontFamily: fonts.serifItalic, fontSize: 24, color: colors.text },
  muted: { color: colors.muted, fontSize: 13, paddingHorizontal: 2 },
  newDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#7A64C0', alignSelf: 'center' },
});

/** On your own profile before you've made a roll: a blank roll that opens "make a roll". */
export function FirstRollCard() {
  return (
    <Pressable
      onPress={() => router.push('/new-roll')}
      accessibilityRole="button"
      accessibilityLabel="Create your first roll"
      style={({ pressed }) => [{ gap: 6, opacity: pressed ? 0.85 : 1 }]}>
      <FilmStrip covers={[]} frameHeight={66} />
      <View style={s.nameRow}>
        <Text style={s.name} numberOfLines={1}>
          create your first roll
        </Text>
      </View>
    </Pressable>
  );
}

/** Shown in the feed when there are no rolls this week: a faded strip of sample photos. */
const SAMPLE = [
  require('../../assets/welcome/snow.jpg'),
  require('../../assets/welcome/garden.jpg'),
  require('../../assets/welcome/hike.jpg'),
  require('../../assets/welcome/party.jpg'),
  require('../../assets/welcome/trail.jpg'),
];

/** "rolls this week": new rolls from people you follow, side by side. Opened ones go grey at the back. */
export function RollsShelf({ rolls, emptyTitle = 'no new rolls' }: { rolls: Roll[] | null; emptyTitle?: string }) {
  if (rolls === null) return null;
  const fresh = rolls.filter((r) => !r.opened).length;
  return (
    <View style={{ gap: 10, marginHorizontal: -20 }}>
      <View style={[s.nameRow, { justifyContent: 'flex-start', paddingHorizontal: 20 }]}>
        <Text style={[s.name, { fontSize: 19 }]}>{rolls.length ? 'rolls this week' : emptyTitle}</Text>
        {fresh ? <Text style={s.muted}>{fresh} new</Text> : null}
      </View>
      {rolls.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
          {rolls.map((r) => (
            <View key={r.id} style={{ width: 156, opacity: r.opened ? 0.5 : 1 }}>
              <RollCard roll={r} compact />
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={{ paddingHorizontal: 20, opacity: 0.55 }}>
          <FilmStrip covers={SAMPLE} count={5} frameHeight={38} />
        </View>
      )}
    </View>
  );
}
