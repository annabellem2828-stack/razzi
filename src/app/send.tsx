import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View, Switch } from 'react-native';
import { Image } from 'expo-image';

import { Body, Button, colors, ErrorText, Screen } from '../components/ui';
import { joinNames, nameOf } from '../components/Caption';
import { listBrands, listSnappable } from '../lib/api';
import { useMyId } from '../lib/auth';
import { formatCountdown, msLeft } from '../lib/freshness';
import type { PhotoSource, Profile } from '../lib/types';
import { RazziMedia } from '../components/FilmLook';
import { sendPhoto } from '../lib/upload';

/** Pick who is in the photo, then send it for their approval. */
export default function Send() {
  const params = useLocalSearchParams<{
    uri: string;
    takenAt: string;
    source: PhotoSource;
    mediaType?: 'image' | 'video';
    durationMs?: string;
    film?: string;
  }>();
  const film = params.film === '1';
  const [silent, setSilent] = useState(false);
  const takenAt = Number(params.takenAt);
  const isVideo = params.mediaType === 'video';
  const durationMs = Number(params.durationMs) || undefined;
  const noun = isVideo ? 'video' : 'photo';
  const myId = useMyId();
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [brands, setBrands] = useState<Profile[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [caption, setCaption] = useState('');
  const [left, setLeft] = useState(msLeft(takenAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listSnappable(myId).then(setPeople, (e) => setError(e.message));
    listBrands().then(setBrands, () => {});
  }, [myId]);

  useEffect(() => {
    const t = setInterval(() => setLeft(msLeft(takenAt)), 1000);
    return () => clearInterval(t);
  }, [takenAt]);

  const expired = left <= 0;
  // The caption always starts with the names of the people in the photo.
  const captionPrefix = (joinNames([...(people ?? []), ...brands].filter((p) => picked.has(p.id)).map(nameOf)) || 'Name') + ' ';

  function toggle(id: string) {
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await sendPhoto(
        { uri: params.uri, takenAt, source: params.source, mediaType: isVideo ? 'video' : 'image', durationMs, film, silent },
        myId,
        [...picked],
        caption,
      );
      router.dismissTo('/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <RazziMedia item={{ mediaType: isVideo ? 'video' : 'image', imageUrl: params.uri, videoUrl: params.uri, durationMs, film, silent }} style={s.preview} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.timer, expired && { color: colors.danger }]}>
            {expired ? 'Too late' : formatCountdown(left)}
          </Text>
          <Body muted>
            {expired
              ? `${isVideo ? 'Videos' : 'Photos'} must be sent within 5 minutes of being taken.`
              : `left to send this ${noun}`}
          </Body>
        </View>
      </View>
      <Text style={s.label}>Caption</Text>
      <View style={s.captionBox}>
        <Text style={s.prefix}>{captionPrefix}</Text>
        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="say something…"
          placeholderTextColor={colors.muted}
          maxLength={300}
          accessibilityLabel="Caption"
          style={s.captionInput}
        />
      </View>
      {isVideo ? (
        <View style={s.soundRow}>
          <Text style={s.soundLabel}>Post with sound</Text>
          <Switch
            value={!silent}
            onValueChange={(v) => setSilent(!v)}
            trackColor={{ true: colors.accent }}
            accessibilityLabel="Post with sound"
          />
        </View>
      ) : null}
      <Text style={s.label}>Who’s in it?</Text>
      <FlatList showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        data={people ?? []}
        keyExtractor={(f) => f.id}
        style={{ flex: 1 }}
        ListFooterComponent={
          brands.length ? (
            <View style={{ gap: 8, marginTop: 8 }}>
              <Text style={s.brandsLabel}>BRANDS · ANYONE CAN TAG THEM</Text>
              {brands
                .filter((b) => !(people ?? []).some((p) => p.id === b.id))
                .map((item) => {
                  const on = picked.has(item.id);
                  return (
                    <Pressable key={item.id} onPress={() => toggle(item.id)} style={[s.row, on && { borderColor: colors.accent }]}>
                      <Text style={s.name}>{item.display_name || item.username}</Text>
                      <Text style={{ color: colors.muted }}>@{item.username} · Brand</Text>
                      <Text style={{ marginLeft: 'auto', fontSize: 18 }}>{on ? '✅' : '⬜️'}</Text>
                    </Pressable>
                  );
                })}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <Body muted>{people ? 'Follow people first: you can only tag people you follow.' : 'Loading…'}</Body>
        }
        renderItem={({ item }) => {
          const on = picked.has(item.id);
          return (
            <Pressable onPress={() => toggle(item.id)} style={[s.row, on && { borderColor: colors.accent }]}>
              <Text style={s.name}>{item.display_name || item.username}</Text>
              <Text style={{ color: colors.muted }}>@{item.username}</Text>
              <Text style={{ marginLeft: 'auto', fontSize: 18 }}>{on ? '✅' : '⬜️'}</Text>
            </Pressable>
          );
        }}
      />
      <ErrorText error={error} />
      <Button
        label={picked.size > 1 ? `Send to ${picked.size} people` : 'Send'}
        onPress={send}
        busy={busy}
        disabled={expired || picked.size === 0}
      />
      <Body muted>They’ll each approve it before it shows on their profile.</Body>
    </Screen>
  );
}

const s = StyleSheet.create({
  soundRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  soundLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  brandsLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  preview: { width: 90, height: 120, borderRadius: 10, backgroundColor: colors.card },
  timer: { color: colors.text, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  row: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  name: { color: colors.text, fontWeight: '700', fontSize: 16 },
  label: { color: colors.text, fontWeight: '700', fontSize: 16 },
  captionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  prefix: { color: colors.accentText, fontWeight: '800', fontSize: 15 },
  captionInput: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 12 },
});
