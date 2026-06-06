import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

export function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async () => {
    setError('');
    setSuccess('');
    if (!email.trim()) {
      setError('Email is required.');
      return;
    }
    try {
      setLoading(true);
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: 'skillswap://auth/callback',
      });
      if (resetError) throw resetError;
      setSuccess('Password reset link sent. Check your email inbox.');
    } catch (err: any) {
      setError(err.message || 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#eef2ff', '#fff', '#faf5ff']} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>← Back to sign in</Text>
        </Pressable>
        <Text style={styles.title}>Forgot password?</Text>
        <Text style={styles.sub}>Enter your email and we will send you a reset link.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {success ? <Text style={styles.success}>{success}</Text> : null}
        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
          style={styles.input}
        />
        <Button title="Send reset link" loading={loading} onPress={handleSubmit} style={{ marginTop: 20 }} />
        <View style={styles.footer}>
          <Text style={styles.footerText}>Remember your password? </Text>
          <Link href="/(auth)/login" asChild>
            <Pressable>
              <Text style={styles.link}>Sign in</Text>
            </Pressable>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 24 },
  back: { color: Brand.indigo600, fontWeight: '800', marginBottom: 24 },
  title: { fontSize: 32, fontWeight: '900', color: Brand.slate900 },
  sub: { color: Brand.slate600, marginTop: 8, marginBottom: 24, fontSize: 16 },
  error: { color: Brand.rose600, marginBottom: 12, fontWeight: '600' },
  success: { color: Brand.emerald600, marginBottom: 12, fontWeight: '700' },
  label: { fontWeight: '800', color: Brand.slate700, marginBottom: 6, marginTop: 8 },
  input: { borderWidth: 2, borderColor: Brand.slate200, borderRadius: 14, padding: 14, backgroundColor: '#fff', fontSize: 16 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: Brand.slate600 },
  link: { color: Brand.indigo600, fontWeight: '900' },
});
