import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { Body, Button, ErrorText, Field, Screen, Title } from '../components/ui';
import { supabase } from '../lib/supabase';

/** Email one-time code sign-in. No passwords, no deep links needed. */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(error.message);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Title>Razzi</Title>
        <Body muted>Your profile is made by other people. Every photo of you is taken by someone else.</Body>
        {!sent ? (
          <>
            <Field placeholder="you@example.com" keyboardType="email-address" value={email} onChangeText={setEmail} />
            <Button label="Email me a code" onPress={sendCode} busy={busy} disabled={!email.includes('@')} />
          </>
        ) : (
          <>
            <Body>Enter the code we sent to {email}.</Body>
            <Field placeholder="123456" keyboardType="number-pad" value={code} onChangeText={setCode} />
            <Button label="Sign in" onPress={verify} busy={busy} disabled={code.trim().length < 6} />
            <Button label="Use a different email" kind="secondary" onPress={() => setSent(false)} />
          </>
        )}
        <ErrorText error={error} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
