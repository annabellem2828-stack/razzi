import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { getAvatarUrl, getProfileStats } from '../lib/api';
import type { Profile, ProfileStats } from '../lib/types';
import { AccountBadge } from './AccountBadge';
import { MostRazziedBy } from './MostRazziedBy';
import { Icon } from './Icon';
import { colors } from './ui';

/** Picture, name, follower counts and bio at the top of a profile. */
export function ProfileHeader({
  profile,
  reloadKey,
  action,
  belowCounts,
  onPressFollowers,
  onPressFollowing,
  onPressHandle,
  children,
}: {
  profile: Profile;
  /** Change to reload the picture and counts. */
  reloadKey?: unknown;
  /** Shown at the top right, e.g. the settings button. */
  action?: ReactNode;
  /** Small buttons right under the follower counts (follow, message). */
  belowCounts?: ReactNode;
  /** Makes the follower and following counts tappable (your own profile). */
  onPressFollowers?: () => void;
  onPressFollowing?: () => void;
  /** Makes @username tappable, with a small arrow (switch account on your own profile). */
  onPressHandle?: () => void;
  /** Shown under the bio. A function gets the profile's counts (e.g. for the photo tabs). */
  children?: ReactNode | ((stats: ProfileStats | null) => ReactNode);
}) {
  const [avatar, setAvatar] = useState<string | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);

  useEffect(() => {
    let live = true;
    getAvatarUrl(profile).then((a) => live && setAvatar(a), () => {});
    getProfileStats(profile.id).then((st) => live && setStats(st), () => {});
    return () => {
      live = false;
    };
  }, [profile, reloadKey]);

  return (
    <View style={s.wrap}>
      <View style={s.top}>
        <View style={s.avatar}>
          {avatar ? (
            <Image transition={180} source={{ uri: avatar }} style={StyleSheet.absoluteFill} />
          ) : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -6 }}>
            <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {profile.display_name || profile.username}
              <Text style={s.dot}>.</Text>
            </Text>
            <AccountBadge profile={profile} />
          </View>
          {onPressHandle ? (
            <Pressable onPress={onPressHandle} accessibilityRole="button" accessibilityLabel={`@${profile.username}, switch account`} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
              <Text style={s.muted}>@{profile.username}</Text>
              <Icon name="chevron-down" size={12} color={colors.muted} />
            </Pressable>
          ) : (
            <Text style={s.muted}>@{profile.username}</Text>
          )}
          <View style={s.counts}>
            <Pressable
              onPress={onPressFollowers}
              disabled={!onPressFollowers}
              accessibilityRole={onPressFollowers ? 'button' : undefined}
              hitSlop={8}>
              <Text style={s.muted}>
                <Text style={s.count}>{stats?.followers ?? '–'}</Text> followers
              </Text>
            </Pressable>
            <Pressable
              onPress={onPressFollowing}
              disabled={!onPressFollowing}
              accessibilityRole={onPressFollowing ? 'button' : undefined}
              hitSlop={8}>
              <Text style={s.muted}>
                <Text style={s.count}>{stats?.following ?? '–'}</Text> following
              </Text>
            </Pressable>
          </View>
          {belowCounts}
        </View>
        {action}
      </View>
      {profile.bio ? <Text style={s.bio}>{profile.bio}</Text> : null}
      <MostRazziedBy userId={profile.id} reloadKey={reloadKey} />
      {typeof children === 'function' ? children(stats) : children}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14, marginBottom: 14 },
  top: { flexDirection: 'row', alignItems: 'stretch', gap: 16 },
  // A rounded square as tall as the name, counts and buttons beside it.
  avatar: { aspectRatio: 1, minHeight: 76, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.primary },
  name: { flexShrink: 1, color: colors.text, fontSize: 42, fontFamily: 'InstrumentSerif_400Regular_Italic', lineHeight: 46, letterSpacing: -0.5 },
  dot: { fontFamily: 'InstrumentSerif_400Regular', color: '#A99BCB' },
  muted: { color: colors.muted, fontSize: 14 },
  counts: { flexDirection: 'row', gap: 14, marginTop: 4 },
  count: { color: colors.text, fontWeight: '800' },
  bio: { color: colors.text, fontSize: 15, lineHeight: 21 },
});
