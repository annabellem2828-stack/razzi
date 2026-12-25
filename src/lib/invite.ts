import { Share } from 'react-native';

/**
 * Where an invite sends people. Set this to the public TestFlight link (or the App Store link
 * once Razzi is live). While it's empty, the invite shares your username only.
 */
export const INVITE_URL = 'https://testflight.apple.com/join/hHRD8v92';

/** Opens the share sheet with an invite to add you on Razzi. */
export async function shareInvite(username: string | null | undefined) {
  const who = username ? ` I'm @${username}.` : '';
  const message = `Come snap me on Razzi.${who}${INVITE_URL ? `\n${INVITE_URL}` : ''}`;
  await Share.share(INVITE_URL ? { message, url: INVITE_URL } : { message });
}
