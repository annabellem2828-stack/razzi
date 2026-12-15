import { useState } from 'react';

import { Body, Button, ErrorText, Field, Screen } from '../components/ui';
import { createProfile } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';

export default function Onboarding() {
  const myId = useMyId();
  const { refreshProfile } = useAuth();
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await createProfile(myId, username.trim(), name.trim());
      await refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Body>Friends find you by your username. There’s no profile photo to pick: your friends will take those.</Body>
      <Field placeholder="username" value={username} onChangeText={(t) => setUsername(t.toLowerCase())} maxLength={20} />
      <Field placeholder="Name (optional)" autoCapitalize="words" value={name} onChangeText={setName} maxLength={40} />
      <Button label="Continue" onPress={save} busy={busy} disabled={username.trim().length < 3} />
      <ErrorText error={error} />
    </Screen>
  );
}
