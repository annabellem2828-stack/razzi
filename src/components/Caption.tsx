import { StyleSheet, Text } from 'react-native';

import type { Profile } from '../lib/types';
import { colors } from './ui';
import { openProfile, WithMentions } from './Mentions';

/** A person's name, falling back to their username if they haven't set one. */
export const nameOf = (p: Pick<Profile, 'display_name' | 'username'>) => p.display_name?.trim() || p.username;

/** "Maya", "Maya and Sam", "Maya, Sam and Leo" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "Maya caught mid-laugh…": the names of the people in the photo, then the photographer's words. */
export function Caption({ people, caption }: { people: Profile[]; caption: string | null }) {
  return (
    <Text style={s.text}>
      {/* Each name opens that person's profile, and so does any @handle in the caption. */}
      {people.map((p, i) => (
        <Text key={p.id}>
          {i === 0 ? '' : i === people.length - 1 ? ' and ' : ', '}
          <Text style={s.names} onPress={() => openProfile(p.username)}>
            {nameOf(p)}
          </Text>
        </Text>
      ))}
      {caption ? ' ' : ''}
      {caption ? <WithMentions text={caption} /> : null}
    </Text>
  );
}

const s = StyleSheet.create({
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  names: { color: colors.accentText, fontWeight: '800' },
});
