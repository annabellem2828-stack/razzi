import { StyleSheet, Text } from 'react-native';

import type { Profile } from '../lib/types';
import { colors } from './ui';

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
      <Text style={s.names}>{joinNames(people.map(nameOf))}</Text>
      {caption ? ` ${caption}` : ''}
    </Text>
  );
}

const s = StyleSheet.create({
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  names: { color: colors.accentText, fontWeight: '800' },
});
