import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';

/** Signs in (or up) with Apple. Returns false if the person closed the Apple sheet. */
export async function signInWithApple(): Promise<boolean> {
  // Apple signs a hash of this one-time value; Supabase checks it against the raw value.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let cred: AppleAuthentication.AppleAuthenticationCredential;
  try {
    cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
  if (!cred.identityToken) throw new Error('Apple did not send a sign-in token. Try again.');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
  if (error) throw error;
  // Apple only shares the name the first time, so keep it for setting up the profile.
  const first = cred.fullName?.givenName?.trim();
  const last = cred.fullName?.familyName?.trim();
  await supabase.auth.updateUser({
    data: { ...(first ? { first_name: first } : {}), ...(last ? { last_name: last } : {}), agreed_to_terms_at: new Date().toISOString() },
  });
  return true;
}

export const appleSignInAvailable = () => AppleAuthentication.isAvailableAsync();
