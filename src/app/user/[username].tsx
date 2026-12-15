import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, Text, View } from 'react-native';

import { PhotoGrid } from '../../components/PhotoGrid';
import { ProfileHeader } from '../../components/ProfileHeader';
import { Segmented } from '../../components/Segmented';
import { Button, colors, ErrorText, Screen } from '../../components/ui';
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
  const [theyFollowMe, setTheyFollowMe] = useState(false);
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
      const [mine, theirs] = await Promise.all([getRelation(myId, u.id), getRelation(u.id, myId)]);
      setRelation(mine);
      setTheyFollowMe(theirs === 'accepted');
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

  const followLabel = relation === 'accepted' ? 'Following ▾' : relation === 'pending' ? 'Requested ▾' : 'Follow';

  /** Following ▾ (or ⋯ when you don't follow them) opens Unfollow / Block. */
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
  const canMessage = !isMe && (relation === 'accepted' || theyFollowMe);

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
                  <View style={{ flex: 1 }}>
                    <Button
                      label={followLabel}
                      kind={relation === 'none' ? 'primary' : 'secondary'}
                      onPress={relation === 'none' ? toggleFollow : openMenu}
                      busy={busy}
                    />
                  </View>
                  {canMessage ? (
                    <View style={{ flex: 1 }}>
                      <Button label="Message" kind="primary" onPress={() => router.push(`/chat/${user.id}`)} />
                    </View>
                  ) : null}
                  {relation === 'none' ? (
                    <Pressable
                      onPress={openMenu}
                      accessibilityLabel="More"
                      style={{ width: 48, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: colors.accentText, fontSize: 18, fontWeight: '800' }}>⋯</Text>
                    </Pressable>
                  ) : null}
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
            </ProfileHeader>
          ) : (
            <ErrorText error={error} />
          )
        }
      />
    </Screen>
  );
}

