import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import {
  buildSkillCards,
  calculateMatch,
  formatAvailability,
  getMatchColors,
  getRank,
  getSkillNames,
  type MatchType,
} from '@/lib/discoverUtils';
import { messagesAPI } from '@/services/api/messages';
import { supabase } from '@/services/supabase/client';

type ActiveTab = 'matches' | 'people' | 'skills';

type DiscoverUser = {
  id: string;
  name: string;
  avatar: string;
  headline: string;
  bio: string;
  languages: string[];
  availability: string;
  skillsOffered: string[];
  skillsWanted: string[];
  rating: number;
  reviews: number;
  sessions: number;
  points: number;
  rank: string;
  matchScore: number;
  matchType: MatchType;
};

type SkillCardData = {
  name: string;
  category: string;
  offeredBy: number;
  wantedBy: number;
  tags: string[];
  score: number;
};

const TABS: { id: ActiveTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'matches', label: 'Matches', icon: 'sparkles' },
  { id: 'people', label: 'People', icon: 'people' },
  { id: 'skills', label: 'Skills', icon: 'book' },
];

export function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>('matches');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  const [selectedAvailability, setSelectedAvailability] = useState('all');
  const [selectedMatchType, setSelectedMatchType] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [users, setUsers] = useState<DiscoverUser[]>([]);
  const [skills, setSkills] = useState<SkillCardData[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadDiscoverData = useCallback(async () => {
    try {
      setLoadError('');
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      if (!authUser) {
        setLoadError('You must be logged in to discover matches.');
        return;
      }
      const userId = authUser.id;

      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name, bio, headline, avatar_url, languages, availability, profile_completed, visibility_status, status')
        .eq('status', 'active');
      if (profilesError) throw profilesError;

      const { data: userSkillsData, error: skillsError } = await supabase
        .from('user_skills')
        .select('id, user_id, type, level, is_active, visibility, skills ( id, name, category )')
        .eq('is_active', true)
        .eq('visibility', 'public');
      if (skillsError) throw skillsError;

      const { data: reviewsData } = await supabase.from('reviews').select('reviewed_user_id, rating');
      const { data: exchangesData } = await supabase.from('exchanges').select('giver_id, receiver_id, status');
      const { data: pointsData } = await supabase.from('points_history').select('user_id, points');
      const { data: blocksData } = await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId);
      const blockedIds = new Set((blocksData ?? []).map((b: { blocked_id: string }) => b.blocked_id));

      const profiles = profilesData ?? [];
      const userSkills = userSkillsData ?? [];
      const currentProfile = profiles.find((p: { id: string }) => p.id === userId);
      const mySkills = userSkills.filter((s: { user_id: string }) => s.user_id === userId);
      const myOffered = getSkillNames(mySkills.filter((s: { type: string }) => s.type === 'offer'));
      const myWanted = getSkillNames(mySkills.filter((s: { type: string }) => s.type === 'learn'));

      const discovered: DiscoverUser[] = profiles
        .filter((p: { id: string }) => p.id !== userId)
        .filter((p: { visibility_status: string }) => p.visibility_status !== 'private')
        .filter((p: { id: string }) => !blockedIds.has(p.id))
        .map((profile: any) => {
          const profileSkills = userSkills.filter((s: { user_id: string }) => s.user_id === profile.id);
          const offered = getSkillNames(profileSkills.filter((s: { type: string }) => s.type === 'offer'));
          const wanted = getSkillNames(profileSkills.filter((s: { type: string }) => s.type === 'learn'));
          const userReviews = (reviewsData ?? []).filter((r: { reviewed_user_id: string }) => r.reviewed_user_id === profile.id);
          const rating =
            userReviews.length > 0
              ? userReviews.reduce((s: number, r: { rating: number }) => s + Number(r.rating), 0) / userReviews.length
              : 0;
          const sessions = (exchangesData ?? []).filter(
            (e: { status: string; giver_id: string; receiver_id: string }) =>
              e.status === 'completed' && (e.giver_id === profile.id || e.receiver_id === profile.id)
          ).length;
          const points = (pointsData ?? [])
            .filter((pt: { user_id: string }) => pt.user_id === profile.id)
            .reduce((s: number, pt: { points: number }) => s + Number(pt.points), 0);
          const match = calculateMatch({
            myOffered,
            myWanted,
            theirOffered: offered,
            theirWanted: wanted,
            myLanguages: currentProfile?.languages ?? [],
            theirLanguages: profile.languages ?? [],
            myAvailability: formatAvailability(currentProfile?.availability),
            theirAvailability: formatAvailability(profile.availability),
            rating,
            profileCompleted: profile.profile_completed,
          });
          return {
            id: profile.id,
            name: profile.full_name || 'SkillSwap User',
            avatar:
              profile.avatar_url ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.full_name || 'User')}&background=7c3aed&color=fff`,
            headline: profile.headline || 'Remote skill exchange member',
            bio: profile.bio || 'This user has not added a short bio yet.',
            languages: profile.languages ?? [],
            availability: formatAvailability(profile.availability),
            skillsOffered: offered,
            skillsWanted: wanted,
            rating: Number(rating.toFixed(1)),
            reviews: userReviews.length,
            sessions,
            points,
            rank: getRank(points),
            matchScore: match.score,
            matchType: match.type,
          };
        })
        .sort((a, b) => b.matchScore - a.matchScore);

      setUsers(discovered);
      setSkills(buildSkillCards(userSkills));
    } catch {
      setLoadError('Could not load discover data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDiscoverData();
  }, [loadDiscoverData]);

  const languages = useMemo(() => ['all', ...Array.from(new Set(users.flatMap((u) => u.languages).filter(Boolean)))], [users]);
  const availabilities = ['all', 'Flexible', 'Weekdays', 'Weekends', 'Evenings'];

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let result = users.filter((user) => {
      const matchesSearch =
        !q ||
        [user.name, user.headline, user.bio, user.matchType, ...user.languages, ...user.skillsOffered, ...user.skillsWanted]
          .join(' ')
          .toLowerCase()
          .includes(q);
      const matchesLanguage = selectedLanguage === 'all' || user.languages.includes(selectedLanguage);
      const matchesAvailability = selectedAvailability === 'all' || user.availability === selectedAvailability;
      const matchesType = selectedMatchType === 'all' || user.matchType === selectedMatchType;
      return matchesSearch && matchesLanguage && matchesAvailability && matchesType;
    });
    if (activeTab === 'matches') result = result.filter((u) => u.matchType !== 'Suggested');
    if (sortBy === 'rating') result = [...result].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'sessions') result = [...result].sort((a, b) => b.sessions - a.sessions);
    if (sortBy === 'points') result = [...result].sort((a, b) => b.points - a.points);
    return result;
  }, [users, searchQuery, selectedLanguage, selectedAvailability, selectedMatchType, sortBy, activeTab]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return skills.filter((s) => !q || [s.name, s.category, ...s.tags].join(' ').toLowerCase().includes(q));
  }, [skills, searchQuery]);

  const handleRequest = async (user: DiscoverUser) => {
    try {
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      const currentUserId = authUser?.id;
      if (!currentUserId) {
        Alert.alert('Sign in required', 'You must be logged in to send requests.');
        return;
      }
      const senderName = await messagesAPI.getProfileName(currentUserId);
      await messagesAPI.createRequest({
        sender_id: currentUserId,
        sender_name: senderName,
        receiver_id: user.id,
        receiver_name: user.name,
        message: 'Hi, I would like to start a conversation about exchanging skills.',
        status: 'pending',
      });
      Alert.alert('Success', `Exchange request sent to ${user.name}!`);
    } catch {
      Alert.alert('Error', 'Could not send the request right now.');
    }
  };

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Brand.indigo600} />
        <Text style={styles.loadingText}>Finding your matches...</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={[styles.centered, { padding: 24, paddingTop: insets.top }]}>
        <Ionicons name="alert-circle" size={48} color={Brand.rose600} />
        <Text style={styles.errorTitle}>Discover Restricted</Text>
        <Text style={styles.errorBody}>{loadError}</Text>
        <Button title="Try Again" onPress={loadDiscoverData} style={{ marginTop: 16 }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={22} color={Brand.slate400} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search skills, mentors, or experts..."
            style={styles.searchInput}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={22} color={Brand.slate400} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => setShowFilters(true)} style={styles.filterBtn}>
            <Ionicons name="options" size={20} color={Brand.slate600} />
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll}>
          {TABS.map((tab) => (
            <Pressable key={tab.id} onPress={() => setActiveTab(tab.id)} style={[styles.tab, activeTab === tab.id && styles.tabActive]}>
              <Ionicons name={tab.icon} size={16} color={activeTab === tab.id ? '#fff' : Brand.slate500} />
              <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>{tab.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDiscoverData(); }} />}>
        {!searchQuery && activeTab === 'matches' && (
          <Card style={styles.heroCard}>
            <View style={styles.heroBadge}>
              <Ionicons name="sparkles" size={14} color={Brand.indigo600} />
              <Text style={styles.heroBadgeText}>AI Matching Engine</Text>
            </View>
            <Text style={styles.heroTitle}>
              Find your next <Text style={{ color: Brand.indigo600 }}>Skill Partner</Text>
            </Text>
            <Text style={styles.heroSub}>Connect with mentors and learners globally.</Text>
          </Card>
        )}

        {activeTab === 'skills'
          ? filteredSkills.map((skill) => (
              <Card key={skill.name} style={styles.skillCard}>
                <Text style={styles.skillCategory}>{skill.category}</Text>
                <Text style={styles.skillName}>{skill.name}</Text>
                <View style={styles.skillStats}>
                  <View style={styles.skillStatBox}>
                    <Text style={styles.skillStatVal}>{skill.offeredBy}</Text>
                    <Text style={styles.skillStatLbl}>Mentors</Text>
                  </View>
                  <View style={[styles.skillStatBox, { backgroundColor: Brand.slate900 }]}>
                    <Text style={[styles.skillStatVal, { color: '#fff' }]}>{skill.wantedBy}</Text>
                    <Text style={[styles.skillStatLbl, { color: Brand.slate400 }]}>Students</Text>
                  </View>
                </View>
                <Text style={styles.marketScore}>{skill.score}% market</Text>
              </Card>
            ))
          : filteredUsers.map((user) => {
              const matchColors = getMatchColors(user.matchType);
              return (
                <Card key={user.id} style={styles.userCard}>
                  <View style={styles.userTop}>
                    <Image source={{ uri: user.avatar }} style={styles.userAvatar} />
                    <View style={[styles.matchBadge, { backgroundColor: matchColors.bg }]}>
                      <Text style={[styles.matchBadgeText, { color: matchColors.text }]}>{user.matchType}</Text>
                    </View>
                  </View>
                  <Text style={styles.userName}>{user.name}</Text>
                  <Text style={styles.userHeadline}>{user.headline}</Text>
                  <Text style={styles.userBio} numberOfLines={2}>{user.bio}</Text>
                  <View style={styles.userStats}>
                    <Text style={styles.stat}>{user.sessions} sessions</Text>
                    <Text style={styles.stat}>{user.points} pts</Text>
                    <Text style={[styles.stat, { color: Brand.indigo600 }]}>{user.matchScore}% match</Text>
                  </View>
                  <View style={styles.userActions}>
                    <Button title="Profile" variant="outline" onPress={() => router.push(`/profile/${user.id}`)} style={{ flex: 1 }} />
                    <Button title="Connect" onPress={() => handleRequest(user)} style={{ flex: 1 }} />
                  </View>
                </Card>
              );
            })}

        {(activeTab === 'skills' ? filteredSkills : filteredUsers).length === 0 && (
          <Card style={styles.empty}>
            <Text style={styles.emptyTitle}>No results found</Text>
            <Button title="Reset Filters" variant="outline" onPress={() => { setSearchQuery(''); setSelectedLanguage('all'); setSelectedAvailability('all'); setSelectedMatchType('all'); }} />
          </Card>
        )}
      </ScrollView>

      <Modal visible={showFilters} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.filterSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.filterHeader}>
              <Text style={styles.filterTitle}>Filters</Text>
              <Pressable onPress={() => setShowFilters(false)}>
                <Ionicons name="close" size={28} color={Brand.slate500} />
              </Pressable>
            </View>
            <Text style={styles.filterLabel}>Language</Text>
            <ScrollView horizontal style={{ marginBottom: 16 }}>
              {languages.map((lang) => (
                <Pressable key={lang} onPress={() => setSelectedLanguage(lang)} style={[styles.filterChip, selectedLanguage === lang && styles.filterChipOn]}>
                  <Text style={selectedLanguage === lang ? styles.filterChipTextOn : styles.filterChipText}>{lang === 'all' ? 'All' : lang}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.filterLabel}>Availability</Text>
            <View style={styles.availGrid}>
              {availabilities.map((a) => (
                <Pressable key={a} onPress={() => setSelectedAvailability(a)} style={[styles.filterChip, selectedAvailability === a && styles.filterChipOn]}>
                  <Text style={selectedAvailability === a ? styles.filterChipTextOn : styles.filterChipText}>{a}</Text>
                </Pressable>
              ))}
            </View>
            <Button title="Apply Filters" onPress={() => setShowFilters(false)} style={{ marginTop: 16 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f8fafc' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 16, fontWeight: '700', color: Brand.slate500 },
  errorTitle: { fontSize: 24, fontWeight: '900', marginTop: 16 },
  errorBody: { textAlign: 'center', color: Brand.slate600, marginTop: 8 },
  header: { backgroundColor: 'rgba(255,255,255,0.95)', borderBottomWidth: 1, borderBottomColor: Brand.slate200, paddingHorizontal: 16, paddingBottom: 12 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: Brand.slate200, paddingHorizontal: 14, paddingVertical: 12 },
  searchInput: { flex: 1, fontWeight: '700', fontSize: 15 },
  filterBtn: { padding: 4 },
  tabsScroll: { marginTop: 12 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, marginRight: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: Brand.slate200 },
  tabActive: { backgroundColor: Brand.slate900, borderColor: Brand.slate900 },
  tabText: { fontWeight: '800', fontSize: 13, color: Brand.slate500 },
  tabTextActive: { color: '#fff' },
  heroCard: { marginBottom: 16 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#eef2ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  heroBadgeText: { fontSize: 11, fontWeight: '900', color: Brand.indigo600, textTransform: 'uppercase' },
  heroTitle: { fontSize: 26, fontWeight: '900', marginTop: 12, color: Brand.slate900 },
  heroSub: { color: Brand.slate600, marginTop: 8, fontWeight: '500' },
  userCard: { marginBottom: 16 },
  userTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  userAvatar: { width: 72, height: 72, borderRadius: 20 },
  matchBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  matchBadgeText: { fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  userName: { fontSize: 22, fontWeight: '900', marginTop: 12 },
  userHeadline: { color: Brand.slate500, fontWeight: '700', marginTop: 4 },
  userBio: { color: Brand.slate600, marginTop: 8, lineHeight: 20 },
  userStats: { flexDirection: 'row', gap: 16, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Brand.slate100 },
  stat: { fontWeight: '800', fontSize: 13, color: Brand.slate700 },
  userActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  skillCard: { marginBottom: 16 },
  skillCategory: { fontSize: 10, fontWeight: '900', color: Brand.purple600, textTransform: 'uppercase' },
  skillName: { fontSize: 24, fontWeight: '900', marginTop: 8 },
  skillStats: { flexDirection: 'row', gap: 12, marginTop: 16 },
  skillStatBox: { flex: 1, backgroundColor: '#eef2ff', borderRadius: 16, padding: 16, alignItems: 'center' },
  skillStatVal: { fontSize: 28, fontWeight: '900', color: Brand.indigo600 },
  skillStatLbl: { fontSize: 10, fontWeight: '800', color: Brand.slate500, marginTop: 4, textTransform: 'uppercase' },
  marketScore: { marginTop: 12, fontWeight: '900', color: Brand.purple600, fontSize: 18 },
  empty: { alignItems: 'center', padding: 24, gap: 12 },
  emptyTitle: { fontWeight: '800', fontSize: 18 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.3)', justifyContent: 'flex-end' },
  filterSheet: { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, maxHeight: '80%' },
  filterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  filterTitle: { fontSize: 22, fontWeight: '900' },
  filterLabel: { fontSize: 11, fontWeight: '900', color: Brand.slate400, textTransform: 'uppercase', marginBottom: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: Brand.slate200, marginRight: 8, marginBottom: 8 },
  filterChipOn: { backgroundColor: '#eef2ff', borderColor: Brand.indigo600 },
  filterChipText: { fontWeight: '700', color: Brand.slate500, fontSize: 12 },
  filterChipTextOn: { fontWeight: '800', color: Brand.indigo600, fontSize: 12 },
  availGrid: { flexDirection: 'row', flexWrap: 'wrap' },
});
