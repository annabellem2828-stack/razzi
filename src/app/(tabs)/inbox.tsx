import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, View } from 'react-native';

import { Body, Button, colors, ErrorText, Screen } from '../../components/ui';
import { decidePhoto, getPendingForMe } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';

/** Photos friends took of me. Nothing reaches my profile until I approve it. */
export default function Inbox() {
  const myId = useMyId();
  const [items, setItems] = useState<ProfilePhoto[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await getPendingForMe(myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function decide(p: ProfilePhoto, decision: 'approved' | 'declined') {
    setBusy(p.photoId);
    setError(null);
    try {
      await decidePhoto(p.photoId, decision);
      setItems((cur) => (cur ?? []).filter((x) => x.photoId !== p.photoId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <ErrorText error={error} />
      <FlatList
        data={items ?? []}
        keyExtractor={(p) => p.photoId}
        refreshing={items === null}
        onRefresh={load}
        contentContainerStyle={{ gap: 16 }}
        ListEmptyComponent={
          <Body muted>{items === null ? 'Loading…' : 'Nothing to approve. When a friend snaps you, it lands here first.'}</Body>
        }
        renderItem={({ item }) => (
          <View style={s.card}>
            {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={s.image} /> : null}
            <Text style={s.by}>📸 by @{item.photographer.username}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label="Decline" kind="secondary" onPress={() => decide(item, 'declined')} disabled={!!busy} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Add to my profile" onPress={() => decide(item, 'approved')} busy={busy === item.photoId} />
              </View>
            </View>
          </View>
        )}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 12, gap: 10 },
  image: { width: '100%', aspectRatio: 3 / 4, borderRadius: 10 },
  by: { color: colors.text, fontWeight: '700' },
});
