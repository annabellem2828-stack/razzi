import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { supabase } from './supabase';

/** Razzi's iOS OAuth client in Google Cloud (not a secret). */
export const GOOGLE_IOS_CLIENT_ID = '263487552501-he5bff3das6hr2k8aluckdnu6p3r0gl2.apps.googleusercontent.com';
/** Razzi's web OAuth client, the one Supabase checks sign-in tokens against (not a secret). */
export const GOOGLE_WEB_CLIENT_ID = '263487552501-efkvi6mscti7gm11jfsm0t6iso66r37l.apps.googleusercontent.com';

let configured = false;

/** Signs in (or up) with Google. Returns false if the person closed the Google sheet. */
export async function signInWithGoogle(): Promise<boolean> {
  if (!configured) {
    GoogleSignin.configure({ iosClientId: GOOGLE_IOS_CLIENT_ID, webClientId: GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }
  let idToken: string | null;
  let given: string | null = null;
  let family: string | null = null;
  try {
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return false;
    idToken = res.data.idToken;
    given = res.data.user.givenName;
    family = res.data.user.familyName;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return false;
    throw e;
  }
  if (!idToken) throw new Error('Google did not send a sign-in token. Try again.');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
  if (error) throw error;
  const meta = (await supabase.auth.getUser()).data.user?.user_metadata ?? {};
  await supabase.auth.updateUser({
    data: {
      ...(!meta.first_name && given ? { first_name: given.trim() } : {}),
      ...(!meta.last_name && family ? { last_name: family.trim() } : {}),
      agreed_to_terms_at: new Date().toISOString(),
    },
  });
  return true;
}
