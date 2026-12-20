import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { AccountSheet } from '../../components/AccountSheet';
import { ProfileTabs } from '../../components/ProfileTabs';
import { FirstRollCard, RollCard } from '../../components/RollCards';
import { YoursToFill } from '../../components/YoursToFill';
import { FadeTop } from '../../components/FadeTop';
import { useSwipe } from '../../lib/useSwipe';
import { colors, ErrorText, Screen } from '../../components/ui';
import { setPhotoList } from '../../lib/photoNav';
import { decidePhoto, getProfilePhotos, getRolls, getTakenBy, type Roll } from '../../lib/api';
import { useAuth, useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';
import { Icon } from '../../components/Icon';

type Section = 'of' | 'by' | 'rolls';

/** My profile: photos others took of me, and photos I took of others. */
export default function MyProfile() {
  const myId = useMyId();
  const { profile } = useAuth();
  const params = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<Section>('of');
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Making a roll brings you here, to the Rolls tab.
  useEffect(() => {
    if (params.section === 'rolls') setSection('rolls');
  }, [params.section]);

  const load = useCallback(async () => {
    setPhotos(null);
    try {
      const [list, myRolls] = await Promise.all([
        section === 'of' ? getProfilePhotos(myId) : section === 'by' ? getTakenBy(myId) : Promise.resolve([]),
        getRolls(myId).catch(() => [] as Roll[]),
      ]);
      setRolls(myRolls);
      setPhotos(list);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId, section]);

  const order: Section[] = ['of', 'by', 'rolls'];
  const swipe = useSwipe(
    () => setSection((cur) => order[Math.min(order.indexOf(cur) + 1, order.length - 1)]),
    () => setSection((cur) => order[Math.max(order.indexOf(cur) - 1, 0)]),
  );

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
    <Screen safeTop>
      <View style={{ flex: 1 }} {...swipe}>
      <PhotoGrid
        photos={photos ?? []}
        onPress={(p) => {
          setPhotoList(photos ?? []);
          router.push(`/photo/${p.photoId}?subject=${p.subject.id}`);
        }}
        columns={profile?.profile_layout ?? 3}
        topPad={34}
        caption={section === 'of' ? undefined : (p) => `of @${p.subject.username}`}
        refreshing={photos === null}
        onRefresh={load}
        onLongPress={confirmRemove}
        empty={section === 'rolls' || photos === null ? '' : <YoursToFill />}
        header={
          profile ? (
            <ProfileHeader
              profile={profile}
              reloadKey={photos}
              onPressFollowers={() => router.push('/people?show=followers')}
              onPressFollowing={() => router.push('/people?show=following')}
              onPressHandle={() => setAccountsOpen(true)}
              action={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  onPress={() => router.push('/settings')}
                  style={s.gear}>
                  <Icon name="settings-outline" size={22} color={colors.accentText} />
                </Pressable>
              }>
              {(stats) => (
                <>
                  <ErrorText error={error} />
                  <ProfileTabs<Section>
                    options={[
                      { value: 'of', label: 'Photos of me', short: 'of me', count: stats?.photos_of },
                      { value: 'by', label: 'Taken by me', short: 'by me', count: stats?.photos_taken },
                      { value: 'rolls', label: 'Rolls', short: 'rolls', count: rolls.length },
                    ]}
                    value={section}
                    onChange={setSection}
                  />
                  {section === 'rolls' ? (
                    <View style={{ gap: 18, marginTop: 4 }}>
                      {rolls.length ? rolls.map((r) => <RollCard key={r.id} roll={r} />) : <FirstRollCard />}
                    </View>
                  ) : null}
                </>
              )}
            </ProfileHeader>
          ) : undefined
        }
      />
      <FadeTop />
      </View>
      <AccountSheet visible={accountsOpen} currentId={myId} onClose={() => setAccountsOpen(false)} />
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
