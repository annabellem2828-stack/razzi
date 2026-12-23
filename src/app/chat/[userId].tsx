import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Button, colors, ErrorText, Field } from '../../components/ui';
import {
  decidePhoto,
  getChatRazzis,
  type ChatRazzi,
  getProfileById,
  getRelationship,
  listMessages,
  markChatRead,
  sendMessage,
  unsendMessage,
  watchMessages,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Message, Profile, Relationship } from '../../lib/types';
import { RazziMedia } from '../../components/FilmLook';
import { Icon } from '../../components/Icon';
import { haptics } from '../../lib/haptics';

/** A one-to-one chat. Razzis they took of you show up here to approve. Long-press your own message to unsend it. */
export default function Chat() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const myId = useMyId();
  const [other, setOther] = useState<Profile | null>(null);
  const [together, setTogether] = useState<Relationship | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [razzis, setRazzis] = useState<ChatRazzi[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);

  const load = useCallback(async () => {
    try {
      const [p, r, m, rz] = await Promise.all([
        getProfileById(userId),
        getRelationship(userId),
        listMessages(myId, userId),
        getChatRazzis(myId, userId),
      ]);
      setOther(p);
      setRazzis(rz);
      markChatRead(userId).catch(() => {});
      setTogether(r);
      setMessages(m);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [myId, userId]);

  useEffect(() => {
    load();
    return watchMessages(myId, userId, (m) =>
      setMessages((old) => {
        markChatRead(userId).catch(() => {});
        return old && !old.some((x) => x.id === m.id) ? [...old, m] : old;
      }),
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

  async function decide(photo: ChatRazzi, decision: 'approved' | 'declined') {
    if (decision === 'approved') haptics.success();
    setDeciding(photo.photoId);
    setError(null);
    try {
      await decidePhoto(photo.photoId, decision);
      setRazzis(await getChatRazzis(myId, userId));
      setTogether(await getRelationship(userId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeciding(null);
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
            // Tap their name (or handle) to open their profile.
            <Pressable
              onPress={() => other && router.push(`/user/${other.username}`)}
              hitSlop={12}
              accessibilityRole="link"
              accessibilityLabel={other ? `Open ${name}'s profile` : undefined}
              style={({ pressed }) => ({ alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
              <Text style={s.title}>{name}</Text>
              {other ? <Text style={s.handle}>@{other.username}</Text> : null}
            </Pressable>
          ),
          headerRight: () => (
            <Pressable
              onPress={() => setShowInfo((v) => !v)}
              accessibilityLabel="Show razzi stats"
              hitSlop={10}
              style={[s.infoButton, showInfo && { backgroundColor: colors.primary }]}>
              <Text style={s.infoText}>i</Text>
            </Pressable>
          ),
        }}
      />
      {showInfo && together ? (
        <View style={s.info}>
          <View style={{ flexDirection: 'row', gap: 18 }}>
            <Text style={s.infoLine}>
              <Text style={s.infoNum}>{together.theySnappedMe}</Text> razzied you
            </Text>
            <Text style={s.infoLine}>
              <Text style={s.infoNum}>{together.iSnappedThem}</Text> you razzied
            </Text>
          </View>
          <Text style={s.sub}>
            {together.firstSnap
              ? `First razzi: ${new Date(together.firstSnap).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`
              : 'No razzis between you yet.'}
          </Text>
        </View>
      ) : null}
      <FlatList showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 6 }}
        data={messages ?? []}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            <ErrorText error={error} />
            {razzis
              .filter((r) => !(r.status === 'pending' && !r.fromMe))
              .map((r) => (
                <RazziCard key={r.photoId} r={r} name={name} />
              ))}
          </View>
        }
        ListEmptyComponent={
          razzis.length ? undefined : (
            <Text style={[s.sub, { textAlign: 'center' }]}>{messages ? `No messages yet. Say hi to ${name || 'them'}!` : 'Loading…'}</Text>
          )
        }
        ListFooterComponent={
          <View style={{ gap: 8, marginTop: 6 }}>
            {razzis.filter((r) => r.status === 'pending' && !r.fromMe).map((r) => (
              <View key={r.photoId} style={s.razzi}>
                <Text style={s.razziTitle}>{name} razzied you</Text>
                <RazziMedia item={r} style={s.razziImage} />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Button label="Decline" kind="secondary" onPress={() => decide(r, 'declined')} busy={deciding === r.photoId} />
                  </View>
                  <View style={{ flex: 1.4 }}>
                    <Button label="Add to profile" onPress={() => decide(r, 'approved')} busy={deciding === r.photoId} />
                  </View>
                </View>
              </View>
            ))}
          </View>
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

/** A razzi between you two, and where it stands: waiting, on a profile, or declined. */
function RazziCard({ r, name }: { r: ChatRazzi; name: string }) {
  const who = name || 'them';
  const label = r.fromMe ? `You razzied ${who}` : `${who} razzied you`;
  const status =
    r.status === 'approved'
      ? r.fromMe ? `On ${who}’s profile` : 'Added to your profile'
      : r.status === 'declined'
        ? r.fromMe ? `${who} declined` : 'You declined'
        : r.status === 'removed'
          ? r.fromMe ? `${who} took it down` : 'You took it down'
          : `Waiting for ${who}`;
  const ok = r.status === 'approved';
  const gone = r.status === 'declined' || r.status === 'removed';
  return (
    <View style={[s.card, r.fromMe ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }, gone && { opacity: 0.7 }]}>
      <Text style={s.cardLabel}>{label}</Text>
      {r.imageUrl ? <RazziMedia item={r} style={s.cardImage} /> : <View style={[s.cardImage, s.cardGone]}><Icon name="close" size={24} color={colors.muted} /></View>}
      <View style={[s.status, ok ? s.statusOk : gone ? s.statusGone : s.statusWait]}>
        {ok ? <Icon name="checkmark" size={13} color="#fff" /> : null}
        <Text style={[s.statusText, ok && { color: '#fff' }]}>{status}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: '62%', padding: 8, gap: 6, borderRadius: 18, backgroundColor: colors.card },
  cardLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', paddingHorizontal: 4 },
  cardImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: 12, backgroundColor: colors.bg },
  cardGone: { alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  statusOk: { backgroundColor: colors.accent },
  statusGone: { backgroundColor: colors.bg },
  statusWait: { backgroundColor: colors.accentSoft },
  statusText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  razzi: { alignSelf: 'flex-start', width: '78%', padding: 10, gap: 8, borderRadius: 18, backgroundColor: colors.accentSoft },
  razziTitle: { color: colors.accentText, fontWeight: '700', fontSize: 13 },
  razziImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: 12, backgroundColor: colors.card },
  infoButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: { color: colors.accentText, fontWeight: '800', fontStyle: 'italic', fontSize: 15, fontFamily: 'Georgia' },
  info: { margin: 12, marginBottom: 0, padding: 12, borderRadius: 14, backgroundColor: colors.accentSoft, gap: 4 },
  infoLine: { color: colors.text, fontSize: 14 },
  infoNum: { color: colors.accentText, fontWeight: '800', fontSize: 17 },
  title: { color: colors.text, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  handle: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  sub: { color: colors.muted, fontSize: 12 },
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
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
});
