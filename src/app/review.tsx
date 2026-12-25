import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FilmLook } from '../components/FilmLook';
import { VideoClip } from '../components/Video';
import { haptics } from '../lib/haptics';
import { formatCountdown, msLeft } from '../lib/freshness';
import { Icon } from '../components/Icon';

/** Look at the photo or video you just took or picked, then go on to tag people. */
export default function Review() {
  const params = useLocalSearchParams<{
    uri: string;
    takenAt: string;
    source: string;
    mediaType?: string;
    durationMs?: string;
  }>();
  const takenAt = Number(params.takenAt);
  const isVideo = params.mediaType === 'video';
  const fromRecent = params.source === 'camera_roll';
  const [left, setLeft] = useState(msLeft(takenAt));
  const [film, setFilm] = useState(false);
  const [sound, setSound] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setLeft(msLeft(takenAt)), 1000);
    return () => clearInterval(t);
  }, [takenAt]);

  const retakeLabel = fromRecent ? 'Pick another' : 'Retake';

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {isVideo ? (
        <VideoClip uri={params.uri} durationMs={Number(params.durationMs) || undefined} silent={!sound} style={StyleSheet.absoluteFill} />
      ) : (
        <Image transition={180} source={{ uri: params.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      )}
      <FilmLook on={film} />
      <SafeAreaView style={s.overlay} pointerEvents="box-none">
        <View style={s.top} pointerEvents="box-none">
          <Pressable onPress={() => router.back()} style={s.round} accessibilityRole="button" accessibilityLabel={retakeLabel} hitSlop={6}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
          <View style={s.pill}>
            <Text style={s.pillText}>{left > 0 ? `${formatCountdown(left)} left to send` : 'Too late to send'}</Text>
          </View>
        </View>
        <View style={{ gap: 14 }} pointerEvents="box-none">
        {isVideo ? (
          <View style={s.looks} accessibilityRole="radiogroup" accessibilityLabel="Sound">
            {([true, false] as const).map((withSound) => {
              const on = sound === withSound;
              return (
                <Pressable
                  key={String(withSound)}
                  onPress={() => {
                    haptics.select();
                    setSound(withSound);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[s.look, s.soundOption, on && s.lookOn]}>
                  <Icon name={withSound ? 'volume-high' : 'volume-mute'} size={18} color={on ? '#1C1C1C' : '#fff'} />
                  <Text style={[s.lookText, on && s.lookTextOn]}>{withSound ? 'With sound' : 'No sound'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <View style={s.looks} accessibilityRole="radiogroup">
          {(['Original', 'Film grain'] as const).map((label, i) => {
            const on = (i === 1) === film;
            return (
              <Pressable
                key={label}
                onPress={() => {
                  haptics.select();
                  setFilm(i === 1);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[s.look, on && s.lookOn]}>
                <Text style={[s.lookText, on && s.lookTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={s.bottom} pointerEvents="box-none">
          <Pressable onPress={() => router.back()} style={s.retake} accessibilityRole="button">
            <Text style={s.retakeText}>{retakeLabel}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/send', params: { ...params, film: film ? '1' : '0', silent: isVideo && !sound ? '1' : '0' } })}
            disabled={left <= 0}
            style={[s.tag, left <= 0 && { opacity: 0.5 }]}
            accessibilityRole="button">
            <Text style={s.tagText}>Tag people</Text>
            <Icon name="arrow-forward" size={22} color="#1C1C1C" style={s.tagArrow} />
          </Pressable>
        </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'space-between', padding: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  pill: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  pillText: { color: '#fff', fontWeight: '700', fontVariant: ['tabular-nums'] },
  bottom: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  looks: { alignSelf: 'center', flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.5)' },
  look: { paddingHorizontal: 16, minHeight: 36, borderRadius: 999, justifyContent: 'center' },
  lookOn: { backgroundColor: '#fff' },
  soundOption: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  lookText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  lookTextOn: { color: '#1C1C1C' },
  retake: { minHeight: 56, paddingHorizontal: 20, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center' },
  retakeText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  tag: { flex: 1, minHeight: 56, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tagText: { color: '#1C1C1C', fontSize: 17, fontWeight: '700' },
  tagArrow: { position: 'absolute', right: 18 },
});
