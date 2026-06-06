import { DarkTheme, DefaultTheme, ThemeProvider, type Theme } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import 'react-native-reanimated';

import { SupabaseConfigGate } from '@/components/SupabaseConfigGate';
import { SuspensionModal } from '@/components/SuspensionModal';
import { Brand } from '@/constants/brand';
import { AuthProvider } from '@/contexts/AuthContext';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const navigationTheme = useMemo<Theme>(() => {
    const baseTheme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;

    return {
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: Brand.indigo600,
        background: Brand.pageBg,
        card: Brand.white,
        text: colorScheme === 'dark' ? Brand.slate100 : Brand.slate900,
        border: Brand.slate200,
        notification: Brand.rose600,
      },
    };
  }, [colorScheme]);

  return (
    <SupabaseConfigGate>
    <AuthProvider>
    <ThemeProvider value={navigationTheme}>
      <Stack screenOptions={{ contentStyle: { backgroundColor: Brand.pageBg } }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="help" options={{ title: 'Help & Support', headerShown: true }} />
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
      <SuspensionModal />
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
    </AuthProvider>
    </SupabaseConfigGate>
  );
}
