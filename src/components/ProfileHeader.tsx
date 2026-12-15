import { useEffect, useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { getAvatar, getProfileStats } from '../lib/api';
import type { Profile, ProfileStats } from '../lib/types';
import { colors } from './ui';

/** Picture, name, bio and counts at the top of a profile. */
export function ProfileHeader({
  profile,
  reloadKey,
  action,
  children,
}: {
  profile: Profile;
  /** Change to reload the picture and counts. */
  reloadKey?: unknown;
  /** Shown at the top right, e.g. the settings button. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const [avatar, setAvatar] = useState<{ url: string; photographer: string } | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);

  useEffect(() => {
    let live = true;
    getAvatar(profile).then((a) => live && setAvatar(a), () => {});
    getProfileStats(profile.id).then((st) => live && setStats(st), () => {});
    return () => {
      live = false;
    };
  }, [profile, reloadKey]);

  return (
    <View style={s.wrap}>
      <View style={s.top}>
        <View style={s.avatar}>
          {avatar ? <Image source={{ uri: avatar.url }} style={StyleSheet.absoluteFill} /> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.name}>{profile.display_name || profile.username}</Text>
          <Text style={s.muted}>@{profile.username}</Text>
          {avatar ? <Text style={s.small}>Profile photo by @{avatar.photographer}</Text> : null}
        </View>
        {action}
      </View>
      {profile.bio ? <Text style={s.bio}>{profile.bio}</Text> : null}
      <View style={s.stats}>
        <Stat n={stats?.photos_of} label="photos of me" />
        <Stat n={stats?.followers} label="followers" />
        <Stat n={stats?.following} label="following" />
      </View>
      {children}
    </View>
  );
}

function Stat({ n, label }: { n: number | undefined; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={s.statNum}>{n ?? '–'}</Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14, marginBottom: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 3,
    borderColor: colors.accentSoft,
  },
  name: { color: colors.text, fontSize: 24, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 14 },
  small: { color: colors.muted, fontSize: 12 },
  bio: { color: colors.text, fontSize: 15, lineHeight: 21 },
  stats: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 16, paddingVertical: 12 },
  statNum: { color: colors.text, fontSize: 18, fontWeight: '800' },
});
