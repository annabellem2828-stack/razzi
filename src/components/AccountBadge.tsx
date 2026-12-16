import { StyleSheet, Text } from 'react-native';

import type { Profile } from '../lib/types';
import { colors } from './ui';

/** A small "Creator" or "Brand" tag next to a name. Nothing for regular accounts. */
export function AccountBadge({ profile }: { profile: Pick<Profile, 'account_type'> }) {
  if (profile.account_type !== 'creator' && profile.account_type !== 'brand') return null;
  return <Text style={s.badge}>{profile.account_type === 'brand' ? 'Brand' : 'Creator'}</Text>;
}

const s = StyleSheet.create({
  badge: {
    color: colors.accentText,
    backgroundColor: colors.accentSoft,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
});
