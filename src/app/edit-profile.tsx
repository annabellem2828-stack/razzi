import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Button, colors, ErrorText, Field } from '../components/ui';
import { getAvatarUrl, removeAvatarFile, updateProfile, uploadAvatar } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';
import { safeUri } from '../lib/upload';

const AVATAR_SIZE = 512;

/** Name, bio and your own profile picture. */
export default function EditProfile() {
  const myId = useMyId();
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  /** A newly picked picture, not uploaded until Save. */
  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const [removePicture, setRemovePicture] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) getAvatarUrl(profile).then(setCurrentUrl, () => {});
  }, [profile]);

  async function pick() {
    const res = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (res.canceled || !res.assets?.[0]) return;
    setPickedUri(res.assets[0].uri);
    setRemovePicture(false);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const old = profile?.avatar_path ?? null;
      let avatarPath = removePicture ? null : old;
      if (pickedUri) {
        // Small square JPEG; re-encoding also drops location and other metadata.
        const rendered = await ImageManipulator.manipulate(safeUri(pickedUri))
          .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE })
          .renderAsync();
        const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
        avatarPath = await uploadAvatar(myId, await new File(saved.uri).arrayBuffer());
      }
      await updateProfile(myId, { display_name: name.trim() || null, bio: bio.trim() || null, avatar_path: avatarPath });
      if (old && old !== avatarPath) await removeAvatarFile(old);
      await refreshProfile();
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = pickedUri ?? (removePicture ? null : currentUrl);

  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
      <View style={s.pictureRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose profile picture" onPress={pick} style={s.avatar}>
          {shown ? <Image transition={180} source={{ uri: shown }} style={StyleSheet.absoluteFill} /> : null}
        </Pressable>
        <View style={{ gap: 8 }}>
          <Button label={shown ? 'Change picture' : 'Choose picture'} kind="secondary" onPress={pick} />
          {shown ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPickedUri(null);
                setRemovePicture(true);
              }}>
              <Text style={s.remove}>Remove picture</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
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
        submitBehavior="blurAndSubmit"
      />
      <Text style={s.counter}>{bio.length}/160</Text>
      <ErrorText error={error} />
      <Button label="Save" onPress={save} busy={busy} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pictureRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 8 },
  avatar: { width: 96, height: 96, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.primary },
  remove: { color: colors.danger, fontWeight: '700', fontSize: 14, paddingVertical: 6 },
  label: { color: colors.text, fontWeight: '700', fontSize: 15, marginTop: 4 },
  counter: { color: colors.muted, fontSize: 12, textAlign: 'right' },
});
