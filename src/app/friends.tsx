import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { Body, Button, colors, ErrorText, Field, Screen } from '../components/ui';
import { acceptFriend, listFriendships, removeFriend, sendFriendRequest, type FriendRow } from '../lib/api';
import { useMyId } from '../lib/auth';

export default function Friends() {
  const myId = useMyId();
  const [rows, setRows] = useState<FriendRow[] | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listFriendships(myId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function run(fn: () => Promise<void>, done?: string) {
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

  const all = rows ?? [];
  const sections = [
    { title: 'Requests', data: all.filter((r) => r.status === 'pending' && r.incoming) },
    { title: 'Friends', data: all.filter((r) => r.status === 'accepted') },
    { title: 'Sent', data: all.filter((r) => r.status === 'pending' && !r.incoming) },
  ].filter((s) => s.data.length > 0);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field placeholder="@username" value={username} onChangeText={setUsername} />
        </View>
        <Button
          label="Add"
          busy={busy}
          disabled={username.trim().length < 3}
          onPress={() =>
            run(async () => {
              await sendFriendRequest(myId, username.trim());
              setUsername('');
            }, 'Request sent.')
          }
        />
      </View>
      <ErrorText error={error} />
      {note ? <Body muted>{note}</Body> : null}
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.profile.id}
        refreshing={rows === null}
        onRefresh={load}
        ListEmptyComponent={<Body muted>No friends yet. Add someone by their username.</Body>}
        renderSectionHeader={({ section }) => <Text style={s.header}>{section.title}</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={s.row}
            onPress={() => item.status === 'accepted' && router.push(`/user/${item.profile.username}`)}
            onLongPress={() =>
              Alert.alert(`Remove @${item.profile.username}?`, undefined, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => run(() => removeFriend(myId, item.profile.id)) },
              ])
            }>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{item.profile.display_name || item.profile.username}</Text>
              <Text style={{ color: colors.muted }}>@{item.profile.username}</Text>
            </View>
            {item.status === 'pending' && item.incoming ? (
              <Button label="Accept" onPress={() => run(() => acceptFriend(myId, item.profile.id))} />
            ) : null}
          </Pressable>
        )}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  header: { color: colors.muted, fontWeight: '700', marginTop: 12, marginBottom: 6, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 8 },
  name: { color: colors.text, fontWeight: '700', fontSize: 16 },
});
