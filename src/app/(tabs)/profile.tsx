import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { Body, Button, ErrorText, Screen, Title } from '../../components/ui';
import { decidePhoto, getProfilePhotos } from '../../lib/api';
import { useAuth, useMyId } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import type { ProfilePhoto } from '../../lib/types';

/** My profile: only photos friends took of me that I approved. */
export default function MyProfile() {
  const myId = useMyId();
  const { profile } = useAuth();
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPhotos(await getProfilePhotos(myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function confirmRemove(p: ProfilePhoto) {
    Alert.alert('Remove from your profile?', `This photo by @${p.photographer.username} will be hidden for good.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await decidePhoto(p.photoId, 'removed');
            setPhotos((cur) => (cur ?? []).filter((x) => x.photoId !== p.photoId));
          } catch (e) {
            setError((e as Error).message);
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <PhotoGrid
        photos={photos ?? []}
        refreshing={photos === null}
        onRefresh={load}
        onLongPress={confirmRemove}
        empty="No photos yet. Your profile fills up when friends snap you and you approve them."
        header={
          <View style={{ gap: 8, marginBottom: 12 }}>
            <Title>{profile?.display_name || `@${profile?.username}`}</Title>
            {profile?.display_name ? <Body muted>@{profile.username}</Body> : null}
            <Body muted>Long-press a photo to remove it.</Body>
            <ErrorText error={error} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label="Friends" kind="secondary" onPress={() => router.push('/friends')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Sign out" kind="secondary" onPress={() => supabase.auth.signOut()} />
              </View>
            </View>
          </View>
        }
      />
    </Screen>
  );
}
