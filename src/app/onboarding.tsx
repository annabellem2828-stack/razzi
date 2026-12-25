import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Button, colors, ErrorText, Field } from '../components/ui';
import { createProfile, updateProfile, uploadAvatar } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';
import { queueTour } from '../lib/tour';
import { haptics } from '../lib/haptics';
import { safeUri } from '../lib/upload';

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
  // Apple sign-in adds the name a moment after the session starts: fill it in when it arrives.
  useEffect(() => {
    if (fullName) setName((n) => n || fullName);
  }, [fullName]);
  const [bio, setBio] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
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
        const rendered = await ImageManipulator.manipulate(safeUri(pickedUri))
          .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE })
          .renderAsync();
        const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
        avatarPath = await uploadAvatar(myId, await new File(saved.uri).arrayBuffer());
      }
      if (avatarPath || bio.trim() || isPrivate) {
        await updateProfile(myId, { bio: bio.trim() || null, avatar_path: avatarPath, is_private: isPrivate });
      }
      await queueTour(myId);
      await refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false}
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 8 }}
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
      <View style={s.labelRow}>
        <Text style={s.label}>Bio</Text>
        <Text style={s.counter}>{bio.length}/160</Text>
      </View>
      <Field
        placeholder="A line about you"
        autoCapitalize="sentences"
        value={bio}
        onChangeText={setBio}
        maxLength={160}
        multiline
        submitBehavior="blurAndSubmit"
      />
      <Text style={s.label}>Who can see your profile?</Text>
      <View style={{ gap: 6 }}>
        {(
          [
            { value: false, title: 'Public', body: 'Anyone can see what you approve. You can show up on Razzin.' },
            { value: true, title: 'Private', body: 'You approve followers. Only they see your profile.' },
          ] as const
        ).map((o) => {
          const on = isPrivate === o.value;
          return (
            <Pressable
              key={o.title}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => {
                haptics.select();
                setIsPrivate(o.value);
              }}
              style={[s.choice, on && s.choiceOn]}>
              <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.radioDot} /> : null}</View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.choiceTitle}>{o.title}</Text>
                <Text style={s.choiceBody}>{o.body}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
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
  pictureWrap: { alignItems: 'center', gap: 6, marginVertical: 2 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarHint: { color: colors.primaryText, fontWeight: '700', fontSize: 14 },
  change: { color: colors.accent, fontWeight: '700', fontSize: 15 },
  label: { color: colors.text, fontWeight: '700', fontSize: 13, marginTop: 2 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  counter: { color: colors.muted, fontSize: 12, textAlign: 'right' },
  choice: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.card },
  choiceOn: { backgroundColor: colors.accentSoft },
  choiceTitle: { color: colors.text, fontWeight: '700', fontSize: 16 },
  choiceBody: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
});
