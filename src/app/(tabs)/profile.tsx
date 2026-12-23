import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { usePullRefresh } from '../../lib/usePullRefresh';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ProfileMasonry } from '../../components/ProfileMasonry';
import { ProfileFilterBar, type ProfileFilter, type ProfileTab } from '../../components/ProfileFilterBar';
import { ProfileHeader } from '../../components/ProfileHeader';
import { AccountSheet } from '../../components/AccountSheet';
import { FirstRollCard } from '../../components/RollCards';
import { YoursToFill } from '../../components/YoursToFill';
import { FadeTop } from '../../components/FadeTop';
import { useSwipe } from '../../lib/useSwipe';
import { colors, ErrorText, Screen } from '../../components/ui';
import { setPhotoList } from '../../lib/photoNav';
import { decidePhoto, getProfilePhotos, getRolls, getTakenBy, setRollSlots, type Roll } from '../../lib/api';
import { useAuth, useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';
import { Icon } from '../../components/Icon';

/** My profile: photos others took of me with my rolls mixed in, and photos I took of others. */
export default function MyProfile() {
  const myId = useMyId();
  const { profile } = useAuth();
  const params = useLocalSearchParams<{ section?: string }>();
  const [tab, setTab] = useState<ProfileTab>('photos');
  const [filter, setFilter] = useState<ProfileFilter>('all');
  const [moving, setMoving] = useState(false);
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Making a roll brings you here, to the Rolls tab.
  useEffect(() => {
    if (params.section === 'rolls') {
      setTab('photos');
      setFilter('rolls');
    }
  }, [params.section]);

  const load = useCallback(async () => {
    setPhotos(null);
    try {
      const [list, myRolls] = await Promise.all([
        tab === 'photos' ? getProfilePhotos(myId) : getTakenBy(myId),
        getRolls(myId).catch(() => [] as Roll[]),
      ]);
      setRolls(myRolls);
      setPhotos(list);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId, tab]);
  const pull = usePullRefresh(load);
  // Moving rolls only happens on photos with every tile showing.
  useEffect(() => setMoving(false), [tab, filter]);

  // A swipe that starts up in the header (above the tabs) moves between the app's tabs;
  // anywhere else it moves between photos and snapped. Off while a roll is being moved.
  const touchInHeader = useRef(false);
  const startedInHeader = useRef(false);
  const touchOnTabs = useRef(false);
  const swipe = useSwipe(
    () => {
      if (startedInHeader.current || moving) return; // Me is the last tab
      setTab('snapped');
    },
    () => {
      if (moving) return;
      if (startedInHeader.current) return router.navigate('/(tabs)/chats');
      setTab('photos');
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
    if (tab !== 'photos') return;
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
      <ProfileMasonry
        photos={tab === 'photos' && filter === 'rolls' ? [] : photos ?? []}
        rolls={tab === 'photos' && filter !== 'razzis' ? rolls : []}
        onPressPhoto={(p) => {
          setPhotoList(photos ?? []);
          router.push(`/photo/${p.photoId}?subject=${p.subject.id}`);
        }}
        columns={profile?.profile_layout ?? 3}
        topPad={18}
        caption={tab === 'photos' ? undefined : (p) => `of @${p.subject.username}`}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        onLongPressPhoto={confirmRemove}
        canMoveRolls={tab === 'photos' && filter === 'all'}
        onMoveStart={() => setMoving(true)}
        onRollsMoved={(slots) => {
          setRolls((cur) => cur.map((r) => ({ ...r, gridSlot: slots.find((x) => x.id === r.id)?.slot ?? r.gridSlot })));
          setRollSlots(slots).catch((e) => setError((e as Error).message));
        }}
        empty={
          photos === null ? null : tab === 'photos' && filter === 'rolls' ? (
            <FirstRollCard />
          ) : (
            <YoursToFill />
          )
        }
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
              <ErrorText error={error} />
              <View onTouchStart={() => (touchOnTabs.current = true)}>
                <ProfileFilterBar
                  tab={tab}
                  onTab={setTab}
                  filter={filter}
                  onFilter={setFilter}
                  moving={moving}
                  onDoneMoving={() => setMoving(false)}
                />
              </View>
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
