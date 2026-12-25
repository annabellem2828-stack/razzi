import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import '../lib/crashGuard';
import { backArrow } from '../components/BackArrow';
import { CrashScreen } from '../components/CrashScreen';
import { describe, useCaughtError } from '../lib/crashGuard';
import { colors, headerTitleStyle } from '../components/ui';

void SplashScreen.preventAutoHideAsync().catch(() => {});
import { AuthProvider, useAuth } from '../lib/auth';
import { usePush } from '../lib/push';

function RootStack() {
  const { loading, session, profile } = useAuth();
  // The splash screen (the Razzi logo) stays up until we know who's signed in, so there's no extra loader.
  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync().catch(() => {});
  }, [loading]);
  const signedIn = !!session;
  const ready = signedIn && !!profile;
  usePush(ready ? session!.user.id : null);
  // Opening the app, signing in or finishing sign-up lands on the feed, not the camera.
  // (A link from a notification goes to its own screen, so only the bare start screen is redirected.)
  const pathname = usePathname();
  const wasReady = useRef(false);
  useEffect(() => {
    if (ready && !wasReady.current && (pathname === '/' || pathname === '/sign-in' || pathname === '/onboarding')) {
      router.replace('/feed');
    }
    wasReady.current = ready;
  }, [ready, pathname]);
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle,
        headerShadowVisible: false,
        headerLeft: backArrow,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
      <Stack.Protected guard={signedIn && !profile}>
        <Stack.Screen name="onboarding" options={{ title: 'Set up your profile', headerBackVisible: false }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="review" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="send" options={{ title: 'Who’s in it?', presentation: 'modal' }} />
        <Stack.Screen name="recent" options={{ title: 'Last 5 minutes' }} />
        <Stack.Screen name="people" options={{ title: 'People' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings', headerShadowVisible: false }} />
        <Stack.Screen name="comments/[photoId]" options={{ title: 'Comments' }} />
        <Stack.Screen name="likes/[photoId]" options={{ title: 'Likes' }} />
        <Stack.Screen name="user/[username]" options={{ title: '' }} />
        <Stack.Screen name="photo/[photoId]" options={{ title: '' }} />
        <Stack.Screen name="chat/[userId]" options={{ title: '' }} />
        <Stack.Screen name="search" options={{ title: 'Search' }} />
        <Stack.Screen name="contacts" options={{ title: '' }} />
        <Stack.Screen name="blocked" options={{ title: 'Blocked accounts' }} />
        <Stack.Screen name="removed" options={{ title: 'Removed posts', headerShadowVisible: false }} />
        <Stack.Screen name="saved" options={{ title: 'Saved posts', headerShadowVisible: false }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Edit profile', presentation: 'modal' }} />
        <Stack.Screen name="roll/[rollId]" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="new-roll" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      </Stack.Protected>
    </Stack>
  );
}

/** A screen that throws while drawing shows its error instead of closing the app. */
export function ErrorBoundary({ error, retry }: { error: unknown; retry: () => Promise<void> }) {
  const d = describe(error);
  return <CrashScreen message={d.message} stack={d.stack} onRetry={() => void retry()} />;
}

export default function RootLayout() {
  const caught = useCaughtError();
  const [fontsLoaded, fontError] = useFonts({ SpaceGrotesk_600SemiBold });
  const fontsReady = fontsLoaded || !!fontError;
  if (caught) {
    void SplashScreen.hideAsync().catch(() => {});
    return <CrashScreen message={caught.message} stack={caught.stack} />;
  }
  if (!fontsReady) return null;
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootStack />
    </AuthProvider>
  );
}
