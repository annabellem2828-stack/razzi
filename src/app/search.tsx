import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';

import { PersonRow, SectionLabel } from '../components/PersonRow';
import { Body, colors, ErrorText, Field } from '../components/ui';
import { searchProfiles, type SearchResult } from '../lib/api';
import { ContactsCard } from '../components/ContactsCard';

/** Search people by name or @username. Opened from the search icon on the Feed. */
export default function Search() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    // Wait for a short pause in typing before searching.
    const t = setTimeout(() => {
      searchProfiles(query).then(
        (r) => live && (setResults(r), setError(null)),
        (e) => live && setError(e.message),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query]);

  const searching = query.trim().length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: 'Search' }} />
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <Field
          placeholder="Search names or @usernames"
          value={query}
          onChangeText={setQuery}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <FlatList showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: 16, paddingTop: 8 }}
        keyboardShouldPersistTaps="handled"
        data={results ?? []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={
          <>
            <ErrorText error={error} />
            {searching ? null : (
              <View style={{ marginBottom: 12 }}>
                <ContactsCard />
              </View>
            )}
            {results?.length ? <SectionLabel>{searching ? 'People' : 'Suggested'}</SectionLabel> : null}
          </>
        }
        ListEmptyComponent={
          <Body muted>
            {results === null
              ? 'Loading…'
              : searching
                ? 'No one found.'
                : 'Search by name or @username. Suggestions show up once you follow a few people.'}
          </Body>
        }
        renderItem={({ item }) => (
          <PersonRow
            person={item}
            plain
            note={`@${item.username} · ${item.i_follow ? 'Following' : `${item.followers} ${item.followers === 1 ? 'follower' : 'followers'}`}`}
            onPress={() => router.push(`/user/${item.username}`)}
          />
        )}
      />
    </View>
  );
}
