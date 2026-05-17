import Constants from 'expo-constants';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/brand';
import { isSupabaseConfigured } from '@/services/supabase/client';

type Props = {
  children: React.ReactNode;
};

export function SupabaseConfigGate({ children }: Props) {
  if (isSupabaseConfigured()) {
    return <>{children}</>;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Supabase not configured</Text>
      <Text style={styles.body}>
        Create a `.env` file in the project root with your Supabase keys (same as the web app):
      </Text>
      <View style={styles.code}>
        <Text style={styles.codeText}>EXPO_PUBLIC_SUPABASE_URL=your_url</Text>
        <Text style={styles.codeText}>EXPO_PUBLIC_SUPABASE_ANON_KEY=your_key</Text>
      </View>
      <Text style={styles.body}>
        Then restart Expo with a clean cache:{'\n'}
        <Text style={styles.mono}>npx expo start -c</Text>
      </Text>
      {__DEV__ && Constants.expoConfig?.extra ? (
        <Text style={styles.hint}>extra.supabaseUrl: {String(Constants.expoConfig.extra.supabaseUrl || '(empty)')}</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: Brand.pageBg,
  },
  title: { fontSize: 22, fontWeight: '900', color: Brand.slate900, marginBottom: 12 },
  body: { fontSize: 15, lineHeight: 22, color: Brand.slate600, marginBottom: 12 },
  code: {
    backgroundColor: Brand.slate900,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  codeText: { color: '#e2e8f0', fontFamily: 'monospace', fontSize: 13, marginBottom: 6 },
  mono: { fontWeight: '800', color: Brand.indigo600 },
  hint: { fontSize: 12, color: Brand.slate400, marginTop: 16 },
});
