import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Segmented } from '../../components/Segmented';
import { colors, ErrorText, Screen } from '../../components/ui';
import { setPhotoList } from '../../lib/photoNav';
import { decidePhoto, getProfilePhotos, getTakenBy } from '../../lib/api';
import { useAuth, useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';

type Section = 'of' | 'by';

/** My profile: photos others took of me, and photos I took of others. */
export default function MyProfile() {
  const myId = useMyId();
  const { profile } = useAuth();
  const [section, setSection] = useState<Section>('of');
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhotos(null);
    try {
      setPhotos(section === 'of' ? await getProfilePhotos(myId) : await getTakenBy(myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId, section]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function confirmRemove(p: ProfilePhoto) {
    if (section !== 'of') return;
    Alert.alert('Remove from your profile?', `This photo by @${p.photographer.username} will move to Removed posts in Settings, where you can put it back.`, [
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
        onPress={(p) => {
          setPhotoList(photos ?? []);
          router.push(`/photo/${p.photoId}?subject=${p.subject.id}`);
        }}
        columns={profile?.profile_layout ?? 3}
        caption={section === 'of' ? undefined : (p) => `of @${p.subject.username}`}
        refreshing={photos === null}
        onRefresh={load}
        onLongPress={confirmRemove}
        empty={
          section === 'of'
            ? 'No photos yet. Your profile fills up when people snap you and you approve them.'
            : 'Nothing yet. Snap someone you follow and it shows here once they approve it.'
        }
        header={
          profile ? (
            <ProfileHeader
              profile={profile}
              reloadKey={photos}
              onPressFollowers={() => router.push('/people?show=followers')}
              onPressFollowing={() => router.push('/people?show=following')}
              action={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  onPress={() => router.push('/settings')}
                  style={s.gear}>
                  <Ionicons name="settings-outline" size={22} color={colors.accentText} />
                </Pressable>
              }>
              {(stats) => (
                <>
                  <ErrorText error={error} />
                  <Segmented
                    options={[
                      { value: 'of', label: 'Photos of me', icon: 'person-outline', count: stats?.photos_of },
                      { value: 'by', label: 'Taken by me', icon: 'camera-outline', count: stats?.photos_taken },
                    ]}
                    value={section}
                    onChange={setSection}
                  />
                </>
              )}
            </ProfileHeader>
          ) : undefined
        }
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  gear: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: 22,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
