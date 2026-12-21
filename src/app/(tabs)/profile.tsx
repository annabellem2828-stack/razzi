import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { usePullRefresh } from '../../lib/usePullRefresh';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  const pull = usePullRefresh(load);

  const order: Section[] = ['of', 'rolls', 'by'];
  // A swipe that starts up in the header (above the tabs) moves between the app's tabs;
  // anywhere else it moves between of me, rolls and by me.
  const touchInHeader = useRef(false);
  const startedInHeader = useRef(false);
  const touchOnTabs = useRef(false);
  const swipe = useSwipe(
    () => {
      if (startedInHeader.current) return; // Me is the last tab
      setSection((cur) => order[Math.min(order.indexOf(cur) + 1, order.length - 1)]);
    },
    () => {
      if (startedInHeader.current) return router.navigate('/(tabs)/chats');
      setSection((cur) => order[Math.max(order.indexOf(cur) - 1, 0)]);
    },
  );
  const onTouchStart: typeof swipe.onTouchStart = (e) => {
    startedInHeader.current = touchInHeader.current;
    touchInHeader.current = false;
    swipe.onTouchStart(e);
  };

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
      <View style={{ flex: 1 }} {...swipe} onTouchStart={onTouchStart}>
      <PhotoGrid
        photos={photos ?? []}
        onPress={(p) => {
          setPhotoList(photos ?? []);
          router.push(`/photo/${p.photoId}?subject=${p.subject.id}`);
        }}
        columns={profile?.profile_layout ?? 3}
        topPad={0}
        caption={section === 'of' ? undefined : (p) => `of @${p.subject.username}`}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        onLongPress={confirmRemove}
        empty={section === 'rolls' || photos === null ? '' : <YoursToFill />}
        header={
          profile ? (
            <View
              onTouchStart={() => {
                touchInHeader.current = !touchOnTabs.current;
                touchOnTabs.current = false;
              }}>
            {/* Settings sits above the header, so your profile lays out exactly like anyone else's. */}
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} hitSlop={6} style={s.gear}>
              <Icon name="settings-outline" size={22} color={colors.accentText} />
            </Pressable>
            <ProfileHeader
              profile={profile}
              reloadKey={photos}
              onPressFollowers={() => router.push('/people?show=followers')}
              onPressFollowing={() => router.push('/people?show=following')}
              onPressHandle={() => setAccountsOpen(true)}>
              {(stats) => (
                <>
                  <ErrorText error={error} />
                  <View onTouchStart={() => (touchOnTabs.current = true)}>
                  <ProfileTabs<Section>
                    options={[
                      { value: 'of', label: 'Photos of me', short: 'of me', count: stats?.photos_of, icon: 'scan-outline' },
                      { value: 'rolls', label: 'Rolls', short: 'rolls', count: rolls.length, icon: 'film-outline' as const },
                      { value: 'by', label: 'Taken by me', short: 'by me', count: stats?.photos_taken, icon: 'camera-outline' },
                    ]}
                    value={section}
                    onChange={setSection}
                    spread
                  />
                  </View>
                  {section === 'rolls' ? (
                    <View style={{ gap: 18, marginTop: 4 }} onTouchStart={() => (touchOnTabs.current = true)}>
                      {rolls.length ? rolls.map((r) => <RollCard key={r.id} roll={r} />) : <FirstRollCard />}
                    </View>
                  ) : null}
                </>
              )}
            </ProfileHeader>
            </View>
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
    alignSelf: 'flex-end',
    marginBottom: -6,
    borderRadius: 22,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
