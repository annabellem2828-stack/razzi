import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  Platform,
  View,
} from 'react-native';
import { Image } from 'expo-image';

import { Caption } from '../../components/Caption';
import { Body, colors, ErrorText } from '../../components/ui';
import { decidePhoto, getEngagement, getPhoto, getSavedIds, setLiked, setSaved, type Engagement } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import { getPhotoList } from '../../lib/photoNav';
import type { ProfilePhoto } from '../../lib/types';
import { RazziMedia } from '../../components/FilmLook';
import { Icon } from '../../components/Icon';
import { haptics } from '../../lib/haptics';
import { saveToPhotos } from '../../lib/saveToPhotos';

/**
 * One photo from a profile, on its own: who's in it, who took it, likes, comments
 * and save. Drag left for the older photo in that grid, right for the more recent one.
 */
export default function PhotoScreen() {
  const params = useLocalSearchParams<{ photoId: string; subject: string }>();
  const myId = useMyId();
  // The grid it was opened from (newest first), and where we are in it.
  const list = useRef(getPhotoList()).current;
  const [index, setIndex] = useState(() =>
    list.findIndex((p) => p.photoId === params.photoId && p.subject.id === params.subject),
  );
  const photoId = index >= 0 ? list[index].photoId : params.photoId;
  const subject = index >= 0 ? list[index].subject.id : params.subject;
  const [photo, setPhoto] = useState<ProfilePhoto | null | undefined>(undefined);
  const [likes, setLikes] = useState<Engagement>({ likes: 0, likedByMe: false });
  const [saved, setSavedState] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, eng, savedIds] = await Promise.all([
        index >= 0 ? list[index] : getPhoto(photoId, subject),
        getEngagement([photoId], myId),
        getSavedIds(myId),
      ]);
      setPhoto(p);
      setLikes(eng[photoId] ?? { likes: 0, likedByMe: false });
      setSavedState(savedIds.has(photoId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [photoId, subject, myId, index, list]);
  useEffect(() => {
    load();
  }, [load]);

  const { width } = useWindowDimensions();
  const dragX = useRef(new Animated.Value(0)).current;
  const indexRef = useRef(index);
  indexRef.current = index;
  const widthRef = useRef(width);
  widthRef.current = width;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => dragX.setValue(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        const w = widthRef.current;
        // Finger left: the older photo (later in the grid). Finger right: the more recent one.
        const next = indexRef.current + (g.dx < 0 ? 1 : -1);
        const far = Math.abs(g.dx) > w / 4 || Math.abs(g.vx) > 0.5;
        if (indexRef.current < 0 || !far || next < 0 || next >= list.length) {
          Animated.spring(dragX, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
          return;
        }
        const dir = g.dx < 0 ? -1 : 1;
        const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
        Animated.timing(dragX, { toValue: dir * w, duration: 200, easing: ease, useNativeDriver: true }).start(() => {
          setIndex(next);
          dragX.setValue(-dir * w);
          Animated.timing(dragX, { toValue: 0, duration: 200, easing: ease, useNativeDriver: true }).start();
        });
      },
      onPanResponderTerminate: () => Animated.spring(dragX, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  async function save() {
    if (!photo) return;
    const isVideo = photo.mediaType === 'video';
    const url = isVideo ? photo.videoUrl : photo.imageUrl;
    if (!url) return;
    try {
      const ok = await saveToPhotos(url, isVideo ? 'video' : 'image');
      if (ok) {
        haptics.success();
        Alert.alert('Saved to Photos');
      } else {
        Alert.alert('Photos access is off', 'Turn it on for Razzi in Settings to save.');
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Save to Photos for the person in it or who took it; remove from your own profile. */
  function openMenu() {
    if (!photo) return;
    const mine = photo.subject.id === myId;
    const confirmRemove = () =>
      Alert.alert('Remove from your profile?', `This photo by @${photo.photographer.username} will move to Removed posts in Settings, where you can put it back.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await decidePhoto(photo.photoId, 'removed');
              router.back();
            } catch (e) {
              setError((e as Error).message);
            }
          },
        },
      ]);
    const options = mine ? ['Save to Photos', 'Remove from my profile', 'Cancel'] : ['Save to Photos', 'Cancel'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, destructiveButtonIndex: mine ? 1 : undefined, cancelButtonIndex: options.length - 1 },
        (i) => {
          if (i === 0) save();
          else if (mine && i === 1) confirmRemove();
        },
      );
    } else {
      Alert.alert('Options', undefined, [
        { text: 'Save to Photos', onPress: save },
        ...(mine ? [{ text: 'Remove from my profile', style: 'destructive' as const, onPress: confirmRemove }] : []),
        { text: 'Cancel', style: 'cancel' as const },
      ]);
    }
  }

  async function toggleLike() {
    haptics.success();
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
    haptics.tap();
    const next = !saved;
    setSavedState(next);
    try {
      await setSaved(photoId, myId, next);
    } catch (e) {
      setSavedState(!next);
      setError((e as Error).message);
    }
  }

  if (photo === undefined) return <ScrollView showsVerticalScrollIndicator={false} style={s.screen}>{error ? <ErrorText error={error} /> : null}</ScrollView>;
  if (photo === null) {
    return (
      <View style={[s.screen, { padding: 16 }]}>
        <Body muted>This photo isn't available any more.</Body>
      </View>
    );
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} style={s.screen} contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Stack.Screen
        options={{
          headerRight:
            photo.subject.id === myId || photo.photographer.id === myId
              ? () => (
                  <Pressable onPress={openMenu} accessibilityRole="button" accessibilityLabel="More options" hitSlop={10}>
                    <Icon name="ellipsis-horizontal" size={22} color={colors.text} />
                  </Pressable>
                )
              : undefined,
        }}
      />
      <ErrorText error={error} />
      {list.length > 1 && index >= 0 ? (
        <Text style={s.pos}>
          {index + 1} of {list.length}
        </Text>
      ) : null}
      <Animated.View {...pan.panHandlers} style={{ gap: 10, transform: [{ translateX: dragX }] }}>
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
        <RazziMedia key={photo.photoId} item={photo} style={StyleSheet.absoluteFill} />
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
          <Icon name={likes.likedByMe ? 'heart' : 'heart-outline'} size={26} color={likes.likedByMe ? '#E0457B' : colors.text} />
        </Pressable>
        <Pressable
          onPress={() => router.push(`/comments/${photoId}`)}
          accessibilityRole="button"
          accessibilityLabel="Comments"
          hitSlop={8}
          style={s.action}>
          <Icon name="chatbubble-outline" size={24} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={toggleSave}
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Unsave' : 'Save'}
          hitSlop={8}
          style={[s.action, { marginLeft: 'auto' }]}>
          <Icon name={saved ? 'bookmark' : 'bookmark-outline'} size={24} color={colors.text} />
        </Pressable>
      </View>
      <Caption people={[photo.subject]} caption={photo.caption} />
      </Animated.View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pos: { alignSelf: 'flex-end', color: '#A9ABB2', fontSize: 12, fontWeight: '600' },
  names: { fontSize: 14 },
  who: { fontWeight: '800', color: colors.text },
  by: { color: colors.muted },
  byName: { fontWeight: '700', color: colors.accentText },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.card },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: { minHeight: 44, minWidth: 36, justifyContent: 'center' },
});
