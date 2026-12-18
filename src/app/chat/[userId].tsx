import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Button, colors, ErrorText, Field } from '../../components/ui';
import {
  decidePhoto,
  declineText,
  getDeclines,
  type Decline,
  getPendingForMe,
  getProfileById,
  getRelationship,
  listMessages,
  markChatRead,
  sendMessage,
  unsendMessage,
  watchMessages,
} from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Message, Profile, ProfilePhoto, Relationship } from '../../lib/types';
import { VideoClip } from '../../components/Video';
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
  const [razzis, setRazzis] = useState<ProfilePhoto[]>([]);
  const [decided, setDecided] = useState<string[]>([]);
  const [declines, setDeclines] = useState<Decline[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);

  const load = useCallback(async () => {
    try {
      const [p, r, m, pending] = await Promise.all([
        getProfileById(userId),
        getRelationship(userId),
        listMessages(myId, userId),
        getPendingForMe(myId),
      ]);
      getDeclines(userId).then(setDeclines, () => {});
      setOther(p);
      setRazzis(pending.filter((x) => x.photographer.id === userId));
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

  async function decide(photo: ProfilePhoto, decision: 'approved' | 'declined') {
    if (decision === 'approved') haptics.success();
    setDeciding(photo.photoId);
    setError(null);
    try {
      await decidePhoto(photo.photoId, decision);
      setRazzis((old) => old.filter((x) => x.photoId !== photo.photoId));
      if (decision === 'approved') setDecided((old) => [...old, 'You added their razzi to your profile']);
      else getDeclines(userId).then(setDeclines, () => {});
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
            <Pressable onPress={() => other && router.push(`/user/${other.username}`)}>
              <Text style={s.title}>{name}</Text>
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
      <FlatList
        keyboardDismissMode="interactive"
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 6 }}
        data={messages ?? []}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={<ErrorText error={error} />}
        ListEmptyComponent={
          <Text style={[s.sub, { textAlign: 'center' }]}>{messages ? `No messages yet. Say hi to ${name || 'them'}!` : 'Loading…'}</Text>
        }
        ListFooterComponent={
          <View style={{ gap: 8, marginTop: 6 }}>
            {[...declines].reverse().map((d) => (
              <Text key={`${d.photoId}:${d.subject.id}`} style={[s.sub, { textAlign: 'center' }]}>
                {declineText(d, myId)} · {new Date(d.decidedAt).toLocaleDateString()}
              </Text>
            ))}
            {decided.map((d, i) => (
              <Text key={i} style={[s.sub, { textAlign: 'center' }]}>
                {d}
              </Text>
            ))}
            {razzis.map((r) => (
              <View key={r.photoId} style={s.razzi}>
                <Text style={s.razziTitle}>{name} razzied you</Text>
                {r.mediaType === 'video' && r.videoUrl ? (
                  <VideoClip uri={r.videoUrl} durationMs={r.durationMs} style={s.razziImage} />
                ) : r.imageUrl ? (
                  <Image transition={180} source={{ uri: r.imageUrl }} style={s.razziImage} />
                ) : null}
                {r.caption ? <Text style={s.infoLine}>{r.caption}</Text> : null}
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

const s = StyleSheet.create({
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
