import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

type Plan = 'free' | 'requested' | 'premium';

type ProfilePlan = {
  id: string;
  full_name: string | null;
  plan: Plan;
  premium_started_at: string | null;
  premium_expires_at: string | null;
};

const BENEFITS = [
  {
    title: 'AI-assisted smart matching',
    desc: 'A stronger matching layer that analyzes profiles, skills, goals, and signals to suggest more objective matches.',
    icon: 'brain-outline' as const,
  },
  {
    title: 'More personalized controls',
    desc: 'Unlock advanced privacy, messaging, and matching controls so your experience feels closer to your goals.',
    icon: 'options-outline' as const,
  },
  {
    title: 'Higher trust signal',
    desc: 'Premium status helps communicate commitment to the community and gives your profile a stronger trust presence.',
    icon: 'shield-checkmark-outline' as const,
  },
  {
    title: 'More freedom across SkillSwap',
    desc: 'Use more of the platform without feeling boxed in by basic defaults or limited discovery settings.',
    icon: 'flash-outline' as const,
  },
  {
    title: 'Better match confidence',
    desc: 'Recommendations can factor in richer signals, reducing weak matches and helping you spend time with better-fit partners.',
    icon: 'locate-outline' as const,
  },
  {
    title: 'Premium-only feature access',
    desc: 'When admins mark a feature as Premium-only, active Premium members can use it immediately.',
    icon: 'lock-open-outline' as const,
  },
  {
    title: 'Richer discovery experience',
    desc: 'Discover people and skill opportunities through a more flexible, more tailored recommendation flow.',
    icon: 'sparkles-outline' as const,
  },
];

export function PremiumScreen() {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<ProfilePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState('');
  const [premiumFeatureCount, setPremiumFeatureCount] = useState(0);

  const loadProfile = async () => {
    try {
      setLoading(true);
      setMessage('');

      const { data: authData, error: authError } = await supabase.auth.getUser();

      if (authError || !authData.user) {
        setMessage('Please sign in to request Premium.');
        return;
      }

      const [profileResult, featureCountResult] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, plan, premium_started_at, premium_expires_at')
          .eq('id', authData.user.id)
          .maybeSingle(),
        supabase
          .from('platform_feature_flags')
          .select('id', { count: 'exact', head: true })
          .eq('required_plan', 'premium'),
      ]);

      if (profileResult.error) throw profileResult.error;

      setProfile((profileResult.data ?? null) as ProfilePlan | null);
      setPremiumFeatureCount(featureCountResult.count ?? 0);
    } catch (error) {
      console.error('Premium profile load error:', error);
      setMessage('Could not load your Premium status right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const requestPremium = async () => {
    if (!profile || profile.plan !== 'free') return;

    try {
      setRequesting(true);
      setMessage('');

      const { error } = await supabase
        .from('profiles')
        .update({
          plan: 'requested',
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (error) throw error;

      setProfile({ ...profile, plan: 'requested' });
      setMessage('Premium request sent. An admin will review it soon.');
    } catch (error) {
      console.error('Premium request error:', error);
      setMessage('Could not send the Premium request right now.');
    } finally {
      setRequesting(false);
    }
  };

  const status = useMemo(() => {
    if (!profile) return null;

    if (profile.plan === 'premium') {
      return {
        label: 'Premium active',
        detail: profile.premium_expires_at
          ? `Active until ${new Date(profile.premium_expires_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}`
          : 'Your Premium membership is active.',
      };
    }

    if (profile.plan === 'requested') {
      return {
        label: 'Request pending',
        detail: 'Your request is waiting for admin approval. The month starts after approval.',
      };
    }

    return {
      label: 'Free plan',
      detail: 'Upgrade request is available for this educational project.',
    };
  }, [profile]);

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Brand.indigo600} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <LinearGradient colors={['#0f172a', '#020617']} style={styles.hero}>
        <View style={styles.badge}>
          <Ionicons name={"crown" as any} size={16} color="#fbbf24" style={{ marginRight: 6 }} />
          <Text style={styles.badgeText}>SKILLSWAP PREMIUM</Text>
        </View>

        <Text style={styles.heroTitle}>Smarter matching, deeper trust.</Text>
        <Text style={styles.heroSub}>
          Premium gives members a richer and more personalized experience, with advanced controls, higher trust signals, and smarter matching designed to reduce false positives.
        </Text>

        <Card style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <View>
              <Text style={styles.statusSubTitle}>CURRENT STATUS</Text>
              <Text style={styles.statusTitle}>{status?.label}</Text>
            </View>
            <View style={styles.crownIconBg}>
              <Ionicons name={"crown" as any} size={28} color="#0f172a" />
            </View>
          </View>

          <Text style={styles.statusDetail}>{status?.detail}</Text>

          <View style={styles.featuresCountBg}>
            <Text style={styles.featuresCountSub}>PREMIUM FEATURES</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
              <Text style={styles.featuresCountVal}>{premiumFeatureCount}</Text>
              <Text style={styles.featuresCountLabel}> active premium features</Text>
            </View>
          </View>

          {profile?.plan === 'free' ? (
            <Button
              title={requesting ? 'Sending request...' : 'Request Premium'}
              onPress={requestPremium}
              loading={requesting}
              style={styles.requestBtn}
            />
          ) : null}
        </Card>

        {message ? (
          <View style={styles.messageBox}>
            <Ionicons name={"information-circle-outline" as any} size={18} color="#e2e8f0" />
            <Text style={styles.messageText}>{message}</Text>
          </View>
        ) : null}
      </LinearGradient>

      <View style={styles.benefitsSection}>
        <Text style={styles.benefitsSectionTitle}>What Premium unlocks</Text>
        <Text style={styles.benefitsSectionSub}>More freedom, more trust, and a sharper matching experience.</Text>

        {BENEFITS.map((benefit, idx) => (
          <Card key={idx} style={styles.benefitCard}>
            <View style={styles.benefitIconBg}>
              <Ionicons name={benefit.icon as any} size={22} color={Brand.indigo600} />
            </View>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>{benefit.title}</Text>
              <Text style={styles.benefitDesc}>{benefit.desc}</Text>
            </View>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  hero: { padding: 20, paddingTop: 32, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    marginBottom: 20,
  },
  badgeText: { fontSize: 11, fontWeight: '900', color: '#eef2ff', letterSpacing: 1.5 },
  heroTitle: { fontSize: 32, fontWeight: '900', color: '#fff', lineHeight: 40 },
  heroSub: { fontSize: 15, color: '#cbd5e1', marginTop: 12, lineHeight: 22, fontWeight: '500' },
  statusCard: {
    marginTop: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
  },
  statusHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusSubTitle: { fontSize: 10, fontWeight: '900', color: '#cbd5e1', letterSpacing: 1 },
  statusTitle: { fontSize: 24, fontWeight: '900', color: '#fff', marginTop: 4 },
  crownIconBg: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#fbbf24', alignItems: 'center', justifyContent: 'center' },
  statusDetail: { fontSize: 13, color: '#cbd5e1', marginTop: 12, lineHeight: 18, fontWeight: '500' },
  featuresCountBg: {
    marginTop: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    padding: 16,
  },
  featuresCountSub: { fontSize: 9, fontWeight: '900', color: '#cbd5e1', letterSpacing: 1 },
  featuresCountVal: { fontSize: 32, fontWeight: '900', color: '#fff' },
  featuresCountLabel: { fontSize: 12, color: '#cbd5e1', fontWeight: '800' },
  requestBtn: { marginTop: 16, backgroundColor: '#fbbf24', borderRadius: 16 },
  messageBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    borderRadius: 16,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  messageText: { color: '#e2e8f0', fontSize: 12, fontWeight: '700', marginLeft: 8, flex: 1 },
  benefitsSection: { padding: 20, paddingTop: 28 },
  benefitsSectionTitle: { fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  benefitsSectionSub: { fontSize: 13, color: Brand.slate500, marginTop: 4, marginBottom: 16, fontWeight: '500' },
  benefitCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Brand.slate200,
  },
  benefitIconBg: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f5f3ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  benefitContent: { flex: 1 },
  benefitTitle: { fontSize: 16, fontWeight: '900', color: Brand.slate900 },
  benefitDesc: { fontSize: 13, color: Brand.slate600, marginTop: 4, lineHeight: 18, fontWeight: '500' },
}) as any;
