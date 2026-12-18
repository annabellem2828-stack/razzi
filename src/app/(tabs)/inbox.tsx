import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Caption } from '../../components/Caption';

import { PersonRow, SectionLabel, SmallButton } from '../../components/PersonRow';
import { ShowMore } from '../../components/ShowMore';
import { Body, Button, colors, ErrorText } from '../../components/ui';
import {
  acceptFollower,
  approvePhoto,
  decidePhoto,
  declineText,
  getDeclines,
  type Decline,
  follow,
  getFollowState,
  getPendingForMe,
  removeFollower,
  type FollowState,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';
import { VideoClip } from '../../components/Video';
import { haptics } from '../../lib/haptics';

/** Follow requests, people to follow back, photos of me waiting for approval, and decline updates. */
export default function Inbox() {
  const myId = useMyId();
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [follows, setFollows] = useState<FollowState | null>(null);
  const [declines, setDeclines] = useState<Decline[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, f, d] = await Promise.all([getPendingForMe(myId), getFollowState(myId), getDeclines()]);
      setPhotos(p);
      setFollows(f);
      setDeclines(d);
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
    haptics.tap();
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

  /** The ▾ next to Add to profile: more ways to add. */
  function addMenu(item: ProfilePhoto) {
    const addPlain = () => run(item.photoId, () => approvePhoto(item.photoId, true));
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Add without caption', 'Cancel'], cancelButtonIndex: 1 },
        (i) => i === 0 && addPlain(),
      );
    } else {
      Alert.alert('Add to profile', undefined, [
        { text: 'Add without caption', onPress: addPlain },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }

  const requests = follows?.requests ?? [];
  const followBack = follows?.followBack ?? [];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <ErrorText error={error} />

      <ShowMore
        title="Follow requests"
        items={requests}
        render={(p) => (
          <PersonRow key={p.id} person={p} plain onPress={() => router.push(`/user/${p.username}`)}>
            <SmallButton
              label="Decline"
              kind="quiet"
              disabled={!!busy}
              onPress={() => run(p.id, () => removeFollower(myId, p.id))}
            />
            <SmallButton label="Accept" disabled={!!busy} onPress={() => run(p.id, () => acceptFollower(myId, p.id))} />
          </PersonRow>
        )}
      />

      <ShowMore
        title="New followers"
        items={followBack}
        render={(p) => (
          <PersonRow key={p.id} person={p} note="follows you" plain onPress={() => router.push(`/user/${p.username}`)}>
            <SmallButton label="Follow back" disabled={!!busy} onPress={() => run(p.id, () => follow(myId, p.id))} />
          </PersonRow>
        )}
      />

      <SectionLabel>Photos of you</SectionLabel>
      {photos && photos.length === 0 ? (
        <Body muted>No photos waiting. When someone snaps you, it lands here first.</Body>
      ) : null}
      {photos === null ? <Body muted>Loading…</Body> : null}
      <View style={{ gap: 16 }}>
        {(photos ?? []).map((item) => (
          <View key={item.photoId} style={s.card}>
            {item.mediaType === 'video' && item.videoUrl ? (
              <VideoClip uri={item.videoUrl} durationMs={item.durationMs} style={s.image} />
            ) : item.imageUrl ? (
              <Image transition={180} source={{ uri: item.imageUrl }} style={s.image} />
            ) : null}
            <Text style={s.by}>Taken by @{item.photographer.username}</Text>
            {item.caption ? <Caption people={[item.subject]} caption={item.caption} /> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Decline"
                  kind="secondary"
                  onPress={() => run(item.photoId, () => decidePhoto(item.photoId, 'declined'))}
                  disabled={!!busy}
                />
              </View>
              <View style={{ flex: 1.3, flexDirection: 'row', gap: 2 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Add to profile"
                    onPress={() => run(item.photoId, () => approvePhoto(item.photoId, false))}
                    busy={busy === item.photoId}
                  />
                </View>
                {item.caption ? (
                  <Pressable
                    onPress={() => addMenu(item)}
                    disabled={!!busy}
                    accessibilityLabel="More ways to add"
                    style={s.more}>
                    <Text style={{ color: colors.primaryText, fontWeight: '800' }}>▾</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        ))}
      </View>

      <ShowMore
        title="Updates"
        items={declines}
        render={(d) => (
          <PersonRow
            key={`${d.photoId}:${d.subject.id}`}
            person={d.photographer.id === myId ? d.subject : d.photographer}
            note={`${declineText(d, myId)} · ${new Date(d.decidedAt).toLocaleDateString()}`}
            plain
          />
        )}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 12, gap: 10 },
  image: { width: '100%', aspectRatio: 3 / 4, borderRadius: 10 },
  by: { color: colors.text, fontWeight: '700' },
  more: { width: 44, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
