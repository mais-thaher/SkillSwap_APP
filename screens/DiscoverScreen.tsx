import { Ionicons } from '@expo/vector-icons';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiResultsBookModal } from '@/components/discover/AiResultsBookModal';
import { AiSearchConfirmModal } from '@/components/discover/AiSearchConfirmModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import {
  applyAiPostSearchResult,
  applyAiSearchResult,
  buildAiProfileIntent,
  buildAiResultCards,
  getAiSearchErrorMessage,
  toAiDiscoverCandidate,
  toAiDiscoverPostCandidate,
  type AiResultCard,
} from '@/lib/discoverAiUtils';
import {
  buildSkillCards,
  calculateMatch,
  formatAvailability,
  getMatchColors,
  getRank,
  getSkillNames,
  type MatchType,
} from '@/lib/discoverUtils';
import {
  aiDiscoverAPI,
  type AiDiscoverCurrentUser,
  type AiDiscoverResult,
} from '@/services/api/aiDiscover';
import { isMessagingSchemaMissing, messagesAPI, type ContactState } from '@/services/api/messages';
import { supabase } from '@/services/supabase/client';

type ActiveTab = 'matches' | 'people' | 'skills';
type SortKey = 'recommended' | 'rating' | 'sessions' | 'points';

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
  reasons?: string[];
};

type SkillCardData = {
  name: string;
  category: string;
  offeredBy: number;
  wantedBy: number;
  tags: string[];
  score: number;
};

type DiscoverPost = {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  postType: 'offer' | 'learn' | 'general' | 'collab';
  skillTags: string[];
  createdAt: string;
  matchScore: number;
  matchType: MatchType;
  reasons?: string[];
};

type MatchingPreferences = {
  prioritize_mutual_exchange: boolean;
  show_people_who_can_teach_me: boolean;
  show_people_who_need_my_skills: boolean;
  prefer_same_language: boolean;
  prefer_similar_availability: boolean;
  hide_low_activity_users: boolean;
};

const defaultMatchingPreferences: MatchingPreferences = {
  prioritize_mutual_exchange: true,
  show_people_who_can_teach_me: true,
  show_people_who_need_my_skills: true,
  prefer_same_language: true,
  prefer_similar_availability: true,
  hide_low_activity_users: false,
};

const TABS: { id: ActiveTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'matches', label: 'Matches', icon: 'sparkles' },
  { id: 'people', label: 'People', icon: 'people' },
  { id: 'skills', label: 'Skills', icon: 'book' },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Top rated' },
  { value: 'sessions', label: 'Most active' },
  { value: 'points', label: 'Most points' },
];

const MATCH_TYPES = ['all', 'Strong Match', 'Mutual Exchange', 'Can Teach You', 'Needs Your Skill', 'Suggested'] as const;

export function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>('matches');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  const [selectedAvailability, setSelectedAvailability] = useState('all');
  const [selectedMatchType, setSelectedMatchType] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('recommended');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [currentProfileCompleted, setCurrentProfileCompleted] = useState(false);
  const [sendingRequestId, setSendingRequestId] = useState<string | null>(null);
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());
  const [contactStates, setContactStates] = useState<Record<string, ContactState>>({});
  const [users, setUsers] = useState<DiscoverUser[]>([]);
  const [matchedPosts, setMatchedPosts] = useState<DiscoverPost[]>([]);
  const [skills, setSkills] = useState<SkillCardData[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentAiContext, setCurrentAiContext] = useState<AiDiscoverCurrentUser | null>(null);
  const [aiCandidateUsers, setAiCandidateUsers] = useState<DiscoverUser[]>([]);
  const [aiCandidatePosts, setAiCandidatePosts] = useState<DiscoverPost[]>([]);
  const [aiSearching, setAiSearching] = useState(false);
  const [aiResults, setAiResults] = useState<Record<string, AiDiscoverResult>>({});
  const [aiPostResults, setAiPostResults] = useState<Record<string, AiDiscoverResult>>({});
  const [aiResultCards, setAiResultCards] = useState<AiResultCard[]>([]);
  const [aiResultPage, setAiResultPage] = useState(0);
  const [aiSearchQuery, setAiSearchQuery] = useState('');
  const [aiNotice, setAiNotice] = useState('');
  const [aiUsage, setAiUsage] = useState<{
    used: number;
    limit: number;
    remaining: number | null;
    renewal: 'daily' | 'weekly' | 'monthly';
    renewsAt: string;
  } | null>(null);
  const [showAiConfirm, setShowAiConfirm] = useState(false);
  const [showAiResults, setShowAiResults] = useState(false);

  const loadDiscoverData = useCallback(async () => {
    try {
      setLoadError('');
      setNotice('');
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      if (!authUser) {
        setLoadError('You must be logged in to discover matches.');
        return;
      }
      const userId = authUser.id;
      setCurrentUserId(userId);

      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select(
          'id, full_name, bio, headline, avatar_url, languages, availability, profile_completed, visibility_status, status, plan'
        )
        .eq('status', 'active');
      if (profilesError) throw profilesError;

      const { data: userSkillsData, error: skillsError } = await supabase
        .from('user_skills')
        .select('id, user_id, type, level, is_active, visibility, skills ( id, name, category )')
        .eq('is_active', true)
        .eq('visibility', 'public');
      if (skillsError) throw skillsError;

      const [
        reviewsRes,
        exchangesRes,
        pointsRes,
        blocksRes,
        outgoingRequestsRes,
        matchingPreferencesRes,
        postsRes,
      ] = await Promise.all([
        supabase.from('reviews').select('reviewed_user_id, rating'),
        supabase.from('exchanges').select('giver_id, receiver_id, status'),
        supabase.from('points_history').select('user_id, points'),
        supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
        supabase.from('requests').select('receiver_id, status').eq('sender_id', userId).in('status', ['pending', 'accepted']),
        supabase
          .from('matching_preferences')
          .select(
            'prioritize_mutual_exchange, show_people_who_can_teach_me, show_people_who_need_my_skills, prefer_same_language, prefer_similar_availability, hide_low_activity_users'
          )
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('community_posts')
          .select(
            'id, content, author_id, post_type, skill_tags, created_at, author:profiles!community_posts_author_id_fkey(full_name, avatar_url)'
          )
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      const reviewsData = reviewsRes.data ?? [];
      const exchangesData = exchangesRes.data ?? [];
      const pointsData = pointsRes.data ?? [];
      const blocksData = blocksRes.data ?? [];
      const outgoingRequestsData = isMessagingSchemaMissing(outgoingRequestsRes.error)
        ? []
        : (outgoingRequestsRes.data ?? []);
      const matchingPreferencesData = matchingPreferencesRes.data ?? null;
      const postsData = postsRes.error ? [] : (postsRes.data ?? []);

      const blockedIds = new Set((blocksData ?? []).map((b: { blocked_id: string }) => b.blocked_id));
      const requestedIds = new Set(
        outgoingRequestsData.map((request: { receiver_id: string | null }) => request.receiver_id).filter(Boolean) as string[]
      );

      const profiles = profilesData ?? [];
      const userSkills: any[] = (userSkillsData ?? []).map((row: any) => ({
        ...row,
        skills: Array.isArray(row.skills) ? row.skills[0] : row.skills,
      }));
      const currentProfile = profiles.find((p: { id: string }) => p.id === userId);
      setCurrentProfileCompleted(Boolean((currentProfile as { profile_completed?: boolean } | undefined)?.profile_completed));
      setSentRequestIds(requestedIds);

      const preferences: MatchingPreferences = {
        ...defaultMatchingPreferences,
        ...(matchingPreferencesData ?? {}),
      };

      const mySkills = userSkills.filter((s: { user_id: string }) => s.user_id === userId);
      const myOffered = getSkillNames(
        mySkills.filter((s: { type: string }) => s.type === 'offer') as Array<{ skills?: { name: string } | null }>
      );
      const myWanted = getSkillNames(
        mySkills.filter((s: { type: string }) => s.type === 'learn') as Array<{ skills?: { name: string } | null }>
      );

      const discovered: DiscoverUser[] = profiles
        .filter((p: { id: string }) => p.id !== userId)
        .filter((p: { visibility_status: string }) => p.visibility_status !== 'private')
        .filter((p: { id: string }) => !blockedIds.has(p.id))
        .map((profile: any) => {
          const profileSkills = userSkills.filter((s: { user_id: string }) => s.user_id === profile.id);
          const offered = getSkillNames(
            profileSkills.filter((s: { type: string }) => s.type === 'offer') as Array<{ skills?: { name: string } | null }>
          );
          const wanted = getSkillNames(
            profileSkills.filter((s: { type: string }) => s.type === 'learn') as Array<{ skills?: { name: string } | null }>
          );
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
      setAiCandidateUsers(discovered);

      const contactStateEntries = await Promise.all(
        discovered.map(async (user) => {
          try {
            const state = await messagesAPI.getContactStateWithUser(userId, user.id);
            return [user.id, state] as const;
          } catch {
            return [user.id, { status: requestedIds.has(user.id) ? 'pending' : 'none' } as ContactState] as const;
          }
        })
      );
      setContactStates(Object.fromEntries(contactStateEntries));

      const currentRating =
        (reviewsData ?? []).filter((r: { reviewed_user_id: string }) => r.reviewed_user_id === userId).length > 0
          ? (reviewsData ?? [])
              .filter((r: { reviewed_user_id: string }) => r.reviewed_user_id === userId)
              .reduce((s: number, r: { rating: number }) => s + Number(r.rating), 0) /
            (reviewsData ?? []).filter((r: { reviewed_user_id: string }) => r.reviewed_user_id === userId).length
          : 0;
      const currentSessions = (exchangesData ?? []).filter(
        (e: { status: string; giver_id: string; receiver_id: string }) =>
          e.status === 'completed' && (e.giver_id === userId || e.receiver_id === userId)
      ).length;

      setCurrentAiContext({
        id: userId,
        plan: (currentProfile as { plan?: string } | undefined)?.plan,
        profileCompleted: Boolean((currentProfile as { profile_completed?: boolean } | undefined)?.profile_completed),
        rating: Number(currentRating.toFixed(1)),
        sessions: currentSessions,
        skillsOffered: myOffered,
        skillsWanted: myWanted,
        languages: currentProfile?.languages ?? [],
        availability: formatAvailability(currentProfile?.availability),
        headline: currentProfile?.headline ?? '',
        bio: currentProfile?.bio ?? '',
      });

      const discoveredPosts: DiscoverPost[] = postsData
        .filter((post: { author_id: string }) => post.author_id !== userId)
        .map((post: any) => buildDiscoverPost(post, myOffered, myWanted, preferences))
        .filter((post) => post.matchType !== 'Suggested')
        .sort((a, b) => b.matchScore - a.matchScore);

      setMatchedPosts(discoveredPosts);
      setAiCandidatePosts(discoveredPosts);
      setSkills(
        buildSkillCards(
          userSkills as Array<{
            type: 'offer' | 'learn';
            skills?: { name: string; category: string | null } | null;
          }>
        )
      );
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

  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel(`discover-requests:${currentUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, (payload: any) => {
        const nextRow = payload.new ?? {};
        const oldRow = payload.old ?? {};
        const affectsCurrentUser =
          nextRow.sender_id === currentUserId ||
          nextRow.receiver_id === currentUserId ||
          oldRow.sender_id === currentUserId ||
          oldRow.receiver_id === currentUserId;
        if (affectsCurrentUser) void loadDiscoverData();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_participants' }, (payload: any) => {
        if (payload.new?.user_id === currentUserId) void loadDiscoverData();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentUserId, loadDiscoverData]);

  const featuredStats = useMemo(
    () => ({
      visiblePeople: users.length,
      strongMatches: users.filter((u) => u.matchType === 'Strong Match').length,
      mutualMatches: users.filter((u) => u.matchType === 'Mutual Exchange').length,
      skills: skills.length,
    }),
    [users, skills]
  );

  const clearAiState = () => {
    setAiResults({});
    setAiPostResults({});
    setAiResultCards([]);
    setShowAiResults(false);
    setAiSearchQuery('');
    setAiNotice('');
  };

  const openAiConfirm = async () => {
    if (!currentAiContext) {
      setAiNotice('Complete your profile so smart matching can understand you.');
      return;
    }
    try {
      const usage = await aiDiscoverAPI.getUsageSummary(currentAiContext.id);
      setAiUsage(usage);
      setShowAiConfirm(true);
    } catch {
      setShowAiConfirm(true);
    }
  };

  const runAiSearch = async () => {
    if (!currentAiContext || aiCandidateUsers.length === 0) {
      setAiNotice('AI search needs visible people to rank.');
      return;
    }

    setAiSearching(true);
    setAiNotice('');

    try {
      const { data, error } = await aiDiscoverAPI.search({
        query: buildAiProfileIntent(currentAiContext),
        currentUser: currentAiContext,
        candidates: [
          ...aiCandidateUsers.map(toAiDiscoverCandidate),
          ...aiCandidatePosts.map(toAiDiscoverPostCandidate),
        ],
      });

      if (error) throw error;

      const results = data?.results ?? [];
      const userResults = results.filter((result) => !result.id.startsWith('post:'));
      const postResults = results.filter((result) => result.id.startsWith('post:'));
      const cards = buildAiResultCards({
        results,
        users: aiCandidateUsers,
        posts: aiCandidatePosts,
      });

      setAiResults(Object.fromEntries(userResults.map((result) => [result.id, result])));
      setAiPostResults(
        Object.fromEntries(postResults.map((result) => [result.id.replace('post:', ''), result]))
      );
      setAiResultCards(cards);
      setAiResultPage(0);
      setAiSearchQuery(cards.length > 0 ? 'profile-match' : '');
      setShowAiConfirm(false);
      setShowAiResults(cards.length > 0);
      setAiNotice(
        cards.length > 0
          ? `Smart matching found ${cards.length} strong candidates.`
          : 'Smart matching did not find stronger matches yet.'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      clearAiState();
      setAiNotice(getAiSearchErrorMessage(message));
    } finally {
      setAiSearching(false);
    }
  };

  const languages = useMemo(() => ['all', ...Array.from(new Set(users.flatMap((u) => u.languages).filter(Boolean)))], [users]);
  const availabilities = ['all', 'Flexible', 'Weekdays', 'Weekends', 'Evenings'];

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hasAiResults = aiSearchQuery.length > 0 && Object.keys(aiResults).length > 0;
    const searchableUsers = hasAiResults
      ? users.map((user) => applyAiSearchResult(user, aiResults[user.id]) as DiscoverUser)
      : users;

    let result = searchableUsers.filter((user) => {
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
    if (hasAiResults) result = [...result].sort((a, b) => b.matchScore - a.matchScore);
    return result;
  }, [users, searchQuery, selectedLanguage, selectedAvailability, selectedMatchType, sortBy, activeTab, aiSearchQuery, aiResults]);

  const filteredMatchedUsers = useMemo(() => {
    return filteredUsers.filter((u) => u.matchType !== 'Suggested');
  }, [filteredUsers]);

  const filteredMatchedPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hasAiResults = aiSearchQuery.length > 0 && Object.keys(aiPostResults).length > 0;
    const searchablePosts = hasAiResults
      ? matchedPosts.map((post) => applyAiPostSearchResult(post, aiPostResults[post.id]) as DiscoverPost)
      : matchedPosts;

    return searchablePosts.filter((post) => {
      const matchesSearch =
        !q ||
        [post.authorName, post.content, post.matchType, ...post.skillTags].join(' ').toLowerCase().includes(q);
      const matchesType = selectedMatchType === 'all' || post.matchType === selectedMatchType;
      return matchesSearch && matchesType;
    }).sort((a, b) => (hasAiResults ? b.matchScore - a.matchScore : 0));
  }, [matchedPosts, searchQuery, selectedMatchType, aiSearchQuery, aiPostResults]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return skills.filter((s) => !q || [s.name, s.category, ...s.tags].join(' ').toLowerCase().includes(q));
  }, [skills, searchQuery]);

  const visibleItems =
    activeTab === 'skills'
      ? filteredSkills.length
      : activeTab === 'matches'
        ? filteredMatchedUsers.length + filteredMatchedPosts.length
        : filteredUsers.length;

  const handleRequest = async (user: DiscoverUser) => {
    const contactState = contactStates[user.id];
    if (contactState?.status === 'conversation' && contactState.conversationId) {
      router.push(`/(tabs)/messages?conversation=${contactState.conversationId}`);
      return;
    }
    if (contactState?.status === 'pending' || sentRequestIds.has(user.id)) return;

    try {
      setSendingRequestId(user.id);
      setNotice('');
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      const currentUserId = authUser?.id;
      if (!currentUserId) {
        Alert.alert('Sign in required', 'You must be logged in to send requests.');
        return;
      }
      if (currentUserId === user.id) return;
      const senderName = await messagesAPI.getProfileName(currentUserId);
      await messagesAPI.createRequest({
        sender_id: currentUserId,
        sender_name: senderName,
        receiver_id: user.id,
        receiver_name: user.name,
        message: 'Hi, I would like to start a conversation about exchanging skills.',
        status: 'pending',
      });
      setSentRequestIds((prev) => new Set(prev).add(user.id));
      setContactStates((prev) => ({ ...prev, [user.id]: { status: 'pending' } }));
      setNotice(`Exchange request sent to ${user.name}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'CONVERSATION_ALREADY_EXISTS') {
        const conversationId = (err as Error & { conversationId?: string }).conversationId;
        if (conversationId) {
          setContactStates((prev) => ({ ...prev, [user.id]: { status: 'conversation', conversationId } }));
          router.push(`/(tabs)/messages?conversation=${conversationId}`);
          return;
        }
      }
      setNotice('Could not send the request right now.');
    } finally {
      setSendingRequestId(null);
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
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={22} color={Brand.slate400} />
            <TextInput
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (aiSearchQuery) clearAiState();
              }}
              placeholder="Search by person, skill, language, or topic..."
              style={styles.searchInput}
            />
            {searchQuery ? (
              <Pressable
                onPress={() => {
                  setSearchQuery('');
                  clearAiState();
                }}>
                <Ionicons name="close-circle" size={22} color={Brand.slate400} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={openAiConfirm}
            disabled={aiSearching}
            style={[styles.smartMatchBtn, aiSearching && styles.smartMatchBtnDisabled]}>
            {aiSearching ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="flash" size={18} color="#fff" />
            )}
            <Text style={styles.smartMatchText}>Smart Match</Text>
          </Pressable>
        </View>
        <View style={styles.toolbarRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
            {SORT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => setSortBy(opt.value)}
                style={[styles.sortChip, sortBy === opt.value && styles.sortChipOn]}>
                <Text style={[styles.sortChipText, sortBy === opt.value && styles.sortChipTextOn]}>{opt.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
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
        {(notice || aiNotice) ? (
          <Card style={styles.noticeCard}>
            <Ionicons name="information-circle" size={18} color={Brand.indigo600} />
            <Text style={styles.noticeText}>{notice || aiNotice}</Text>
          </Card>
        ) : null}

        <View style={styles.metricsRow}>
          <Card style={styles.metricCard}>
            <Text style={styles.metricVal}>{featuredStats.visiblePeople}</Text>
            <Text style={styles.metricLbl}>People</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Text style={styles.metricVal}>{featuredStats.strongMatches}</Text>
            <Text style={styles.metricLbl}>Strong</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Text style={styles.metricVal}>{featuredStats.mutualMatches}</Text>
            <Text style={styles.metricLbl}>Mutual</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Text style={styles.metricVal}>{featuredStats.skills}</Text>
            <Text style={styles.metricLbl}>Skills</Text>
          </Card>
        </View>

        <View style={styles.resultsMeta}>
          <Text style={styles.resultsCount}>{visibleItems} results</Text>
          {(aiNotice || aiSearching || aiSearchQuery) && activeTab !== 'skills' && (
            <View
              style={[
                styles.aiStatusBadge,
                aiSearching
                  ? styles.aiStatusRunning
                  : Object.keys(aiResults).length > 0
                    ? styles.aiStatusSuccess
                    : styles.aiStatusNeutral,
              ]}>
              <Ionicons name="flash" size={12} color={aiSearching ? Brand.indigo600 : Brand.emerald600} />
              <Text style={styles.aiStatusText}>
                {aiSearching ? 'Smart matching running' : aiNotice || 'Regular search'}
              </Text>
            </View>
          )}
        </View>

        {!currentProfileCompleted ? (
          <Card style={styles.warningCard}>
            <Ionicons name="alert-circle" size={18} color={Brand.amber600} />
            <View style={{ flex: 1 }}>
              <Text style={styles.warningTitle}>Complete your profile for better matches.</Text>
              <Text style={styles.warningText}>Add skills you offer and skills you want to learn to improve recommendations.</Text>
            </View>
            <Button title="Update" size="sm" onPress={() => router.push('/(tabs)/profile')} />
          </Card>
        ) : null}

        {!searchQuery && !aiSearchQuery && activeTab === 'matches' && (
          <Card style={styles.heroCard}>
            <View style={styles.heroBadge}>
              <Ionicons name="flash" size={14} color={Brand.amber600} />
              <Text style={styles.heroBadgeText}>Smart Matching</Text>
            </View>
            <Text style={styles.heroTitle}>
              Find your next <Text style={{ color: Brand.indigo600 }}>Skill Partner</Text>
            </Text>
            <Text style={styles.heroSub}>Tap Smart Match to rank people and posts using your full profile.</Text>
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
            : (activeTab === 'matches' ? filteredMatchedUsers : filteredUsers).map((user) => {
              const matchColors = getMatchColors(user.matchType);
              const contactState = contactStates[user.id];
              const isRequested = contactState?.status === 'pending' || sentRequestIds.has(user.id);
              const hasConversation = contactState?.status === 'conversation';
              const isSending = sendingRequestId === user.id;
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
                    <Button
                      title={
                        hasConversation
                          ? 'Open Chat'
                          : isRequested
                            ? 'Requested'
                            : isSending
                              ? 'Sending...'
                              : 'Connect'
                      }
                      onPress={() => handleRequest(user)}
                      disabled={isRequested || isSending}
                      style={{ flex: 1 }}
                    />
                  </View>
                </Card>
              );
            })}

        {activeTab === 'matches' && filteredMatchedPosts.length > 0 ? (
          <View style={{ marginTop: 6 }}>
            <Text style={styles.sectionHeading}>Matched Posts</Text>
            {filteredMatchedPosts.map((post) => {
              const matchColors = getMatchColors(post.matchType);
              return (
                <Card key={post.id} style={styles.postCard}>
                  <View style={styles.postHeader}>
                    <View style={styles.postAuthorWrap}>
                      <Image source={{ uri: post.authorAvatar }} style={styles.postAuthorAvatar} />
                      <View>
                        <Text style={styles.postAuthor}>{post.authorName}</Text>
                        <Text style={styles.postTime}>{new Date(post.createdAt).toLocaleDateString()}</Text>
                      </View>
                    </View>
                    <View style={[styles.matchBadge, { backgroundColor: matchColors.bg }]}>
                      <Text style={[styles.matchBadgeText, { color: matchColors.text }]}>{post.matchType}</Text>
                    </View>
                  </View>
                  <Text style={styles.postContent}>{post.content}</Text>
                  {post.skillTags.length > 0 && (
                    <View style={styles.postTagsRow}>
                      {post.skillTags.slice(0, 4).map((tag) => (
                        <View key={`${post.id}-${tag}`} style={styles.postTag}>
                          <Text style={styles.postTagText}>{tag}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                  <View style={styles.postFooter}>
                    <Text style={styles.postScore}>{post.matchScore}% match</Text>
                    <Button title="View Author" size="sm" variant="outline" onPress={() => router.push(`/profile/${post.authorId}`)} />
                  </View>
                </Card>
              );
            })}
          </View>
        ) : null}

        {(activeTab === 'skills'
          ? filteredSkills
          : activeTab === 'matches'
            ? [...filteredMatchedUsers, ...filteredMatchedPosts]
            : filteredUsers).length === 0 && (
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
            <Text style={[styles.filterLabel, { marginTop: 12 }]}>Match Type</Text>
            <View style={styles.availGrid}>
              {MATCH_TYPES.map((type) => (
                <Pressable
                  key={type}
                  onPress={() => setSelectedMatchType(type)}
                  style={[styles.filterChip, selectedMatchType === type && styles.filterChipOn]}>
                  <Text style={selectedMatchType === type ? styles.filterChipTextOn : styles.filterChipText}>
                    {type === 'all' ? 'All' : type}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Button
              title="Reset Filters"
              variant="outline"
              onPress={() => {
                setSearchQuery('');
                setSelectedLanguage('all');
                setSelectedAvailability('all');
                setSelectedMatchType('all');
                clearAiState();
              }}
              style={{ marginTop: 12 }}
            />
            <Button title="Apply Filters" onPress={() => setShowFilters(false)} style={{ marginTop: 8 }} />
          </View>
        </View>
      </Modal>

      <AiSearchConfirmModal
        visible={showAiConfirm}
        usage={aiUsage}
        loading={aiSearching}
        onCancel={() => setShowAiConfirm(false)}
        onConfirm={runAiSearch}
      />

      <AiResultsBookModal
        visible={showAiResults}
        cards={aiResultCards}
        page={aiResultPage}
        onPageChange={setAiResultPage}
        onClose={() => setShowAiResults(false)}
        onPrimaryAction={(card) => {
          setShowAiResults(false);
          if (card.type === 'user' && card.userId) router.push(`/profile/${card.userId}`);
          if (card.type === 'post' && card.authorId) router.push(`/profile/${card.authorId}`);
        }}
      />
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
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: Brand.slate200, paddingHorizontal: 14, paddingVertical: 12 },
  searchInput: { flex: 1, fontWeight: '700', fontSize: 15 },
  smartMatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Brand.indigo600,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  smartMatchBtnDisabled: { opacity: 0.6 },
  smartMatchText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  sortChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: Brand.slate200, marginRight: 8, backgroundColor: '#fff' },
  sortChipOn: { backgroundColor: '#eef2ff', borderColor: Brand.indigo600 },
  sortChipText: { fontWeight: '700', fontSize: 12, color: Brand.slate500 },
  sortChipTextOn: { fontWeight: '900', color: Brand.indigo600 },
  filterBtn: { padding: 8, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: Brand.slate200 },
  metricsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  metricCard: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4 },
  metricVal: { fontSize: 20, fontWeight: '900', color: Brand.slate900 },
  metricLbl: { fontSize: 10, fontWeight: '800', color: Brand.slate500, marginTop: 2, textTransform: 'uppercase' },
  resultsMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 },
  resultsCount: { fontWeight: '800', color: Brand.slate500, fontSize: 13 },
  aiStatusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  aiStatusRunning: { backgroundColor: '#eef2ff' },
  aiStatusSuccess: { backgroundColor: '#d1fae5' },
  aiStatusNeutral: { backgroundColor: Brand.slate100 },
  aiStatusText: { fontSize: 11, fontWeight: '800', color: Brand.slate600 },
  tabsScroll: { marginTop: 12 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, marginRight: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: Brand.slate200 },
  tabActive: { backgroundColor: Brand.slate900, borderColor: Brand.slate900 },
  tabText: { fontWeight: '800', fontSize: 13, color: Brand.slate500 },
  tabTextActive: { color: '#fff' },
  heroCard: { marginBottom: 16 },
  noticeCard: { marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  noticeText: { color: Brand.indigo700, fontWeight: '700', flex: 1 },
  warningCard: { marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  warningTitle: { color: Brand.amber600, fontWeight: '900' },
  warningText: { color: Brand.slate600, fontSize: 12, marginTop: 2 },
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
  sectionHeading: { fontSize: 19, fontWeight: '900', color: Brand.slate900, marginBottom: 10, marginTop: 2 },
  postCard: { marginBottom: 12 },
  postHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  postAuthorWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  postAuthorAvatar: { width: 42, height: 42, borderRadius: 12 },
  postAuthor: { fontWeight: '800', color: Brand.slate900 },
  postTime: { fontSize: 12, color: Brand.slate400 },
  postContent: { marginTop: 12, color: Brand.slate700, lineHeight: 20, fontWeight: '500' },
  postTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  postTag: { backgroundColor: Brand.slate100, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  postTagText: { fontWeight: '700', color: Brand.slate600, fontSize: 11 },
  postFooter: { marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  postScore: { color: Brand.indigo600, fontWeight: '900' },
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

const buildDiscoverPost = (
  post: {
    id: string;
    content: string;
    author_id: string;
    post_type: 'offer' | 'learn' | 'general' | 'collab';
    skill_tags: string[] | null;
    created_at: string;
    author: { full_name: string | null; avatar_url: string | null } | null;
  },
  myOffered: string[],
  myWanted: string[],
  preferences: MatchingPreferences
): DiscoverPost => {
  const tags = post.skill_tags ?? [];
  const normalizedTags = tags.map((t) => t.toLowerCase());

  const teachScore = myWanted.filter((skill) => normalizedTags.includes(skill.toLowerCase())).length;
  const needScore = myOffered.filter((skill) => normalizedTags.includes(skill.toLowerCase())).length;

  let score = 0;
  if (teachScore > 0) score += 36;
  if (needScore > 0) score += 34;
  if (post.post_type === 'collab') score += 12;
  if (post.post_type === 'offer' && teachScore > 0) score += 10;
  if (post.post_type === 'learn' && needScore > 0) score += 10;

  if (preferences.prioritize_mutual_exchange && teachScore > 0 && needScore > 0) {
    score += 8;
  }

  const clamped = Math.min(98, score);

  let matchType: MatchType = 'Suggested';
  if (teachScore > 0 && needScore > 0) {
    matchType = clamped >= 85 ? 'Strong Match' : 'Mutual Exchange';
  } else if (teachScore > 0) {
    matchType = 'Can Teach You';
  } else if (needScore > 0) {
    matchType = 'Needs Your Skill';
  }

  return {
    id: post.id,
    authorId: post.author_id,
    authorName: post.author?.full_name || 'SkillSwap Member',
    authorAvatar:
      post.author?.avatar_url ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(post.author?.full_name || 'User')}&background=4f46e5&color=fff`,
    content: post.content,
    postType: post.post_type,
    skillTags: tags,
    createdAt: post.created_at,
    matchScore: clamped,
    matchType,
  };
};
