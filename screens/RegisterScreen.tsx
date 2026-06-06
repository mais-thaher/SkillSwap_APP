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

export function RegisterScreen() {
  const { signUp } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async () => {
    setError('');
    setSuccess('');
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError('Name, email, and password (6+ chars) are required.');
      return;
    }
    setLoading(true);
    const result = await signUp(email.trim(), password, name.trim());
    setLoading(false);
    if (!result.success) {
      setError(result.error || 'Registration failed.');
      return;
    }
    setSuccess(result.message || 'Account created!');
    setTimeout(() => router.replace('/(auth)/login'), 1500);
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#eef2ff', '#fff', '#faf5ff']} style={StyleSheet.absoluteFill} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
        <BrandLogo size={52} style={styles.brandLogo} />
        <Pressable onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>← Back to Home</Text>
        </Pressable>

        <Text style={styles.title}>Join SkillSwap</Text>
        <Text style={styles.sub}>Create your free profile and start learning</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {success ? <Text style={styles.success}>{success}</Text> : null}

        <Text style={styles.label}>Full name</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Your name" style={styles.input} />

        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
          style={styles.input}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Min. 6 characters"
          style={styles.input}
        />

        <Button title="Create Account" loading={loading} onPress={handleSubmit} style={{ marginTop: 20 }} />

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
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
  brandLogo: { marginBottom: 10 },
  back: { color: Brand.indigo600, fontWeight: '800', marginBottom: 24 },
  title: { fontSize: 32, fontWeight: '900', color: Brand.slate900 },
  sub: { color: Brand.slate600, marginTop: 8, marginBottom: 24, fontSize: 16 },
  error: { color: Brand.rose600, marginBottom: 12, fontWeight: '600' },
  success: { color: Brand.emerald700, marginBottom: 12, fontWeight: '600' },
  label: { fontWeight: '800', color: Brand.slate700, marginBottom: 6, marginTop: 8 },
  input: {
    borderWidth: 2,
    borderColor: Brand.slate200,
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: Brand.slate600 },
  link: { color: Brand.indigo600, fontWeight: '900' },
});
