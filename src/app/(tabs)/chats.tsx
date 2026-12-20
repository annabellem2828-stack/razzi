import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { PersonRow } from '../../components/PersonRow';
import { FadeTop } from '../../components/FadeTop';
import { ProfileTabs } from '../../components/ProfileTabs';
import { colors, ErrorText, fonts, PageTitle, TAB_SPACE } from '../../components/ui';
import { listChats } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { ChatSummary } from '../../lib/types';
import { useSwipe } from '../../lib/useSwipe';
import { FilmReel } from '../../components/FilmReel';
import { ContactsCard } from '../../components/ContactsCard';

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

  // Swipe between All and Unread; keep going past either end to reach the next tab.
  const swipe = useSwipe(
    () => (sort === 'unread' ? router.navigate('/(tabs)/profile') : setSort('unread')),
    () => (sort === 'recent' ? router.navigate('/(tabs)/feed') : setSort('recent')),
  );
  const shown = sort === 'unread' ? (chats ?? []).filter((c) => c.unread) : chats ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <PageTitle title="chats" />
    <View style={{ flex: 1 }} {...swipe}>
    {/* Sits above the list, so it never fades out as you scroll. */}
    <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6, gap: 8 }}>
      <ErrorText error={error} />
      <ProfileTabs<Sort>
        accentCount
        options={[
          { value: 'recent', label: 'All', short: 'all' },
          // The count shows once you have friends (every friend gets a chat).
          { value: 'unread', label: 'Unread', short: 'unread', count: chats?.length ? chats.filter((c) => c.unread).length : undefined },
        ]}
        value={sort}
        onChange={setSort}
      />
    </View>
    <View style={{ flex: 1 }}>
    <FlatList showsVerticalScrollIndicator={false}
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: TAB_SPACE, gap: 4 }}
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
        <View style={{ gap: 18, paddingTop: 6 }}>
          <Text style={{ textAlign: 'center', fontFamily: fonts.serifItalic, fontSize: 22, color: colors.muted }}>
            {sort === 'unread' && chats.length ? 'no unread chats' : 'no chats yet'}
            <Text style={{ fontFamily: fonts.serif, color: '#A99BCB' }}>.</Text>
          </Text>
          {chats.length === 0 ? <ContactsCard /> : null}
        </View>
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
