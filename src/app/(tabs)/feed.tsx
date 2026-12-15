import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Caption } from '../../components/Caption';
import { Segmented } from '../../components/Segmented';
import { Body, colors, ErrorText, Screen } from '../../components/ui';
import { getEngagement, getFeed, getFollowState, getSavedIds, setLiked, setSaved, type Engagement } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ProfilePhoto } from '../../lib/types';

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

/** New photos added to the profiles of people I follow. Friends = people who follow you back. */
export default function Feed() {
  const myId = useMyId();
  const [items, setItems] = useState<ProfilePhoto[] | null>(null);
  const [likes, setLikes] = useState<Record<string, Engagement>>({});
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'following' | 'friends'>('following');
  const [friends, setFriends] = useState<Set<string>>(new Set());
  const [saved, setSavedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const [feed, follows, savedIds] = await Promise.all([getFeed(myId), getFollowState(myId), getSavedIds(myId)]);
      setSavedIds(savedIds);
      const followerIds = new Set(follows.followers.map((p) => p.id));
      setFriends(new Set(follows.following.filter((p) => followerIds.has(p.id)).map((p) => p.id)));
      setItems(feed);
      setLikes(await getEngagement([...new Set(feed.map((p) => p.photoId))], myId));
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
      <FlatList
        data={(items ?? []).filter(
          (p) => filter === 'following' || friends.has(p.subject.id) || friends.has(p.photographer.id),
        )}
        keyExtractor={(p) => `${p.photoId}:${p.subject.id}`}
        refreshing={items === null}
        onRefresh={load}
        contentContainerStyle={{ gap: 24, paddingBottom: 24 }}
        ListHeaderComponent={
          <Segmented
            options={[
              { value: 'following', label: 'Following' },
              { value: 'friends', label: 'Friends' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        }
        ListEmptyComponent={
          <Body muted>{items === null
              ? 'Loading…'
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
                <Text style={s.meta}>by</Text>
                <Text style={s.by} onPress={() => router.push(`/user/${item.photographer.username}`)}>
                  @{item.photographer.username}
                </Text>
                <Text style={s.meta}>· {timeAgo(item.takenAt)}</Text>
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
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44, paddingRight: 8 },
});
