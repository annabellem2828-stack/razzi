import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { VideoClip } from '../components/Video';
import { formatCountdown, msLeft } from '../lib/freshness';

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

  useEffect(() => {
    const t = setInterval(() => setLeft(msLeft(takenAt)), 1000);
    return () => clearInterval(t);
  }, [takenAt]);

  const retakeLabel = fromRecent ? 'Pick another' : 'Retake';

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {isVideo ? (
        <VideoClip uri={params.uri} durationMs={Number(params.durationMs) || undefined} style={StyleSheet.absoluteFill} />
      ) : (
        <Image source={{ uri: params.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      )}
      <SafeAreaView style={s.overlay} pointerEvents="box-none">
        <View style={s.top} pointerEvents="box-none">
          <Pressable onPress={() => router.back()} style={s.round} accessibilityRole="button" accessibilityLabel={retakeLabel} hitSlop={6}>
            <Ionicons name="close" size={24} color="#fff" />
          </Pressable>
          <View style={s.pill}>
            <Text style={s.pillText}>{left > 0 ? `${formatCountdown(left)} left to send` : 'Too late to send'}</Text>
          </View>
        </View>
        <View style={s.bottom} pointerEvents="box-none">
          <Pressable onPress={() => router.back()} style={s.retake} accessibilityRole="button">
            <Text style={s.retakeText}>{retakeLabel}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/send', params })}
            disabled={left <= 0}
            style={[s.tag, left <= 0 && { opacity: 0.5 }]}
            accessibilityRole="button">
            <Text style={s.tagText}>Tag people</Text>
            <Ionicons name="arrow-forward" size={22} color="#1C1C1C" style={s.tagArrow} />
          </Pressable>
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
  retake: { minHeight: 56, paddingHorizontal: 20, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center' },
  retakeText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  tag: { flex: 1, minHeight: 56, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tagText: { color: '#1C1C1C', fontSize: 17, fontWeight: '700' },
  tagArrow: { position: 'absolute', right: 18 },
});
