import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LoadingImage } from '../../components/LoadingImage';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../../components/Icon';
import { VideoClip } from '../../components/Video';
import { rollMeta } from '../../components/RollCards';
import { fonts } from '../../components/ui';
import { deleteRoll, getRoll, markRollOpened, type RollPhoto } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Profile } from '../../lib/types';

/** A roll, opened: the film unrolls down the screen, one frame per photo. */
export default function RollViewer() {
  const { rollId } = useLocalSearchParams<{ rollId: string }>();
  const myId = useMyId();
  const { width } = useWindowDimensions();
  const [roll, setRoll] = useState<{ name: string | null; camera: string | null; shotDate: string | null; owner: Profile } | null>(null);
  const [photos, setPhotos] = useState<RollPhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unroll = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    getRoll(rollId).then(
      (r) => {
        if (!r) return setError('This roll isn’t available.');
        setRoll(r.roll);
        setPhotos(r.photos);
        if (r.roll.owner.id !== myId) markRollOpened(myId, rollId).catch(() => {});
        Animated.timing(unroll, { toValue: 1, duration: 1100, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
      },
      (e) => setError(e.message),
    );
  }, [rollId, myId, unroll]);

  const frameW = width - 40 - 36;
  const isMine = roll?.owner.id === myId;

  function more() {
    const remove = () =>
      Alert.alert('Delete this roll?', 'Its photos are removed from Razzi. This can’t be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteRoll(rollId).then(() => router.back(), (e) => setError(e.message)) },
      ]);
    ActionSheetIOS.showActionSheetWithOptions({ options: ['Delete roll', 'Cancel'], destructiveButtonIndex: 0, cancelButtonIndex: 1 }, (i) => i === 0 && remove());
  }

  return (
    <View style={s.page}>
      <SafeAreaView edges={['top']} style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.title} numberOfLines={1}>
            {roll ? roll.name || 'untitled roll' : ''}
          </Text>
          {roll ? (
            <Text style={s.meta} numberOfLines={1}>
              by{' '}
              <Text style={s.owner} onPress={() => router.push(`/user/${roll.owner.username}`)} accessibilityRole="link">
                @{roll.owner.username}
              </Text>
              {rollMeta(roll) ? ` · ${rollMeta(roll)}` : ''}
            </Text>
          ) : null}
        </View>
        {isMine ? (
          <Pressable onPress={more} style={s.round} accessibilityLabel="More" hitSlop={6}>
            <Icon name="ellipsis-horizontal" size={20} color="#fff" />
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.back()} style={s.round} accessibilityLabel="Close" hitSlop={6}>
          <Icon name="close" size={22} color="#fff" />
        </Pressable>
      </SafeAreaView>
      {error ? <Text style={[s.meta, { padding: 20 }]}>{error}</Text> : null}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}>
        <Animated.View
          style={{
            opacity: unroll.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }),
            transform: [{ translateY: unroll.interpolate({ inputRange: [0, 1], outputRange: [-180, 0] }) }, { scaleY: unroll.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }],
          }}>
          <View style={s.strip}>
            <Holes side="left" />
            <View style={{ flex: 1, gap: 10, paddingVertical: 12 }}>
              {(photos ?? []).map((p, i) => (
                <View key={p.id}>
                  <RollFrame url={p.url} video={p.mediaType === 'video'} silent={p.silent} width={frameW} />
                  <Text style={s.frameNo}>▸ {Math.floor(i / 2) + 1}{i % 2 ? 'A' : ''}</Text>
                </View>
              ))}
            </View>
            <Holes side="right" />
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/** One frame of the roll, at the photo's or video's own shape (landscape until it loads). */
function RollFrame({ url, video, silent, width }: { url: string; video: boolean; silent?: boolean; width: number }) {
  const [ratio, setRatio] = useState(0.72); // height / width
  const onSize = useCallback((w: number, h: number) => {
    if (w > 0 && h > 0) setRatio(Math.min(1.8, Math.max(0.4, h / w)));
  }, []);
  return (
    <View style={[s.frame, { width, height: width * ratio }]}>
      {video ? (
        <VideoClip uri={url} silent={silent} style={StyleSheet.absoluteFill} onSize={onSize} />
      ) : (
        <LoadingImage
          source={{ uri: url }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={220}
          onLoad={(e) => onSize(e.source.width, e.source.height)}
        />
      )}
    </View>
  );
}

function Holes({ side }: { side: 'left' | 'right' }) {
  return (
    <View style={[s.holes, side === 'left' ? { marginRight: 6 } : { marginLeft: 6 }]}>
      {/* Absolutely placed so the holes never make the strip taller than its frames; the extra are clipped. */}
      <View style={s.holesInner}>
        {Array.from({ length: 240 }, (_, i) => (
          <View key={i} style={s.hole} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#141210' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 14 },
  title: { fontFamily: fonts.serifItalic, fontSize: 36, color: '#F5F2EE' },
  meta: { color: 'rgba(245,242,238,0.6)', fontSize: 13 },
  owner: { color: '#F5F2EE', fontWeight: '600' },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', backgroundColor: '#1F1D1B', borderRadius: 8, paddingHorizontal: 6, overflow: 'hidden' },
  holes: { width: 6, overflow: 'hidden' },
  holesInner: { position: 'absolute', top: 10, left: 0, right: 0, gap: 10 },
  hole: { width: 6, height: 8, borderRadius: 1.5, backgroundColor: 'rgba(245,242,238,0.7)' },
  frame: { borderRadius: 3, overflow: 'hidden', backgroundColor: '#3A3632' },
  frameNo: { fontFamily: 'Menlo', fontSize: 9, letterSpacing: 1, color: '#E8A25A', marginTop: 4 },
});
