import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList } from 'react-native';

import { PersonRow } from '../../components/PersonRow';
import { Body, colors, ErrorText } from '../../components/ui';
import { listChats } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ChatSummary } from '../../lib/types';

/** Your conversations, newest first. Start one from someone's profile. */
export default function Chats() {
  const myId = useMyId();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    listChats(myId).then(setChats, (e) => setError(e.message));
  }, [myId]);

  useFocusEffect(load);

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, gap: 4 }}
      data={chats ?? []}
      keyExtractor={(c) => c.other.id}
      refreshing={false}
      onRefresh={load}
      ListHeaderComponent={<ErrorText error={error} />}
      ListEmptyComponent={
        <Body muted>{chats === null ? 'Loading…' : 'No chats yet. Open someone’s profile and tap Message.'}</Body>
      }
      renderItem={({ item }) => (
        <PersonRow
          person={item.other}
          plain
          note={(item.fromMe ? 'You: ' : '') + item.body}
          onPress={() => router.push(`/chat/${item.other.id}`)}
        />
      )}
    />
  );
}
