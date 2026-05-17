import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

const STAT_META = [
  { key: 'members' as const, label: 'Active Members', icon: 'people' as const, color: '#eef2ff', iconColor: Brand.indigo600 },
  { key: 'skills' as const, label: 'Skills Offered', icon: 'locate' as const, color: '#f5f3ff', iconColor: Brand.violet600 },
  { key: 'posts' as const, label: 'Exchange Posts', icon: 'rocket' as const, color: '#faf5ff', iconColor: Brand.purple600 },
  { key: 'rating' as const, label: 'Trust Rating', icon: 'star' as const, color: Brand.amber50, iconColor: Brand.amber600 },
];

const STEPS = [
  { title: 'Showcase your skills', desc: 'Create a profile that highlights what you can teach.', grad: [Brand.indigo600, '#4f46e5'] as const },
  { title: 'Find your mentor', desc: 'Browse thousands of posts from people wanting to share knowledge.', grad: [Brand.violet600, '#7c3aed'] as const },
  { title: 'Exchange & Master', desc: 'Connect, schedule a session, and start your journey of mutual growth.', grad: [Brand.purple600, '#9333ea'] as const },
];

export function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState({ members: '1,200+', skills: '450+', posts: '800+', rating: '4.9/5' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { count: membersCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true });
        const { count: skillsCount } = await supabase.from('user_skills').select('*', { count: 'exact', head: true });
        const { count: postsCount } = await supabase.from('community_posts').select('*', { count: 'exact', head: true });
        setStats({
          members: `${(membersCount || 0).toLocaleString()}+`,
          skills: `${(skillsCount || 0).toLocaleString()}+`,
          posts: `${(postsCount || 0).toLocaleString()}+`,
          rating: '4.9/5',
        });
      } catch {
        /* keep defaults */
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      showsVerticalScrollIndicator={false}>
      <LinearGradient colors={['#eef2ff', Brand.pageBg, '#f0f9ff']} style={[styles.hero, { paddingTop: insets.top + 16 }]}>
        <View style={styles.badge}>
          <Ionicons name="sparkles" size={16} color={Brand.indigo600} />
          <Text style={styles.badgeText}>Join the world's most active skill exchange network</Text>
        </View>
        <Text style={styles.heroTitle}>Knowledge is better</Text>
        <Text style={styles.heroGradient}>When Shared.</Text>
        <Text style={styles.heroSub}>
          SkillSwap is the community-driven platform where passionate people connect to teach what they know and learn what they love. No money, just mastery.
        </Text>
        <View style={styles.ctaRow}>
          <Button title="Start Learning Now" size="lg" onPress={() => router.push('/(auth)/register')} style={{ flex: 1 }} />
          <Button title="Member Login" variant="outline" size="lg" onPress={() => router.push('/(auth)/login')} style={{ flex: 1 }} />
        </View>
      </LinearGradient>

      <View style={styles.statsWrap}>
        <View style={styles.statsGrid}>
          {STAT_META.map((item) => (
            <View key={item.key} style={styles.statItem}>
              <View style={[styles.statIcon, { backgroundColor: item.color }]}>
                <Ionicons name={item.icon} size={24} color={item.iconColor} />
              </View>
              <Text style={styles.statValue}>{loading ? '...' : stats[item.key]}</Text>
              <Text style={styles.statLabel}>{item.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Ready to level up?{'\n'}
          <Text style={{ color: Brand.indigo600 }}>Here's how.</Text>
        </Text>
        <Text style={styles.sectionSub}>A simple three-step process designed to get you from searching to learning in record time.</Text>
        {STEPS.map((step, i) => (
          <View key={step.title} style={styles.step}>
            <LinearGradient colors={step.grad} style={styles.stepIcon}>
              <Ionicons name={i === 0 ? 'flash' : i === 1 ? 'search' : 'hand-left'} size={28} color="#fff" />
            </LinearGradient>
            <Text style={styles.stepTitle}>{step.title}</Text>
            <Text style={styles.stepDesc}>{step.desc}</Text>
          </View>
        ))}
      </View>

      <View style={styles.darkSection}>
        <View style={styles.darkBadge}>
          <Ionicons name="globe-outline" size={16} color="#818cf8" />
          <Text style={styles.darkBadgeText}>Community Insight</Text>
        </View>
        <Text style={styles.darkTitle}>The future is peer-to-peer learning.</Text>
        <Text style={styles.darkBody}>
          We believe that everyone has something valuable to teach. By removing the financial barrier, we unlock a world of knowledge that was previously inaccessible.
        </Text>
        <View style={styles.darkStats}>
          <View>
            <Text style={styles.darkStatVal}>100%</Text>
            <Text style={styles.darkStatLbl}>Free Forever</Text>
          </View>
          <View>
            <Text style={styles.darkStatVal}>Verified</Text>
            <Text style={styles.darkStatLbl}>Quality Connections</Text>
          </View>
        </View>
        <Card style={styles.quoteCard}>
          <Text style={styles.quote}>
            "I taught React basics and in return learned how to play the Spanish guitar. It's not just about the skill, it's about the connection."
          </Text>
          <Text style={styles.quoteAuthor}>Alex Rivera · Premium Member</Text>
        </Card>
      </View>

      <View style={styles.ctaSection}>
        <Text style={styles.ctaTitle}>
          Don't just watch.{'\n'}
          <Text style={{ color: Brand.indigo600 }}>Join the exchange.</Text>
        </Text>
        <Button title="Create My Profile" size="lg" onPress={() => router.push('/(tabs)/profile')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: Brand.pageBg },
  hero: { paddingHorizontal: 20, paddingBottom: 32 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e0e7ff',
    marginBottom: 20,
  },
  badgeText: { fontSize: 12, fontWeight: '800', color: Brand.indigo600, flexShrink: 1 },
  heroTitle: { fontSize: 36, fontWeight: '900', color: Brand.slate950, textAlign: 'center' },
  heroGradient: { fontSize: 36, fontWeight: '900', color: Brand.indigo600, textAlign: 'center', marginTop: 4 },
  heroSub: { fontSize: 16, color: Brand.slate600, textAlign: 'center', marginTop: 16, lineHeight: 24, fontWeight: '500' },
  ctaRow: { flexDirection: 'row', gap: 12, marginTop: 24 },
  statsWrap: { marginTop: -24, paddingHorizontal: 16 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 32,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    gap: 12,
  },
  statItem: { width: '47%', alignItems: 'center' },
  statIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statValue: { fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  statLabel: { fontSize: 11, fontWeight: '800', color: Brand.slate500, textTransform: 'uppercase', marginTop: 4, textAlign: 'center' },
  section: { padding: 20, paddingTop: 32 },
  sectionTitle: { fontSize: 28, fontWeight: '900', color: Brand.slate950, lineHeight: 34 },
  sectionSub: { fontSize: 16, color: Brand.slate600, marginTop: 12, marginBottom: 24, fontWeight: '500' },
  step: { marginBottom: 28 },
  stepIcon: { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  stepTitle: { fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  stepDesc: { fontSize: 16, color: Brand.slate600, marginTop: 8, lineHeight: 24, fontWeight: '500' },
  darkSection: { backgroundColor: Brand.slate950, padding: 24 },
  darkBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  darkBadgeText: { color: '#818cf8', fontWeight: '800', fontSize: 12 },
  darkTitle: { fontSize: 28, fontWeight: '900', color: '#fff', marginTop: 16, lineHeight: 34 },
  darkBody: { fontSize: 16, color: Brand.slate400, marginTop: 12, lineHeight: 24, fontWeight: '500' },
  darkStats: { flexDirection: 'row', gap: 32, marginTop: 24, paddingTop: 20, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  darkStatVal: { fontSize: 28, fontWeight: '900', color: '#fff' },
  darkStatLbl: { fontSize: 12, fontWeight: '800', color: Brand.slate500, marginTop: 4 },
  quoteCard: { marginTop: 24, backgroundColor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.1)' },
  quote: { fontSize: 16, fontStyle: 'italic', color: '#cbd5e1', lineHeight: 24, fontWeight: '500' },
  quoteAuthor: { marginTop: 12, fontWeight: '800', color: '#fff' },
  ctaSection: { padding: 24, alignItems: 'center' },
  ctaTitle: { fontSize: 32, fontWeight: '900', color: Brand.slate950, textAlign: 'center', marginBottom: 20 },
});
