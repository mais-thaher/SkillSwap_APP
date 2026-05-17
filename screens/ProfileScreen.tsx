import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

type Tab = 'overview' | 'sessions' | 'reviews';

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1200&h=400&fit=crop';

export function ProfileScreen() {
  const { id: routeId } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [skills, setSkills] = useState<any[]>([]);
  const [points, setPoints] = useState(0);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [sessionsCount, setSessionsCount] = useState({ given: 0, received: 0 });

  const profileId = routeId || currentUserId;
  const isOwnProfile = Boolean(profileId && currentUserId && profileId === currentUserId);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      const authData = { user: authUser };
      const uid = authData.user?.id ?? null;
      setCurrentUserId(uid);
      const targetId = routeId || uid;
      if (!targetId) return;

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      setProfile(profileData);

      const { data: skillsData } = await supabase
        .from('user_skills')
        .select('id, type, level, visibility, is_active, skills ( id, name, category )')
        .eq('user_id', targetId)
        .eq('is_active', true);

      setSkills(skillsData ?? []);

      const { data: pointsData } = await supabase.from('points_history').select('points').eq('user_id', targetId);
      setPoints((pointsData ?? []).reduce((s: number, p: { points: number }) => s + Number(p.points), 0));

      const { data: reviewsData } = await supabase.from('reviews').select('rating').eq('reviewed_user_id', targetId);
      const reviews = reviewsData ?? [];
      setTotalReviews(reviews.length);
      setAverageRating(
        reviews.length > 0 ? reviews.reduce((s: number, r: { rating: number }) => s + Number(r.rating), 0) / reviews.length : 0
      );

      const { data: exchangesData } = await supabase
        .from('exchanges')
        .select('giver_id, receiver_id, status')
        .or(`giver_id.eq.${targetId},receiver_id.eq.${targetId}`);
      const completed = (exchangesData ?? []).filter((e: { status: string }) => e.status === 'completed');
      setSessionsCount({
        given: completed.filter((e: { giver_id: string }) => e.giver_id === targetId).length,
        received: completed.filter((e: { receiver_id: string }) => e.receiver_id === targetId).length,
      });
    } finally {
      setLoading(false);
    }
  }, [routeId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const offered = useMemo(() => skills.filter((s) => s.type === 'offer'), [skills]);
  const wanted = useMemo(() => skills.filter((s) => s.type === 'learn'), [skills]);

  const avatarUrl =
    profile?.avatar_url ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=4f46e5&color=fff`;

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Brand.indigo600} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <Text style={styles.errorText}>Profile not found</Text>
        <Button title="Go back" variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadProfile} />}
      contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}>
      <Image source={{ uri: profile.cover_url || FALLBACK_COVER }} style={styles.cover} contentFit="cover" />
      <LinearGradient colors={['rgba(0,0,0,0.65)', 'transparent']} style={styles.coverOverlay} />

      <View style={styles.body}>
        <Image source={{ uri: avatarUrl }} style={styles.avatar} />
        <View style={styles.nameRow}>
          <Text style={styles.name}>{profile.full_name || 'SkillSwap User'}</Text>
          {profile.is_verified && (
            <View style={styles.verifiedBadge}>
              <Ionicons name="shield-checkmark" size={14} color={Brand.indigo600} />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          )}
          {profile.role === 'admin' && (
            <View style={styles.adminBadge}>
              <Text style={styles.adminText}>Admin</Text>
            </View>
          )}
        </View>
        {profile.plan === 'premium' && (
          <LinearGradient colors={[Brand.indigo600, Brand.purple600]} style={styles.premiumBadge}>
            <Text style={styles.premiumText}>Premium</Text>
          </LinearGradient>
        )}
        <Text style={styles.headline}>{profile.headline || 'Skill exchange member'}</Text>
        {profile.location ? (
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={16} color={Brand.slate500} />
            <Text style={styles.meta}>{profile.location}</Text>
          </View>
        ) : null}

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{points}</Text>
            <Text style={styles.statLbl}>Points</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{averageRating > 0 ? averageRating.toFixed(1) : '—'}</Text>
            <Text style={styles.statLbl}>Rating</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{sessionsCount.given + sessionsCount.received}</Text>
            <Text style={styles.statLbl}>Sessions</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{totalReviews}</Text>
            <Text style={styles.statLbl}>Reviews</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
          {(['overview', 'sessions', 'reviews'] as Tab[]).map((tab) => (
            <Pressable key={tab} onPress={() => setActiveTab(tab)} style={[styles.tab, activeTab === tab && styles.tabActive]}>
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {isOwnProfile && (
          <View style={styles.ownActions}>
            <Button title="Settings" variant="outline" onPress={() => router.push('/settings')} style={{ flex: 1 }} />
            <Button title="My Posts" onPress={() => router.push('/community/create')} style={{ flex: 1 }} />
          </View>
        )}

        {activeTab === 'overview' && (
          <>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            <Text style={styles.sectionTitle}>Skills I Offer</Text>
            <View style={styles.skillGrid}>
              {offered.length === 0 ? (
                <Text style={styles.emptySkill}>No skills offered yet</Text>
              ) : (
                offered.map((s) => (
                  <View key={s.id} style={styles.skillChip}>
                    <Text style={styles.skillChipText}>{s.skills?.name}</Text>
                    <Text style={styles.skillLevel}>{s.level}</Text>
                  </View>
                ))
              )}
            </View>
            <Text style={styles.sectionTitle}>Skills I Want to Learn</Text>
            <View style={styles.skillGrid}>
              {wanted.length === 0 ? (
                <Text style={styles.emptySkill}>No learning goals yet</Text>
              ) : (
                wanted.map((s) => (
                  <View key={s.id} style={[styles.skillChip, styles.skillChipDark]}>
                    <Text style={[styles.skillChipText, { color: '#fff' }]}>{s.skills?.name}</Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}

        {activeTab === 'sessions' && (
          <Card>
            <Text style={styles.sessionStat}>Given: {sessionsCount.given}</Text>
            <Text style={styles.sessionStat}>Received: {sessionsCount.received}</Text>
          </Card>
        )}

        {activeTab === 'reviews' && (
          <Card>
            <Text style={styles.reviewAvg}>{averageRating > 0 ? `${averageRating.toFixed(1)} / 5` : 'No reviews yet'}</Text>
            <Text style={styles.reviewCount}>{totalReviews} total reviews</Text>
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontWeight: '700', marginBottom: 16 },
  cover: { width: '100%', height: 200 },
  coverOverlay: { position: 'absolute', top: 0, left: 0, right: 0, height: 200 },
  body: { paddingHorizontal: 16, marginTop: -48 },
  avatar: { width: 96, height: 96, borderRadius: 24, borderWidth: 4, borderColor: '#fff' },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 12 },
  name: { fontSize: 26, fontWeight: '900', color: Brand.slate900 },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#eef2ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  verifiedText: { fontSize: 11, fontWeight: '800', color: Brand.indigo600 },
  adminBadge: { backgroundColor: Brand.slate900, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  adminText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  premiumBadge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, marginTop: 8 },
  premiumText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  headline: { color: Brand.slate600, fontWeight: '600', marginTop: 8, fontSize: 15 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  meta: { color: Brand.slate500 },
  statsRow: { flexDirection: 'row', marginTop: 20, backgroundColor: '#fff', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: Brand.slate200 },
  stat: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 20, fontWeight: '900' },
  statLbl: { fontSize: 10, fontWeight: '800', color: Brand.slate400, marginTop: 4, textTransform: 'uppercase' },
  tabs: { marginTop: 16, marginBottom: 12 },
  tab: { paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: Brand.slate200 },
  tabActive: { backgroundColor: Brand.slate900, borderColor: Brand.slate900 },
  tabText: { fontWeight: '800', color: Brand.slate500, textTransform: 'capitalize' },
  tabTextActive: { color: '#fff' },
  ownActions: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  bio: { fontSize: 15, lineHeight: 22, color: Brand.slate600, marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '900', marginBottom: 12, marginTop: 8 },
  skillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  skillChip: { backgroundColor: '#eef2ff', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14 },
  skillChipDark: { backgroundColor: Brand.slate900 },
  skillChipText: { fontWeight: '800', color: Brand.indigo600 },
  skillLevel: { fontSize: 10, color: Brand.slate500, marginTop: 2, textTransform: 'capitalize' },
  emptySkill: { color: Brand.slate400, fontStyle: 'italic' },
  sessionStat: { fontWeight: '700', fontSize: 16, marginBottom: 8 },
  reviewAvg: { fontSize: 32, fontWeight: '900', color: Brand.indigo600 },
  reviewCount: { color: Brand.slate500, marginTop: 8 },
});
