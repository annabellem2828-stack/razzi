import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';
import { colors, fonts } from './ui';

/** "Find friends from your contacts": opens the contacts screen. */
export function ContactsCard() {
  return (
    <Pressable
      onPress={() => router.push('/contacts')}
      accessibilityRole="button"
      style={({ pressed }) => [s.card, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <View style={s.icon}>
        <Icon name="person-add-outline" size={20} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.title}>Find friends from your contacts</Text>
        <Text style={s.sub}>See who you know on Razzi</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 18, padding: 14 },
  icon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.serif, fontSize: 16, letterSpacing: -0.3, color: colors.text },
  sub: { color: colors.muted, fontSize: 13, marginTop: 1 },
});
