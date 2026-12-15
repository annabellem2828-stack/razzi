import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Button, colors, ErrorText, Field } from '../components/ui';
import { getProfilePhotos, updateProfile } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';
import { supabase } from '../lib/supabase';
import type { ProfilePhoto } from '../lib/types';

/** Name, bio, and a profile picture picked from photos friends took of you. */
export default function EditProfile() {
  const myId = useMyId();
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarId, setAvatarId] = useState<string | null>(profile?.avatar_photo_id ?? null);
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getProfilePhotos(myId).then(setPhotos, (e) => setError(e.message));
  }, [myId]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateProfile(myId, {
        display_name: name.trim() || null,
        bio: bio.trim() || null,
        avatar_photo_id: avatarId,
      });
      await refreshProfile();
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={s.label}>Name</Text>
      <Field placeholder="Your name" autoCapitalize="words" value={name} onChangeText={setName} maxLength={40} />
      <Text style={s.label}>Bio</Text>
      <Field
        placeholder="A line about you"
        autoCapitalize="sentences"
        value={bio}
        onChangeText={setBio}
        maxLength={160}
        multiline
      />
      <Text style={s.counter}>{bio.length}/160</Text>
      <Text style={s.label}>Profile picture</Text>
      <Body muted>Pick one of the photos friends took of you.</Body>
      <View style={s.grid}>
        {(photos ?? []).map((p) => {
          const on = p.photoId === avatarId;
          return (
            <Pressable
              key={p.photoId}
              accessibilityLabel={`Photo by @${p.photographer.username}`}
              accessibilityState={{ selected: on }}
              onPress={() => setAvatarId(on ? null : p.photoId)}
              style={[s.thumb, on && s.thumbOn]}>
              {p.imageUrl ? <Image source={{ uri: p.imageUrl }} style={StyleSheet.absoluteFill} /> : null}
            </Pressable>
          );
        })}
      </View>
      {photos && photos.length === 0 ? (
        <Body muted>No photos of you yet. Once a friend snaps you and you approve it, you can use it here.</Body>
      ) : null}
      <ErrorText error={error} />
      <Button label="Save" onPress={save} busy={busy} />
      <Button label="Sign out" kind="secondary" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  label: { color: colors.text, fontWeight: '700', fontSize: 15, marginTop: 4 },
  counter: { color: colors.muted, fontSize: 12, textAlign: 'right' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: { width: 76, height: 76, borderRadius: 38, overflow: 'hidden', backgroundColor: colors.card },
  thumbOn: { borderWidth: 4, borderColor: colors.accent },
});
