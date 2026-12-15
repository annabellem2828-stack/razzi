import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, colors, ErrorText, Screen } from '../../components/ui';
import { getFeed } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

/** New photos added to the profiles of people I follow. */
export default function Feed() {
  const myId = useMyId();
  const [items, setItems] = useState<ProfilePhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await getFeed(myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen>
      <ErrorText error={error} />
      <FlatList
        data={items ?? []}
        keyExtractor={(p) => `${p.photoId}:${p.subject.id}`}
        refreshing={items === null}
        onRefresh={load}
        contentContainerStyle={{ gap: 20 }}
        ListEmptyComponent={
          <Body muted>{items === null ? 'Loading…' : 'Quiet in here. Follow people and snap them to get things going.'}</Body>
        }
        renderItem={({ item }) => (
          <View style={{ gap: 8 }}>
            <Pressable onPress={() => router.push(`/user/${item.subject.username}`)}>
              <Text style={s.who}>
                @{item.subject.username}
                <Text style={s.meta}>
                  {'  '}by @{item.photographer.username} · {timeAgo(item.takenAt)}
                </Text>
              </Text>
            </Pressable>
            {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={s.image} /> : null}
          </View>
        )}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  who: { color: colors.text, fontWeight: '800', fontSize: 16 },
  meta: { color: colors.muted, fontWeight: '400', fontSize: 14 },
  image: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: colors.card },
});
