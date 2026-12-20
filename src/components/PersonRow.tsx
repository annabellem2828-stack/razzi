import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { getAvatarUrl } from '../lib/api';

import type { Profile } from '../lib/types';
import { colors } from './ui';

/** A person in a list, with optional buttons on the right. */
export function PersonRow({
  person,
  note,
  onPress,
  plain,
  noteStrong,
  wrapNote,
  children,
}: {
  person: Profile;
  note?: string;
  onPress?: () => void;
  /** No card background: for lists inside a screen section. */
  plain?: boolean;
  /** Darker, bolder note: for unread chats. */
  noteStrong?: boolean;
  /** Let the note wrap onto more lines instead of cutting it off with "...". */
  wrapNote?: boolean;
  children?: ReactNode;
}) {
  const [avatar, setAvatar] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getAvatarUrl(person).then((u) => live && setAvatar(u), () => {});
    return () => {
      live = false;
    };
  }, [person]);
  return (
    <Pressable
      style={[s.row, plain && s.plain]}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}>
      {/* Rounded square, like profile pictures everywhere else; initial until a picture is set. */}
      <View style={s.dot}>
        {avatar ? (
          <Image transition={180} source={{ uri: avatar }} style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={s.initial}>{(person.display_name || person.username).slice(0, 1).toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.name}>{person.display_name || person.username}</Text>
        <Text style={[s.muted, noteStrong && { color: colors.text, fontWeight: '700' }]} numberOfLines={wrapNote ? undefined : 1}>
          {note ?? `@${person.username}`}
        </Text>
      </View>
      {children ? <View style={{ flexDirection: 'row', gap: 6 }}>{children}</View> : null}
    </Pressable>
  );
}

export function SmallButton({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        kind === 'primary' ? { backgroundColor: colors.ink } : s.btnQuiet,
        { opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] },
      ]}>
      <Text style={[s.btnText, { color: kind === 'primary' ? '#FFFFFF' : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <Text style={s.section}>{children}</Text>;
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  plain: { backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 4 },
  dot: {
    width: 48,
    height: 48,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: colors.primaryText, fontWeight: '800' },
  name: { color: colors.text, fontWeight: '700', fontSize: 16 },
  muted: { color: colors.muted, fontSize: 14 },
  btn: { borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  btnQuiet: { borderWidth: 1, borderColor: '#D9D3CA' },
  btnText: { fontWeight: '600', fontSize: 15 },
  section: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 10,
  },
});
