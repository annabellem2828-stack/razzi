import { router, useFocusEffect, useNavigation } from 'expo-router';
import { usePullRefresh } from '../../../lib/usePullRefresh';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  Animated,
  Easing,
  FlatList,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';

import { AccountBadge } from '../../../components/AccountBadge';
import { Caption } from '../../../components/Caption';
import { Body, colors, ErrorText, fonts, PageTitle, Screen, TAB_SPACE } from '../../../components/ui';
import {
  getEngagement,
  getFeed,
  getFollowState,
  getRazzin,
  getRollsFeed,
  getSavedIds,
  type Roll,
  setLiked,
  setSaved,
  type Engagement,
} from '../../../lib/api';
import { useMyId } from '../../../lib/auth';
import type { ProfilePhoto } from '../../../lib/types';
import { PlayMark } from '../../../components/Video';
import { RazziMedia } from '../../../components/FilmLook';
import { FadeTop } from '../../../components/FadeTop';
import { CaughtUp } from '../../../components/CaughtUp';
import { FilmReel } from '../../../components/FilmReel';
import { RollsShelf } from '../../../components/RollCards';
import { Icon } from '../../../components/Icon';
import { haptics } from '../../../lib/haptics';
import { timeAgo } from '../../../lib/time';

type Page = 'razzin' | 'following' | 'friends';
const PAGES: { value: Page; label: string }[] = [
  { value: 'razzin', label: 'Razzin' },
  { value: 'following', label: 'Following' },
  { value: 'friends', label: 'Friends' },
];

/** The three pages in display order, with the current one in the middle. */
/** Five label slots around the current page (-2..2); the middle three show, the outer two slide in. */
function slots(current: Page) {
  const at = PAGES.findIndex((p) => p.value === current);
  const n = PAGES.length;
  return [-2, -1, 0, 1, 2].map((k) => ({ k, ...PAGES[(at + k + 2 * n) % n] }));
}

/**
 * Three pages you swipe between in a circle: Following, Friends (people who follow you back)
 * and Razzin (explore: creators and brands, two across). The one you're on sits in the middle.
 */
export default function Feed() {
  const myId = useMyId();
  const [items, setItems] = useState<ProfilePhoto[] | null>(null);
  const [likes, setLikes] = useState<Record<string, Engagement>>({});
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Page>('friends');
  const [razzin, setRazzin] = useState<ProfilePhoto[] | null>(null);
  const [rolls, setRolls] = useState<Roll[] | null>(null);
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const dragX = useRef(new Animated.Value(0)).current;
  const labelX = useRef(new Animated.Value(0)).current; // the label strip, one slot per page
  const [highlight, setHighlight] = useState(0); // which slot is bold while gliding
  const slotW = (width - 32) / 3;
  const slotWRef = useRef(slotW);
  slotWRef.current = slotW;
  const inShelf = useRef(false); // the current touch started in the rolls shelf
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const widthRef = useRef(width);
  widthRef.current = width;

  /**
   * Drag the page sideways with your finger. Let go past a third of the way (or
   * flick) and it slides off and the next page slides in; otherwise it springs
   * back. The pages go round in a circle, so you can keep going either way.
   */
  const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
  const paging = useRef(false);
  /** Glide one page: the labels move one slot as the page slides off, then the new page slides in. */
  const goPage = useRef((dir: 1 | -1) => {
    if (paging.current) return;
    paging.current = true;
    const w = widthRef.current;
    setHighlight(dir);
    Animated.parallel([
      Animated.timing(dragX, { toValue: -dir * w, duration: 220, easing: ease, useNativeDriver: true }),
      Animated.timing(labelX, { toValue: -dir * slotWRef.current, duration: 220, easing: ease, useNativeDriver: true }),
    ]).start(() => {
      const at = PAGES.findIndex((p) => p.value === filterRef.current);
      // Reset the labels only once the new page has rendered, so the old names never flash bold.
      pendingIn.current = dir * w;
      setFilter(PAGES[(at + dir + PAGES.length) % PAGES.length].value);
      setHighlight(0);
    });
  }).current;
  const pendingIn = useRef<number | null>(null);
  useLayoutEffect(() => {
    const from = pendingIn.current;
    if (from === null) return;
    pendingIn.current = null;
    labelX.setValue(0);
    dragX.setValue(from);
    Animated.timing(dragX, { toValue: 0, duration: 220, easing: ease, useNativeDriver: true }).start(() => {
      paging.current = false;
    });
  }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tapping the Feed tab while you're already on the feed takes you back to Friends.
  // (If a profile is open, the first tap just closes it and leaves you on your page.)
  const navigation = useNavigation();
  useEffect(() => {
    const tabs = navigation.getParent();
    if (!tabs) return;
    return tabs.addListener('tabPress' as never, () => {
      if (!tabs.isFocused() || !navigation.isFocused()) return;
      const at = PAGES.findIndex((p) => p.value === filterRef.current);
      const home = PAGES.findIndex((p) => p.value === 'friends');
      if (at !== home) goPage(((home - at + PAGES.length) % PAGES.length === 1 ? 1 : -1) as 1 | -1);
    });
  }, [navigation, goPage]);
  const springBack = () =>
    Animated.parallel([
      Animated.spring(dragX, { toValue: 0, useNativeDriver: true, bounciness: 4 }),
      Animated.spring(labelX, { toValue: 0, useNativeDriver: true, bounciness: 4 }),
    ]).start();

  /**
   * Drag the page (or the page names) sideways with your finger. Let go past a third
   * of the way (or flick) and everything glides to the next page; otherwise it springs
   * back. The pages go round in a circle, so you can keep going either way.
   */
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        !paging.current && !inShelf.current && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        dragX.setValue(g.dx);
        labelX.setValue((g.dx * slotWRef.current) / widthRef.current);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) < widthRef.current / 3 && Math.abs(g.vx) < 0.5) return springBack();
        goPage(g.dx < 0 ? 1 : -1); // finger left = next page
      },
      onPanResponderTerminate: () => springBack(),
    }),
  ).current;
  const [friends, setFriends] = useState<Set<string>>(new Set());
  const [saved, setSavedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const [feed, follows, savedIds, explore] = await Promise.all([
        getFeed(myId),
        getFollowState(myId),
        getSavedIds(myId),
        getRazzin(),
      ]);
      setRazzin(explore);
      getRollsFeed().then(setRolls, () => setRolls([]));
      setFollowingCount(follows.following.length);
      setSavedIds(savedIds);
      const followerIds = new Set(follows.followers.map((p) => p.id));
      setFriends(new Set(follows.following.filter((p) => followerIds.has(p.id)).map((p) => p.id)));
      setItems(feed);
      setLikes(await getEngagement([...new Set([...feed, ...explore].map((p) => p.photoId))], myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);
  const pull = usePullRefresh(load);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function toggleSave(photoId: string) {
    haptics.tap();
    const was = saved.has(photoId);
    const next = new Set(saved);
    if (was) next.delete(photoId);
    else next.add(photoId);
    setSavedIds(next); // show it at once
    try {
      await setSaved(photoId, myId, !was);
    } catch (e) {
      setSavedIds(saved);
      setError((e as Error).message);
    }
  }

  async function toggleLike(photoId: string) {
    haptics.success();
    const was = likes[photoId] ?? { likes: 0, likedByMe: false };
    const next = { likes: was.likes + (was.likedByMe ? -1 : 1), likedByMe: !was.likedByMe };
    setLikes((cur) => ({ ...cur, [photoId]: next })); // show it at once
    try {
      await setLiked(photoId, myId, next.likedByMe);
    } catch (e) {
      setLikes((cur) => ({ ...cur, [photoId]: was }));
      setError((e as Error).message);
    }
  }

  const data =
    filter === 'razzin'
      ? (razzin ?? [])
      : (items ?? []).filter((p) => filter === 'following' || friends.has(p.subject.id) || friends.has(p.photographer.id));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <PageTitle
      title="feed"
      right={
        <Pressable
          onPress={() => router.push('/search')}
          accessibilityLabel="Search people"
          hitSlop={10}
          style={({ pressed }) => [s.search, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
          <Icon name="search" size={20} color={colors.ink} />
        </Pressable>
      }
    />
    <Screen>
      <ErrorText error={error} />
      {/* Drag anywhere here, on the page names or the photos, to switch pages. */}
      <View
        style={{ flex: 1 }}
        {...pan.panHandlers}
        onTouchEnd={() => setTimeout(() => (inShelf.current = false), 0)}
        onTouchCancel={() => setTimeout(() => (inShelf.current = false), 0)}>
      <View style={s.pagerClip}>
        <Animated.View
          accessibilityRole="tablist"
          style={[s.pager, { width: slotW * 5, transform: [{ translateX: Animated.add(labelX, -slotW) }] }]}>
          {/* The page you're on is always in the middle, with the other two either side. */}
          {slots(filter).map((p) => (
            <Pressable
              key={p.k}
              accessibilityRole="tab"
              accessibilityState={{ selected: p.k === 0 }}
              accessibilityElementsHidden={Math.abs(p.k) === 2}
              onPress={() => p.k !== 0 && goPage(p.k > 0 ? 1 : -1)}
              style={[s.pagerTab, { width: slotW }]}>
              <Text style={p.k === highlight ? s.pagerOn : s.pagerOff}>{p.label}</Text>
            </Pressable>
          ))}
        </Animated.View>
      </View>
      <Animated.View
        style={{
          flex: 1,
          transform: [{ translateX: dragX }],
        }}>
      <FlatList
        data={data}
        keyExtractor={(p) => `${p.photoId}:${p.subject.id}`}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        showsVerticalScrollIndicator={false}
        // The list runs edge to edge (so the film graphic and rolls can too); its content keeps the page margin.
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ gap: 24, paddingTop: 10, paddingBottom: TAB_SPACE, paddingHorizontal: 20 }}
        numColumns={filter === 'razzin' ? 2 : 1}
        key={filter === 'razzin' ? 'grid' : 'list'}
        columnWrapperStyle={filter === 'razzin' ? { gap: 10 } : undefined}
        ListHeaderComponent={
          // Swiping inside the rolls shelf scrolls the rolls, not the feed pages.
          <View onTouchStart={() => (inShelf.current = true)}>
            {filter === 'razzin' ? (
              data.length ? <RollsShelf rolls={[]} emptyTitle="no featured rolls" /> : null
            ) : data.length || rolls?.length ? (
              <RollsShelf rolls={rolls} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          items === null ? (
            <View style={{ paddingTop: 40 }}>
              <FilmReel />
            </View>
          ) : filter !== 'razzin' && rolls?.length ? (
            // Nothing new, but there are rolls this week above: just the words.
            <CaughtUp small />
          ) : (
            // Nothing at all: the graphic.
            <View>
              <CaughtUp compact />
              {filter !== 'razzin' && followingCount === 0 ? (
                <Pressable onPress={() => router.push('/search')} style={({ pressed }) => [s.quietButton, { alignSelf: 'flex-start', marginLeft: 8, marginTop: 14, transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
                  <Text style={s.quietButtonText}>Find friends</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        ListFooterComponent={data.length > 0 ? <CaughtUp small /> : undefined}
        renderItem={({ item }) => {
          if (filter === 'razzin') {
            return (
              <View style={s.tile}>
                <Pressable onPress={() => router.push(`/feed/user/${item.subject.username}`)}>
                  <View>
                    <RazziMedia item={{ ...item, mediaType: 'image' }} style={s.tileImage} />
                    {item.mediaType === 'video' ? <PlayMark /> : null}
                  </View>
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={s.tileWho} numberOfLines={1} onPress={() => router.push(`/feed/user/${item.subject.username}`)}>
                    @{item.subject.username}
                  </Text>
                  <AccountBadge profile={item.subject} />
                </View>
                {item.caption ? (
                  <Text style={s.tileCaption} numberOfLines={2}>
                    {item.caption}
                  </Text>
                ) : null}
                <Text style={s.tileBy} onPress={() => router.push(`/feed/user/${item.photographer.username}`)}>
                  by @{item.photographer.username}
                </Text>
              </View>
            );
          }
          const e = likes[item.photoId] ?? { likes: 0, likedByMe: false };
          return (
            <PostFrame item={item}>
              {(media) => (
            <>
              <View style={s.header}>
                <Text style={s.who} onPress={() => router.push(`/feed/user/${item.subject.username}`)}>
                  @{item.subject.username}
                </Text>
                <AccountBadge profile={item.subject} />
                <Text style={s.meta}>by</Text>
                <Text style={s.by} onPress={() => router.push(`/feed/user/${item.photographer.username}`)}>
                  @{item.photographer.username}
                </Text>
                <Text style={s.meta}>· {timeAgo(item.takenAt)}</Text>
              </View>
              {media}
              <View style={s.actions}>
                {/* Like counts are hidden: press and hold the heart to see who liked it. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={e.likedByMe ? 'Unlike' : 'Like'}
                  accessibilityHint="Hold to see who liked it"
                  accessibilityState={{ selected: e.likedByMe }}
                  accessibilityActions={[{ name: 'longpress', label: 'See who liked it' }]}
                  onAccessibilityAction={() => router.push(`/likes/${item.photoId}`)}
                  onPress={() => toggleLike(item.photoId)}
                  onLongPress={() => router.push(`/likes/${item.photoId}`)}
                  delayLongPress={400}
                  style={s.action}>
                  <Icon
                    name={e.likedByMe ? 'heart' : 'heart-outline'}
                    size={26}
                    color={e.likedByMe ? colors.accent : colors.text}
                  />
                </Pressable>
                {/* The comment count is hidden too: tap to see them. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Comments"
                  onPress={() => router.push(`/comments/${item.photoId}`)}
                  style={s.action}>
                  <Icon name="chatbubble-outline" size={24} color={colors.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={saved.has(item.photoId) ? 'Saved. Tap to remove' : 'Save post'}
                  accessibilityState={{ selected: saved.has(item.photoId) }}
                  onPress={() => toggleSave(item.photoId)}
                  style={[s.action, { marginLeft: 'auto' }]}>
                  <Icon
                    name={saved.has(item.photoId) ? 'bookmark' : 'bookmark-outline'}
                    size={23}
                    color={saved.has(item.photoId) ? colors.accent : colors.text}
                  />
                </Pressable>
              </View>
              <Caption people={[item.subject]} caption={item.caption} />
            </>
              )}
            </PostFrame>
          );
        }}
      />
      <FadeTop />
      </Animated.View>
      </View>
    </Screen>
    </View>
  );
}

/**
 * One post in the feed. The photo or video keeps its own shape (never cropped), at the full page width,
 * and the name, actions and caption line up with its edges.
 */
function PostFrame({ item, children }: { item: Parameters<typeof RazziMedia>[0]['item']; children: (media: React.ReactNode) => React.ReactNode }) {
  const { width } = useWindowDimensions();
  const [ratio, setRatio] = useState(3 / 4);
  const onSize = useCallback((w: number, h: number) => setRatio(w / h), []);
  // Full width of the page; only very tall shots get narrower, so one post never fills more than the screen.
  const maxW = width - 40;
  const maxH = maxW * 1.5;
  const w = Math.round(Math.min(maxW, maxH * ratio));
  const h = Math.round(w / ratio);
  return (
    <View style={{ gap: 8, width: w, alignSelf: 'center' }}>
      {children(<RazziMedia item={item} onSize={onSize} style={[s.image, { width: w, height: h }]} />)}
    </View>
  );
}

const s = StyleSheet.create({
  quiet: { gap: 10, paddingTop: 24, alignItems: 'flex-start' },
  quietTitle: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 36, lineHeight: 40, color: colors.text },
  quietMark: { backgroundColor: '#DDD3F3' },
  quietDot: { fontFamily: 'SpaceGrotesk_600SemiBold', color: '#A99BCB' },
  quietButton: { marginTop: 4, backgroundColor: '#7A64C0', borderRadius: 999, paddingVertical: 13, paddingHorizontal: 22 },
  quietButtonText: { color: '#fff', fontFamily: fonts.serif, fontSize: 16, letterSpacing: -0.3 },
  search: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FBFAF8', borderWidth: 1, borderColor: '#E6E0D8', alignItems: 'center', justifyContent: 'center' },
  who: { color: colors.text, fontWeight: '800', fontSize: 16 },
  meta: { color: colors.muted, fontWeight: '400', fontSize: 14 },
  by: { color: colors.accent, fontWeight: '700', fontSize: 14 },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  image: { borderRadius: 16, backgroundColor: colors.card },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pagerClip: { overflow: 'hidden', marginTop: -10, marginBottom: 4 },
  pager: { flexDirection: 'row' },
  pagerTab: { alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  pagerOn: { color: colors.text, fontFamily: fonts.serif, fontSize: 19, letterSpacing: -0.5 },
  pagerOff: { color: '#A9ABB2', fontFamily: fonts.serif, fontSize: 15, letterSpacing: -0.3 },
  tile: { flex: 1, gap: 4, marginBottom: 6 },
  tileImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: 16, backgroundColor: colors.card },
  tileWho: { color: colors.text, fontWeight: '800', fontSize: 13, flexShrink: 1 },
  tileCaption: { color: colors.text, fontSize: 12, lineHeight: 16 },
  tileBy: { color: colors.accent, fontWeight: '700', fontSize: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44, paddingRight: 8 },
});
