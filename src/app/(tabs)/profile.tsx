import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';

import { LayoutPicker } from '../../components/LayoutPicker';
import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Body, Button, ErrorText, Screen } from '../../components/ui';
import { decidePhoto, getProfilePhotos, updateProfile } from '../../lib/api';
import { useAuth, useMyId } from '../../lib/auth';
import type { ProfileLayout, ProfilePhoto } from '../../lib/types';

/** My profile: only photos friends took of me that I approved. */
export default function MyProfile() {
  const myId = useMyId();
  const { profile, refreshProfile } = useAuth();
  const [layout, setLayout] = useState<ProfileLayout>(profile?.profile_layout ?? 3);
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

  async function changeLayout(v: ProfileLayout) {
    setLayout(v);
    try {
      await updateProfile(myId, { profile_layout: v });
      await refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    }
  }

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
        columns={layout}
        refreshing={photos === null}
        onRefresh={load}
        onLongPress={confirmRemove}
        empty="No photos yet. Your profile fills up when friends snap you and you approve them."
        header={
          profile ? (
            <ProfileHeader profile={profile} reloadKey={photos}>
              <ErrorText error={error} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button label="Edit profile" kind="secondary" onPress={() => router.push('/edit-profile')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label="Friends" kind="secondary" onPress={() => router.push('/friends')} />
                </View>
              </View>
              <LayoutPicker value={layout} onChange={changeLayout} />
              <Body muted>Long-press a photo to remove it.</Body>
            </ProfileHeader>
          ) : undefined
        }
      />
    </Screen>
  );
}
