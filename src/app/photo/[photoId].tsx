import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Caption } from '../../components/Caption';
import { Body, colors, ErrorText } from '../../components/ui';
import { getEngagement, getPhoto, getSavedIds, setLiked, setSaved, type Engagement } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';

/** One photo from a profile, on its own: who's in it, who took it, likes, comments and save. */
export default function PhotoScreen() {
  const { photoId, subject } = useLocalSearchParams<{ photoId: string; subject: string }>();
  const myId = useMyId();
  const [photo, setPhoto] = useState<ProfilePhoto | null | undefined>(undefined);
  const [likes, setLikes] = useState<Engagement>({ likes: 0, likedByMe: false });
  const [saved, setSavedState] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, eng, savedIds] = await Promise.all([
        getPhoto(photoId, subject),
        getEngagement([photoId], myId),
        getSavedIds(myId),
      ]);
      setPhoto(p);
      setLikes(eng[photoId] ?? { likes: 0, likedByMe: false });
      setSavedState(savedIds.has(photoId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [photoId, subject, myId]);
  useEffect(() => {
    load();
  }, [load]);

  async function toggleLike() {
    const was = likes;
    const next = { likes: was.likes + (was.likedByMe ? -1 : 1), likedByMe: !was.likedByMe };
    setLikes(next);
    try {
      await setLiked(photoId, myId, next.likedByMe);
    } catch (e) {
      setLikes(was);
      setError((e as Error).message);
    }
  }

  async function toggleSave() {
    const next = !saved;
    setSavedState(next);
    try {
      await setSaved(photoId, myId, next);
    } catch (e) {
      setSavedState(!next);
      setError((e as Error).message);
    }
  }

  if (photo === undefined) return <ScrollView style={s.screen}>{error ? <ErrorText error={error} /> : null}</ScrollView>;
  if (photo === null) {
    return (
      <View style={[s.screen, { padding: 16 }]}>
        <Body muted>This photo isn't available any more.</Body>
      </View>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, gap: 10 }}>
      <ErrorText error={error} />
      <Text style={s.names}>
        <Text style={s.who} onPress={() => router.push(`/user/${photo.subject.username}`)}>
          @{photo.subject.username}
        </Text>
        <Text style={s.by}> by </Text>
        <Text style={s.byName} onPress={() => router.push(`/user/${photo.photographer.username}`)}>
          @{photo.photographer.username}
        </Text>
      </Text>
      <View style={s.photo}>
        {photo.imageUrl ? <Image source={{ uri: photo.imageUrl }} style={StyleSheet.absoluteFill} /> : null}
      </View>
      <View style={s.actions}>
        <Pressable
          onPress={toggleLike}
          onLongPress={() => router.push(`/likes/${photoId}`)}
          accessibilityRole="button"
          accessibilityLabel={likes.likedByMe ? 'Unlike' : 'Like'}
          accessibilityHint="Hold to see who liked it"
          hitSlop={8}
          style={s.action}>
          <Ionicons name={likes.likedByMe ? 'heart' : 'heart-outline'} size={26} color={likes.likedByMe ? '#E0457B' : colors.text} />
        </Pressable>
        <Pressable
          onPress={() => router.push(`/comments/${photoId}`)}
          accessibilityRole="button"
          accessibilityLabel="Comments"
          hitSlop={8}
          style={s.action}>
          <Ionicons name="chatbubble-outline" size={24} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={toggleSave}
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Unsave' : 'Save'}
          hitSlop={8}
          style={[s.action, { marginLeft: 'auto' }]}>
          <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={24} color={colors.text} />
        </Pressable>
      </View>
      <Caption people={[photo.subject]} caption={photo.caption} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  names: { fontSize: 14 },
  who: { fontWeight: '800', color: colors.text },
  by: { color: colors.muted },
  byName: { fontWeight: '700', color: colors.accentText },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.card },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: { minHeight: 44, minWidth: 36, justifyContent: 'center' },
});
