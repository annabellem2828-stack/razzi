import { router, Stack, useLocalSearchParams } from 'expo-router';
import { usePullRefresh } from '../../lib/usePullRefresh';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSwipe } from '../../lib/useSwipe';
import type { ComponentProps } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { ProfileTabs } from '../../components/ProfileTabs';
import { RollCard } from '../../components/RollCards';
import { colors, ErrorText, Screen } from '../../components/ui';
import { setPhotoList } from '../../lib/photoNav';
import {
  blockUser,
  follow,
  getProfileByUsername,
  getProfilePhotos,
  getRelation,
  getRolls,
  getTakenBy,
  type Roll,
  reportPhoto,
  unfollow,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Profile, ProfilePhoto } from '../../lib/types';
import { Icon, type IconName } from '../../components/Icon';

type Section = 'of' | 'by' | 'rolls';

/** Someone's profile: photos others took of them, and photos they took. */
export default function UserProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const myId = useMyId();
  const [user, setUser] = useState<Profile | null>(null);
  const [relation, setRelation] = useState<'none' | 'pending' | 'accepted'>('none');
  const [theyFollowMe, setTheyFollowMe] = useState(false);
  const [section, setSection] = useState<Section>('of');
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhotos(null);
    try {
      const u = await getProfileByUsername(username);
      setUser(u);
      if (!u) return setPhotos([]);
      const [mine, theirs] = await Promise.all([getRelation(myId, u.id), getRelation(u.id, myId)]);
      setRelation(mine);
      setTheyFollowMe(theirs === 'accepted');
      const [list, theirRolls] = await Promise.all([
        section === 'of' ? getProfilePhotos(u.id) : section === 'by' ? getTakenBy(u.id) : Promise.resolve([]),
        getRolls(u.id).catch(() => [] as Roll[]),
      ]);
      setRolls(theirRolls);
      if (section === 'rolls' && !theirRolls.length) setSection('of');
      setPhotos(list);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [username, myId, section]);
  const pull = usePullRefresh(load);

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

  /** The ✓ (or ⋯ when you don't follow them) opens Unfollow / Block. */
  function openMenu() {
    if (!user) return;
    const actions: { text: string; run: () => void; destructive?: boolean }[] = [];
    if (relation !== 'none') actions.push({ text: relation === 'pending' ? 'Cancel request' : 'Unfollow', run: toggleFollow });
    actions.push({ text: 'Block', run: block, destructive: true });
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...actions.map((a) => a.text), 'Cancel'],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: actions.findIndex((a) => a.destructive),
        },
        (i) => actions[i]?.run(),
      );
    } else {
      Alert.alert(`@${user.username}`, undefined, [
        ...actions.map((a) => ({ text: a.text, onPress: a.run, style: a.destructive ? ('destructive' as const) : undefined })),
        { text: 'Cancel', style: 'cancel' as const },
      ]);
    }
  }
  const isMe = user?.id === myId;
  // Swipe between their tabs. A swipe that starts in the header (above the tabs) goes back.
  const order: Section[] = rolls.length ? ['of', 'rolls', 'by'] : ['of', 'by'];
  const touchInHeader = useRef(false);
  const startedInHeader = useRef(false);
  const touchOnTabs = useRef(false);
  const swipe = useSwipe(
    () => {
      if (startedInHeader.current) return;
      setSection((cur) => order[Math.min(order.indexOf(cur) + 1, order.length - 1)]);
    },
    () => {
      if (startedInHeader.current) return router.canGoBack() ? router.back() : undefined;
      setSection((cur) => order[Math.max(order.indexOf(cur) - 1, 0)]);
    },
  );
  const onTouchStart: typeof swipe.onTouchStart = (e) => {
    startedInHeader.current = touchInHeader.current;
    touchInHeader.current = false;
    swipe.onTouchStart(e);
  };
  const canMessage = !isMe && (relation === 'accepted' || theyFollowMe);

  return (
    <Screen>
      <Stack.Screen options={{ title: `@${username}` }} />
      <View style={{ flex: 1 }} {...swipe} onTouchStart={onTouchStart}>
      <PhotoGrid
        photos={photos ?? []}
        onPress={(p) => {
          setPhotoList(photos ?? []);
          router.push(`/photo/${p.photoId}?subject=${p.subject.id}`);
        }}
        columns={user?.profile_layout ?? 3}
        caption={section === 'of' ? undefined : (p) => `of @${p.subject.username}`}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        onLongPress={report}
        empty={
          !user
            ? 'No such user.'
            : relation !== 'accepted' && !isMe
              ? 'Follow them to see their photos.'
              : section === 'rolls'
                ? ''
                : section === 'of'
                ? 'No photos of them yet. Be the first to snap them.'
                : 'They haven’t snapped anyone yet.'
        }
        header={
          user ? (
            <View
              onTouchStart={() => {
                touchInHeader.current = !touchOnTabs.current;
                touchOnTabs.current = false;
              }}>
            <ProfileHeader
              profile={user}
              reloadKey={photos}
              belowCounts={
                !isMe ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <IconButton
                      icon={relation === 'accepted' ? 'checkmark' : relation === 'pending' ? 'time-outline' : 'add'}
                      label={relation === 'accepted' ? 'Following, more options' : relation === 'pending' ? 'Requested, more options' : 'Follow'}
                      onPress={relation === 'none' ? toggleFollow : openMenu}
                      disabled={busy}
                    />
                    {canMessage ? (
                      <IconButton icon="chatbubble-outline" label="Message" onPress={() => router.push(`/chat/${user.id}`)} />
                    ) : null}
                    {relation === 'none' ? <IconButton icon="ellipsis-horizontal" label="More" onPress={openMenu} /> : null}
                  </View>
                ) : undefined
              }>
              {(stats) => (
                <>
                  <ErrorText error={error} />
                  <View onTouchStart={() => (touchOnTabs.current = true)}>
                  <ProfileTabs<Section>
                    options={[
                      { value: 'of', label: 'Photos of them', short: 'of them', count: stats?.photos_of, icon: 'scan-outline' },
                      ...(rolls.length ? [{ value: 'rolls' as const, label: 'Rolls', short: 'rolls', count: rolls.length, icon: 'film-outline' as const }] : []),
                      { value: 'by', label: 'Taken by them', short: 'by them', count: stats?.photos_taken, icon: 'camera-outline' },
                    ]}
                    value={section}
                    onChange={setSection}
                    spread
                  />
                  </View>
                  {section === 'rolls' ? (
                    <View style={{ gap: 18, marginTop: 4 }} onTouchStart={() => (touchOnTabs.current = true)}>
                      {rolls.map((r) => (
                        <RollCard key={r.id} roll={r} />
                      ))}
                    </View>
                  ) : null}
                </>
              )}
            </ProfileHeader>
            </View>
          ) : (
            <ErrorText error={error} />
          )
        }
      />
      </View>
    </Screen>
  );
}


/** A small white rectangle with a grey outline and a black icon. */
function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 40,
        height: 26,
        borderRadius: 13,
        backgroundColor: colors.accentSoft,
        transform: [{ scale: pressed ? 0.94 : 1 }],
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
      })}>
      <Icon name={icon} size={15} color={colors.text} />
    </Pressable>
  );
}
