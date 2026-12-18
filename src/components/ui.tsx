import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptics } from '../lib/haptics';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

// White base with very light purple accents. Text colours pass WCAG AA.
export const colors = {
  bg: '#F5F2EE',
  card: '#FFFFFF',
  line: '#E2DDD5',
  text: '#1D1F1A',
  muted: '#6B6E66',
  /** Links, active tabs, selection borders. */
  accent: '#6B55A8',
  /** Main buttons: light lavender with dark purple text. */
  primary: '#E4DAF7',
  primaryText: '#3F3170',
  accentSoft: '#F3EEFC',
  accentText: '#4B3B7A',
  danger: '#B3261E',
};

/** Razzi's serif (loaded in the root layout). Used for titles, names and headers. */
export const fonts = { serif: 'InstrumentSerif_400Regular', serifItalic: 'InstrumentSerif_400Regular_Italic' };

/** Header title style shared by every stack and tab header. */
export const headerTitleStyle = { fontFamily: fonts.serif, fontSize: 26, color: colors.text };

/** A padded page. safeTop keeps it clear of the clock on screens with no header. */
export function Screen({ children, safeTop }: { children: ReactNode; safeTop?: boolean }) {
  if (safeTop) {
    return (
      <SafeAreaView edges={['top']} style={styles.screen}>
        {children}
      </SafeAreaView>
    );
  }
  return <View style={styles.screen}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && { color: colors.muted }]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  busy?: boolean;
}) {
  const bg = kind === 'primary' ? colors.primary : kind === 'danger' ? colors.danger : colors.accentSoft;
  const fg = kind === 'primary' ? colors.primaryText : kind === 'danger' ? '#FFFFFF' : colors.accentText;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} autoCapitalize="none" returnKeyType="done" {...props} style={styles.field} />;
}

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return <Text style={styles.error}>{error}</Text>;
}

export function Loading() {
  return (
    <View style={[styles.screen, { justifyContent: 'center' }]}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 },
  title: { color: colors.text, fontSize: 36, fontFamily: 'InstrumentSerif_400Regular', lineHeight: 40 },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
  button: { borderRadius: 18, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center' },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '600', letterSpacing: 0.2 },
  field: {
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  error: { color: colors.danger, fontSize: 14 },
});
