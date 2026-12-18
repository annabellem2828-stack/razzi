import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraType } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, colors, Screen, Title } from '../../components/ui';
import { formatDuration } from '../../components/Video';
import { MAX_VIDEO_SECONDS } from '../../lib/upload';
import { Icon } from '../../components/Icon';
import { haptics } from '../../lib/haptics';

/** The home screen: the Razzi camera. */
export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'photo' | 'video'>('photo');
  const [mic, requestMic] = useMicrophonePermissions();
  /** When the current recording started, or null when not recording. */
  const [recStart, setRecStart] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const camera = useRef<CameraView>(null);

  useEffect(() => {
    if (recStart == null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [recStart]);

  if (!permission) return <Screen safeTop>{null}</Screen>;

  if (!permission.granted) {
    return (
      <Screen safeTop>
        <Title>Snap someone</Title>
        <Body muted>Razzi needs your camera to take photos of the people you follow.</Body>
        {permission.canAskAgain ? (
          <Button label="Allow camera" onPress={() => void requestPermission()} />
        ) : (
          <>
            <Body muted>Camera access is turned off for Razzi. Turn on Camera in Razzi's settings, then come back.</Body>
            <Button label="Open Settings" onPress={() => void Linking.openSettings()} />
          </>
        )}
      </Screen>
    );
  }

  async function snap() {
    if (!camera.current || busy) return;
    haptics.snap();
    setBusy(true);
    try {
      const takenAt = Date.now();
      const pic = await camera.current.takePictureAsync({ quality: 0.9 });
      router.push({ pathname: '/review', params: { uri: pic.uri, takenAt: String(takenAt), source: 'razzi_camera' } });
    } finally {
      setBusy(false);
    }
  }

  async function startRecording() {
    if (!camera.current || busy || recStart != null) return;
    if (!mic?.granted) {
      if (mic && !mic.canAskAgain) {
        void Linking.openSettings(); // microphone was turned off for Razzi
        return;
      }
      const answer = await requestMic();
      if (!answer.granted) return; // records without sound is confusing; ask again next time
    }
    haptics.snap();
    const takenAt = Date.now();
    setRecStart(takenAt);
    setNow(takenAt);
    try {
      const clip = await camera.current.recordAsync({ maxDuration: MAX_VIDEO_SECONDS });
      const durationMs = Math.min(Date.now() - takenAt, MAX_VIDEO_SECONDS * 1000);
      if (clip?.uri && durationMs >= 500) {
        router.push({
          pathname: '/review',
          params: {
            uri: clip.uri,
            takenAt: String(takenAt),
            source: 'razzi_camera',
            mediaType: 'video',
            durationMs: String(durationMs),
          },
        });
      }
    } finally {
      setRecStart(null);
    }
  }

  function stopRecording() {
    haptics.tap();
    camera.current?.stopRecording();
  }

  function toggleRecording() {
    if (recStart != null) stopRecording();
    else void startRecording();
  }

  function chooseMode(m: 'photo' | 'video') {
    setMode(m);
    // Ask for the microphone up front, so the first tap on record starts recording.
    if (m === 'video' && mic && !mic.granted && mic.canAskAgain) void requestMic();
  }

  const recording = recStart != null;
  const elapsed = recording ? Math.min(now - recStart, MAX_VIDEO_SECONDS * 1000) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing={facing}
        mode={mode === 'video' ? 'video' : 'picture'}
      />
      <SafeAreaView style={s.overlay} edges={['top']}>
        <View style={s.topRow}>
          {recording ? (
            <View style={s.recPill}>
              <View style={s.recDot} />
              <Text style={s.recText}>
                REC · {formatDuration(elapsed)} / {formatDuration(MAX_VIDEO_SECONDS * 1000)}
              </Text>
            </View>
          ) : null}
          <Pressable
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            style={s.iconChip}
            accessibilityRole="button"
            accessibilityLabel="Flip camera"
            hitSlop={6}>
            <Icon name="sync-outline" size={24} color="#fff" />
          </Pressable>
        </View>
        <View style={{ gap: 14 }}>
          {mode === 'video' && !recording ? (
            <Text style={s.hint}>Tap to record, tap again to stop (up to {MAX_VIDEO_SECONDS} seconds)</Text>
          ) : null}
          <View style={s.bottomRow}>
            <Pressable onPress={() => router.push('/recent')} style={[s.chip, recording && { opacity: 0 }]} disabled={recording}>
              <Text style={s.chipText}>Last 5 min</Text>
            </Pressable>
            {mode === 'photo' ? (
              <Pressable accessibilityLabel="Take photo" onPress={snap} style={[s.shutter, busy && { opacity: 0.5 }]} />
            ) : (
              <Pressable
                accessibilityLabel={recording ? 'Stop recording' : 'Record a video'}
                onPress={toggleRecording}
                style={[s.shutter, s.shutterVideo]}>
                <View style={recording ? s.recSquare : s.recCircle} />
              </Pressable>
            )}
            <View style={{ width: 90 }} />
          </View>
          <View style={[s.modeRow, recording && { opacity: 0 }]}>
            {(['photo', 'video'] as const).map((m) => (
              <Pressable key={m} onPress={() => chooseMode(m)} disabled={recording} hitSlop={8}>
                <Text style={[s.modeText, mode === m && s.modeOn]}>{m.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'space-between', padding: 16 },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10 },
  recPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 'auto',
  },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF3B30' },
  recText: { color: '#fff', fontWeight: '700', fontVariant: ['tabular-nums'] },
  hint: { color: '#fff', textAlign: 'center', fontWeight: '600', textShadowColor: '#0008', textShadowRadius: 4 },
  modeRow: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginBottom: 4 },
  modeText: { color: 'rgba(255,255,255,0.7)', fontWeight: '700', letterSpacing: 1, fontSize: 13 },
  modeOn: { color: '#FFFFFF' },
  shutterVideo: { backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  recCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#FF3B30' },
  recSquare: { width: 30, height: 30, borderRadius: 7, backgroundColor: '#FF3B30' },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconChip: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: { backgroundColor: '#0008', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14, minWidth: 90, alignItems: 'center' },
  chipText: { color: '#FFFFFF', fontWeight: '700' },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: '#fff', backgroundColor: colors.primary },
});
