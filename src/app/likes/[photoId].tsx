import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList } from 'react-native';

import { PersonRow } from '../../components/PersonRow';
import { Body, colors, ErrorText } from '../../components/ui';
import { listLikers } from '../../lib/api';
import type { Profile } from '../../lib/types';

/** Who liked a photo. Opened by pressing and holding the heart. */
export default function Likes() {
  const { photoId } = useLocalSearchParams<{ photoId: string }>();
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listLikers(photoId).then(setPeople, (e) => setError(e.message));
  }, [photoId]);

  const title = people ? `${people.length} ${people.length === 1 ? 'like' : 'likes'}` : 'Likes';

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FlatList showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: 16 }}
        data={people ?? []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={<ErrorText error={error} />}
        ListEmptyComponent={<Body muted>{people === null ? 'Loading…' : 'No likes yet.'}</Body>}
        renderItem={({ item }) => (
          <PersonRow
            person={item}
            plain
            onPress={() => {
              router.back();
              router.push(`/user/${item.username}`);
            }}
          />
        )}
      />
    </>
  );
}
