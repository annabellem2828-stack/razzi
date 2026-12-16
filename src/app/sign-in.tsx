import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../components/ui';
import { supabase } from '../lib/supabase';

const DEEP = '#3F3170';

const SLIDES = [
  {
    num: '01',
    title: 'Your friends capture you.',
    body: 'No posting to your own profile. Your friends add the moments they capture of you.',
    tint: '#C9B8E8',
  },
  {
    num: '02',
    title: 'You decide what stays.',
    body: 'Every photo comes to you for approval before it appears on your profile.',
    tint: '#B8D4C9',
  },
  {
    num: '03',
    title: 'Keep it real.',
    body: 'Every photo is captured in the moment. No old camera rolls, no curated memories.',
    tint: '#E8C9B8',
  },
];

type Step = 'welcome' | 0 | 1 | 2 | 'signup' | 'login' | 'verify';

/**
 * What people see before they have an account: a welcome, three onboarding
 * screens, then a sign-up that reads like an invitation. Logging in, and a
 * one-time email code for a forgotten password, live here too.
 *
 * The username and first name ride along as sign-up metadata; the onboarding
 * screen turns them into the profile as soon as there's a session.
 */
export default function SignIn() {
  const [step, setStep] = useState<Step>('welcome');
  const [firstName, setFirstName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = (s: Step) => {
    setError(null);
    setStep(s);
  };

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const usernameOk = /^[a-z0-9_]{3,20}$/.test(username);
  const canSignUp = firstName.trim().length > 0 && usernameOk && email.includes('@') && password.length >= 8;

  const signUp = () =>
    run(async () => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { first_name: firstName.trim(), username } },
      });
      if (error) throw error;
      // With email confirmation on, there's no session yet: ask for the code.
      if (!data.session) go('verify');
    });

  const logIn = () =>
    run(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    });

  const emailCode = () =>
    run(async () => {
      if (!email.includes('@')) throw new Error('Enter your email first.');
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
      if (error) throw error;
      go('verify');
    });

  const verify = () =>
    run(async () => {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
      if (error) throw error;
    });

  if (step === 'welcome') {
    return (
      <View style={[s.fill, { backgroundColor: '#F3EEFC' }]}>
        <SafeAreaView style={[s.fill, s.pad, { justifyContent: 'space-between' }]}>
          <View style={{ gap: 18, marginTop: 48 }}>
            <Text style={s.wordmark}>razzi</Text>
            <Text style={s.hero}>A profile you can’t build yourself.</Text>
            <Text style={s.lede}>Your life through their lens.</Text>
          </View>
          <View style={s.tiles} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {SLIDES.map((sl) => (
              <View key={sl.num} style={[s.tile, { backgroundColor: sl.tint }]} />
            ))}
          </View>
          <View style={{ gap: 6 }}>
            <Big label="Get started" onPress={() => go(0)} />
            <Quiet label="I already have an account" onPress={() => go('login')} />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (typeof step === 'number') {
    const sl = SLIDES[step];
    return (
      <SafeAreaView style={[s.fill, s.pad, { backgroundColor: colors.bg, justifyContent: 'space-between' }]}>
        <View style={s.obTop}>
          <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Step ${step + 1} of 3`}>
            {SLIDES.map((_, i) => (
              <View key={i} style={[s.dot, i === step && s.dotOn]} />
            ))}
          </View>
          <Pressable onPress={() => go('signup')} hitSlop={10} accessibilityRole="button">
            <Text style={s.skip}>Skip</Text>
          </Pressable>
        </View>
        <View style={[s.card, { backgroundColor: sl.tint }]}>
          <Text style={s.num}>{sl.num}</Text>
        </View>
        <View style={{ gap: 10 }}>
          <Text style={s.obTitle}>{sl.title}</Text>
          <Text style={s.obBody}>{sl.body}</Text>
        </View>
        <Big label={step === 2 ? 'Create your account' : 'Next'} onPress={() => go(step === 2 ? 'signup' : ((step + 1) as Step))} />
      </SafeAreaView>
    );
  }

  return (
    <KeyboardAvoidingView style={[s.fill, { backgroundColor: '#F3EEFC' }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={s.fill}>
        <ScrollView contentContainerStyle={[s.pad, { gap: 14, paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => go(step === 'signup' ? 2 : step === 'verify' ? 'login' : 'welcome')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>

          {step === 'signup' ? (
            <>
              <Text style={s.formTitle}>Welcome to Razzi.</Text>
              <Text style={s.formLede}>Let’s get you seen.</Text>
              <Input label="First name" placeholder="What do your friends call you?" value={firstName} onChangeText={setFirstName} autoCapitalize="words" maxLength={40} textContentType="givenName" />
              <Input
                label="Username"
                prefix="@"
                placeholder="yourname"
                value={username}
                onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                maxLength={20}
                textContentType="username"
                hint={username.length > 0 && !usernameOk ? 'At least 3 letters, numbers or underscores.' : undefined}
              />
              <Input label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
              <Input label="Password" placeholder="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" />
              <Big label="Create my account" onPress={signUp} busy={busy} disabled={!canSignUp} />
              <Inline text="Already on Razzi?" link="Log in" onPress={() => go('login')} />
            </>
          ) : step === 'login' ? (
            <>
              <Text style={s.formTitle}>Welcome back.</Text>
              <Text style={s.formLede}>Let’s see who caught you.</Text>
              <Input label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
              <Input label="Password" placeholder="Your password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" />
              <Big label="Log in" onPress={logIn} busy={busy} disabled={!email.includes('@') || password.length === 0} />
              <Quiet label="Forgot password? Email me a code" onPress={emailCode} />
              <Inline text="New here?" link="Create an account" onPress={() => go(0)} />
            </>
          ) : (
            <>
              <Text style={s.formTitle}>Check your email.</Text>
              <Text style={s.formLede}>Enter the code we sent to {email.trim()}.</Text>
              <Input label="Code" placeholder="123456" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" />
              <Big label="Continue" onPress={verify} busy={busy} disabled={code.trim().length < 6} />
            </>
          )}
          {error ? <Text style={s.error}>{error}</Text> : null}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Big({ label, onPress, busy, disabled }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [s.big, { opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }]}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.bigText}>{label}</Text>}
    </Pressable>
  );
}

function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={s.quiet}>{label}</Text>
    </Pressable>
  );
}

function Inline({ text, link, onPress }: { text: string; link: string; onPress: () => void }) {
  return (
    <Text style={s.inline}>
      {text}{' '}
      <Text style={s.inlineLink} onPress={onPress} accessibilityRole="link">
        {link}
      </Text>
    </Text>
  );
}

function Input({ label, prefix, hint, ...props }: TextInputProps & { label: string; prefix?: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.inputBox}>
        {prefix ? <Text style={s.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={label}
          {...props}
          style={s.input}
        />
      </View>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: 28, paddingTop: 16, paddingBottom: 24 },
  wordmark: { fontSize: 52, fontWeight: '800', letterSpacing: -2, color: DEEP },
  hero: { fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  lede: { fontSize: 18, color: colors.muted },
  tiles: { flexDirection: 'row', gap: 6, transform: [{ rotate: '-4deg' }], marginHorizontal: -8 },
  tile: { flex: 1, aspectRatio: 3 / 4, borderRadius: 14 },
  big: { backgroundColor: DEEP, borderRadius: 16, minHeight: 54, alignItems: 'center', justifyContent: 'center' },
  bigText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  quiet: { color: colors.accentText, fontSize: 15, fontWeight: '600' },
  obTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  dotOn: { width: 22, backgroundColor: DEEP },
  skip: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  card: { flex: 1, maxHeight: 420, borderRadius: 28, marginVertical: 24, padding: 18 },
  num: { fontSize: 64, fontWeight: '800', color: '#FFFFFF', letterSpacing: -2 },
  obTitle: { fontSize: 28, lineHeight: 33, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  obBody: { fontSize: 16, lineHeight: 23, color: colors.muted, marginBottom: 24 },
  formTitle: { fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -1, color: colors.text },
  formLede: { fontSize: 18, fontWeight: '600', color: colors.accentText, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: '700', color: colors.accentText },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  prefix: { color: colors.muted, fontSize: 16 },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 14 },
  hint: { color: colors.muted, fontSize: 13 },
  inline: { textAlign: 'center', fontSize: 14, color: colors.muted },
  inlineLink: { color: colors.accent, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 14 },
});
