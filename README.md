# Razzi

A social app, white with very light purple accents, where you never post to your own profile. Your profile is made only of photos your friends take of you, and nothing appears until you approve it.

Every photo must be real and recent: taken in the Razzi camera, or taken with the phone camera no more than 5 minutes before it is sent.

iPhone first; the same code runs on Android.

## What's in the prototype

| Screen | What it does |
| --- | --- |
| Sign in | Welcome + 3 onboarding screens, then sign up with first name, username, email and password. Forgotten password: email code |
| Pick a username | No profile photo to choose: other people take those |
| Snap (home) | The Razzi camera. The Approve tab icon shows how many follow requests and photos are waiting, inside the circle. Take a photo, then tag who's in it |
| Last 5 min | Camera-roll photos from the last 5 minutes only, each with a countdown |
| Send | Tag people you follow and add a caption, which starts with their names ("Maya caught mid-laugh…"); a timer shows how long you have left |
| Approve | Follow requests and new followers: the newest of each, with Show more for the rest. Then photos of you waiting for approval, with the photographer's caption; ▾ next to Add to profile has "Add without caption". Then Updates: razzis you declined and yours that someone declined |
| Feed | Starts on **Friends**. Profiles you open from the feed stay in the Feed tab, so switching tabs and coming back puts you where you were; tap Feed again to go back to your page, and once more for Friends. Three pages you swipe between in a circle (or tap at the top, where the one you're on is always in the middle and bold): **Following**, **Friends** (people who follow you back) and **Razzin** (explore: razzis on creators' and brands' profiles you don't follow yet, two across, most liked this week first). Captions and tappable names on every post. Tap either name to open that profile. Counts are hidden: tap the heart to like, hold it to see who liked; tap the speech bubble for comments |
| Me | Your picture, name, followers and following on one line (tap them to see the lists), bio, then two sections: Photos of me and Taken by me |
| Settings | Profile layout (Grid 3 across, Big 2 across, Stack 1 across), Private account, Creator account, edit profile, followers and following, saved posts, blocked accounts, sign out |
| Saved posts, Removed posts (photos you took off your profile; tap to put back) | Posts you saved with the bookmark in the Feed. Only you can see them; long-press to remove |
| Edit profile | Name, bio, and a profile picture you choose from your photos |
| People | Follow by username; see who you follow, who follows you, and pending requests |
| Someone's profile | Follow (Following ▾ opens Unfollow and Block; ⋯ has Block if you don't follow them), Message, both photo sections; long-press to report |
| Search | The magnifying glass on the Feed. Find people by name or @username; with nothing typed, suggests people the people you follow follow |
| Chats | Your conversations, newest first, with an All / Unread switch; unread chats are bold with a dot. Every friend (you follow each other) gets a chat automatically; a new friend chat doesn't count as unread. A razzi someone took of you also shows up in your chat with them, with Decline and Add to profile, so you can approve it there or in Approve. In a chat, the i button shows how many times each of you razzied the other. Long-press your own message to unsend it |

## How the rules are enforced

The rules live in the database (`supabase/migrations`), so a modified app can't skip them:

- **5-minute rule.** `submit_photo()` refuses a photo whose time is more than 5 minutes before the server's clock, or more than 60 seconds in the future.
- **Camera-roll checks (in the app).** Only photos from the last 5 minutes are listed, using the Photos library's creation time. Screenshots, screen recordings and animations are left out, photos without camera EXIF are rejected, and the unedited original is always sent.
- **No reposts.** Each photo's SHA-256 fingerprint can be used only once.
- **Followers.** Following a public account is instant; a private account gets a follow request. You can tag only people you follow (accepted), who haven't blocked you, and never yourself.
- **Approval first.** A photo is visible only to the photographer and the people tagged until someone approves it. Then the followers of whoever approved it, and the photographer's followers ("Taken by me"), can see it.
- **Decline or remove.** When nobody tagged wants a photo, it is marked deleted and the app deletes the image file.
- **Likes and comments.** Only on photos someone approved, and only by people who can see them. You can delete your own comments, and the people in a photo (and its photographer) can delete any comment on it.
- **Chat.** Only the two people in a chat can read it. You can message someone when either of you follows the other and neither has blocked the other; you can unsend your own messages. Blocking hides the chat and the razzi counts.
- **Saves and declines.** Saved posts are private to you. When a razzi is declined, only the photographer and the person who declined it are told, in Approve and in their chat.
- **Creators and brands.** A creator account is public and shows on Razzin to people who don't follow it; it can't be private. A brand account can only be set by Razzi (in the database, after checking it's really that brand). Anyone can tag a brand in a razzi, and the brand approves it like anyone else. Razzis approved onto a creator's or brand's profile can be seen by anyone signed in.
  To make an account a brand, run in the Supabase SQL editor: `update profiles set account_type = 'brand' where username = 'theirname';`
- **Profile picture.** Your own choice, stored in a separate `avatars` bucket in your own folder; only signed-in users can see it.
- **Privacy.** Images are re-encoded before upload, which drops GPS and other metadata. The storage bucket is private and images are shown through short-lived signed links.

Known limit: someone who changes their phone's clock or uses a modified phone could get around the camera-roll time check. A later step is Apple App Attest so only the real app can upload.

## Run it on your iPhone

You need a computer with [Node.js](https://nodejs.org) 20 or newer.

1. **Create a Supabase project** (free) at [supabase.com](https://supabase.com).
2. **Set up the database.** In Supabase, open SQL Editor and run each file in `supabase/migrations/` in name order: paste the whole file, click Run, then the next.
3. **Turn on email codes.** In Authentication > Email Templates, make sure both **Confirm signup** and **Magic Link** include `{{ .Token }}` so they contain the 6-digit code the app asks for. (For quick testing you can instead turn off Authentication > Sign In / Providers > Email > Confirm email, and new accounts go straight in.)
4. **Add the Delete account function.** In Edge Functions, choose Deploy a new function > Via Editor, name it `delete-account`, paste `supabase/functions/delete-account/index.ts` and deploy. Apple requires that people can delete their account in the app.
5. **Add your keys.** Copy `.env.example` to `.env` and fill in the Project URL and anon key from Project Settings > API.
6. **Install and start:**

   ```sh
   npm install
   npx expo start
   ```

7. **Open it on your iPhone.** The camera and photo library need a development build, which you can make in the cloud with an Expo account and an Apple Developer account:

   ```sh
   npx eas-cli@latest build --profile development --platform ios
   ```

## Legal

The Privacy Policy, Terms of Use and Community Rules shown in the app are in `src/lib/legal.ts`. They are drafts: fill in the [bracketed] parts and have a lawyer review them before the App Store launch. The App Store also needs the privacy policy at a public web address.

## Checks

```sh
npm run typecheck   # TypeScript
npm run test:db     # 50+ checks of the database rules, against an in-memory Postgres
```

## Project layout

- `src/app/` – screens (Expo Router; every file is a route)
- `src/lib/` – Supabase client, sign-in state, freshness checks, upload, data access
- `src/components/` – shared UI
- `supabase/migrations/` – tables, security rules and the `submit_photo` / `decide_photo` functions
- `supabase/tests/` – tests for those rules
