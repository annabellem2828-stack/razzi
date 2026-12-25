import { Asset, usePermissions } from 'expo-media-library';
import { usePullRefresh } from '../lib/usePullRefresh';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LoadingImage } from '../components/LoadingImage';

import { Body, Button, colors, ErrorText, Screen } from '../components/ui';
import { formatCountdown, getRecentPhotos, msLeft, NotFreshError, prepareCameraRollPhoto, type RecentPhoto } from '../lib/freshness';

/**
 * Camera-roll photos from the last 5 minutes. Older photos never show up, so
 * there's nothing to pick by mistake.
 */
export default function Recent() {
  const [permission, requestPermission] = usePermissions({ granularPermissions: ['photo'] });
  const [photos, setPhotos] = useState<RecentPhoto[] | null>(null);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { width } = useWindowDimensions();

  const load = useCallback(async () => {
    try {
      setPhotos(await getRecentPhotos());
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  const pull = usePullRefresh(load);

  useFocusEffect(
    useCallback(() => {
      if (permission?.granted) load();
    }, [permission?.granted, load]),
  );

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!permission) return <Screen>{null}</Screen>;
  if (!permission.granted) {
    return (
      <Screen>
        <Body>Razzi only looks at photos you took in the last 5 minutes.</Body>
        <Button label="Allow photo access" onPress={requestPermission} />
      </Screen>
    );
  }

  async function pick(p: RecentPhoto) {
    setBusyId(p.id);
    setError(null);
    try {
      const { uri, takenAt } = await prepareCameraRollPhoto(p.id);
      router.push({ pathname: '/review', params: { uri, takenAt: String(takenAt), source: 'camera_roll' } });
    } catch (e) {
      setError(e instanceof NotFreshError ? e.message : `Couldn't open that photo: ${(e as Error).message}`);
    } finally {
      setBusyId(null);
    }
  }

  const visible = (photos ?? []).filter((p) => msLeft(p.takenAt, now) > 0);
  const size = (width - 32 - 16) / 3;

  return (
    <Screen>
      <ErrorText error={error} />
      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        numColumns={3}
        columnWrapperStyle={{ gap: 8 }}
        contentContainerStyle={{ gap: 8 }}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Body muted>
            {photos === null ? 'Looking…' : 'No photos from the last 5 minutes. Take one with your camera, then come back.'}
          </Body>
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => pick(item)} disabled={!!busyId}>
            <View style={[s.tile, { width: size, height: size }]}>
              <Thumb id={item.id} />
              <Text style={s.left}>{busyId === item.id ? '…' : formatCountdown(msLeft(item.takenAt, now))}</Text>
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}

/** Thumbnail via the asset's current URI. */
function Thumb({ id }: { id: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    new Asset(id).getUri().then(
      (u) => live && setUri(u),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (!uri) return null;
  return <LoadingImage reelSize={20} transition={180} source={{ uri }} style={StyleSheet.absoluteFill} />;
}

const s = StyleSheet.create({
  tile: { backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden', justifyContent: 'flex-end' },
  left: { color: '#fff', fontWeight: '800', padding: 6, textShadowColor: '#000', textShadowRadius: 3 },
});
