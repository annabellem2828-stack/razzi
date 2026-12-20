import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptics } from '../lib/haptics';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { FilmReel } from './FilmReel';

// White base with very light purple accents. Text colours pass WCAG AA.
/** The floating tab oval: its height and gap from the screen sides. */
export const TAB_PILL = { height: 56, side: 16 };
/** Room to leave at the bottom of a tab's scrolling content so the last item clears the oval. */
export const TAB_SPACE = 104;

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
  /** Solid lilac for the main action ("Add to profile"); white text on it passes AA. */
  lilac: '#7A64C0',
  /** The dot after page titles and names. */
  dot: '#A99BCB',
  ink: '#1C1C1C',
};

/** Razzi's serif (loaded in the root layout). Used for titles, names and headers. */
/** Headings use Space Grotesk (semi-bold). The old names stay so callers don't change. */
export const fonts = { serif: 'SpaceGrotesk_600SemiBold', serifItalic: 'SpaceGrotesk_600SemiBold' };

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

/** Big lowercase italic page title with the lilac dot ("inbox."), clear of the clock. */
export function PageTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.bg }}>
      <View style={styles.pageTitleRow}>
        <Text style={styles.pageTitle} accessibilityRole="header">
          {title}
          <Text style={{ fontFamily: 'SpaceGrotesk_600SemiBold', color: colors.dot }}>.</Text>
        </Text>
        {right}
      </View>
    </SafeAreaView>
  );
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
  kind?: 'primary' | 'secondary' | 'danger' | 'dark';
  disabled?: boolean;
  busy?: boolean;
}) {
  const bg = kind === 'primary' ? colors.lilac : kind === 'danger' ? colors.danger : kind === 'dark' ? colors.ink : 'transparent';
  const fg = kind === 'secondary' ? colors.text : '#FFFFFF';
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
        kind === 'secondary' && styles.outlined,
      ]}>
      {busy ? <FilmReel size={24} tail={false} color={fg} holeColor={bg === 'transparent' ? colors.bg : bg} /> : <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>}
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
      <FilmReel />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 },
  title: { color: colors.text, fontSize: 30, fontFamily: 'SpaceGrotesk_600SemiBold', lineHeight: 36, letterSpacing: -1 },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
  outlined: { borderWidth: 1, borderColor: '#D9D3CA' },
  pageTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  pageTitle: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 30, lineHeight: 36, letterSpacing: -1.2, color: colors.ink },
  button: { borderRadius: 999, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center' },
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
