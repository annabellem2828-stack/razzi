import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { backArrow } from '../components/BackArrow';
import { colors, Loading } from '../components/ui';
import { AuthProvider, useAuth } from '../lib/auth';

function RootStack() {
  const { loading, session, profile } = useAuth();
  if (loading) return <Loading />;

  const signedIn = !!session;
  const ready = signedIn && !!profile;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerLeft: backArrow,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
      <Stack.Protected guard={signedIn && !profile}>
        <Stack.Screen name="onboarding" options={{ title: 'Pick a username', headerBackVisible: false }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="review" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="send" options={{ title: 'Who’s in it?', presentation: 'modal' }} />
        <Stack.Screen name="recent" options={{ title: 'Last 5 minutes' }} />
        <Stack.Screen name="people" options={{ title: 'People' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings', headerLargeTitle: true, headerShadowVisible: false }} />
        <Stack.Screen name="comments/[photoId]" options={{ title: 'Comments', presentation: 'modal' }} />
        <Stack.Screen name="likes/[photoId]" options={{ title: 'Likes', presentation: 'modal' }} />
        <Stack.Screen name="user/[username]" options={{ title: '' }} />
        <Stack.Screen name="photo/[photoId]" options={{ title: '' }} />
        <Stack.Screen name="chat/[userId]" options={{ title: '' }} />
        <Stack.Screen name="search" options={{ title: 'Search' }} />
        <Stack.Screen name="blocked" options={{ title: 'Blocked accounts' }} />
        <Stack.Screen name="removed" options={{ title: 'Removed posts', headerLargeTitle: true, headerShadowVisible: false }} />
        <Stack.Screen name="saved" options={{ title: 'Saved posts', headerLargeTitle: true, headerShadowVisible: false }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Edit profile', presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootStack />
    </AuthProvider>
  );
}
