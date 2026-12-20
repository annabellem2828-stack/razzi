import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { PersonRow, SectionLabel, SmallButton } from '../components/PersonRow';
import { Body, Button, colors, ErrorText, Field } from '../components/ui';
import { followByUsername, getFollowState, removeFollower, unfollow, type FollowState } from '../lib/api';
import { useMyId } from '../lib/auth';
import type { Profile } from '../lib/types';

/** Your followers, or the people you follow (find and follow people here too). */
export default function People() {
  const myId = useMyId();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const showFollowers = show === 'followers';
  const [state, setState] = useState<FollowState | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase().replace(/^@/, '');
  const matches = (p: Profile) =>
    !q || p.username.toLowerCase().includes(q) || (p.display_name ?? '').toLowerCase().includes(q);
  const following = state?.following.filter(matches) ?? [];
  const followers = state?.followers.filter(matches) ?? [];
  const noMatch = !!q && (showFollowers ? followers : following).length === 0;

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
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardDismissMode="on-drag">
      <Stack.Screen options={{ title: showFollowers ? 'Followers' : 'Following' }} />
      <Field
        placeholder="Search"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={showFollowers ? 'Search followers' : 'Search following'}
      />
      {noMatch ? <Body muted>No one matches that.</Body> : null}
      <ErrorText error={error} />
      {showFollowers ? null : (
        <>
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
          {note ? <Body muted>{note}</Body> : null}

          <SectionLabel>You can snap them</SectionLabel>
          {state?.following.length === 0 ? <Body muted>You don’t follow anyone yet.</Body> : null}
          {following.map((p) => (
            <PersonRow key={p.id} person={p} onPress={() => open(p)}>
              <SmallButton
                label="Unfollow"
                kind="quiet"
                disabled={busy}
                onPress={() => run(() => unfollow(myId, p.id))}
              />
            </PersonRow>
          ))}

          {state && state.requested.length > 0 ? (
            <>
              <SectionLabel>Requested</SectionLabel>
              {state.requested.map((p) => (
                <PersonRow key={p.id} person={p} note="waiting for them to accept">
                  <SmallButton
                    label="Cancel"
                    kind="quiet"
                    disabled={busy}
                    onPress={() => run(() => unfollow(myId, p.id))}
                  />
                </PersonRow>
              ))}
            </>
          ) : null}
        </>
      )}

      {showFollowers ? (
        <>
          <SectionLabel>They can snap you</SectionLabel>
          {state?.followers.length === 0 ? <Body muted>No followers yet.</Body> : null}
          {followers.map((p) => (
            <PersonRow key={p.id} person={p} onPress={() => open(p)}>
              <SmallButton
                label="Remove"
                kind="quiet"
                disabled={busy}
                onPress={() => run(() => removeFollower(myId, p.id))}
              />
            </PersonRow>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
