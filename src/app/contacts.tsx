import * as Contacts from 'expo-contacts';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { FilmReel } from '../components/FilmReel';
import { PersonRow } from '../components/PersonRow';
import { Button, colors, ErrorText, fonts } from '../components/ui';
import { follow, matchContacts, unfollow, type SearchResult } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';
import { shareInvite } from '../lib/invite';
import { haptics } from '../lib/haptics';

/** Find friends from your contacts, matched by email without uploading the addresses. */
export default function ContactsScreen() {
  const myId = useMyId();
  const { profile } = useAuth();
  const [state, setState] = useState<'ask' | 'loading' | 'denied' | 'done'>('ask');
  const [people, setPeople] = useState<SearchResult[]>([]);
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  async function link() {
    setError(null);
    const perm = await Contacts.requestPermissionsAsync();
    if (perm.status !== 'granted') {
      setState('denied');
      return;
    }
    setState('loading');
    try {
      const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Emails] });
      const emails = data.flatMap((c) => (c.emails ?? []).map((e) => e.email ?? '')).filter(Boolean);
      const found = await matchContacts(emails);
      setPeople(found);
      setFollowing(Object.fromEntries(found.map((p) => [p.id, p.i_follow])));
      setState('done');
    } catch (e) {
      setError((e as Error).message);
      setState('ask');
    }
  }

  async function toggle(p: SearchResult) {
    haptics.select();
    const on = following[p.id];
    setFollowing((f) => ({ ...f, [p.id]: !on }));
    try {
      if (on) await unfollow(myId, p.id);
      else await follow(myId, p.id);
    } catch (e) {
      setFollowing((f) => ({ ...f, [p.id]: on }));
      setError((e as Error).message);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: '' }} />
      <FlatList showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 20, gap: 10 }}
        data={state === 'done' ? people : []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 6 }}>
            <Text style={s.title}>
              find friends<Text style={s.dot}>.</Text>
            </Text>
            <ErrorText error={error} />
            {state === 'ask' ? (
              <>
                <Text style={s.body}>
                  Razzi checks your contacts for people who are already here. Your contacts are only used to find matches,
                  and are never stored or shown to anyone.
                </Text>
                <Button label="Link contacts" onPress={() => void link()} />
              </>
            ) : state === 'denied' ? (
              <>
                <Text style={s.body}>Contacts access is off for Razzi. Turn on Contacts in Razzi's settings, then come back.</Text>
                <Button label="Open Settings" onPress={() => void Linking.openSettings()} />
              </>
            ) : state === 'loading' ? (
              <View style={{ paddingTop: 30 }}>
                <FilmReel />
              </View>
            ) : (
              <>
              <Text style={s.body}>
                {people.length
                  ? `${people.length} ${people.length === 1 ? 'person' : 'people'} from your contacts ${people.length === 1 ? 'is' : 'are'} on Razzi`
                  : 'None of your contacts are on Razzi yet. Invite them!'}
              </Text>
              <Button label="Invite friends" onPress={() => void shareInvite(profile?.username)} />
              </>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <PersonRow person={item} plain note={`@${item.username} · in your contacts`} onPress={() => router.push(`/user/${item.username}`)}>
            <Pressable
              onPress={() => void toggle(item)}
              accessibilityRole="button"
              style={[s.follow, following[item.id] && s.followOn]}>
              <Text style={[s.followText, following[item.id] && { color: colors.text }]}>
                {following[item.id] ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
          </PersonRow>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: fonts.serifItalic, fontSize: 38, lineHeight: 42, color: colors.text },
  dot: { fontFamily: fonts.serif, color: '#A99BCB' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  follow: { backgroundColor: '#7A64C0', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16, borderWidth: 1, borderColor: '#7A64C0' },
  followOn: { backgroundColor: 'transparent', borderColor: '#D6D0C8' },
  followText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
