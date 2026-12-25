import { useVideoPlayer, VideoView } from 'expo-video';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { Button, colors, ErrorText, Field, fonts } from '../components/ui';
import { createRoll } from '../lib/api';
import { useMyId } from '../lib/auth';
import { haptics } from '../lib/haptics';
import { safeUri, uploadRollMedia, type RollItem, type UploadedRollItem } from '../lib/upload';
import { PlayMark } from '../components/Video';

const MAX = 36;

/** Make a roll: pick any photos or short videos (film scans, camera roll, anything) and give it a name, date and camera if you like. */
export default function NewRoll() {
  const myId = useMyId();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [uris, setUris] = useState<RollItem[]>([]);
  const [name, setName] = useState('');
  const [shotDate, setShotDate] = useState('');
  const [camera, setCamera] = useState('');
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tile = (width - 40 - 12) / 3;

  async function pick() {
    // Videos are welcome too.
    const res = await launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], videoMaxDuration: 60, allowsMultipleSelection: true, selectionLimit: MAX - uris.length, orderedSelection: true, quality: 1 });
    if (res.canceled) return;
    setUris((old) => [...old, ...res.assets.map((a): RollItem => ({ uri: safeUri(a.uri), mediaType: a.type === 'video' ? 'video' : 'image' }))].slice(0, MAX));
  }

  async function create() {
    if (!uris.length) return;
    setError(null);
    try {
      const paths: UploadedRollItem[] = [];
      for (const [i, item] of uris.entries()) {
        setProgress(`Uploading ${i + 1} of ${uris.length}…`);
        try {
          paths.push(await uploadRollMedia(myId, item));
        } catch (e) {
          console.warn('roll upload failed', item.uri, e);
          throw new Error(`Couldn't upload number ${i + 1}. Try again, or tap it to take it out.`);
        }
      }
      setProgress('Making your roll…');
      await createRoll(myId, { name, shotDate, camera }, paths);
      haptics.success();
      router.dismiss();
      router.navigate('/(tabs)/profile?section=rolls');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.page} keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: insets.top + 8 }}>
        <Text style={s.title}>
          new roll<Text style={s.dot}>.</Text>
        </Text>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={8} style={s.close}>
          <Icon name="close" size={20} color={colors.text} />
        </Pressable>
      </View>
      <Text style={s.sub}>Turn any photos or videos into an album. It lives on your profile and in friends’ feeds.</Text>
      <View style={s.grid}>
        {uris.map((u, i) => (
          <Pressable key={u.uri + i} onPress={() => setUris((old) => old.filter((_, j) => j !== i))} accessibilityLabel={`Remove photo ${i + 1}`} style={[s.tile, { width: tile, height: tile }]}>
            {u.mediaType === 'video' ? (
              <VideoTile uri={u.uri} />
            ) : (
              <Image source={{ uri: u.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            )}
            <View style={s.num}>
              <Text style={s.numText}>{i + 1}</Text>
            </View>
            {u.mediaType === 'video' ? (
              <Pressable
                onPress={() => setUris((old) => old.map((x, j) => (j === i ? { ...x, silent: !x.silent } : x)))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={u.silent ? 'Video has no sound. Tap to add sound' : 'Video has sound. Tap to mute'}
                style={s.sound}>
                <Icon name={u.silent ? 'volume-mute' : 'volume-high'} size={15} color="#fff" />
                <Text style={s.soundText}>{u.silent ? 'muted' : 'sound'}</Text>
              </Pressable>
            ) : null}
          </Pressable>
        ))}
        {uris.length < MAX ? (
          <Pressable onPress={pick} accessibilityRole="button" style={[s.tile, s.add, { width: tile, height: tile }]}>
            <Icon name="add" size={26} color={colors.text} />
            <Text style={s.addText}>{uris.length ? 'Add more' : 'Photos or videos'}</Text>
          </Pressable>
        ) : null}
      </View>
      {uris.length ? <Text style={s.hint}>Tap one to take it out. Up to {MAX}. Tap the speaker on a video to mute it.</Text> : null}
      <Label text="Name" />
      <Field value={name} onChangeText={setName} placeholder="summer in seoul" maxLength={60} autoCapitalize="none" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Label text="Date" />
          <Field value={shotDate} onChangeText={setShotDate} placeholder="Jun 2026" maxLength={30} autoCapitalize="words" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Label text="Camera" />
          <Field value={camera} onChangeText={setCamera} placeholder="Contax T2" maxLength={40} autoCapitalize="words" />
        </View>
      </View>
      <ErrorText error={error} />
      <View style={{ marginTop: 8 }}>
        <Button label={progress ?? (uris.length ? `Make roll · ${uris.length} photo${uris.length === 1 ? '' : 's'}` : 'Choose photos first')} onPress={create} disabled={!uris.length} busy={!!progress} />
      </View>
    </ScrollView>
  );
}

function Label({ text }: { text: string }) {
  return (
    <Text style={s.label}>
      {text} <Text style={s.optional}>optional</Text>
    </Text>
  );
}

const s = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, gap: 8 },
  title: { fontFamily: fonts.serifItalic, fontSize: 34, letterSpacing: -1.2, color: colors.text },
  dot: { fontFamily: fonts.serif, color: '#A99BCB' },
  sub: { color: colors.muted, fontSize: 15, lineHeight: 21, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.card },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1.5, borderColor: '#D6D0C8', borderStyle: 'dashed', backgroundColor: 'transparent' },
  addText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  sound: { position: 'absolute', left: 6, bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 },
  soundText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  num: { position: 'absolute', top: 6, right: 6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: '#7A64C0', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  numText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  hint: { color: colors.muted, fontSize: 12 },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 8 },
  optional: { color: '#9A9C94', fontWeight: '400' },
  close: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#D9D3CA', alignItems: 'center', justifyContent: 'center' },
});

/** A picked video in the grid: its first frame, silent and still, with a big play mark. */
function VideoTile({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
  });
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#2A2724' }]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      <PlayMark size="large" />
    </View>
  );
}
