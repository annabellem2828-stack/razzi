import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { rememberAccount } from './accounts';
import { supabase } from './supabase';
import type { Profile } from './types';

type AuthState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  // Whose profile `profile` is. Until it matches the session, we're still loading (so a returning
  // user never sees the set-up-your-profile screen while their profile is on its way).
  const [profileFor, setProfileFor] = useState<string | null>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      setProfileFor(null);
      return;
    }
    const { data } = await supabase
      .from('profiles')
      .select('id, username, display_name, bio, avatar_path, profile_layout, is_private')
      .eq('id', s.user.id)
      .maybeSingle();
    setProfile(data ?? null);
    setProfileFor(s.user.id);
    // Saved so you can switch back to this account later without logging in.
    rememberAccount(s, data ?? null).catch(() => {});
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (s && event === 'TOKEN_REFRESHED') rememberAccount(s, null).catch(() => {});
      // Don't await Supabase calls inside this callback (it can deadlock).
      setTimeout(() => loadProfile(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session), [loadProfile, session]);

  return (
    <AuthContext.Provider value={{ loading: loading || (!!session && profileFor !== session.user.id), session, profile, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** The signed-in user's id. Only call this from screens behind the sign-in gate. */
export function useMyId(): string {
  const { session } = useAuth();
  if (!session) throw new Error('Not signed in');
  return session.user.id;
}
