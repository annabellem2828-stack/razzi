import { launchImageLibraryAsync } from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';

import { Icon } from '../components/Icon';
import { Button, colors, ErrorText, Field, fonts } from '../components/ui';
import { createRoll } from '../lib/api';
import { useMyId } from '../lib/auth';
import { haptics } from '../lib/haptics';
import { uploadRollPhoto } from '../lib/upload';

const MAX = 36;

/** Make a roll: pick any photos (film scans, camera roll, anything) and give it a name, date and camera if you like. */
export default function NewRoll() {
  const myId = useMyId();
  const { width } = useWindowDimensions();
  const [uris, setUris] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [shotDate, setShotDate] = useState('');
  const [camera, setCamera] = useState('');
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tile = (width - 40 - 12) / 3;

  async function pick() {
    const res = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX - uris.length, orderedSelection: true, quality: 1 });
    if (res.canceled) return;
    setUris((old) => [...old, ...res.assets.map((a) => a.uri)].slice(0, MAX));
  }

  async function create() {
    if (!uris.length) return;
    setError(null);
    try {
      const paths: string[] = [];
      for (const [i, uri] of uris.entries()) {
        setProgress(`Uploading ${i + 1} of ${uris.length}…`);
        paths.push(await uploadRollPhoto(myId, uri));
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
      <Text style={s.title}>
        make a roll<Text style={s.dot}>.</Text>
      </Text>
      <Text style={s.sub}>Turn any photos into an album, from film scans to your camera roll. It goes on your profile.</Text>
      <View style={s.grid}>
        {uris.map((u, i) => (
          <Pressable key={u + i} onPress={() => setUris((old) => old.filter((_, j) => j !== i))} accessibilityLabel={`Remove photo ${i + 1}`} style={[s.tile, { width: tile, height: tile }]}>
            <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={s.num}>
              <Text style={s.numText}>{i + 1}</Text>
            </View>
          </Pressable>
        ))}
        {uris.length < MAX ? (
          <Pressable onPress={pick} accessibilityRole="button" style={[s.tile, s.add, { width: tile, height: tile }]}>
            <Icon name="add" size={26} color={colors.text} />
            <Text style={s.addText}>{uris.length ? 'Add more' : 'Choose photos'}</Text>
          </Pressable>
        ) : null}
      </View>
      {uris.length ? <Text style={s.hint}>Tap a photo to take it out. Up to {MAX} photos.</Text> : null}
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
  num: { position: 'absolute', top: 6, right: 6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: '#7A64C0', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  numText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  hint: { color: colors.muted, fontSize: 12 },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 8 },
  optional: { color: '#9A9C94', fontWeight: '400' },
});
