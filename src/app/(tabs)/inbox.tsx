import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Caption } from '../../components/Caption';

import { PersonRow, SectionLabel, SmallButton } from '../../components/PersonRow';
import { ShowMore } from '../../components/ShowMore';
import { Body, Button, colors, ErrorText, PageTitle, TAB_SPACE } from '../../components/ui';
import { timeAgo } from '../../lib/time';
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
import { RazziMedia } from '../../components/FilmLook';
import { CaughtUp } from '../../components/CaughtUp';
import { FadeTop } from '../../components/FadeTop';
import { FilmReel } from '../../components/FilmReel';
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
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <PageTitle title="inbox" />
    <View style={{ flex: 1 }}>
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: TAB_SPACE }}>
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

      {/* The big graphic only when there's nothing at all; otherwise just the small words. */}
      {photos && photos.length === 0 && !requests.length && !followBack.length && !declines.length ? (
        <CaughtUp />
      ) : (
        <>
          <SectionLabel>Photos of you</SectionLabel>
          {photos && photos.length === 0 ? <CaughtUp small /> : null}
        </>
      )}
      {photos === null ? <View style={{ paddingTop: 30 }}><FilmReel /></View> : null}
      <View style={{ gap: 16 }}>
        {(photos ?? []).map((item) => (
          <View key={item.photoId} style={s.card}>
            <RazziMedia item={item} style={s.image} />
            <View style={s.byRow}>
              <Text style={s.by} onPress={() => router.push(`/user/${item.photographer.username}`)}>
                taken by <Text style={s.byName}>@{item.photographer.username}</Text>
              </Text>
              <Text style={s.when}>{timeAgo(item.takenAt)}</Text>
            </View>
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
                    <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>▾</Text>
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
            wrapNote
          />
        )}
      />
    </ScrollView>
    <FadeTop />
    </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#FBFAF8', borderRadius: 26, padding: 12, gap: 10, borderWidth: 1, borderColor: '#ECE7E0' },
  image: { width: '100%', aspectRatio: 4 / 5, borderRadius: 18 },
  byRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 },
  by: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 24, color: colors.ink },
  byName: { color: colors.accent },
  when: { color: colors.muted, fontSize: 13 },
  more: { width: 48, borderRadius: 999, backgroundColor: colors.lilac, alignItems: 'center', justifyContent: 'center' },
});
