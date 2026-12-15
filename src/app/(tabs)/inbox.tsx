import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Collapsible, namesSummary } from '../../components/Collapsible';
import { PersonRow, SectionLabel, SmallButton } from '../../components/PersonRow';
import { Body, Button, colors, ErrorText } from '../../components/ui';
import {
  acceptFollower,
  decidePhoto,
  follow,
  getFollowState,
  getPendingForMe,
  removeFollower,
  type FollowState,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';

/** Follow requests, people to follow back, and photos of me waiting for approval. */
export default function Inbox() {
  const myId = useMyId();
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [follows, setFollows] = useState<FollowState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, f] = await Promise.all([getPendingForMe(myId), getFollowState(myId)]);
      setPhotos(p);
      setFollows(f);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const requests = follows?.requests ?? [];
  const followBack = follows?.followBack ?? [];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <ErrorText error={error} />

      {requests.length > 0 ? (
        <Collapsible
          title={`Follow requests · ${requests.length}`}
          summary={namesSummary(requests.map((p) => p.display_name || p.username))}>
          {requests.map((p) => (
            <PersonRow key={p.id} person={p}>
              <SmallButton
                label="Decline"
                kind="quiet"
                disabled={!!busy}
                onPress={() => run(p.id, () => removeFollower(myId, p.id))}
              />
              <SmallButton label="Accept" disabled={!!busy} onPress={() => run(p.id, () => acceptFollower(myId, p.id))} />
            </PersonRow>
          ))}
        </Collapsible>
      ) : null}

      {followBack.length > 0 ? (
        <Collapsible
          title={`New followers · ${followBack.length}`}
          summary={`${namesSummary(followBack.map((p) => p.display_name || p.username))} followed you`}>
          {followBack.map((p) => (
            <PersonRow key={p.id} person={p} note="follows you">
              <SmallButton label="Follow back" disabled={!!busy} onPress={() => run(p.id, () => follow(myId, p.id))} />
            </PersonRow>
          ))}
        </Collapsible>
      ) : null}

      <SectionLabel>Photos of you</SectionLabel>
      {photos && photos.length === 0 ? (
        <Body muted>No photos waiting. When someone snaps you, it lands here first.</Body>
      ) : null}
      {photos === null ? <Body muted>Loading…</Body> : null}
      <View style={{ gap: 16 }}>
        {(photos ?? []).map((item) => (
          <View key={item.photoId} style={s.card}>
            {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={s.image} /> : null}
            <Text style={s.by}>Taken by @{item.photographer.username}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Decline"
                  kind="secondary"
                  onPress={() => run(item.photoId, () => decidePhoto(item.photoId, 'declined'))}
                  disabled={!!busy}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Add to profile"
                  onPress={() => run(item.photoId, () => decidePhoto(item.photoId, 'approved'))}
                  busy={busy === item.photoId}
                />
              </View>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 12, gap: 10 },
  image: { width: '100%', aspectRatio: 3 / 4, borderRadius: 10 },
  by: { color: colors.text, fontWeight: '700' },
});
