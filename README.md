# Razzi

A social app, white with very light purple accents, where you never post to your own profile. Your profile is made only of photos your friends take of you, and nothing appears until you approve it.

Every photo must be real and recent: taken in the Razzi camera, or taken with the phone camera no more than 5 minutes before it is sent.

iPhone first; the same code runs on Android.

## What's in the prototype

| Screen | What it does |
| --- | --- |
| Sign in | Email one-time code (no passwords) |
| Pick a username | No profile photo to choose: friends take those |
| Snap (home) | The Razzi camera. Take a photo, then pick which friends are in it |
| Last 5 min | Camera-roll photos from the last 5 minutes only, each with a countdown |
| Send | Tag friends; a timer shows how long you have left |
| Approve | Photos friends took of you. Approve to add to your profile, or decline |
| Feed | New photos added to your friends' profiles |
| Me | Your profile: a picture chosen from photos friends took of you, a bio, counts, and your photos in the layout you pick (Grid 3 across, Big 2 across, Stack 1 across). Long-press one to remove it |
| Edit profile | Name, bio and profile picture |
| Friends | Add by username, accept requests, remove friends |
| Friend profile | Their photos; long-press to report, or block them |

## How the rules are enforced

The rules live in the database (`supabase/migrations`), so a modified app can't skip them:

- **5-minute rule.** `submit_photo()` refuses a photo whose time is more than 5 minutes before the server's clock, or more than 60 seconds in the future.
- **Camera-roll checks (in the app).** Only photos from the last 5 minutes are listed, using the Photos library's creation time. Screenshots, screen recordings and animations are left out, photos without camera EXIF are rejected, and the unedited original is always sent.
- **No reposts.** Each photo's SHA-256 fingerprint can be used only once.
- **Friends only.** You can tag only mutual friends who haven't blocked you, and never yourself.
- **Approval first.** A photo is visible only to the photographer and the people tagged until someone approves it. Then the friends of whoever approved it can see it.
- **Decline or remove.** When nobody tagged wants a photo, it is marked deleted and the app deletes the image file.
- **Privacy.** Images are re-encoded before upload, which drops GPS and other metadata. The storage bucket is private and images are shown through short-lived signed links.

Known limit: someone who changes their phone's clock or uses a modified phone could get around the camera-roll time check. A later step is Apple App Attest so only the real app can upload.

## Run it on your iPhone

You need a computer with [Node.js](https://nodejs.org) 20 or newer.

1. **Create a Supabase project** (free) at [supabase.com](https://supabase.com).
2. **Set up the database.** In Supabase, open SQL Editor and run each file in `supabase/migrations/` in name order: paste the whole file, click Run, then the next.
3. **Turn on email codes.** In Authentication > Email Templates > Magic Link, make sure the email includes `{{ .Token }}` so it contains the 6-digit code.
4. **Add your keys.** Copy `.env.example` to `.env` and fill in the Project URL and anon key from Project Settings > API.
5. **Install and start:**

   ```sh
   npm install
   npx expo start
   ```

6. **Open it on your iPhone.** The camera and photo library need a development build, which you can make in the cloud with an Expo account and an Apple Developer account:

   ```sh
   npx eas-cli@latest build --profile development --platform ios
   ```

## Checks

```sh
npm run typecheck   # TypeScript
npm run test:db     # database rules, run against an in-memory Postgres
```

## Project layout

- `src/app/` – screens (Expo Router; every file is a route)
- `src/lib/` – Supabase client, sign-in state, freshness checks, upload, data access
- `src/components/` – shared UI
- `supabase/migrations/` – tables, security rules and the `submit_photo` / `decide_photo` functions
- `supabase/tests/` – tests for those rules
