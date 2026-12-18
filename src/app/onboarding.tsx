import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Button, colors, ErrorText, Field } from '../components/ui';
import { createProfile, updateProfile, uploadAvatar } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';

const AVATAR_SIZE = 512;

/** First login: the name people see (defaults to the sign-up name), a profile picture and a bio. */
export default function Onboarding() {
  const myId = useMyId();
  const { refreshProfile, session } = useAuth();
  // The welcome sign-up sends these along; use them so nobody types them twice.
  const meta = (session?.user.user_metadata ?? {}) as { username?: string; first_name?: string; last_name?: string };
  const fullName = [meta.first_name, meta.last_name].map((n) => (n ?? '').trim()).filter(Boolean).join(' ').slice(0, 40);
  const [username, setUsername] = useState(meta.username ?? '');
  const [name, setName] = useState(fullName);
  const [bio, setBio] = useState('');
  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only ask for a username if sign-up didn't give one, or it turned out to be taken.
  const [askUsername, setAskUsername] = useState(!meta.username);

  async function pick() {
    const res = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (res.canceled || !res.assets?.[0]) return;
    setPickedUri(res.assets[0].uri);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      try {
        await createProfile(myId, username.trim(), name.trim());
      } catch (e) {
        // Usually the username was taken in the meantime: let them pick another.
        setAskUsername(true);
        throw e;
      }
      let avatarPath: string | null = null;
      if (pickedUri) {
        // Small square JPEG; re-encoding also drops location and other metadata.
        const rendered = await ImageManipulator.manipulate(pickedUri)
          .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE })
          .renderAsync();
        const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
        avatarPath = await uploadAvatar(myId, await new File(saved.uri).arrayBuffer());
      }
      if (avatarPath || bio.trim()) {
        await updateProfile(myId, { bio: bio.trim() || null, avatar_path: avatarPath });
      }
      await refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets>
      <Body>This is how friends will see you. You can change any of it later.</Body>
      <View style={s.pictureWrap}>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose profile picture" onPress={pick} style={s.avatar}>
          {pickedUri ? (
            <Image source={{ uri: pickedUri }} style={StyleSheet.absoluteFill} transition={200} />
          ) : (
            <Text style={s.avatarHint}>Add photo</Text>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={pick}>
          <Text style={s.change}>{pickedUri ? 'Change photo' : 'Upload a profile photo'}</Text>
        </Pressable>
      </View>
      {askUsername ? (
        <>
          <Text style={s.label}>Username</Text>
          <Field placeholder="username" value={username} onChangeText={(t) => setUsername(t.toLowerCase())} maxLength={20} />
        </>
      ) : null}
      <Text style={s.label}>Name shown on your profile</Text>
      <Field placeholder="Your name" autoCapitalize="words" value={name} onChangeText={setName} maxLength={40} />
      <Text style={s.label}>Bio</Text>
      <Field
        placeholder="A line about you"
        autoCapitalize="sentences"
        value={bio}
        onChangeText={setBio}
        maxLength={160}
        multiline
        submitBehavior="blurAndSubmit"
      />
      <Text style={s.counter}>{bio.length}/160</Text>
      <ErrorText error={error} />
      <Button
        label="Continue"
        onPress={save}
        busy={busy}
        disabled={username.trim().length < 3 || name.trim().length === 0}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pictureWrap: { alignItems: 'center', gap: 10, marginVertical: 8 },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarHint: { color: colors.primaryText, fontWeight: '700', fontSize: 14 },
  change: { color: colors.accent, fontWeight: '700', fontSize: 15 },
  label: { color: colors.text, fontWeight: '700', fontSize: 15, marginTop: 4 },
  counter: { color: colors.muted, fontSize: 12, textAlign: 'right' },
});
