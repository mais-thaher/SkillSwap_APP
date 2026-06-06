import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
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

import { EditProfileModal } from '@/components/profile/EditProfileModal';
import { ShareProfileModal } from '@/components/profile/ShareProfileModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { messagesAPI, type ContactState } from '@/services/api/messages';
import { getOrCreateSkillByName, searchStackOverflowTags, type StackOverflowTag } from '@/services/api/stackExchange';
import { supabase } from '@/services/supabase/client';

type Tab = 'overview' | 'sessions' | 'reviews';

type PrivacySettings = {
  show_location: boolean;
  show_languages: boolean;
  show_availability: boolean;
  show_points: boolean;
  show_reviews: boolean;
  show_exchange_history: boolean;
  show_learning_skills: boolean;
};

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1200&h=400&fit=crop';

const SKILL_LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'] as const;

const defaultPrivacy: PrivacySettings = {
  show_location: true,
  show_languages: true,
  show_availability: true,
  show_points: true,
  show_reviews: true,
  show_exchange_history: true,
  show_learning_skills: true,
};

export function ProfileScreen() {
  const { id: routeId } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [accessMessage, setAccessMessage] = useState('');
  const [contactLoading, setContactLoading] = useState(false);
  const [contactMessage, setContactMessage] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [privacy, setPrivacy] = useState<PrivacySettings>(defaultPrivacy);
  const [skills, setSkills] = useState<any[]>([]);
  const [points, setPoints] = useState(0);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [ratingDistribution, setRatingDistribution] = useState<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  const [sessionsCount, setSessionsCount] = useState({ given: 0, received: 0 });

  // Skills management state
  const [showAddSkillModal, setShowAddSkillModal] = useState(false);
  const [addSkillType, setAddSkillType] = useState<'offer' | 'learn'>('offer');
  const [addSkillLevel, setAddSkillLevel] = useState<string>('beginner');
  const [skillSearchQuery, setSkillSearchQuery] = useState('');
  const [stackOverflowResults, setStackOverflowResults] = useState<StackOverflowTag[]>([]);
  const [searchingTags, setSearchingTags] = useState(false);
  const [addingSkill, setAddingSkill] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [contactState, setContactState] = useState<ContactState>({ status: 'none' });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const profileId = routeId || currentUserId;
  const isOwnProfile = Boolean(profileId && currentUserId && profileId === currentUserId);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setAccessMessage('');
      setContactMessage('');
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

      if (!profileData) {
        setProfile(null);
        setAccessMessage('Profile not found.');
        return;
      }

      const ownsProfile = Boolean(uid && targetId === uid);
      const visibilityStatus = profileData.visibility_status ?? 'public';

      if (!ownsProfile) {
        if (visibilityStatus === 'private') {
          setProfile(null);
          setAccessMessage('This profile is private.');
          return;
        }
        if (visibilityStatus === 'restricted' && !uid) {
          setProfile(null);
          setAccessMessage('This profile is visible to registered members only.');
          return;
        }
      }

      setProfile(profileData);

      const { data: privacyData } = await supabase
        .from('profile_privacy_settings')
        .select(
          'show_location, show_languages, show_availability, show_points, show_reviews, show_exchange_history, show_learning_skills'
        )
        .eq('user_id', targetId)
        .maybeSingle();

      if (ownsProfile) {
        setPrivacy({ ...defaultPrivacy, ...(privacyData ?? {}) });
      } else if (privacyData) {
        setPrivacy({ ...defaultPrivacy, ...privacyData });
      } else {
        setPrivacy({
          show_location: false,
          show_languages: false,
          show_availability: false,
          show_points: false,
          show_reviews: false,
          show_exchange_history: false,
          show_learning_skills: false,
        });
      }

      const { data: skillsData } = await supabase
        .from('user_skills')
        .select('id, type, level, visibility, is_active, skills ( id, name, category )')
        .eq('user_id', targetId)
        .eq('is_active', true);

      const visibleSkills = ownsProfile
        ? (skillsData ?? [])
        : (skillsData ?? []).filter((skill: { visibility?: string }) => (skill.visibility ?? 'public') === 'public');
      setSkills(visibleSkills);

      const { data: pointsData } = await supabase.from('points_history').select('points').eq('user_id', targetId);
      setPoints((pointsData ?? []).reduce((s: number, p: { points: number }) => s + Number(p.points), 0));

      const [legacyReviewsRes, meetingReviewsRes] = await Promise.all([
        supabase.from('reviews').select('rating').eq('reviewed_user_id', targetId),
        supabase.from('meeting_reviews').select('rating').eq('reviewed_user_id', targetId),
      ]);
      const reviews = [...(legacyReviewsRes.data ?? []), ...(meetingReviewsRes.data ?? [])];
      setTotalReviews(reviews.length);
      setAverageRating(
        reviews.length > 0 ? reviews.reduce((s: number, r: { rating: number }) => s + Number(r.rating), 0) / reviews.length : 0
      );

      const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      reviews.forEach((r: { rating: number }) => {
        const rounded = Math.max(1, Math.min(5, Math.round(Number(r.rating))));
        distribution[rounded] += 1;
      });
      setRatingDistribution(distribution);

      const { data: exchangesData } = await supabase
        .from('exchanges')
        .select('giver_id, receiver_id, status')
        .or(`giver_id.eq.${targetId},receiver_id.eq.${targetId}`);
      const completed = (exchangesData ?? []).filter((e: { status: string }) => e.status === 'completed');
      setSessionsCount({
        given: completed.filter((e: { giver_id: string }) => e.giver_id === targetId).length,
        received: completed.filter((e: { receiver_id: string }) => e.receiver_id === targetId).length,
      });

      if (uid && targetId && uid !== targetId) {
        try {
          const state = await messagesAPI.getContactStateWithUser(uid, targetId);
          setContactState(state);
        } catch {
          setContactState({ status: 'none' });
        }
      } else {
        setContactState({ status: 'none' });
      }
    } finally {
      setLoading(false);
    }
  }, [routeId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Debounced StackOverflow tag search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = skillSearchQuery.trim();
    if (!q || q.length < 2) {
      setStackOverflowResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearchingTags(true);
      try {
        const results = await searchStackOverflowTags(q);
        setStackOverflowResults(results);
      } catch {
        setStackOverflowResults([]);
      } finally {
        setSearchingTags(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [skillSearchQuery]);

  const offered = useMemo(() => skills.filter((s) => s.type === 'offer'), [skills]);
  const wanted = useMemo(() => skills.filter((s) => s.type === 'learn'), [skills]);
  const canShowLocation = isOwnProfile || privacy.show_location;
  const canShowPoints = isOwnProfile || privacy.show_points;
  const canShowReviews = isOwnProfile || privacy.show_reviews;
  const canShowExchangeHistory = isOwnProfile || privacy.show_exchange_history;
  const canShowLearningSkills = isOwnProfile || privacy.show_learning_skills;

  // Profile Completion
  const completionItems = useMemo(() => {
    if (!profile) return [];
    const items = [
      { label: 'Add your full name', done: !!profile.full_name },
      { label: 'Upload a profile photo', done: !!profile.avatar_url },
      { label: 'Write a headline', done: !!profile.headline },
      { label: 'Add a bio', done: !!profile.bio },
      { label: 'Set your location', done: !!profile.location },
      { label: 'Add at least one skill to offer', done: offered.length > 0 },
      { label: 'Add at least one skill to learn', done: wanted.length > 0 },
    ];
    return items;
  }, [profile, offered, wanted]);

  const completionScore = useMemo(() => {
    if (completionItems.length === 0) return 0;
    const done = completionItems.filter((i) => i.done).length;
    return Math.round((done / completionItems.length) * 100);
  }, [completionItems]);

  const avatarUrl =
    profile?.avatar_url ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=4f46e5&color=fff`;

  // Add skill from StackOverflow tag
  const handleAddSkill = async (tagName: string) => {
    if (!currentUserId) return;
    try {
      setAddingSkill(true);
      const skill = await getOrCreateSkillByName(tagName);
      // Check if user already has this skill
      const { data: existing } = await supabase
        .from('user_skills')
        .select('id')
        .eq('user_id', currentUserId)
        .eq('skill_id', skill.id)
        .eq('type', addSkillType)
        .maybeSingle();
      if (existing) {
        Alert.alert('Already Added', 'You already have this skill in your profile.');
        return;
      }
      await supabase.from('user_skills').insert({
        user_id: currentUserId,
        skill_id: skill.id,
        type: addSkillType,
        level: addSkillLevel,
        visibility: 'public',
        is_active: true,
      });
      setShowAddSkillModal(false);
      setSkillSearchQuery('');
      setStackOverflowResults([]);
      await loadProfile();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to add skill.');
    } finally {
      setAddingSkill(false);
    }
  };

  // Delete skill
  const handleDeleteSkill = (skillId: string, skillName: string) => {
    Alert.alert('Remove Skill', `Remove "${skillName}" from your profile?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('user_skills').update({ is_active: false }).eq('id', skillId);
          await loadProfile();
        },
      },
    ]);
  };

  const handleContactUser = async () => {
    if (!currentUserId || !profile || isOwnProfile) return;

    if (contactState.status === 'conversation' && contactState.conversationId) {
      router.push(`/(tabs)/messages?conversation=${contactState.conversationId}`);
      return;
    }
    if (contactState.status === 'pending') {
      setContactMessage('You already have a pending request with this user.');
      return;
    }

    try {
      setContactLoading(true);
      setContactMessage('');
      const senderName = await messagesAPI.getProfileName(currentUserId);
      await messagesAPI.createRequest({
        sender_id: currentUserId,
        sender_name: senderName,
        receiver_id: profile.id,
        receiver_name: profile.full_name || 'SkillSwap User',
        message: 'Hi, I would like to start a conversation about exchanging skills.',
        status: 'pending',
      });
      setContactState({ status: 'pending' });
      setContactMessage(`Request sent to ${profile.full_name || 'this user'}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'CONVERSATION_ALREADY_EXISTS') {
        const conversationId = (err as Error & { conversationId?: string }).conversationId;
        if (conversationId) {
          setContactState({ status: 'conversation', conversationId });
          router.push(`/(tabs)/messages?conversation=${conversationId}`);
          return;
        }
      } else if (message === 'REQUEST_ALREADY_EXISTS') {
        setContactState({ status: 'pending' });
        setContactMessage('You already have a pending request with this user.');
        return;
      } else if (message === 'MESSAGING_NOT_ALLOWED') {
        setContactMessage('This user is not accepting message requests right now.');
      } else if (message === 'MESSAGING_MATCH_REQUIRED') {
        setContactMessage('This user only accepts messages from matched users with shared skills.');
      } else if (message === 'MESSAGING_MIN_RATING_REQUIRED') {
        setContactMessage('Your rating does not meet this user messaging settings.');
      } else if (message === 'MESSAGING_MIN_SESSIONS_REQUIRED') {
        setContactMessage('You need more completed sessions before messaging this user.');
      } else {
        setContactMessage('Could not send request right now.');
      }
    } finally {
      setContactLoading(false);
    }
  };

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
        <Text style={styles.errorText}>{accessMessage || 'Profile not found'}</Text>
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

        {isOwnProfile && (
          <View style={styles.profileActions}>
            <Button title="Edit Profile" variant="outline" size="sm" onPress={() => setShowEditModal(true)} style={{ flex: 1 }} />
            <Button title="Share" size="sm" onPress={() => setShowShareModal(true)} style={{ flex: 1 }} />
          </View>
        )}

        {canShowLocation && profile.location ? (
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={16} color={Brand.slate500} />
            <Text style={styles.meta}>{profile.location}</Text>
          </View>
        ) : null}

        {!isOwnProfile && currentUserId ? (
          <View style={styles.contactRow}>
            <Button
              title={
                contactLoading
                  ? 'Sending...'
                  : contactState.status === 'conversation'
                    ? 'Open Chat'
                    : contactState.status === 'pending'
                      ? 'Requested'
                      : 'Contact'
              }
              onPress={handleContactUser}
              loading={contactLoading}
              disabled={contactState.status === 'pending'}
              style={{ minWidth: 150 }}
            />
          </View>
        ) : null}

        {contactMessage ? (
          <Card style={styles.contactMessageCard}>
            <Text style={styles.contactMessage}>{contactMessage}</Text>
          </Card>
        ) : null}

        {/* Profile Completion Checklist - only for own profile & not 100% */}
        {isOwnProfile && completionScore < 100 && (
          <Card style={styles.completionCard}>
            <View style={styles.completionHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.completionTitle}>Complete Your Profile</Text>
                <Text style={styles.completionSub}>
                  {completionScore}% complete · {completionItems.filter((i) => !i.done).length} items remaining
                </Text>
              </View>
              <View style={styles.completionBadge}>
                <Text style={styles.completionBadgeText}>{completionScore}%</Text>
              </View>
            </View>
            <View style={styles.progressBarBg}>
              <LinearGradient
                colors={[Brand.indigo600, Brand.purple600]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.progressBarFill, { width: `${completionScore}%` }]}
              />
            </View>
            {completionItems.map((item, idx) => (
              <View key={idx} style={styles.checklistItem}>
                <Ionicons
                  name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={item.done ? Brand.emerald500 : Brand.slate400}
                />
                <Text style={[styles.checklistText, item.done && styles.checklistDone]}>{item.label}</Text>
              </View>
            ))}
            <Button
              title="Edit Profile"
              variant="outline"
              size="sm"
              onPress={() => setShowEditModal(true)}
              style={{ marginTop: 12, alignSelf: 'flex-start' }}
            />
          </Card>
        )}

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

            {/* Skills I Offer */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Skills I Offer</Text>
              {isOwnProfile && (
                <Pressable
                  onPress={() => {
                    setAddSkillType('offer');
                    setAddSkillLevel('beginner');
                    setShowAddSkillModal(true);
                  }}
                  style={styles.addSkillBtn}>
                  <Ionicons name="add-circle" size={20} color={Brand.indigo600} />
                  <Text style={styles.addSkillText}>Add</Text>
                </Pressable>
              )}
            </View>
            <Text style={styles.sectionHint}>Skills you can teach others.</Text>
            <View style={styles.skillGrid}>
              {offered.length === 0 ? (
                <Text style={styles.emptySkill}>No skills offered yet</Text>
              ) : (
                offered.map((s) => (
                  <View key={s.id} style={styles.skillCard}>
                    <View style={styles.skillCardBadge}>
                      <Text style={styles.skillCardBadgeText}>Offer</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.skillCardTitle}>{s.skills?.name}</Text>
                      <Text style={styles.skillCardMeta}>{s.level} · {s.skills?.category || 'General'}</Text>
                    </View>
                    {isOwnProfile && (
                      <Pressable onPress={() => handleDeleteSkill(s.id, s.skills?.name || 'Skill')} hitSlop={8}>
                        <Ionicons name="close-circle" size={18} color={Brand.rose600} />
                      </Pressable>
                    )}
                  </View>
                ))
              )}
            </View>

            {/* Skills I Want to Learn */}
            {canShowLearningSkills ? (
              <>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Skills I Want to Learn</Text>
                  {isOwnProfile && (
                    <Pressable
                      onPress={() => {
                        setAddSkillType('learn');
                        setAddSkillLevel('beginner');
                        setShowAddSkillModal(true);
                      }}
                      style={styles.addSkillBtn}>
                      <Ionicons name="add-circle" size={20} color={Brand.indigo600} />
                      <Text style={styles.addSkillText}>Add</Text>
                    </Pressable>
                  )}
                </View>
                <Text style={styles.sectionHint}>Skills you want to improve or learn.</Text>
                <View style={styles.skillGrid}>
                  {wanted.length === 0 ? (
                    <Text style={styles.emptySkill}>No learning goals yet</Text>
                  ) : (
                    wanted.map((s) => (
                      <View key={s.id} style={[styles.skillCard, styles.skillCardDark]}>
                        <View style={[styles.skillCardBadge, styles.skillCardBadgeDark]}>
                          <Text style={[styles.skillCardBadgeText, styles.skillCardBadgeTextDark]}>Learn</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.skillCardTitleDark}>{s.skills?.name}</Text>
                          <Text style={styles.skillCardMetaDark}>{s.skills?.category || 'General'}</Text>
                        </View>
                        {isOwnProfile && (
                          <Pressable onPress={() => handleDeleteSkill(s.id, s.skills?.name || 'Skill')} hitSlop={8}>
                            <Ionicons name="close-circle" size={18} color="#fca5a5" />
                          </Pressable>
                        )}
                      </View>
                    ))
                  )}
                </View>
              </>
            ) : (
              <Card style={styles.hiddenCard}>
                <Text style={styles.hiddenText}>Learning skills are hidden by this profile settings.</Text>
              </Card>
            )}
          </>
        )}

        {activeTab === 'sessions' && (
          <Card>
            {canShowExchangeHistory ? (
              <>
                <Text style={styles.sessionStat}>Given: {sessionsCount.given}</Text>
                <Text style={styles.sessionStat}>Received: {sessionsCount.received}</Text>
              </>
            ) : (
              <Text style={styles.hiddenText}>Session history is hidden by this profile settings.</Text>
            )}
          </Card>
        )}

        {activeTab === 'reviews' && (
          <Card>
            {canShowReviews ? (
              <>
                <Text style={styles.reviewAvg}>{averageRating > 0 ? `${averageRating.toFixed(1)} / 5` : 'No reviews yet'}</Text>
                <Text style={styles.reviewCount}>{totalReviews} total reviews</Text>
                {[5, 4, 3, 2, 1].map((stars) => {
                  const count = ratingDistribution[stars] || 0;
                  const width = totalReviews > 0 ? Math.max(6, Math.round((count / totalReviews) * 100)) : 0;
                  return (
                    <View key={stars} style={styles.ratingRow}>
                      <Text style={styles.ratingLabel}>{stars}★</Text>
                      <View style={styles.ratingBarBg}>
                        <View style={[styles.ratingBarFill, { width: `${width}%` }]} />
                      </View>
                      <Text style={styles.ratingCount}>{count}</Text>
                    </View>
                  );
                })}
              </>
            ) : (
              <Text style={styles.hiddenText}>Reviews are hidden by this profile settings.</Text>
            )}
          </Card>
        )}
      </View>

      {isOwnProfile && (
        <EditProfileModal
          visible={showEditModal}
          profile={profile}
          onClose={() => setShowEditModal(false)}
          onSaved={loadProfile}
        />
      )}

      <ShareProfileModal
        visible={showShareModal}
        profile={profile}
        isOwnProfile={isOwnProfile}
        onClose={() => setShowShareModal(false)}
      />

      {/* Add Skill Modal */}
      <Modal visible={showAddSkillModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {addSkillType === 'offer' ? '🎯 Add Skill to Offer' : '📚 Add Skill to Learn'}
              </Text>
              <Pressable onPress={() => { setShowAddSkillModal(false); setSkillSearchQuery(''); setStackOverflowResults([]); }}>
                <Ionicons name="close" size={24} color={Brand.slate500} />
              </Pressable>
            </View>

            {addSkillType === 'offer' && (
              <View style={styles.levelSection}>
                <Text style={styles.levelLabel}>Skill Level</Text>
                <View style={styles.levelRow}>
                  {SKILL_LEVELS.map((lvl) => (
                    <Pressable
                      key={lvl}
                      onPress={() => setAddSkillLevel(lvl)}
                      style={[styles.levelChip, addSkillLevel === lvl && styles.levelChipActive]}>
                      <Text style={[styles.levelChipText, addSkillLevel === lvl && styles.levelChipTextActive]}>
                        {lvl}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.searchSection}>
              <View style={styles.searchWrap}>
                <Ionicons name="search" size={18} color={Brand.slate400} style={styles.searchIcon} />
                <TextInput
                  value={skillSearchQuery}
                  onChangeText={setSkillSearchQuery}
                  placeholder="Search skills (e.g. React, Python, Design)..."
                  style={styles.searchInput}
                  autoFocus
                />
                {searchingTags && <ActivityIndicator size="small" color={Brand.indigo600} style={{ position: 'absolute', right: 14, top: 14 }} />}
              </View>
              <Text style={styles.searchHint}>
                <Ionicons name="logo-stackoverflow" size={12} color={Brand.amber600} /> Powered by StackOverflow tags
              </Text>
            </View>

            {stackOverflowResults.length > 0 && (
              <FlatList
                data={stackOverflowResults}
                keyExtractor={(item) => item.name}
                style={styles.resultsList}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => handleAddSkill(item.name)}
                    style={styles.resultItem}
                    disabled={addingSkill}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName}>{item.name}</Text>
                      <Text style={styles.resultCount}>{item.count.toLocaleString()} questions on SO</Text>
                    </View>
                    <Ionicons name="add-circle-outline" size={22} color={Brand.indigo600} />
                  </Pressable>
                )}
              />
            )}

            {skillSearchQuery.trim().length >= 2 && stackOverflowResults.length === 0 && !searchingTags && (
              <View style={styles.noResults}>
                <Text style={styles.noResultsText}>No tags found. Add as custom skill?</Text>
                <Button
                  title={`Add "${skillSearchQuery.trim()}"`}
                  size="sm"
                  loading={addingSkill}
                  onPress={() => handleAddSkill(skillSearchQuery.trim())}
                />
              </View>
            )}

            {addingSkill && (
              <View style={styles.addingOverlay}>
                <ActivityIndicator size="large" color={Brand.indigo600} />
                <Text style={styles.addingText}>Adding skill...</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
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
  profileActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  meta: { color: Brand.slate500 },
  contactRow: { marginTop: 12, alignItems: 'flex-start' },
  contactMessageCard: { marginTop: 10 },
  contactMessage: { color: Brand.indigo700, fontWeight: '700' },

  // Completion checklist
  completionCard: { marginTop: 16, padding: 16, backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: Brand.slate200 },
  completionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  completionTitle: { fontSize: 16, fontWeight: '900', color: Brand.slate900 },
  completionSub: { fontSize: 12, color: Brand.slate500, marginTop: 2 },
  completionBadge: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#eef2ff', alignItems: 'center', justifyContent: 'center' },
  completionBadgeText: { fontWeight: '900', fontSize: 14, color: Brand.indigo600 },
  progressBarBg: { height: 6, backgroundColor: Brand.slate100, borderRadius: 3, marginBottom: 12, overflow: 'hidden' },
  progressBarFill: { height: 6, borderRadius: 3 },
  checklistItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  checklistText: { fontSize: 14, color: Brand.slate700, fontWeight: '600' },
  checklistDone: { textDecorationLine: 'line-through', color: Brand.slate400 },

  tabs: { marginTop: 16, marginBottom: 12 },
  tab: { paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: Brand.slate200 },
  tabActive: { backgroundColor: Brand.slate900, borderColor: Brand.slate900 },
  tabText: { fontWeight: '800', color: Brand.slate500, textTransform: 'capitalize' },
  tabTextActive: { color: '#fff' },
  ownActions: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  bio: { fontSize: 15, lineHeight: 22, color: Brand.slate600, marginBottom: 16 },

  // Section header with add button
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, marginTop: 8 },
  sectionTitle: { fontSize: 18, fontWeight: '900' },
  sectionHint: { fontSize: 12, color: Brand.slate500, marginBottom: 10 },
  addSkillBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#eef2ff', borderRadius: 12 },
  addSkillText: { fontSize: 13, fontWeight: '800', color: Brand.indigo600 },

  skillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  skillCard: { width: '100%', flexDirection: 'row', alignItems: 'center', backgroundColor: '#eef2ff', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, gap: 10 },
  skillCardDark: { backgroundColor: Brand.slate900 },
  skillCardBadge: { alignSelf: 'flex-start', backgroundColor: '#dbeafe', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  skillCardBadgeDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  skillCardBadgeText: { fontSize: 10, fontWeight: '900', color: Brand.indigo700, textTransform: 'uppercase' },
  skillCardBadgeTextDark: { color: '#fff' },
  skillCardTitle: { fontWeight: '900', color: Brand.slate900, fontSize: 15 },
  skillCardMeta: { fontSize: 12, color: Brand.slate500, marginTop: 2 },
  skillCardTitleDark: { fontWeight: '900', color: '#fff', fontSize: 15 },
  skillCardMetaDark: { fontSize: 12, color: Brand.slate300, marginTop: 2 },
  emptySkill: { color: Brand.slate400, fontStyle: 'italic' },
  sessionStat: { fontWeight: '700', fontSize: 16, marginBottom: 8 },
  reviewAvg: { fontSize: 32, fontWeight: '900', color: Brand.indigo600 },
  reviewCount: { color: Brand.slate500, marginTop: 8 },
  hiddenCard: { marginTop: 8 },
  hiddenText: { color: Brand.slate500, fontWeight: '600' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 8 },
  ratingLabel: { width: 28, color: Brand.slate600, fontWeight: '700' },
  ratingBarBg: { flex: 1, height: 9, borderRadius: 999, backgroundColor: Brand.slate200, overflow: 'hidden' },
  ratingBarFill: { height: 9, borderRadius: 999, backgroundColor: Brand.amber600 },
  ratingCount: { width: 24, textAlign: 'right', color: Brand.slate500, fontWeight: '700' },

  // Add Skill Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '900', color: Brand.slate900 },
  levelSection: { marginBottom: 16 },
  levelLabel: { fontSize: 12, fontWeight: '800', color: Brand.slate500, textTransform: 'uppercase', marginBottom: 8 },
  levelRow: { flexDirection: 'row', gap: 8 },
  levelChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: Brand.slate100 },
  levelChipActive: { backgroundColor: Brand.indigo600 },
  levelChipText: { fontSize: 13, fontWeight: '800', color: Brand.slate600, textTransform: 'capitalize' },
  levelChipTextActive: { color: '#fff' },
  searchSection: { marginBottom: 12 },
  searchWrap: { position: 'relative' },
  searchIcon: { position: 'absolute', left: 14, top: 14, zIndex: 1 },
  searchInput: { backgroundColor: Brand.slate50, borderRadius: 14, paddingVertical: 12, paddingLeft: 40, paddingRight: 16, borderWidth: 1, borderColor: Brand.slate200, fontSize: 15 },
  searchHint: { fontSize: 11, color: Brand.slate400, marginTop: 6 },
  resultsList: { maxHeight: 280 },
  resultItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  resultName: { fontWeight: '800', fontSize: 15, color: Brand.slate900 },
  resultCount: { fontSize: 11, color: Brand.slate500, marginTop: 2 },
  noResults: { alignItems: 'center', paddingVertical: 24, gap: 12 },
  noResultsText: { color: Brand.slate500, fontWeight: '600' },
  addingOverlay: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  addingText: { color: Brand.slate500, fontWeight: '600' },
});
