import { router } from 'expo-router';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { colors } from './ui';

/** Opens someone's profile from an @handle anywhere in the app. */
export function openProfile(username: string) {
  router.push(`/user/${username}`);
}

/** An @handle that opens that person's profile when tapped. Nest it inside other Text. */
export function Handle({ username, style, prefix = '@' }: { username: string; style?: StyleProp<TextStyle>; prefix?: string }) {
  return (
    <Text style={style} onPress={() => openProfile(username)} accessibilityRole="link" suppressHighlighting={false}>
      {prefix}
      {username}
    </Text>
  );
}

/** Text where every @handle (letters, numbers, dots, underscores) is tappable. */
export function WithMentions({ text, mentionStyle }: { text: string; mentionStyle?: StyleProp<TextStyle> }) {
  const parts = text.split(/(@[A-Za-z0-9_.]{2,30})/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('@') && i % 2 === 1 ? (
          <Handle key={i} username={p.slice(1).replace(/\.+$/, '')} style={[{ color: colors.accentText, fontWeight: '700' }, mentionStyle]} />
        ) : (
          p
        ),
      )}
    </>
  );
}
