import '../global.css';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '../lib/auth';
import { useTokens } from '../lib/theme';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry dropped connections and server errors, not "no" answers like 401 or 404.
      retry: (count, error) => count < 2 && !(error?.status >= 400 && error.status < 500),
    },
  },
});

function Screens() {
  const { user, ready } = useAuth();
  const tokens = useTokens();
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold });
  const settled = ready && (fontsLoaded || Boolean(fontError));

  useEffect(() => { if (settled) SplashScreen.hideAsync(); }, [settled]);

  // Refresh stale data when the resident comes back to the app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => sub.remove();
  }, []);

  if (!settled) return null;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tokens.app } }}>
        <Stack.Protected guard={Boolean(user)}>
          <Stack.Screen name="(resident)" />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Screens />
      </AuthProvider>
    </QueryClientProvider>
  );
}
