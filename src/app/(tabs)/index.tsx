import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, colors, Screen, Title } from '../../components/ui';

/** The home screen: the Razzi camera. */
export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [busy, setBusy] = useState(false);
  const camera = useRef<CameraView>(null);

  if (!permission) return <Screen>{null}</Screen>;

  if (!permission.granted) {
    return (
      <Screen>
        <Title>Snap someone</Title>
        <Body muted>Razzi needs your camera to take photos of the people you follow.</Body>
        <Button label="Allow camera" onPress={requestPermission} />
      </Screen>
    );
  }

  async function snap() {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const takenAt = Date.now();
      const pic = await camera.current.takePictureAsync({ quality: 0.9 });
      router.push({ pathname: '/send', params: { uri: pic.uri, takenAt: String(takenAt), source: 'razzi_camera' } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} />
      <SafeAreaView style={s.overlay} edges={['top']}>
        <View style={s.topRow}>
          <Pressable
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            style={s.iconChip}
            accessibilityRole="button"
            accessibilityLabel="Flip camera"
            hitSlop={6}>
            <Ionicons name="camera-reverse-outline" size={24} color="#fff" />
          </Pressable>
        </View>
        <View style={{ gap: 14 }}>
        <Text style={s.tip}>Snap someone. It goes on their profile, not yours.</Text>
        <View style={s.bottomRow}>
          <Pressable onPress={() => router.push('/recent')} style={s.chip}>
            <Text style={s.chipText}>Last 5 min</Text>
          </Pressable>
          <Pressable accessibilityLabel="Take photo" onPress={snap} style={[s.shutter, busy && { opacity: 0.5 }]} />
          <View style={{ width: 90 }} />
        </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'space-between', padding: 16 },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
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
  tip: { color: '#FFFFFF', fontWeight: '600', fontSize: 15, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: '#fff', backgroundColor: colors.primary },
});
