import { router, useFocusEffect } from 'expo-router';
import { usePullRefresh } from '../lib/usePullRefresh';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { PhotoGrid } from '../components/PhotoGrid';
import { ErrorText, Screen } from '../components/ui';
import { setPhotoList } from '../lib/photoNav';
import { getSavedPosts, setSaved } from '../lib/api';
import { useMyId } from '../lib/auth';
import type { ProfilePhoto } from '../lib/types';

/** Posts you saved from the Feed, from Settings. Only you can see these. Long-press to unsave. */
export default function Saved() {
  const myId = useMyId();
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getSavedPosts(myId).then(setPhotos, (e) => setError(e.message));
  }, [myId]);
  const pull = usePullRefresh(load);

  useFocusEffect(load);

  function unsave(p: ProfilePhoto) {
    Alert.alert('Remove from saved?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => setSaved(p.photoId, myId, false).then(load, (e) => setError(e.message)),
      },
    ]);
  }

  return (
    <Screen>
      <PhotoGrid
        photos={photos ?? []}
        onPress={(p) => {
          setPhotoList(photos ?? []);
          router.push(`/photo/${p.photoId}?subject=${p.subject.id}`);
        }}
        columns={3}
        caption={(p) => `@${p.subject.username} by @${p.photographer.username}`}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        onLongPress={unsave}
        empty="Nothing saved yet. Tap the bookmark on a post in your Feed to save it here. Only you can see this."
        header={<ErrorText error={error} />}
      />
    </Screen>
  );
}
