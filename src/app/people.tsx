import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { PersonRow, SectionLabel, SmallButton } from '../components/PersonRow';
import { Body, Button, colors, ErrorText, Field } from '../components/ui';
import { followByUsername, getFollowState, removeFollower, unfollow, type FollowState } from '../lib/api';
import { useMyId } from '../lib/auth';
import type { Profile } from '../lib/types';

/** Find people to follow, and manage followers and following. */
export default function People() {
  const myId = useMyId();
  const [state, setState] = useState<FollowState | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await getFollowState(myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await fn();
      if (done) setNote(done);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const open = (p: Profile) => router.push(`/user/${p.username}`);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field placeholder="@username" value={username} onChangeText={setUsername} />
        </View>
        <Button
          label="Follow"
          busy={busy}
          disabled={username.trim().length < 3}
          onPress={() =>
            run(async () => {
              const status = await followByUsername(myId, username.trim());
              setUsername('');
              setNote(status === 'pending' ? 'Request sent. Their account is private.' : 'Following.');
            })
          }
        />
      </View>
      <ErrorText error={error} />
      {note ? <Body muted>{note}</Body> : null}

      <SectionLabel>Following · you can snap them</SectionLabel>
      {state?.following.length === 0 ? <Body muted>You don’t follow anyone yet.</Body> : null}
      {state?.following.map((p) => (
        <PersonRow key={p.id} person={p} onPress={() => open(p)}>
          <SmallButton label="Unfollow" kind="quiet" disabled={busy} onPress={() => run(() => unfollow(myId, p.id))} />
        </PersonRow>
      ))}

      {state && state.requested.length > 0 ? (
        <>
          <SectionLabel>Requested</SectionLabel>
          {state.requested.map((p) => (
            <PersonRow key={p.id} person={p} note="waiting for them to accept">
              <SmallButton label="Cancel" kind="quiet" disabled={busy} onPress={() => run(() => unfollow(myId, p.id))} />
            </PersonRow>
          ))}
        </>
      ) : null}

      <SectionLabel>Followers · they can snap you</SectionLabel>
      {state?.followers.length === 0 ? <Body muted>No followers yet.</Body> : null}
      {state?.followers.map((p) => (
        <PersonRow key={p.id} person={p} onPress={() => open(p)}>
          <SmallButton label="Remove" kind="quiet" disabled={busy} onPress={() => run(() => removeFollower(myId, p.id))} />
        </PersonRow>
      ))}
    </ScrollView>
  );
}
