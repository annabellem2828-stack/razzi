import { useEffect, useRef, useState } from 'react';

import { Body, Button, ErrorText, Field, Loading, Screen } from '../components/ui';
import { createProfile } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';

export default function Onboarding() {
  const myId = useMyId();
  const { refreshProfile, session } = useAuth();
  // The welcome sign-up sends these along; use them so nobody types them twice.
  const meta = (session?.user.user_metadata ?? {}) as { username?: string; first_name?: string; last_name?: string };
  const fullName = [meta.first_name, meta.last_name].map((n) => (n ?? '').trim()).filter(Boolean).join(' ').slice(0, 40);
  const [username, setUsername] = useState(meta.username ?? '');
  const [name, setName] = useState(fullName);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(!!meta.username);
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);

  useEffect(() => {
    if (!meta.username || tried.current) return;
    tried.current = true;
    createProfile(myId, meta.username, fullName)
      .then(refreshProfile)
      .catch((e: Error) => {
        // Usually the username was taken in the meantime: let them pick another.
        setError(e.message);
        setAuto(false);
      });
  }, [meta.username, fullName, myId, refreshProfile]);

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

  if (auto) return <Loading />;

  return (
    <Screen>
      <Body>People find you by your username. Your profile fills up with photos your friends take of you.</Body>
      <Field placeholder="username" value={username} onChangeText={(t) => setUsername(t.toLowerCase())} maxLength={20} />
      <Field placeholder="Full name" autoCapitalize="words" value={name} onChangeText={setName} maxLength={40} />
      <Button label="Continue" onPress={save} busy={busy} disabled={username.trim().length < 3} />
      <ErrorText error={error} />
    </Screen>
  );
}
