import { StyleSheet, Text } from 'react-native';

import { colors } from './ui';

/** "@maya caught mid-laugh…": the names of the people in the photo, then the photographer's words. */
export function Caption({ usernames, caption }: { usernames: string[]; caption: string | null }) {
  return (
    <Text style={s.text}>
      <Text style={s.names}>{usernames.map((u) => `@${u}`).join(' ')}</Text>
      {caption ? ` ${caption}` : ''}
    </Text>
  );
}

const s = StyleSheet.create({
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  names: { color: colors.accentText, fontWeight: '800' },
});
