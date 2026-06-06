import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

export function AuthCallbackScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Confirming your email...');

  useEffect(() => {
    let mounted = true;

    const finishVerification = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (!data.session) {
          const { data: userData, error: userError } = await supabase.auth.getUser();
          if (userError) throw userError;
          if (!userData.user) {
            throw new Error('Your email may be verified, but no active session was created. Please sign in.');
          }
        }

        if (!mounted) return;
        setStatus('success');
        setMessage('Email verified successfully. Taking you to your dashboard...');
        setTimeout(() => router.replace('/(tabs)/dashboard'), 1200);
      } catch (err) {
        if (!mounted) return;
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Could not verify your email. Please try signing in again.');
      }
    };

    finishVerification();
    return () => {
      mounted = false;
    };
  }, [router]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <LinearGradient colors={['#eef2ff', '#fff', '#faf5ff']} style={StyleSheet.absoluteFill} />
      <View style={styles.card}>
        {status === 'loading' ? (
          <ActivityIndicator size="large" color={Brand.indigo600} />
        ) : status === 'success' ? (
          <Ionicons name="checkmark-circle" size={48} color={Brand.emerald500} />
        ) : (
          <Ionicons name="close-circle" size={48} color={Brand.rose600} />
        )}
        <Text style={styles.brand}>SkillSwap</Text>
        <Text style={styles.title}>
          {status === 'loading' ? 'Verifying Email' : status === 'success' ? 'Email Verified' : 'Verification Issue'}
        </Text>
        <Text style={styles.message}>{message}</Text>
        {status === 'error' && (
          <View style={styles.actions}>
            <Button title="Go to sign in" onPress={() => router.replace('/(auth)/login')} />
            <Link href="/(auth)/register" asChild>
              <Text style={styles.link}>Create a new account</Text>
            </Link>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 28, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)' },
  brand: { marginTop: 16, fontWeight: '900', color: Brand.slate900, fontSize: 16 },
  title: { marginTop: 12, fontSize: 24, fontWeight: '900', color: Brand.slate900, textAlign: 'center' },
  message: { marginTop: 10, textAlign: 'center', color: Brand.slate600, lineHeight: 22 },
  actions: { marginTop: 20, width: '100%', gap: 12, alignItems: 'center' },
  link: { color: Brand.indigo600, fontWeight: '800', marginTop: 8 },
});
