import { unregisterPush } from './push';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';

import { supabase } from './supabase';
import type { Profile } from './types';

/**
 * Accounts signed in on this phone, so you can switch between them without
 * logging in again. Each keeps its own session tokens, stored on the device
 * only, next to the session Supabase already stores.
 */
export type SavedAccount = {
  userId: string;
  username: string;
  displayName: string | null;
  avatarPath: string | null;
  accessToken: string;
  refreshToken: string;
};

const KEY = 'razzi.accounts.v1';

export async function listAccounts(): Promise<SavedAccount[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedAccount[]) : [];
  } catch {
    return [];
  }
}

async function write(list: SavedAccount[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

/** Keeps the saved copy of the signed-in account up to date (new tokens, new name). */
export async function rememberAccount(session: Session, profile: Profile | null) {
  const list = await listAccounts();
  const old = list.find((a) => a.userId === session.user.id);
  const entry: SavedAccount = {
    userId: session.user.id,
    username: profile?.username ?? old?.username ?? '',
    displayName: profile?.display_name ?? old?.displayName ?? null,
    avatarPath: profile?.avatar_path ?? old?.avatarPath ?? null,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  };
  await write([entry, ...list.filter((a) => a.userId !== session.user.id)].slice(0, 5));
}

export async function forgetAccount(userId: string) {
  await write((await listAccounts()).filter((a) => a.userId !== userId));
}

/** Switches to another saved account. If its session has expired, it's removed and you log in again. */
export async function switchAccount(userId: string) {
  const target = (await listAccounts()).find((a) => a.userId === userId);
  if (!target) throw new Error('That account isn’t signed in on this phone any more.');
  const { error } = await supabase.auth.setSession({ access_token: target.accessToken, refresh_token: target.refreshToken });
  if (error) {
    await forgetAccount(userId);
    throw new Error(`@${target.username} was signed out. Log in to it again with Add account.`);
  }
}

/** Steps out of this account without ending its session, so you can sign in to another one. */
export async function addAnotherAccount() {
  await supabase.auth.signOut({ scope: 'local' });
}

/** Logs out of this account for good, then goes to another saved account if there is one. */
export async function logOut() {
  const { data } = await supabase.auth.getSession();
  const me = data.session?.user.id;
  if (me) await forgetAccount(me);
  await unregisterPush().catch(() => {});
  await supabase.auth.signOut();
  const next = (await listAccounts())[0];
  if (next) {
    try {
      await switchAccount(next.userId);
    } catch {
      // that one expired too; the sign-in screen shows
    }
  }
}
