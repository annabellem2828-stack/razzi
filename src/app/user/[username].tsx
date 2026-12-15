import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Body, Button, ErrorText, Screen } from '../../components/ui';
import { blockUser, getProfileByUsername, getProfilePhotos, reportPhoto } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Profile, ProfilePhoto } from '../../lib/types';

/** A friend's profile, made of photos other people took of them. */
export default function UserProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const myId = useMyId();
  const [user, setUser] = useState<Profile | null>(null);
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const u = await getProfileByUsername(username);
      setUser(u);
      setPhotos(u ? await getProfilePhotos(u.id) : []);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [username]);

  useEffect(() => {
    load();
  }, [load]);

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
    Alert.alert(`Block @${user.username}?`, 'You’ll stop being friends and can’t tag each other.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => blockUser(myId, user.id).then(load, (e) => setError(e.message)),
      },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: `@${username}` }} />
      <PhotoGrid
        photos={photos ?? []}
        columns={user?.profile_layout ?? 3}
        refreshing={photos === null}
        onRefresh={load}
        onLongPress={report}
        empty={user ? 'No photos you can see yet. Be the first to snap them.' : 'No such user.'}
        header={
          user ? (
            <ProfileHeader profile={user} reloadKey={photos}>
              <ErrorText error={error} />
              <Body muted>Every photo here was taken by a friend. Long-press to report.</Body>
              {user.id !== myId ? <Button label="Block" kind="secondary" onPress={block} /> : null}
            </ProfileHeader>
          ) : (
            <ErrorText error={error} />
          )
        }
      />
    </Screen>
  );
}
