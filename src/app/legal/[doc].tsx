import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors } from '../../components/ui';
import { LEGAL_DOCS, type LegalKey } from '../../lib/legal';

/** Privacy Policy, Terms of Use or Community Rules. Opens signed in or out. */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const d = LEGAL_DOCS[(doc as LegalKey) in LEGAL_DOCS ? (doc as LegalKey) : 'terms'];
  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 48, gap: 10 }}>
      <Stack.Screen options={{ title: d.title }} />
      <Text style={s.updated}>Last updated {d.updated}</Text>
      <Text style={s.p}>{d.intro}</Text>
      {d.sections.map((sec) => (
        <Text key={sec.heading} style={s.h} accessibilityRole="header">
          {sec.heading}
          {'\n'}
          {sec.body.map((para, i) => (
            <Text key={i} style={s.p}>
              {i ? '\n\n' : ''}
              {para}
            </Text>
          ))}
        </Text>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  updated: { color: colors.muted, fontSize: 13 },
  h: { color: colors.text, fontWeight: '800', fontSize: 17, marginTop: 14, lineHeight: 30 },
  p: { color: colors.text, fontWeight: '400', fontSize: 15, lineHeight: 22 },
});
