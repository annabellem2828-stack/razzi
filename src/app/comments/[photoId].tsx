import { useLocalSearchParams } from 'expo-router';
import { Handle, WithMentions } from '../../components/Mentions';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Button, colors, ErrorText, Field } from '../../components/ui';
import { addComment, deleteComment, listComments } from '../../lib/api';
import { useMyId } from '../../lib/auth';
import type { Comment } from '../../lib/types';

/** Comments on one photo. Long-press your own comment to delete it. */
export default function Comments() {
  const { photoId } = useLocalSearchParams<{ photoId: string }>();
  const myId = useMyId();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setComments(await listComments(photoId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [photoId]);

  useEffect(() => {
    load();
  }, [load]);

  async function post() {
    if (!draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addComment(photoId, myId, draft);
      setDraft('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(c: Comment) {
    Alert.alert('Delete this comment?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteComment(c.id).then(load, (e) => setError(e.message)),
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}>
      <FlatList showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        data={comments ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 16, gap: 14 }}
        ListEmptyComponent={<Body muted>{comments === null ? 'Loading…' : 'No comments yet. Say something nice.'}</Body>}
        renderItem={({ item }) => (
          // Deleting is checked by the server too: your own comments, or any on a photo of you or by you.
          <Pressable onLongPress={() => confirmDelete(item)}>
            <Text style={s.text}>
              <Handle username={item.author.username} style={s.name} /> <WithMentions text={item.body} />
            </Text>
          </Pressable>
        )}
      />
      <View style={s.bar}>
        <ErrorText error={error} />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Field
              placeholder="Add a comment"
              autoCapitalize="sentences"
              value={draft}
              onChangeText={setDraft}
              maxLength={500}
              accessibilityLabel="Add a comment"
            />
          </View>
          <Button label="Post" onPress={post} busy={busy} disabled={!draft.trim()} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  name: { fontWeight: '800' },
  bar: { padding: 12, paddingBottom: 28, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, gap: 6 },
});
