import { useEffect, useState } from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import {
  useWindowDimensions,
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
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts } from '../components/ui';
import { ApproveVisual, RollsVisual, SnapVisual } from '../components/OnboardVisuals';
import { supabase } from '../lib/supabase';
import { appleSignInAvailable, signInWithApple } from '../lib/appleSignIn';
import { signInWithGoogle } from '../lib/googleSignIn';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Icon } from '../components/Icon';
import { FilmReel } from '../components/FilmReel';

const INK = '#1C1C1C';
const CREAM = '#F5F2EE';
const LILAC = '#8C80B4';
const DOT = '#A99BCB';
const SERIF = fonts.serif;
const SERIF_ITALIC = fonts.serifItalic;

const SLIDES = [
  { num: '01', pre: 'Friends ', hl: 'snap', post: ' you', body: 'Your profile, built by your friends.' },
  { num: '02', pre: 'You ', hl: 'decide', post: '', body: 'Nothing shows on your profile until you approve it.' },
  { num: '03', pre: 'Make a ', hl: 'roll', post: '', body: 'Turn any photos into an album. It lives on your profile and in friends’ feeds.' },
];

const ROLLS = [
  {
    name: 'summer roll',
    count: 24,
    meta: '@mia · Contax T2 · Aug 2026',
    photos: [
      require('../../assets/welcome/bed.jpg'),
      require('../../assets/welcome/snow.jpg'),
      require('../../assets/welcome/beanie.jpg'),
      require('../../assets/welcome/room.jpg'),
    ],
  },
  {
    name: 'ski week',
    count: 18,
    meta: '@theo · iPhone · Dec 2026',
    photos: [
      require('../../assets/welcome/garden.jpg'),
      require('../../assets/welcome/hike.jpg'),
      require('../../assets/welcome/party.jpg'),
      require('../../assets/welcome/trail.jpg'),
    ],
  },
];

/** The welcome screen's photo wall: three straight, staggered columns. */
const WALL: { photos: number[]; ratio: number; offset: number }[] = [
  {
    photos: [
      require('../../assets/welcome/snow.jpg'),
      require('../../assets/welcome/bed.jpg'),
      require('../../assets/welcome/beanie.jpg'),
    ],
    ratio: 4 / 5,
    offset: 30,
  },
  {
    photos: [
      require('../../assets/welcome/room.jpg'),
      require('../../assets/welcome/garden.jpg'),
      require('../../assets/welcome/hike.jpg'),
    ],
    ratio: 4 / 5,
    offset: 0,
  },
  { photos: [require('../../assets/welcome/party.jpg'), require('../../assets/welcome/trail.jpg')], ratio: 4 / 7, offset: 44 },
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
  const { width: screenW } = useWindowDimensions();
  // Three columns across the full screen width, 12 padding each side, 8 between.
  const colW = Math.floor((screenW - 24 - 16) / 3);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appleOk, setAppleOk] = useState(false);
  useEffect(() => {
    appleSignInAvailable().then(setAppleOk).catch(() => {});
  }, []);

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
  const canSignUp = firstName.trim().length > 0 && lastName.trim().length > 0 && usernameOk && email.includes('@') && password.length >= 8 && agreed;

  const signUp = () =>
    run(async () => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { first_name: firstName.trim(), last_name: lastName.trim(), username, agreed_to_terms_at: new Date().toISOString() } },
      });
      if (error) throw error;
      // With email confirmation on, there's no session yet: ask for the code.
      if (!data.session) go('verify');
    });

  const apple = () =>
    run(async () => {
      await signInWithApple();
    });

  const google = () =>
    run(async () => {
      await signInWithGoogle();
    });

  const appleButton = (
    <>
      <View style={s.socialRow}>
        {appleOk ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={999}
            style={s.appleButton}
            onPress={() => void apple()}
          />
        ) : null}
        <Pressable style={s.googleButton} onPress={() => void google()} accessibilityRole="button" accessibilityLabel="Sign in with Google">
          <Ionicons name="logo-google" size={16} color={INK} />
          <Text style={s.googleText}>Google</Text>
        </Pressable>
      </View>
      {step === 'signup' ? (
        <Text style={s.appleTerms}>
          By continuing with Apple or Google you agree to the{' '}
          <Text style={s.inlineLink} onPress={() => router.push('/legal/terms')}>Terms</Text>,{' '}
          <Text style={s.inlineLink} onPress={() => router.push('/legal/rules')}>Community Rules</Text> and{' '}
          <Text style={s.inlineLink} onPress={() => router.push('/legal/privacy')}>Privacy Policy</Text>.
        </Text>
      ) : null}
      <View style={s.orRow}>
        <View style={s.orLine} />
        <Text style={s.orText}>or with email</Text>
        <View style={s.orLine} />
      </View>
    </>
  );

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
      <View style={[s.fill, { backgroundColor: CREAM }]}>
        <SafeAreaView style={[s.fill, s.pad]}>
          <Text style={s.wordmark}>
            razzi<Text style={s.dot}>.</Text>
          </Text>
          <Text style={s.script}>your life through their lens.</Text>
          <View style={s.collage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={s.columns}>
              {WALL.map((col, i) => (
                <View key={i} style={[s.column, { width: colW, marginTop: col.offset }]}>
                  {col.photos.map((src, j) => (
                    <Image transition={180} key={j} source={src} style={[s.wallPhoto, { width: colW, height: Math.round(colW / col.ratio) }]} contentFit="cover" />
                  ))}
                </View>
              ))}
            </View>
            <LinearFade />
          </View>
          <Big label="Get started" onPress={() => go(0)} />
          <Inline text="Already have an account?" link="Log in" onPress={() => go('login')} />
        </SafeAreaView>
      </View>
    );
  }

  if (typeof step === 'number') {
    const sl = SLIDES[step];
    return (
      <View style={[s.fill, { backgroundColor: CREAM }]}>
        <SafeAreaView style={[s.fill, s.pad]}>
          <View style={s.obTop}>
            <Pressable
              onPress={() => go(step === 0 ? 'welcome' : ((step - 1) as Step))}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back">
              <Icon name="chevron-back" size={24} color={INK} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Step ${step + 1} of 3`}>
              {SLIDES.map((_, i) => (
                <View key={i} style={[s.progress, i === step && s.progressOn]} />
              ))}
            </View>
            <View style={{ width: 24 }} />
          </View>
          <View style={s.obPhotoWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {step === 0 ? (
              <SnapVisual key="snap" photo={require('../../assets/welcome/ob1.jpg')} />
            ) : step === 1 ? (
              <ApproveVisual key="approve" photo={require('../../assets/welcome/ob3.jpg')} />
            ) : (
              <RollsVisual key="rolls" rolls={ROLLS} />
            )}
          </View>
          {/* Fixed height, so the button never moves between slides. */}
          <View style={s.obText}>
            <Text style={s.obNum}>{sl.num}</Text>
            <Text style={s.obTitle}>
              {sl.pre}
              <Text style={s.obHl}>{sl.hl}</Text>
              {sl.post}
              <Text style={{ color: DOT }}>.</Text>
            </Text>
            <Text style={s.obBody}>{sl.body}</Text>
          </View>
          <Big label={step === 2 ? 'Create your account' : 'Next'} onPress={() => go(step === 2 ? 'signup' : ((step + 1) as Step))} />
        </SafeAreaView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={[s.fill, { backgroundColor: CREAM }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={s.fill}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.pad, { gap: 10, paddingTop: 8, paddingBottom: 24 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <Pressable
            onPress={() => go(step === 'signup' ? 2 : step === 'verify' ? 'login' : 'welcome')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
            <Icon name="chevron-back" size={24} color={INK} />
          </Pressable>

          {step === 'signup' ? (
            <>
              <Text style={s.formTitle}>
                Welcome to <Text style={{ fontFamily: SERIF_ITALIC }}>razzi</Text>
                <Text style={s.dot}>.</Text>
              </Text>
              <Text style={s.formLede}>let’s get you seen.</Text>
              {appleButton}
              <View style={s.nameRow}>
                <View style={{ flex: 1 }}>
                  <Input label="First name" placeholder="First" value={firstName} onChangeText={setFirstName} autoCapitalize="words" maxLength={40} textContentType="givenName" />
                </View>
                <View style={{ flex: 1 }}>
                  <Input label="Last name" placeholder="Last" value={lastName} onChangeText={setLastName} autoCapitalize="words" maxLength={40} textContentType="familyName" />
                </View>
              </View>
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
              <Pressable
                onPress={() => setAgreed((a) => !a)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: agreed }}
                style={s.agreeRow}>
                <View style={[s.box, agreed && s.boxOn]}>
                  {agreed ? <Icon name="checkmark" size={16} color="#fff" /> : null}
                </View>
                <Text style={s.agreeText}>
                  I’m 13 or older and agree to the{' '}
                  <Text style={s.inlineLink} onPress={() => router.push('/legal/terms')}>Terms</Text>,{' '}
                  <Text style={s.inlineLink} onPress={() => router.push('/legal/rules')}>Community Rules</Text> and{' '}
                  <Text style={s.inlineLink} onPress={() => router.push('/legal/privacy')}>Privacy Policy</Text>.
                </Text>
              </Pressable>
              <Big label="Create my account" onPress={signUp} busy={busy} disabled={!canSignUp} />
              <Inline text="Already on Razzi?" link="Log in" onPress={() => go('login')} />
            </>
          ) : step === 'login' ? (
            <>
              <Text style={s.formTitle}>Welcome back.</Text>
              <Text style={s.formLede}>let’s see who caught you.</Text>
              {appleButton}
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

/** Fades the bottom of the photo wall into the background. */
function LinearFade() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(245,242,238,0)', CREAM]}
      style={s.fade}
    />
  );
}

function Big({ label, onPress, busy, disabled }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [s.big, { opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }]}>
      {busy ? (
        <FilmReel size={26} tail={false} color="#FFFFFF" holeColor={INK} />
      ) : (
        <>
          <Text style={s.bigText}>{label}</Text>
          <Icon name="arrow-forward" size={22} color="#FFFFFF" style={s.bigArrow} />
        </>
      )}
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
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.inputBox}>
        {prefix ? <Text style={s.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={label}
          returnKeyType="done"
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
  pad: { paddingHorizontal: 30, paddingTop: 24, paddingBottom: 24 },
  wordmark: { fontFamily: SERIF_ITALIC, fontSize: 88, lineHeight: 96, letterSpacing: -4, color: INK },
  dot: { fontFamily: SERIF, color: DOT },
  script: { fontFamily: SERIF_ITALIC, fontSize: 22, lineHeight: 26, color: LILAC, marginTop: 6, marginLeft: 4 },
  collage: { flex: 1, marginHorizontal: -30, marginVertical: 20, overflow: 'hidden' },
  columns: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  column: { gap: 8 },
  wallPhoto: { borderRadius: 12, backgroundColor: '#2A2724' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 },
  photo: { position: 'absolute', borderRadius: 10, backgroundColor: '#3A332D', shadowColor: '#28201A', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 10 } },
  big: { backgroundColor: INK, borderRadius: 18, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  bigText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  bigArrow: { position: 'absolute', right: 22 },
  quiet: { color: INK, fontSize: 15, fontWeight: '600', textDecorationLine: 'underline' },
  obTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  progress: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D6D0C8' },
  progressOn: { width: 22, backgroundColor: INK },
  obPhotoWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 18 },
  obText: { minHeight: 150, marginBottom: 18 },
  obNum: { fontFamily: SERIF, fontSize: 22, color: LILAC },
  obTitle: { fontFamily: SERIF, fontSize: 32, lineHeight: 36, letterSpacing: -1, color: INK, marginTop: 2 },
  obHl: { backgroundColor: '#DDD3F3' },
  obBody: { fontSize: 16, lineHeight: 23, color: '#5E5A55', marginTop: 10 },
  formTitle: { fontFamily: SERIF, fontSize: 30, lineHeight: 34, letterSpacing: -1, color: INK },
  formLede: { fontFamily: SERIF_ITALIC, fontSize: 18, color: LILAC, marginTop: -4, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '600', color: INK },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2DDD5',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  prefix: { color: '#8A857F', fontSize: 16 },
  input: { flex: 1, fontSize: 16, color: INK, paddingVertical: 11 },
  hint: { color: colors.muted, fontSize: 13 },
  inline: { textAlign: 'center', fontSize: 15, color: INK, marginTop: 18 },
  inlineLink: { color: INK, fontWeight: '600', textDecorationLine: 'underline' },
  socialRow: { flexDirection: 'row', gap: 8 },
  nameRow: { flexDirection: 'row', gap: 8 },
  appleButton: { height: 46, flex: 1 },
  googleButton: { height: 46, flex: 1, borderRadius: 999, borderWidth: 1.5, borderColor: INK, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  googleText: { fontSize: 16, fontWeight: '600', color: INK },
  appleTerms: { fontSize: 11, lineHeight: 15, color: '#8A847C', textAlign: 'center', marginTop: 2 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#CFC8BE' },
  orText: { fontSize: 12, color: '#8A847C' },
  agreeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 2 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: INK, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: INK },
  agreeText: { flex: 1, fontSize: 13, lineHeight: 18, color: INK },
  error: { color: colors.danger, fontSize: 14 },
});
