import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { addAnotherAccount, listAccounts, switchAccount, type SavedAccount } from '../lib/accounts';
import { haptics } from '../lib/haptics';
import { AVATAR_BUCKET, supabase } from '../lib/supabase';
import { Icon } from './Icon';
import { colors, ErrorText, fonts } from './ui';

/** Lists the accounts signed in on this phone. Tap one to switch, or add another. */
export function AccountSheet({ visible, currentId, onClose }: { visible: boolean; currentId: string; onClose: () => void }) {
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    listAccounts().then(async (list) => {
      setAccounts(list);
      const paths = list.map((a) => a.avatarPath).filter((p): p is string => !!p);
      if (!paths.length) return;
      const { data } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrls(paths, 3600);
      const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      setAvatars(Object.fromEntries(list.filter((a) => a.avatarPath && byPath.get(a.avatarPath)).map((a) => [a.userId, byPath.get(a.avatarPath!)!])));
    });
  }, [visible]);

  async function pick(a: SavedAccount) {
    if (a.userId === currentId) return onClose();
    haptics.select();
    setBusy(a.userId);
    try {
      await switchAccount(a.userId);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setAccounts(await listAccounts());
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={s.sheet}>
        <View style={s.grabber} />
        <Text style={s.title}>
          switch account<Text style={s.dot}>.</Text>
        </Text>
        <ErrorText error={error} />
        {accounts.map((a) => {
          const on = a.userId === currentId;
          return (
            <Pressable key={a.userId} onPress={() => pick(a)} disabled={!!busy} style={[s.row, on && s.rowOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <View style={s.avatar}>
                {avatars[a.userId] ? (
                  <Image source={{ uri: avatars[a.userId] }} style={StyleSheet.absoluteFill} transition={180} />
                ) : (
                  <Text style={s.initial}>{(a.displayName || a.username || '?').slice(0, 1)}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{a.displayName || a.username}</Text>
                <Text style={s.handle}>@{a.username}{busy === a.userId ? ' · switching…' : ''}</Text>
              </View>
              {on ? (
                <View style={s.check}>
                  <Icon name="checkmark" size={14} color="#fff" />
                </View>
              ) : null}
            </Pressable>
          );
        })}
        <Pressable
          style={s.row}
          accessibilityRole="button"
          onPress={async () => {
            onClose();
            await addAnotherAccount();
          }}>
          <View style={[s.avatar, s.add]}>
            <Icon name="add" size={22} color={colors.text} />
          </View>
          <Text style={s.name}>Add account</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,20,20,0.35)' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingTop: 12, paddingBottom: 40, gap: 6 },
  grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: '#D6D0C8', marginBottom: 8 },
  title: { fontFamily: fonts.serifItalic, fontSize: 32, color: colors.text, marginBottom: 6 },
  dot: { fontFamily: fonts.serif, color: '#A99BCB' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, minHeight: 60 },
  rowOn: { backgroundColor: colors.card },
  avatar: { width: 44, height: 44, borderRadius: 13, overflow: 'hidden', backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  add: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#D6D0C8', borderStyle: 'dashed' },
  initial: { fontFamily: fonts.serifItalic, fontSize: 22, color: '#fff' },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  handle: { color: colors.muted, fontSize: 13 },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
