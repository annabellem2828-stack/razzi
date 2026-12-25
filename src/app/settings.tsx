import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { SectionLabel } from '../components/PersonRow';
import { shareInvite } from '../lib/invite';
import { colors, ErrorText } from '../components/ui';
import { deleteAccount, updateProfile } from '../lib/api';
import { useAuth, useMyId } from '../lib/auth';
import { logOut } from '../lib/accounts';
import { queueTour } from '../lib/tour';
import { supabase } from '../lib/supabase';
import { PROFILE_LAYOUTS, type ProfileLayout } from '../lib/types';

const LAYOUT_NOTES: Record<ProfileLayout, string> = {
  3: '3 photos across',
  2: '2 photos across',
  1: 'One big photo at a time',
};

export default function Settings() {
  const myId = useMyId();
  const { profile, refreshProfile } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'This deletes your profile, the photos and videos you took, photos of you that nobody else is in, your chats and your followers. It can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setError(null);
            setDeleting(true);
            try {
              await deleteAccount();
            } catch (e) {
              setError((e as Error).message);
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  async function save(changes: Parameters<typeof updateProfile>[1]) {
    setError(null);
    try {
      await updateProfile(myId, changes);
      await refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const layout = profile?.profile_layout ?? 3;

  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <ErrorText error={error} />
      <SectionLabel>Profile layout</SectionLabel>
      <View style={s.group}>
        {PROFILE_LAYOUTS.map((l, i) => {
          const on = l.value === layout;
          return (
            <Pressable
              key={l.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => save({ profile_layout: l.value })}
              style={[s.row, i > 0 && s.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{l.label}</Text>
                <Text style={s.note}>{LAYOUT_NOTES[l.value]}</Text>
              </View>
              <View style={[s.radio, on && s.radioOn]} />
            </Pressable>
          );
        })}
      </View>

      <SectionLabel>Privacy</SectionLabel>
      <View style={s.group}>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Private account</Text>
            <Text style={s.note}>People must ask to follow you. Only followers can snap you or see your profile, and you never show on Razzin.</Text>
          </View>
          <Switch
            value={!!profile?.is_private}
            onValueChange={(v) => save(v ? { is_private: true, account_type: 'person' } : { is_private: false })}
            disabled={profile?.account_type === 'brand'}
            trackColor={{ true: colors.accent, false: colors.line }}
          />
        </View>
        {profile?.account_type === 'brand' ? (
          <View style={[s.row, s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Brand account</Text>
              <Text style={s.note}>Verified by Razzi. Anyone can tag you in a razzi, and you approve each one.</Text>
            </View>
          </View>
        ) : (
          <View style={[s.row, s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Creator account</Text>
              <Text style={s.note}>
                Public accounts can show on Razzin for people who don’t follow you yet. Creators show there first. Can’t be
                used with a private account. Brand accounts are set up and verified by Razzi.
              </Text>
            </View>
            <Switch
              value={profile?.account_type === 'creator'}
              onValueChange={(v) => save(v ? { account_type: 'creator', is_private: false } : { account_type: 'person' })}
              trackColor={{ true: colors.accent, false: colors.line }}
            />
          </View>
        )}
      </View>

      <SectionLabel>Account</SectionLabel>
      <View style={s.group}>
        <Pressable style={s.row} onPress={() => router.push('/edit-profile')}>
          <Text style={s.title}>Edit profile</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => void shareInvite(profile?.username)}>
          <Text style={s.title}>Invite friends</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/people?show=following')}>
          <Text style={s.title}>Following</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/people?show=followers')}>
          <Text style={s.title}>Followers</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/saved')}>
          <Text style={s.title}>Saved posts</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/removed')}>
          <Text style={s.title}>Removed posts</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/blocked')}>
          <Text style={s.title}>Blocked accounts</Text>
        </Pressable>
        <Pressable
          style={[s.row, s.divider]}
          onPress={() => {
            void queueTour(myId);
            router.navigate('/(tabs)');
          }}>
          <Text style={s.title}>Take the tour again</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => logOut()}>
          <Text style={[s.title, { color: colors.danger }]}>Sign out</Text>
        </Pressable>
      </View>

      <SectionLabel>About</SectionLabel>
      <View style={s.group}>
        <Pressable style={s.row} onPress={() => router.push('/legal/rules')}>
          <Text style={s.title}>Community Rules</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/legal/terms')}>
          <Text style={s.title}>Terms of Use</Text>
        </Pressable>
        <Pressable style={[s.row, s.divider]} onPress={() => router.push('/legal/privacy')}>
          <Text style={s.title}>Privacy Policy</Text>
        </Pressable>
      </View>

      <View style={[s.group, { marginTop: 24 }]}>
        <Pressable style={s.row} onPress={confirmDelete} disabled={deleting} accessibilityRole="button">
          <Text style={[s.title, { color: colors.danger, flex: 1 }]}>Delete account</Text>
          {deleting ? <ActivityIndicator color={colors.danger} /> : null}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  group: { backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 52 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  title: { color: colors.text, fontWeight: '700', fontSize: 15 },
  note: { color: colors.muted, fontSize: 13, marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.accent },
  radioOn: { backgroundColor: colors.accent },
});
