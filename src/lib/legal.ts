// Razzi's privacy policy, terms of use and community rules, shown in the app.
// DRAFT: have a lawyer review before the App Store launch. Fill in the
// [bracketed] parts first.

export type LegalDoc = { title: string; updated: string; intro: string; sections: { heading: string; body: string[] }[] };

const CONTACT = '[your contact email]';
const UPDATED = '[date]';

export const PRIVACY: LegalDoc = {
  title: 'Privacy Policy',
  updated: UPDATED,
  intro:
    'Razzi is a place where your profile is made of photos and videos your friends take of you. This policy explains what we collect, why, who can see it and the choices you have.',
  sections: [
    {
      heading: 'Who we are',
      body: [`Razzi is run by [your name or company]. Questions about privacy: ${CONTACT}.`],
    },
    {
      heading: 'What we collect',
      body: [
        'Account details: your first name, username, email address and password. Passwords are stored by our sign-in provider in a form we can’t read.',
        'Your profile: bio, profile picture, layout and whether your account is private.',
        'What you post and do: photos and videos you take, captions, who you tag, which razzis you add to your profile or decline, likes, comments and saved posts.',
        'Messages you send in chats.',
        'Who you follow, who follows you and who you block.',
        'Reports you make about posts or people.',
        'When a photo or video was taken. We use this to check it is sent within 5 minutes. If you pick one from your camera roll, we read only that item’s capture time.',
        'Basic technical information our hosting providers keep in their logs, such as your device type, app version and IP address.',
      ],
    },
    {
      heading: 'What we don’t collect',
      body: [
        'We don’t track your location. We remove location data from photos before they are uploaded.',
        'We don’t sell your personal information and we don’t show ads.',
      ],
    },
    {
      heading: 'Camera, microphone and photos',
      body: [
        'Razzi uses your camera and microphone only while you are taking a photo or recording a video. It looks at your photo library only when you open “Last 5 min”, and only at photos taken in the last 5 minutes.',
      ],
    },
    {
      heading: 'How we use it',
      body: [
        'To run Razzi: create your account, deliver razzis to the people in them, show posts to the right people and keep chats working.',
        'To keep Razzi safe: review reports, remove content that breaks our rules, stop spam and abuse, and enforce blocks.',
        'To contact you about your account, such as sign-in codes and important changes.',
      ],
    },
    {
      heading: 'Who can see what',
      body: [
        'Your name, username, profile picture and bio can be seen by other Razzi users.',
        'A razzi of you is seen only by you and the person who took it until you add it to your profile. Once added, people who can see your profile can see it. If your account is private, that means only followers you approved.',
        'Posts by creator and brand accounts can appear on Razzin for everyone.',
        'Chats are seen only by the two people in them.',
      ],
    },
    {
      heading: 'Services we use',
      body: [
        'Supabase stores our database and files and handles sign-in. Expo helps us build and update the app. Apple distributes it. They process data for us under their own security and privacy commitments, and your data may be stored in countries other than yours.',
      ],
    },
    {
      heading: 'How long we keep it',
      body: [
        'We keep your information while your account exists.',
        'Razzis you decline are deleted.',
        'When you delete your account (Settings > Delete account), we delete your profile, the photos and videos you took, photos of you that nobody else is in, your messages, likes, comments, follows and saves. Copies in backups are removed within [30] days.',
      ],
    },
    {
      heading: 'Your rights',
      body: [
        `You can see and change most of your information in the app, and delete your account at any time. You can also ask us for a copy of your data, or to correct or delete it, by emailing ${CONTACT}. Depending on where you live, laws such as Hong Kong’s Personal Data (Privacy) Ordinance, the EU and UK GDPR or California privacy law may give you further rights, and we will honour them.`,
      ],
    },
    {
      heading: 'Children',
      body: [
        `Razzi is not for children under 13. If you live somewhere that sets a higher age to use apps like this without a parent’s consent, you must be that age. If we learn that a child under 13 has an account, we will delete it. If you think that has happened, tell us at ${CONTACT}.`,
      ],
    },
    {
      heading: 'Security',
      body: [
        'Data is encrypted in transit, files are private by default and shared only through short-lived links, and database rules limit each person to what they are allowed to see. No system is perfect, so please use a strong password.',
      ],
    },
    {
      heading: 'Changes',
      body: ['If we change this policy in a meaningful way, we will tell you in the app before it takes effect.'],
    },
  ],
};

export const RULES: LegalDoc = {
  title: 'Community Rules',
  updated: UPDATED,
  intro: 'Razzi only works if people feel good about being snapped. Everyone agrees to these rules.',
  sections: [
    {
      heading: 'Snap people who are okay with it',
      body: [
        'Only snap people who are happy to be photographed. If someone asks you to stop, stop.',
        'Never photograph or film people in private places such as bathrooms, changing rooms or bedrooms without their clear consent, and never secretly.',
      ],
    },
    {
      heading: 'Not allowed on Razzi',
      body: [
        'Nudity or sexual content, and anything sexual involving someone under 18. We report child sexual abuse material to the authorities.',
        'Bullying, harassment, humiliation or threats, including photos meant to embarrass someone.',
        'Hate based on race, ethnicity, religion, disability, gender, sexual orientation or similar.',
        'Violence, self-harm encouragement, or illegal activity such as selling drugs or weapons.',
        'Spam, scams, or pretending to be someone else.',
        'Content you didn’t take yourself, or that breaks someone’s copyright.',
      ],
    },
    {
      heading: 'If something’s wrong',
      body: [
        'Decline any razzi you don’t want. Use ⋯ > Report on a post or profile, and Block anyone you don’t want to hear from. We aim to review reports within 24 hours.',
        'We may remove content and suspend or ban accounts that break these rules.',
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: 'Terms of Use',
  updated: UPDATED,
  intro:
    'These terms are an agreement between you and Razzi. By creating an account you agree to them, to our Community Rules and to our Privacy Policy.',
  sections: [
    {
      heading: 'Who can use Razzi',
      body: [
        'You must be at least 13, and old enough where you live to agree to these terms. You are responsible for your account and for keeping your password safe. Give us accurate information and don’t share your account.',
      ],
    },
    {
      heading: 'How Razzi works',
      body: [
        'You take photos and short videos of people you follow and send them to those people. Nothing appears on someone’s profile until they approve it, and they can remove it at any time. Photos must be sent within 5 minutes of being taken.',
      ],
    },
    {
      heading: 'Your content',
      body: [
        'You keep ownership of the photos, videos, captions, comments and messages you post.',
        'You give Razzi a worldwide, non-exclusive, royalty-free licence to store, display and share your content inside Razzi, only as needed to run the app. That includes letting the people in a razzi show it on their profile. The licence ends when the content is deleted, except for copies others have already saved inside Razzi or that we must keep by law.',
        'You confirm you took the content yourself, have the right to post it, and that the people in it are okay with being photographed.',
      ],
    },
    {
      heading: 'Community Rules',
      body: ['You agree to follow the Community Rules. We may remove content or suspend or close accounts that break them, or that put people or Razzi at risk.'],
    },
    {
      heading: 'Creators and brands',
      body: [
        'Creator accounts appear on Razzin. Brand accounts are verified by Razzi, and anyone can tag them. Don’t pretend to be a brand or use someone’s trademarks in a misleading way.',
      ],
    },
    {
      heading: 'Ending your account',
      body: ['You can delete your account at any time in Settings. We may suspend or close accounts that break these terms.'],
    },
    {
      heading: 'No guarantees',
      body: [
        'Razzi is provided “as is”. We work hard to keep it running and safe, but we can’t promise it will always be available or error-free. To the extent the law allows, Razzi is not liable for indirect or consequential losses, and our total liability is limited to HK$[amount]. Nothing in these terms limits rights you have by law that can’t be limited.',
      ],
    },
    {
      heading: 'Apple',
      body: [
        'If you got Razzi from the App Store, these terms are between you and Razzi, not Apple. Apple has no obligation to support the app, and Apple’s standard licensed application end user licence agreement also applies.',
      ],
    },
    {
      heading: 'Law and changes',
      body: [
        'These terms are governed by the laws of [Hong Kong]. If we change them in a meaningful way, we will tell you in the app first. If you keep using Razzi after that, the new terms apply.',
        `Questions: ${CONTACT}.`,
      ],
    },
  ],
};

export const LEGAL_DOCS = { privacy: PRIVACY, terms: TERMS, rules: RULES } as const;
export type LegalKey = keyof typeof LEGAL_DOCS;
