import { useFocusEffect } from 'expo-router';
import { usePullRefresh } from '../lib/usePullRefresh';
import { useCallback, useState } from 'react';
import { ActionSheetIOS, Alert, Platform } from 'react-native';

import { PhotoGrid } from '../components/PhotoGrid';
import { ErrorText, Screen } from '../components/ui';
import { getRemovedPosts, restorePhoto } from '../lib/api';
import { useMyId } from '../lib/auth';
import type { ProfilePhoto } from '../lib/types';

/** Photos you took off your profile, from Settings. Only you can see these. Tap one to put it back. */
export default function Removed() {
  const myId = useMyId();
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getRemovedPosts(myId).then(setPhotos, (e) => setError(e.message));
  }, [myId]);
  const pull = usePullRefresh(load);

  useFocusEffect(load);

  function putBack(p: ProfilePhoto) {
    const run = () => restorePhoto(p.photoId).then(load, (e) => setError(e.message));
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: `Photo by @${p.photographer.username}`, options: ['Put back on my profile', 'Cancel'], cancelButtonIndex: 1 },
        (i) => i === 0 && run(),
      );
    } else {
      Alert.alert(`Photo by @${p.photographer.username}`, undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Put back on my profile', onPress: run },
      ]);
    }
  }

  return (
    <Screen>
      <PhotoGrid
        photos={photos ?? []}
        onPress={putBack}
        columns={3}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        empty="Nothing here. Photos you remove from your profile wait here, and only you can see them."
        header={<ErrorText error={error} />}
      />
    </Screen>
  );
}
