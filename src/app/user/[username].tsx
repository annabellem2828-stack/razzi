import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Segmented } from '../../components/Segmented';
import { Body, Button, ErrorText, Screen } from '../../components/ui';
import {
  blockUser,
  follow,
  getProfileByUsername,
  getProfilePhotos,
  getRelation,
  getTakenBy,
  reportPhoto,
  unfollow,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Profile, ProfilePhoto } from '../../lib/types';

type Section = 'of' | 'by';

/** Someone's profile: photos others took of them, and photos they took. */
export default function UserProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const myId = useMyId();
  const [user, setUser] = useState<Profile | null>(null);
  const [relation, setRelation] = useState<'none' | 'pending' | 'accepted'>('none');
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
      setRelation(await getRelation(myId, u.id));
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
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 2 }}>
                    <Button
                      label={followLabel}
                      kind={relation === 'none' ? 'primary' : 'secondary'}
                      onPress={toggleFollow}
                      busy={busy}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button label="Block" kind="secondary" onPress={block} />
                  </View>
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
              <Body muted>Long-press a photo to report it.</Body>
            </ProfileHeader>
          ) : (
            <ErrorText error={error} />
          )
        }
      />
    </Screen>
  );
}
