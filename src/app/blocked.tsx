import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList } from 'react-native';

import { PersonRow, SmallButton } from '../components/PersonRow';
import { Body, colors, ErrorText } from '../components/ui';
import { listBlocked, unblockUser } from '../lib/api';
import { useMyId } from '../lib/auth';
import type { Profile } from '../lib/types';

/** People you blocked, from Settings. Unblocking doesn't restore follows. */
export default function Blocked() {
  const myId = useMyId();
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    listBlocked(myId).then(setPeople, (e) => setError(e.message));
  }, [myId]);

  useEffect(load, [load]);

  function unblock(p: Profile) {
    Alert.alert(`Unblock @${p.username}?`, 'You’ll need to follow each other again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unblock', onPress: () => unblockUser(myId, p.id).then(load, (e) => setError(e.message)) },
    ]);
  }

  return (
    <FlatList showsVerticalScrollIndicator={false}
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16 }}
      data={people ?? []}
      keyExtractor={(p) => p.id}
      ListHeaderComponent={<ErrorText error={error} />}
      ListEmptyComponent={<Body muted>{people === null ? 'Loading…' : 'You haven’t blocked anyone.'}</Body>}
      renderItem={({ item }) => (
        <PersonRow person={item} plain>
          <SmallButton label="Unblock" onPress={() => unblock(item)} />
        </PersonRow>
      )}
    />
  );
}
