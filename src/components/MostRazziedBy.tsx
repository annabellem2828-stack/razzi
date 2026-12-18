import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getAvatarUrl, getProfilePhotos } from '../lib/api';
import type { Profile } from '../lib/types';
import { colors } from './ui';

type Top = { person: Profile; count: number; avatar: string | null };

/** "most razzied by @sam, @maya + 3": the people who've snapped this profile most, with their pictures stacked. */
export function MostRazziedBy({ userId, reloadKey }: { userId: string; reloadKey?: unknown }) {
  const [top, setTop] = useState<Top[] | null>(null);
  const [others, setOthers] = useState(0);

  useEffect(() => {
    let live = true;
    (async () => {
      const photos = await getProfilePhotos(userId);
      const counts = new Map<string, Top>();
      for (const p of photos) {
        if (p.photographer.id === userId) continue;
        const cur = counts.get(p.photographer.id);
        if (cur) cur.count += 1;
        else counts.set(p.photographer.id, { person: p.photographer, count: 1, avatar: null });
      }
      const ranked = [...counts.values()].sort((a, b) => b.count - a.count);
      const firstThree = await Promise.all(
        ranked.slice(0, 3).map(async (t) => ({ ...t, avatar: await getAvatarUrl(t.person).catch(() => null) })),
      );
      if (!live) return;
      setTop(firstThree);
      setOthers(Math.max(0, ranked.length - 2));
    })().catch(() => live && setTop([]));
    return () => {
      live = false;
    };
  }, [userId, reloadKey]);

  if (!top || top.length === 0) return null;
  const named = top.slice(0, 2);

  return (
    <View style={s.row}>
      <View style={[s.stack, { width: 34 + (top.length - 1) * 22 }]}>
        {top.map((t, i) => (
          <View key={t.person.id} style={[s.face, { left: i * 22, zIndex: 3 - i }]}>
            {t.avatar ? (
              <Image source={{ uri: t.avatar }} style={StyleSheet.absoluteFill} transition={180} />
            ) : (
              <Text style={s.initial}>{(t.person.display_name || t.person.username).slice(0, 1).toUpperCase()}</Text>
            )}
          </View>
        ))}
      </View>
      <Text style={s.text} numberOfLines={1}>
        most razzied by{' '}
        {named.map((t, i) => (
          <Text key={t.person.id}>
            {i > 0 ? ', ' : ''}
            <Text style={s.name} onPress={() => router.push(`/user/${t.person.username}`)}>
              @{t.person.username}
            </Text>
          </Text>
        ))}
        {others > 0 ? ` + ${others}` : ''}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stack: { height: 38 },
  face: {
    position: 'absolute',
    top: 0,
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.bg,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: colors.primaryText, fontWeight: '800' },
  text: { flex: 1, color: colors.muted, fontSize: 15 },
  name: { color: colors.ink, fontWeight: '700' },
});
