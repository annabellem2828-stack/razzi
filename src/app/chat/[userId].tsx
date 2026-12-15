import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, colors, ErrorText, Field } from '../../components/ui';
import { getProfileById, getRelationship, listMessages, sendMessage, unsendMessage, watchMessages } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Message, Profile, Relationship } from '../../lib/types';

/** A one-to-one chat. Long-press your own message to unsend it. */
export default function Chat() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const myId = useMyId();
  const [other, setOther] = useState<Profile | null>(null);
  const [together, setTogether] = useState<Relationship | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);

  const load = useCallback(async () => {
    try {
      const [p, r, m] = await Promise.all([getProfileById(userId), getRelationship(userId), listMessages(myId, userId)]);
      setOther(p);
      setTogether(r);
      setMessages(m);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId, userId]);

  useEffect(() => {
    load();
    return watchMessages(myId, userId, (m) =>
      setMessages((old) => (old && !old.some((x) => x.id === m.id) ? [...old, m] : old)),
    );
  }, [load, myId, userId]);

  async function send() {
    if (!draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const m = await sendMessage(myId, userId, draft);
      setMessages((old) => [...(old ?? []), m]);
      setDraft('');
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg.includes('row-level security') ? 'You can only message people when one of you follows the other.' : msg);
    } finally {
      setBusy(false);
    }
  }

  function unsend(m: Message) {
    if (m.sender_id !== myId) return;
    Alert.alert('Unsend this message?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unsend',
        style: 'destructive',
        onPress: () =>
          unsendMessage(m.id).then(
            () => setMessages((old) => (old ?? []).filter((x) => x.id !== m.id)),
            (e) => setError(e.message),
          ),
      },
    ]);
  }

  const name = other ? other.display_name || other.username : '';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable onPress={() => other && router.push(`/user/${other.username}`)}>
              <Text style={s.title}>{name}</Text>
              {together ? (
                <Text style={s.sub}>
                  snapped you {together.theySnappedMe} · you snapped them {together.iSnappedThem}
                </Text>
              ) : null}
            </Pressable>
          ),
        }}
      />
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 6 }}
        data={messages ?? []}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={<ErrorText error={error} />}
        ListEmptyComponent={
          messages ? <Text style={s.sub}>Say hi to {name || 'them'}.</Text> : <Text style={s.sub}>Loading…</Text>
        }
        renderItem={({ item }) => {
          const mine = item.sender_id === myId;
          return (
            <Pressable onLongPress={() => unsend(item)} style={[s.bubble, mine ? s.mine : s.theirs]}>
              <Text style={[s.body, mine && { color: colors.primaryText }]}>{item.body}</Text>
            </Pressable>
          );
        }}
      />
      <View style={s.composer}>
        <View style={{ flex: 1 }}>
          <Field placeholder="Message" autoCapitalize="sentences" value={draft} onChangeText={setDraft} maxLength={1000} multiline />
        </View>
        <Button label="Send" onPress={send} busy={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  sub: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  bubble: { maxWidth: '78%', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primary },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.card },
  body: { color: colors.text, fontSize: 15 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 12,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
