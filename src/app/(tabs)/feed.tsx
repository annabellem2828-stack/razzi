import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { AccountBadge } from '../../components/AccountBadge';
import { Caption } from '../../components/Caption';
import { Body, colors, ErrorText, Screen } from '../../components/ui';
import {
  follow,
  getEngagement,
  getFeed,
  getFollowState,
  getRazzin,
  getSavedIds,
  listDiscoverable,
  setLiked,
  setSaved,
  type Engagement,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Profile, ProfilePhoto } from '../../lib/types';

type Page = 'razzin' | 'following' | 'friends';
const PAGES: { value: Page; label: string }[] = [
  { value: 'razzin', label: 'Razzin' },
  { value: 'following', label: 'Following' },
  { value: 'friends', label: 'Friends' },
];

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

/**
 * Three pages you swipe between: Razzin (explore: creators and brands) on the left,
 * Following in the middle, and Friends (people who follow you back) on the right.
 */
export default function Feed() {
  const myId = useMyId();
  const [items, setItems] = useState<ProfilePhoto[] | null>(null);
  const [likes, setLikes] = useState<Record<string, Engagement>>({});
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Page>('following');
  const [razzin, setRazzin] = useState<ProfilePhoto[] | null>(null);
  const [creators, setCreators] = useState<Profile[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [friends, setFriends] = useState<Set<string>>(new Set());
  const [saved, setSavedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const [feed, follows, savedIds, explore, discover] = await Promise.all([
        getFeed(myId),
        getFollowState(myId),
        getSavedIds(myId),
        getRazzin(),
        listDiscoverable(myId),
      ]);
      setRazzin(explore);
      setCreators(discover);
      setFollowingIds(new Set([...follows.following, ...follows.requested].map((p) => p.id)));
      setSavedIds(savedIds);
      const followerIds = new Set(follows.followers.map((p) => p.id));
      setFriends(new Set(follows.following.filter((p) => followerIds.has(p.id)).map((p) => p.id)));
      setItems(feed);
      setLikes(await getEngagement([...new Set([...feed, ...explore].map((p) => p.photoId))], myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function toggleSave(photoId: string) {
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

  /** Swipe left or right to move between the three pages. */
  function onTouchEnd(e: GestureResponderEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.nativeEvent.pageX - start.x;
    const dy = e.nativeEvent.pageY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const at = PAGES.findIndex((p) => p.value === filter);
    const next = PAGES[Math.max(0, Math.min(PAGES.length - 1, at + (dx < 0 ? 1 : -1)))];
    setFilter(next.value);
  }

  async function followCreator(id: string) {
    setFollowingIds((cur) => new Set(cur).add(id));
    try {
      await follow(myId, id);
    } catch (e) {
      setFollowingIds((cur) => {
        const next = new Set(cur);
        next.delete(id);
        return next;
      });
      setError((e as Error).message);
    }
  }

  async function toggleLike(photoId: string) {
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

  return (
    <Screen>
      <ErrorText error={error} />
      <View
        style={{ flex: 1 }}
        onTouchStart={(e) => (touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
        onTouchEnd={onTouchEnd}>
      <FlatList
        data={
          filter === 'razzin'
            ? (razzin ?? [])
            : (items ?? []).filter(
                (p) => filter === 'following' || friends.has(p.subject.id) || friends.has(p.photographer.id),
              )
        }
        keyExtractor={(p) => `${p.photoId}:${p.subject.id}`}
        refreshing={items === null}
        onRefresh={load}
        contentContainerStyle={{ gap: 24, paddingBottom: 24 }}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <View accessibilityRole="tablist" style={s.pager}>
              {PAGES.map((p) => (
                <Pressable
                  key={p.value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: filter === p.value }}
                  onPress={() => setFilter(p.value)}
                  style={s.pagerTab}>
                  <Text style={filter === p.value ? s.pagerOn : s.pagerOff}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={s.dots}>
              {PAGES.map((p) => (
                <View key={p.value} style={[s.dot, filter === p.value && s.dotOn]} />
              ))}
            </View>
            {filter === 'razzin' && creators.length ? (
              <>
                <Text style={s.label}>CREATORS AND BRANDS</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                  {creators.map((c) => (
                    <Pressable key={c.id} onPress={() => router.push(`/user/${c.username}`)} style={s.creator}>
                      <View style={[s.creatorPic, c.account_type === 'brand' && { borderRadius: 14 }]}>
                        <Text style={s.initial}>{(c.display_name || c.username).slice(0, 1).toUpperCase()}</Text>
                      </View>
                      <Text style={s.creatorName} numberOfLines={1}>
                        {c.display_name || c.username}
                      </Text>
                      <AccountBadge profile={c} />
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Body muted>{items === null
              ? 'Loading…'
              : filter === 'razzin'
                ? 'Nothing on Razzin yet. Razzis of creators and brands you don’t follow show up here.'
                : filter === 'friends'
                ? 'Nothing from friends yet. Friends are people you follow who follow you back.'
                : 'Quiet in here. Follow people and snap them to get things going.'}</Body>
        }
        renderItem={({ item }) => {
          const e = likes[item.photoId] ?? { likes: 0, likedByMe: false };
          return (
            <View style={{ gap: 8 }}>
              <View style={s.header}>
                <Text style={s.who} onPress={() => router.push(`/user/${item.subject.username}`)}>
                  @{item.subject.username}
                </Text>
                <AccountBadge profile={item.subject} />
                <Text style={s.meta}>by</Text>
                <Text style={s.by} onPress={() => router.push(`/user/${item.photographer.username}`)}>
                  @{item.photographer.username}
                </Text>
                <Text style={s.meta}>· {timeAgo(item.takenAt)}</Text>
                {filter === 'razzin' ? (
                  <Pressable
                    onPress={() => followCreator(item.subject.id)}
                    disabled={followingIds.has(item.subject.id)}
                    style={[s.follow, followingIds.has(item.subject.id) && { backgroundColor: colors.accentSoft }]}>
                    <Text style={s.followText}>{followingIds.has(item.subject.id) ? 'Following' : 'Follow'}</Text>
                  </Pressable>
                ) : null}
              </View>
              {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={s.image} /> : null}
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
                  <Ionicons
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
                  <Ionicons name="chatbubble-outline" size={24} color={colors.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={saved.has(item.photoId) ? 'Saved. Tap to remove' : 'Save post'}
                  accessibilityState={{ selected: saved.has(item.photoId) }}
                  onPress={() => toggleSave(item.photoId)}
                  style={[s.action, { marginLeft: 'auto' }]}>
                  <Ionicons
                    name={saved.has(item.photoId) ? 'bookmark' : 'bookmark-outline'}
                    size={23}
                    color={saved.has(item.photoId) ? colors.accent : colors.text}
                  />
                </Pressable>
              </View>
              <Caption people={[item.subject]} caption={item.caption} />
            </View>
          );
        }}
      />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  who: { color: colors.text, fontWeight: '800', fontSize: 16 },
  meta: { color: colors.muted, fontWeight: '400', fontSize: 14 },
  by: { color: colors.accent, fontWeight: '700', fontSize: 14 },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  image: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: colors.card },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pager: { flexDirection: 'row' },
  pagerTab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  pagerOn: { color: colors.text, fontWeight: '800', fontSize: 17 },
  pagerOff: { color: colors.muted, fontWeight: '600', fontSize: 15 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: -8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  dotOn: { width: 18, backgroundColor: colors.accent },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  creator: { alignItems: 'center', gap: 4, width: 68 },
  creatorPic: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: colors.accentText, fontWeight: '800', fontSize: 20 },
  creatorName: { color: colors.text, fontSize: 12, fontWeight: '700' },
  follow: { marginLeft: 'auto', backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  followText: { color: colors.primaryText, fontWeight: '700', fontSize: 13 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44, paddingRight: 8 },
});
