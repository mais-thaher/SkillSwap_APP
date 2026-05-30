import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { AuthProvider } from '@/contexts/AuthContext';
import { SupabaseConfigGate } from '@/components/SupabaseConfigGate';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <SupabaseConfigGate>
    <AuthProvider>
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sessions" options={{ title: 'My Sessions', headerShown: true }} />
        <Stack.Screen name="settings" options={{ title: 'Settings', headerShown: true }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications', headerShown: true }} />
        <Stack.Screen name="premium" options={{ title: 'Premium Upgrade', headerShown: true }} />
        <Stack.Screen name="admin" options={{ title: 'Admin', headerShown: false }} />
        <Stack.Screen name="community/create" options={{ title: 'My Posts', headerShown: true }} />
        <Stack.Screen name="community/liked" options={{ title: 'Liked Posts', headerShown: true }} />
        <Stack.Screen name="community/saved" options={{ title: 'Saved Posts', headerShown: true }} />
        <Stack.Screen name="profile/[id]" options={{ title: 'Profile', headerShown: true }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
    </AuthProvider>
    </SupabaseConfigGate>
  );
}
