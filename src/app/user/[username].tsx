import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Segmented } from '../../components/Segmented';
import { Button, colors, ErrorText, Screen } from '../../components/ui';
import {
  blockUser,
  follow,
  getProfileByUsername,
  getProfilePhotos,
  getRelation,
  getRelationship,
  getTakenBy,
  reportPhoto,
  unfollow,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Profile, ProfilePhoto, Relationship } from '../../lib/types';

type Section = 'of' | 'by';

/** Someone's profile: photos others took of them, and photos they took. */
export default function UserProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const myId = useMyId();
  const [user, setUser] = useState<Profile | null>(null);
  const [relation, setRelation] = useState<'none' | 'pending' | 'accepted'>('none');
  const [theyFollowMe, setTheyFollowMe] = useState(false);
  const [together, setTogether] = useState<Relationship | null>(null);
  const [section, setSection] = useState<Section>('of');
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhotos(null);
    try {
      const u = await getProfileByUsername(username);
      setUser(u);
      if (!u) return setPhotos([]);
      const [mine, theirs, rel] = await Promise.all([
        getRelation(myId, u.id),
        getRelation(u.id, myId),
        u.id === myId ? Promise.resolve(null) : getRelationship(u.id),
      ]);
      setRelation(mine);
      setTheyFollowMe(theirs === 'accepted');
      setTogether(rel);
      setPhotos(section === 'of' ? await getProfilePhotos(u.id) : await getTakenBy(u.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [username, myId, section]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleFollow() {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      if (relation === 'none') await follow(myId, user.id);
      else await unfollow(myId, user.id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function report(p: ProfilePhoto) {
    Alert.alert('Report this photo?', 'We’ll review it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: () => reportPhoto(myId, p.photoId, 'Reported from profile').catch((e) => setError(e.message)),
      },
    ]);
  }

  function block() {
    if (!user) return;
    Alert.alert(`Block @${user.username}?`, 'You’ll stop following each other and can’t snap each other.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => blockUser(myId, user.id).then(load, (e) => setError(e.message)),
      },
    ]);
  }

  const followLabel = relation === 'accepted' ? 'Following' : relation === 'pending' ? 'Requested' : 'Follow';
  const isMe = user?.id === myId;
  const canMessage = !isMe && (relation === 'accepted' || theyFollowMe);
  const name = user ? user.display_name || user.username : '';

  return (
    <Screen>
      <Stack.Screen options={{ title: `@${username}` }} />
      <PhotoGrid
        photos={photos ?? []}
        columns={user?.profile_layout ?? 3}
        caption={section === 'of' ? undefined : (p) => `of @${p.subject.username}`}
        refreshing={photos === null}
        onRefresh={load}
        onLongPress={report}
        empty={
          !user
            ? 'No such user.'
            : relation !== 'accepted' && !isMe
              ? 'Follow them to see their photos.'
              : section === 'of'
                ? 'No photos of them yet. Be the first to snap them.'
                : 'They haven’t snapped anyone yet.'
        }
        header={
          user ? (
            <ProfileHeader profile={user} reloadKey={photos}>
              <ErrorText error={error} />
              {!isMe ? (
                <View style={{ gap: 12 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        label={followLabel}
                        kind={relation === 'none' ? 'primary' : 'secondary'}
                        onPress={toggleFollow}
                        busy={busy}
                      />
                    </View>
                    {canMessage ? (
                      <View style={{ flex: 1 }}>
                        <Button label="Message" kind="primary" onPress={() => router.push(`/chat/${user.id}`)} />
                      </View>
                    ) : null}
                    <View style={{ flex: canMessage ? 0.7 : 0.5 }}>
                      <Button label="Block" kind="secondary" onPress={block} />
                    </View>
                  </View>
                  {together ? <YouAndThem name={name} r={together} /> : null}
                </View>
              ) : null}
              <Segmented
                options={[
                  { value: 'of', label: 'Photos of them' },
                  { value: 'by', label: 'Taken by them' },
                ]}
                value={section}
                onChange={setSection}
              />
            </ProfileHeader>
          ) : (
            <ErrorText error={error} />
          )
        }
      />
    </Screen>
  );
}

/** How many times each of you snapped the other. */
function YouAndThem({ name, r }: { name: string; r: Relationship }) {
  const since = r.firstSnap
    ? `First snap: ${new Date(r.firstSnap).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`
    : 'No snaps between you yet.';
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>You & {name}</Text>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          <Text style={s.num}>{r.theySnappedMe}</Text>
          <Text style={s.small}>{name} snapped you</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.num}>{r.iSnappedThem}</Text>
          <Text style={s.small}>you snapped {name}</Text>
        </View>
      </View>
      <Text style={s.small}>{since}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { color: colors.text, fontWeight: '800', fontSize: 15 },
  num: { color: colors.accentText, fontWeight: '800', fontSize: 22 },
  small: { color: colors.muted, fontSize: 13 },
});
