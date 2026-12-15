import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Segmented } from '../../components/Segmented';
import { Body, colors, ErrorText, Screen } from '../../components/ui';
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
              action={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  onPress={() => router.push('/settings')}
                  style={s.gear}>
                  <Text style={s.gearText}>Settings</Text>
                </Pressable>
              }>
              <ErrorText error={error} />
              <Segmented
                options={[
                  { value: 'of', label: 'Photos of me' },
                  { value: 'by', label: 'Taken by me' },
                ]}
                value={section}
                onChange={setSection}
              />
              <Body muted>
                {section === 'of'
                  ? 'Photos people took of you. Long-press one to remove it.'
                  : 'Photos you took that made it onto other people’s profiles.'}
              </Body>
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
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minHeight: 40,
  },
  gearText: { color: colors.accentText, fontWeight: '700', fontSize: 13 },
});
