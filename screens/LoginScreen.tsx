import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { useAuth } from '@/contexts/AuthContext';

export function LoginScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    setLoading(true);
    const result = await signIn(email.trim(), password);
    setLoading(false);
    if (!result.success) {
      setError(result.error || 'Login failed.');
      return;
    }
    router.replace('/(tabs)/dashboard');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#eef2ff', '#fff', '#faf5ff']} style={StyleSheet.absoluteFill} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
        <BrandLogo size={52} style={styles.brandLogo} />
        <Pressable onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>← Back to Home</Text>
        </Pressable>

        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.sub}>Sign in to continue exchanging skills</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
          style={styles.input}
        />

        <View style={styles.passwordLabelRow}>
          <Text style={styles.label}>Password</Text>
          <Link href="/(auth)/forgot-password" asChild>
            <Pressable>
              <Text style={styles.forgotLink}>Forgot password?</Text>
            </Pressable>
          </Link>
        </View>
        <View style={styles.passwordRow}>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            placeholder="••••••••"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
            <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>

        <Button title="Sign In" loading={loading} onPress={handleSubmit} style={{ marginTop: 20 }} />

        <View style={styles.footer}>
          <Text style={styles.footerText}>New here? </Text>
          <Link href="/(auth)/register" asChild>
            <Pressable>
              <Text style={styles.link}>Create account</Text>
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
  brandLogo: { marginBottom: 10 },
  back: { color: Brand.indigo600, fontWeight: '800', marginBottom: 24 },
  title: { fontSize: 32, fontWeight: '900', color: Brand.slate900 },
  sub: { color: Brand.slate600, marginTop: 8, marginBottom: 24, fontSize: 16 },
  error: { color: Brand.rose600, marginBottom: 12, fontWeight: '600' },
  label: { fontWeight: '800', color: Brand.slate700, marginBottom: 6, marginTop: 8 },
  passwordLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  forgotLink: { color: Brand.indigo600, fontWeight: '700', fontSize: 13 },
  input: {
    borderWidth: 2,
    borderColor: Brand.slate200,
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyeBtn: { padding: 12 },
  eyeText: { color: Brand.indigo600, fontWeight: '800' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: Brand.slate600 },
  link: { color: Brand.indigo600, fontWeight: '900' },
});
