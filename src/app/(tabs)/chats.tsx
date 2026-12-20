import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';

import { PersonRow } from '../../components/PersonRow';
import { FadeTop } from '../../components/FadeTop';
import { Segmented } from '../../components/Segmented';
import { Body, colors, ErrorText, PageTitle } from '../../components/ui';
import { listChats } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ChatSummary } from '../../lib/types';
import { useSwipe } from '../../lib/useSwipe';
import { FilmReel } from '../../components/FilmReel';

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

  const swipe = useSwipe(() => setSort('unread'), () => setSort('recent'));
  const shown = sort === 'unread' ? (chats ?? []).filter((c) => c.unread) : chats ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <PageTitle title="chats" />
    <View style={{ flex: 1 }} {...swipe}>
    {/* Sits above the list, so it never fades out as you scroll. */}
    <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6, gap: 8 }}>
      <ErrorText error={error} />
      <Segmented
        options={[
          { value: 'recent', label: 'All' },
          { value: 'unread', label: 'Unread' },
        ]}
        value={sort}
        onChange={setSort}
      />
    </View>
    <View style={{ flex: 1 }}>
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 4 }}
      data={shown}
      keyExtractor={(c) => c.other.id}
      refreshing={false}
      onRefresh={load}
      ListEmptyComponent={
        chats === null ? (
          <View style={{ paddingTop: 30 }}>
            <FilmReel />
          </View>
        ) : (
        <Body muted>{sort === 'unread'
              ? 'You’re all caught up.'
              : 'No chats yet. When you and someone follow each other, a chat shows up here.'}</Body>
        )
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
    <FadeTop />
    </View>
    </View>
    </View>
  );
}
