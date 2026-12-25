import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraType } from 'expo-camera';
import { Asset, usePermissions as useMediaPermissions } from 'expo-media-library';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, colors, Screen, Title, TAB_SPACE } from '../../components/ui';
import { formatDuration } from '../../components/Video';
import { MAX_VIDEO_SECONDS } from '../../lib/upload';
import { getRecentPhotos } from '../../lib/freshness';
import { Icon } from '../../components/Icon';
import { haptics } from '../../lib/haptics';
import { useSwipe } from '../../lib/useSwipe';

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
  /** True once the camera has started. Nothing is recorded before then. */
  const cameraReady = useRef(false);
  const [flash, setFlash] = useState(false);
  const [media] = useMediaPermissions({ granularPermissions: ['photo'] });
  /** Newest camera-roll photo from the last 5 minutes, shown in the corner thumbnail. */
  const [latest, setLatest] = useState<string | null>(null);
  /** 0 = photo, 1 = recording a video. Morphs the shutter from lilac to red. */
  const modeAnim = useRef(new Animated.Value(0)).current;

  // The first time the camera opens, ask for camera access straight away (Apple's own prompt).
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission?.granted, permission?.canAskAgain]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    Animated.timing(modeAnim, {
      toValue: mode === 'video' ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [mode, modeAnim]);

  // Opening the camera fades the whole screen from the cream page into black.
  const veil = useRef(new Animated.Value(1)).current;
  useFocusEffect(
    useCallback(() => {
      veil.setValue(1);
      Animated.timing(veil, { toValue: 0, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => veil.setValue(0));
      // Never leave the cream veil over the camera, even if the fade gets interrupted.
      const t = setTimeout(() => veil.setValue(0), 700);
      return () => {
        clearTimeout(t);
        veil.setValue(0);
      };
    }, [veil]),
  );

  const swipeRef = useRef<(m: 'photo' | 'video') => void>(() => {});
  const swipe = useSwipe(
    () => swipeRef.current('video'),
    () => swipeRef.current('photo'),
  );

  useFocusEffect(
    useCallback(() => {
      if (!media?.granted) return;
      let live = true;
      getRecentPhotos()
        .then((list) => (list[0] ? new Asset(list[0].id).getUri() : null))
        .then((u) => live && setLatest(u), () => {});
      return () => {
        live = false;
      };
    }, [media?.granted]),
  );

  useEffect(() => {
    if (recStart == null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [recStart]);

  if (!permission) return <View style={{ flex: 1, backgroundColor: '#141414' }} />;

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
    if (!camera.current || !cameraReady.current || busy) return;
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

  /** True while the shutter is held down. */
  const holding = useRef(false);
  /** True once recordAsync is actually running. */
  const recordingLive = useRef(false);

  /** Hold the shutter: switch the camera to video and record until it's let go (or 15 seconds). */
  async function startHold() {
    if (!camera.current || !cameraReady.current || busy || recStart != null) {
      holding.current = false;
      return;
    }
    if (!mic?.granted) {
      holding.current = false;
      if (mic && !mic.canAskAgain) {
        void Linking.openSettings(); // microphone was turned off for Razzi
        return;
      }
      await requestMic(); // hold again once it's allowed
      return;
    }
    haptics.snap();
    const takenAt = Date.now();
    setRecStart(takenAt);
    setNow(takenAt);
    setMode('video');
    // Give the camera a moment to switch over to video before recording.
    // Give the camera a moment to switch over to video before recording.
    await new Promise((res) => setTimeout(res, 380));
    if (!holding.current || !camera.current) {
      setRecStart(null);
      setMode('photo');
      return;
    }
    const startedAt = Date.now();
    setRecStart(startedAt);
    setNow(startedAt);
    recordingLive.current = true;
    try {
      const clip = await camera.current.recordAsync({ maxDuration: MAX_VIDEO_SECONDS });
      const durationMs = Math.min(Date.now() - startedAt, MAX_VIDEO_SECONDS * 1000);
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
    } catch (e) {
      console.warn('recording failed', e);
    } finally {
      recordingLive.current = false;
      setRecStart(null);
      setMode('photo');
    }
  }

  /** Let go of the shutter: stop recording. */
  function endHold() {
    holding.current = false;
    if (recordingLive.current) {
      haptics.tap();
      camera.current?.stopRecording();
    }
  }

  const recording = recStart != null;
  swipeRef.current = () => {}; // tap for a photo, hold for a video: nothing to switch
  const elapsed = recording ? Math.min(now - recStart, MAX_VIDEO_SECONDS * 1000) : 0;

  return (
    <SafeAreaView style={s.page} edges={['top']} {...swipe}>
      <View style={s.header}>
        <Pressable
          onPress={() => {
            haptics.tap();
            router.push('/new-roll');
          }}
          disabled={recording}
          style={[s.rollBtn, recording && { opacity: 0 }]}
          accessibilityRole="button"
          accessibilityLabel="Make a roll"
          hitSlop={6}>
          <Icon name="film-outline" size={15} color="#fff" />
          <Text style={s.rollText}>roll</Text>
        </Pressable>
        <Text style={s.wordmark}>
          razzi<Text style={s.wordDot}>.</Text>
        </Text>
        <Pressable
          onPress={() => {
            haptics.select();
            setFlash((f) => !f);
          }}
          style={[s.round, flash && s.roundOn]}
          accessibilityRole="switch"
          accessibilityState={{ checked: flash }}
          accessibilityLabel="Flash"
          hitSlop={6}>
          <Icon name={flash ? 'flash' : 'flash-outline'} size={20} color={flash ? colors.ink : '#fff'} />
        </Pressable>
      </View>

      <View style={s.viewfinder}>
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing={facing}
          mode={mode === 'video' ? 'video' : 'picture'}
          flash={flash ? 'on' : 'off'}
          enableTorch={flash && mode === 'video'}
          // The main 1x lens, not the ultra-wide 0.5x one some iPhones start on.
          selectedLens="AVCaptureDeviceTypeBuiltInWideAngleCamera"
          onCameraReady={() => {
            cameraReady.current = true;
          }}
          onMountError={(e) => console.warn('camera failed to start', e?.message)}
        />
        {/* Thirds grid and corner marks, like a real viewfinder. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[s.corner, { top: 18, left: 18, borderTopWidth: 2, borderLeftWidth: 2 }]} />
          <View style={[s.corner, { top: 18, right: 18, borderTopWidth: 2, borderRightWidth: 2 }]} />
          <View style={[s.corner, { bottom: 18, left: 18, borderBottomWidth: 2, borderLeftWidth: 2 }]} />
          <View style={[s.corner, { bottom: 18, right: 18, borderBottomWidth: 2, borderRightWidth: 2 }]} />
        </View>
        {recording ? (
          <View style={s.recPill}>
            <View style={s.recDot} />
            <Text style={s.recText}>
              {formatDuration(elapsed)} / {formatDuration(MAX_VIDEO_SECONDS * 1000)}
            </Text>
          </View>
        ) : null}
      </View>

      <Text style={[s.hint, recording && { opacity: 0 }]} numberOfLines={1}>
        Tap for a photo, hold for a video
      </Text>

      <View style={s.bottomRow}>
        <Pressable
          onPress={() => router.push('/recent')}
          style={[s.thumb, recording && { opacity: 0 }]}
          disabled={recording}
          accessibilityRole="button"
          accessibilityLabel="Photos from the last 5 minutes">
          {latest ? (
            <Image source={{ uri: latest }} style={StyleSheet.absoluteFill} transition={180} />
          ) : (
            <Icon name="images-outline" size={22} color="#fff" />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Shutter"
          accessibilityHint="Tap for a photo, hold for a video"
          onPress={() => void snap()}
          delayLongPress={260}
          onPressIn={() => {
            holding.current = true;
          }}
          onLongPress={() => void startHold()}
          onPressOut={endHold}
          style={({ pressed }) => [s.shutter, { transform: [{ scale: pressed ? 0.94 : 1 }] }, busy && { opacity: 0.5 }]}>
          {recording ? (
            <View style={s.recSquare} />
          ) : (
            <Animated.View
              style={[
                s.shutterInner,
                {
                  backgroundColor: modeAnim.interpolate({ inputRange: [0, 1], outputRange: [colors.dot, '#FF3B30'] }),
                  transform: [{ scale: modeAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) }],
                },
              ]}
            />
          )}
        </Pressable>
        <Pressable
          onPress={() => {
            haptics.select();
            setFacing((f) => (f === 'back' ? 'front' : 'back'));
          }}
          style={[s.round, s.flip]}
          accessibilityRole="button"
          accessibilityLabel="Flip camera"
          hitSlop={6}>
          <Icon name="sync-outline" size={22} color="#fff" />
        </Pressable>
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity: veil }]} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#141414' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10 },
  wordmark: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 32, color: '#FFFFFF' },
  wordDot: { fontFamily: 'SpaceGrotesk_600SemiBold', color: colors.dot },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  flip: { width: 52, height: 52, borderRadius: 26 },
  viewfinder: { flex: 1, marginHorizontal: 16, borderRadius: 30, overflow: 'hidden', backgroundColor: '#222' },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: '#FFFFFF', borderRadius: 4 },
  recPill: {
    position: 'absolute',
    top: 16,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF3B30' },
  recText: { color: '#fff', fontWeight: '700', fontVariant: ['tabular-nums'] },
  rollBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rollText: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 19, color: '#FFFFFF' },
  hint: { color: 'rgba(255,255,255,0.75)', textAlign: 'center', fontSize: 13, marginTop: 22, marginBottom: 14, height: 18 },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingTop: 14,
    // Clears the floating tab oval, which sits over the bottom of the camera.
    paddingBottom: TAB_SPACE - 6,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2A2A2A',
  },
  shutter: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 70, height: 70, borderRadius: 35, backgroundColor: colors.dot },
  recSquare: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#FF3B30' },
});
