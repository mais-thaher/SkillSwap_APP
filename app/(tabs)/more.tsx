import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { useAuth } from '@/contexts/AuthContext';
import { getAuthUser } from '@/lib/auth';
import { getSupabaseClient } from '@/services/supabase/client';

type Link = {
  href: '/settings' | '/notifications' | '/sessions' | '/community/create' | '/community/liked' | '/community/saved' | '/admin' | '/premium' | '/help' | '/(auth)/login' | '/(auth)/register';
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub: string;
  adminOnly?: boolean;
};

const BASE_LINKS: Link[] = [
  { href: '/sessions', icon: 'calendar-outline', label: 'My Sessions', sub: 'Upcoming and past skill exchanges' },
  { href: '/settings', icon: 'settings-outline', label: 'Settings', sub: 'Privacy, messaging, notifications' },
  { href: '/notifications', icon: 'notifications-outline', label: 'Notifications', sub: 'Likes, requests, meetings' },
  { href: '/premium', icon: 'diamond-outline', label: 'Premium Upgrade', sub: 'AI matching, advanced controls' },
  { href: '/community/create', icon: 'create-outline', label: 'My Posts', sub: 'Manage your community posts' },
  { href: '/community/liked', icon: 'heart-outline', label: 'Liked Posts', sub: 'Posts you appreciated' },
  { href: '/community/saved', icon: 'bookmark-outline', label: 'Saved Posts', sub: 'Bookmarked for later' },
  { href: '/help', icon: 'help-circle-outline', label: 'Help & Support', sub: 'FAQ and contact support' },
  { href: '/admin', icon: 'shield-outline', label: 'Admin Dashboard', sub: 'Users, posts, platform control', adminOnly: true },
];

export default function MoreScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, signOut } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    (async () => {
      const user = await getAuthUser();
      if (!user) {
        setIsAdmin(false);
        return;
      }
      const { data } = await (getSupabaseClient() as any).from('profiles').select('role').eq('id', user.id).maybeSingle();
      setIsAdmin(data?.role === 'admin');
    })();
  }, [isAuthenticated]);

  const links = BASE_LINKS.filter((l) => !l.adminOnly || isAdmin);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 100 }]}>
      <Text style={styles.title}>SkillSwap</Text>
      <Text style={styles.sub}>EXCHANGE & LEARN</Text>

      {!isAuthenticated && (
        <View style={styles.authBox}>
          <Text style={styles.authTitle}>Sign in to unlock all features</Text>
          <View style={styles.authRow}>
            <Button title="Login" onPress={() => router.push('/(auth)/login')} style={{ flex: 1 }} />
            <Button title="Register" variant="outline" onPress={() => router.push('/(auth)/register')} style={{ flex: 1 }} />
          </View>
        </View>
      )}

      {links.map((link) => (
        <Pressable key={link.href} style={styles.row} onPress={() => router.push(link.href)}>
          <View style={styles.iconWrap}>
            <Ionicons name={link.icon} size={22} color={Brand.indigo600} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>{link.label}</Text>
            <Text style={styles.rowSub}>{link.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Brand.slate400} />
        </Pressable>
      ))}

      {isAuthenticated && (
        <Button title="Sign Out" variant="outline" onPress={() => signOut()} style={{ marginTop: 16 }} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  content: { paddingHorizontal: 16 },
  title: { fontSize: 28, fontWeight: '900', color: Brand.slate900 },
  sub: { fontSize: 11, fontWeight: '900', color: Brand.indigo600, letterSpacing: 2, marginBottom: 24 },
  authBox: { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: Brand.slate200 },
  authTitle: { fontWeight: '800', marginBottom: 12 },
  authRow: { flexDirection: 'row', gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Brand.slate200,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1 },
  rowLabel: { fontWeight: '800', fontSize: 16, color: Brand.slate900 },
  rowSub: { fontSize: 12, color: Brand.slate500, marginTop: 2 },
});
