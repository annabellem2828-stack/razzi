import * as Updates from 'expo-updates';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from './ui';

/** Shown instead of closing the app when something breaks. Screenshot it and send it over. */
export function CrashScreen({ message, stack, onRetry }: { message: string; stack: string; onRetry?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <Text style={s.title}>Something went wrong</Text>
      <Text style={s.body}>Take a screenshot of this and send it to the Razzi team, then tap Reopen.</Text>
      <ScrollView style={s.box} contentContainerStyle={{ padding: 12 }}>
        <Text style={s.msg} selectable>
          {message}
        </Text>
        <Text style={s.stack} selectable>
          {stack.split('\n').slice(0, 25).join('\n')}
        </Text>
      </ScrollView>
      <Pressable
        style={s.btn}
        onPress={() => {
          if (onRetry) onRetry();
          else void Updates.reloadAsync().catch(() => {});
        }}>
        <Text style={s.btnText}>Reopen</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.text, opacity: 0.7, marginTop: 8, marginBottom: 16 },
  box: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12 },
  msg: { fontSize: 14, fontWeight: '700', color: '#B00020', marginBottom: 10 },
  stack: { fontSize: 11, color: '#333', fontFamily: 'Menlo' },
  btn: { marginTop: 16, backgroundColor: colors.text, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
