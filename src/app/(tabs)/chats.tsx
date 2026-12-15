import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';

import { PersonRow } from '../../components/PersonRow';
import { Segmented } from '../../components/Segmented';
import { Body, colors, ErrorText } from '../../components/ui';
import { listChats } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ChatSummary } from '../../lib/types';

type Sort = 'recent' | 'unread';

/** Your conversations. Every friend (you follow each other) gets one automatically. */
export default function Chats() {
  const myId = useMyId();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [sort, setSort] = useState<Sort>('recent');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    listChats(myId).then(setChats, (e) => setError(e.message));
  }, [myId]);

  useFocusEffect(load);

  // Sorting is stable, so "Unread first" keeps newest-first within each group.
  const shown = sort === 'unread' ? [...(chats ?? [])].sort((a, b) => Number(b.unread) - Number(a.unread)) : chats ?? [];

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, gap: 4 }}
      data={shown}
      keyExtractor={(c) => c.other.id}
      refreshing={false}
      onRefresh={load}
      ListHeaderComponent={
        <View style={{ gap: 8, marginBottom: 4 }}>
          <ErrorText error={error} />
          <Segmented
            options={[
              { value: 'recent', label: 'Recent' },
              { value: 'unread', label: 'Unread first' },
            ]}
            value={sort}
            onChange={setSort}
          />
        </View>
      }
      ListEmptyComponent={
        <Body muted>{chats === null ? 'Loading…' : 'No chats yet. When you and someone follow each other, a chat shows up here.'}</Body>
      }
      renderItem={({ item }) => (
        <PersonRow
          person={item.other}
          plain
          note={(item.fromMe ? 'You: ' : '') + item.body}
          noteStrong={item.unread}
          onPress={() => router.push(`/chat/${item.other.id}`)}>
          {item.unread ? (
            <View
              accessibilityLabel="Unread"
              style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }}
            />
          ) : null}
        </PersonRow>
      )}
    />
  );
}
