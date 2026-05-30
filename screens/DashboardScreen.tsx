import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import * as Clipboard from 'expo-clipboard';
import { searchStackOverflowTags, type StackOverflowTag } from '@/services/api/stackExchange';

import { CommunityPostCard } from '@/components/community/CommunityPostCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { getInitials } from '@/lib/postUtils';
import {
  createCommunityPost,
  toggleCommunityPostBookmark,
  toggleCommunityPostLike,
  type CommunityPostType,
} from '@/services/api/communityPosts';
import { OnboardingModal } from '@/components/profile/OnboardingModal';
import { getAuthUser } from '@/lib/auth';
import { messagesAPI } from '@/services/api/messages';
import { supabase } from '@/services/supabase/client';

type FeedPostRow = {
  id: string;
  content: string;
  author_id: string;
  post_type: CommunityPostType;
  skill_tags: string[];
  created_at: string;
  author: { full_name: string | null; avatar_url: string | null } | null;
};

type PostLikeRow = { post_id: string; user_id: string };
type SkillOption = { id: string; name: string };

const FILTERS = [
  { id: 'all' as const, label: 'All Posts' },
  { id: 'offer' as const, label: 'Offers' },
  { id: 'learn' as const, label: 'Requests' },
  { id: 'collab' as const, label: 'Collab' },
];

export function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const db = supabase as any;

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserData, setCurrentUserData] = useState<{ full_name: string | null; avatar_url: string | null } | null>(null);
  const [currentUserStatus, setCurrentUserStatus] = useState<'active' | 'banned' | null>(null);
  const [posts, setPosts] = useState<FeedPostRow[]>([]);
  const [likes, setLikes] = useState<PostLikeRow[]>([]);
  const [bookmarks, setBookmarks] = useState<{ post_id: string; user_id: string }[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | CommunityPostType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postType, setPostType] = useState<CommunityPostType>('general');
  const [skillOptions, setSkillOptions] = useState<SkillOption[]>([]);
  const [selectedSkillTags, setSelectedSkillTags] = useState<string[]>([]);
  const [manualSkillInput, setManualSkillInput] = useState('');
  const [submittingPost, setSubmittingPost] = useState(false);
  const [toast, setToast] = useState('');
  const [requestModal, setRequestModal] = useState(false);
  const [requestTarget, setRequestTarget] = useState<{ id: string; name: string } | null>(null);
  const [requestMessage, setRequestMessage] = useState('Hi, I would like to start a conversation about exchanging skills.');
  const [requestLoading, setRequestLoading] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // StackOverflow tag search state
  const [soTagResults, setSoTagResults] = useState<StackOverflowTag[]>([]);
  const [searchingTags, setSearchingTags] = useState(false);
  const tagDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadFeedData = useCallback(async () => {
    try {
      const authUser = await getAuthUser();
      const userId = authUser?.id ?? null;
      setCurrentUserId(userId);

      if (userId) {
        const { data: profileData } = await db
          .from('profiles')
          .select('status, full_name, avatar_url, profile_completed, onboarding_dismissed')
          .eq('id', userId)
          .maybeSingle();
        setCurrentUserStatus(profileData?.status ?? null);
        if (profileData) setCurrentUserData({ full_name: profileData.full_name, avatar_url: profileData.avatar_url });
        if (profileData && !profileData.profile_completed && !profileData.onboarding_dismissed) {
          setShowOnboarding(true);
        }
      }

      const { data: postsData, error: postsError } = await db
        .from('community_posts')
        .select('id, content, author_id, post_type, skill_tags, created_at, author:profiles!community_posts_author_id_fkey(full_name, avatar_url)')
        .order('created_at', { ascending: false });

      if (postsError) return;
      const parsed = (postsData ?? []) as FeedPostRow[];
      setPosts(parsed);

      if (parsed.length === 0) {
        setLikes([]);
        setBookmarks([]);
        return;
      }

      const postIds = parsed.map((p) => p.id);
      const { data: likesData } = await db.from('community_post_likes').select('post_id, user_id').in('post_id', postIds);
      setLikes((likesData ?? []) as PostLikeRow[]);

      if (userId) {
        const { data: bookmarksData } = await db
          .from('community_post_bookmarks')
          .select('post_id, user_id')
          .in('post_id', postIds)
          .eq('user_id', userId);
        setBookmarks((bookmarksData ?? []) as { post_id: string; user_id: string }[]);
      }
    } finally {
      setLoadingFeed(false);
      setRefreshing(false);
    }
  }, [db]);

  useEffect(() => {
    loadFeedData();
    db.from('skills').select('id, name').eq('status', 'active').order('name').limit(30).then(({ data }: { data: SkillOption[] }) => {
      if (data) setSkillOptions(data);
    });
  }, [loadFeedData, db]);

  const postLikesById = useMemo(() => {
    return likes.reduce<Record<string, PostLikeRow[]>>((acc, like) => {
      if (!acc[like.post_id]) acc[like.post_id] = [];
      acc[like.post_id].push(like);
      return acc;
    }, {});
  }, [likes]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      const matchesFilter = activeFilter === 'all' || post.post_type === activeFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        post.content.toLowerCase().includes(q) ||
        post.skill_tags?.some((t) => t.toLowerCase().includes(q)) ||
        (post.author?.full_name?.toLowerCase().includes(q) ?? false);
      return matchesFilter && matchesSearch;
    });
  }, [posts, activeFilter, searchQuery]);

  const trendingSkills = useMemo(() => {
    const counts: Record<string, number> = {};
    posts.forEach((post) => post.skill_tags?.forEach((tag) => { counts[tag] = (counts[tag] || 0) + 1; }));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [posts]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleCreatePost = async () => {
    const content = postContent.trim();
    if (!content || !currentUserId) return;
    if (currentUserStatus === 'banned') {
      Alert.alert('Restricted', 'Your account is restricted. Contact admin.');
      return;
    }
    try {
      setSubmittingPost(true);
      const { error } = await createCommunityPost({ authorId: currentUserId, content, postType, skillTags: selectedSkillTags });
      if (error) return;
      setPostContent('');
      setPostType('general');
      setSelectedSkillTags([]);
      setIsComposerOpen(false);
      await loadFeedData();
    } finally {
      setSubmittingPost(false);
    }
  };

  const addManualSkill = () => {
    const next = manualSkillInput.trim();
    if (!next || selectedSkillTags.includes(next) || selectedSkillTags.length >= 5) return;
    setSelectedSkillTags((p) => [...p, next]);
    setManualSkillInput('');
    setSoTagResults([]);
  };

  // Debounced StackOverflow tag search for composer
  useEffect(() => {
    if (tagDebounceRef.current) clearTimeout(tagDebounceRef.current);
    const q = manualSkillInput.trim();
    if (!q || q.length < 2) {
      setSoTagResults([]);
      return;
    }
    tagDebounceRef.current = setTimeout(async () => {
      setSearchingTags(true);
      try {
        const results = await searchStackOverflowTags(q);
        setSoTagResults(results);
      } catch {
        setSoTagResults([]);
      } finally {
        setSearchingTags(false);
      }
    }, 300);
    return () => {
      if (tagDebounceRef.current) clearTimeout(tagDebounceRef.current);
    };
  }, [manualSkillInput]);

  return (
    <View style={styles.root}>
      {toast ? (
        <View style={[styles.toast, { top: insets.top + 8 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 100 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadFeedData(); }} />}>
        <Text style={styles.title}>Community Feed</Text>

        {currentUserStatus === 'banned' && (
          <Card style={styles.bannedCard}>
            <Text style={styles.bannedTitle}>Your account is restricted.</Text>
            <Text style={styles.bannedSub}>You cannot publish posts, send requests, or chat.</Text>
          </Card>
        )}

        {!isComposerOpen ? (
          <Pressable style={styles.composerTeaser} onPress={() => setIsComposerOpen(true)} disabled={currentUserStatus === 'banned'}>
            {currentUserData?.avatar_url ? (
              <Image source={{ uri: currentUserData.avatar_url }} style={styles.teaserAvatar} />
            ) : (
              <View style={styles.teaserAvatarFb}>
                <Text style={styles.teaserAvatarText}>{currentUserData?.full_name ? getInitials(currentUserData.full_name) : '✨'}</Text>
              </View>
            )}
            <Text style={styles.teaserText}>What's on your mind? Share a skill...</Text>
            <Button title="Create Post" size="sm" onPress={() => setIsComposerOpen(true)} />
          </Pressable>
        ) : (
          <Card style={styles.composerCard}>
            <LinearGradient colors={['#eef2ff', '#faf5ff', '#fdf2f8']} style={styles.composerHeader}>
              <View>
                <Text style={styles.composerTitle}>✨ Create a post</Text>
                <Text style={styles.composerSub}>Share your latest learning, offer a skill, or ask for help.</Text>
              </View>
              <Pressable onPress={() => setIsComposerOpen(false)}>
                <Ionicons name="close" size={24} color={Brand.purple600} />
              </Pressable>
            </LinearGradient>
            <View style={styles.composerBody}>
              <Text style={styles.label}>Post Type</Text>
              <View style={styles.typeRow}>
                {(['general', 'offer', 'learn', 'collab'] as CommunityPostType[]).map((t) => (
                  <Pressable key={t} onPress={() => setPostType(t)} style={[styles.typeChip, postType === t && styles.typeChipActive]}>
                    <Text style={[styles.typeChipText, postType === t && styles.typeChipTextActive]}>{t}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={postContent}
                onChangeText={setPostContent}
                placeholder="What do you want to share with the community?"
                multiline
                style={styles.textarea}
              />
              <View style={styles.skillRow}>
                <View style={{ flex: 1, position: 'relative' }}>
                  <TextInput value={manualSkillInput} onChangeText={setManualSkillInput} placeholder="Search skill tags (e.g. React, Python)..." style={styles.skillInput} />
                  {searchingTags && <ActivityIndicator size="small" color={Brand.indigo600} style={{ position: 'absolute', right: 10, top: 12 }} />}
                </View>
                <Button title="Add" variant="outline" size="sm" onPress={addManualSkill} />
              </View>
              {soTagResults.length > 0 && (
                <View style={styles.soDropdown}>
                  <View style={styles.soDropdownHeader}>
                    <Ionicons name="logo-stackoverflow" size={14} color={Brand.amber600} />
                    <Text style={styles.soDropdownTitle}>StackOverflow Tags</Text>
                  </View>
                  {soTagResults.slice(0, 6).map((tag) => (
                    <Pressable
                      key={tag.name}
                      onPress={() => {
                        if (!selectedSkillTags.includes(tag.name) && selectedSkillTags.length < 5) {
                          setSelectedSkillTags((p) => [...p, tag.name]);
                        }
                        setManualSkillInput('');
                        setSoTagResults([]);
                      }}
                      style={styles.soItem}>
                      <Text style={styles.soItemName}>{tag.name}</Text>
                      <Text style={styles.soItemCount}>{tag.count.toLocaleString()}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={styles.tagsRow}>
                {selectedSkillTags.map((tag) => (
                  <Pressable key={tag} onPress={() => setSelectedSkillTags((p) => p.filter((x) => x !== tag))} style={styles.tag}>
                    <Text style={styles.tagText}>#{tag} ✕</Text>
                  </Pressable>
                ))}
              </View>
              <Button title="Publish" loading={submittingPost} onPress={handleCreatePost} style={{ alignSelf: 'flex-end', backgroundColor: Brand.purple600 }} />
            </View>
          </Card>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll}>
          {FILTERS.map((f) => (
            <Pressable key={f.id} onPress={() => setActiveFilter(f.id)} style={[styles.filterChip, activeFilter === f.id && styles.filterChipActive]}>
              <Text style={[styles.filterText, activeFilter === f.id && styles.filterTextActive]}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={Brand.slate400} style={styles.searchIcon} />
          <TextInput value={searchQuery} onChangeText={setSearchQuery} placeholder="Search skills, people..." style={styles.searchInput} />
        </View>

        {trendingSkills.length > 0 && (
          <Card style={styles.trendingCard}>
            <Text style={styles.trendingTitle}>🔥 Trending Skills</Text>
            {trendingSkills.map(([name, count]) => (
              <View key={name} style={styles.trendRow}>
                <Text style={styles.trendName}>{name}</Text>
                <Text style={styles.trendCount}>{count} posts</Text>
              </View>
            ))}
          </Card>
        )}

        {loadingFeed ? (
          <ActivityIndicator size="large" color={Brand.indigo600} style={{ marginTop: 40 }} />
        ) : filteredPosts.length === 0 ? (
          <Card style={styles.empty}>
            <Text style={styles.emptyTitle}>No posts yet</Text>
            <Text style={styles.emptySub}>Be the first to share a skill with the community.</Text>
          </Card>
        ) : (
          filteredPosts.map((post) => {
            const postLikes = postLikesById[post.id] ?? [];
            const likedByMe = currentUserId ? postLikes.some((l) => l.user_id === currentUserId) : false;
            const bookmarked = bookmarks.some((b) => b.post_id === post.id);
            return (
              <CommunityPostCard
                key={post.id}
                post={post}
                likeCount={postLikes.length}
                likedByMe={likedByMe}
                bookmarkedByMe={bookmarked}
                isOwnPost={post.author_id === currentUserId}
                onLike={async () => {
                  if (!currentUserId) return;
                  await toggleCommunityPostLike(post.id, currentUserId);
                  loadFeedData();
                }}
                onBookmark={async () => {
                  if (!currentUserId) return;
                  await toggleCommunityPostBookmark(post.id, currentUserId);
                  loadFeedData();
                }}
                onMessage={() => {
                  if (!currentUserId || post.author_id === currentUserId) return;
                  setRequestTarget({ id: post.author_id, name: post.author?.full_name?.trim() || 'Member' });
                  setRequestModal(true);
                }}
                onShare={async () => {
                  await Clipboard.setStringAsync(`skillswap://profile/${post.author_id}`);
                  showToast('Profile link copied!');
                }}
                onAuthorPress={() => router.push(`/profile/${post.author_id}`)}
              />
            );
          })
        )}
      </ScrollView>

      <Modal visible={requestModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Message {requestTarget?.name}</Text>
            <TextInput value={requestMessage} onChangeText={setRequestMessage} multiline style={styles.textarea} />
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="outline" onPress={() => setRequestModal(false)} style={{ flex: 1 }} />
              <Button
                title="Send Request"
                loading={requestLoading}
                style={{ flex: 1 }}
                onPress={async () => {
                  if (!currentUserId || !requestTarget) return;
                  try {
                    setRequestLoading(true);
                    const senderName = await messagesAPI.getProfileName(currentUserId);
                    await messagesAPI.createRequest({
                      sender_id: currentUserId,
                      sender_name: senderName,
                      receiver_id: requestTarget.id,
                      receiver_name: requestTarget.name,
                      message: requestMessage.trim() || null,
                      status: 'pending',
                    });
                    setRequestModal(false);
                    showToast(`Request sent to ${requestTarget.name}`);
                  } catch {
                    Alert.alert('Error', 'Could not send the request.');
                  } finally {
                    setRequestLoading(false);
                  }
                }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      <OnboardingModal
        visible={showOnboarding}
        onClose={() => setShowOnboarding(false)}
        onDismiss={() => setShowOnboarding(false)}
        onSaved={() => {
          setShowOnboarding(false);
          loadFeedData();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.pageBg },
  scroll: { paddingHorizontal: 16 },
  title: { fontSize: 32, fontWeight: '900', color: Brand.slate900, marginBottom: 16 },
  toast: { position: 'absolute', left: 16, right: 16, zIndex: 100, backgroundColor: Brand.emerald50, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#a7f3d0' },
  toastText: { color: Brand.emerald700, fontWeight: '800', textAlign: 'center' },
  bannedCard: { backgroundColor: Brand.rose50, borderColor: '#fecdd3', marginBottom: 12 },
  bannedTitle: { fontWeight: '800', color: Brand.rose700 },
  bannedSub: { fontSize: 13, color: Brand.rose600, marginTop: 4 },
  composerTeaser: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 28, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  teaserAvatar: { width: 44, height: 44, borderRadius: 22 },
  teaserAvatarFb: { width: 44, height: 44, borderRadius: 22, backgroundColor: Brand.indigo600, alignItems: 'center', justifyContent: 'center' },
  teaserAvatarText: { color: '#fff', fontWeight: '800' },
  teaserText: { flex: 1, color: Brand.slate500, fontWeight: '600' },
  composerCard: { padding: 0, overflow: 'hidden', marginBottom: 16 },
  composerHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, alignItems: 'flex-start' },
  composerTitle: { fontSize: 18, fontWeight: '800', color: Brand.slate900 },
  composerSub: { fontSize: 13, color: Brand.slate600, marginTop: 4 },
  composerBody: { padding: 16 },
  label: { fontSize: 11, fontWeight: '800', color: Brand.slate500, textTransform: 'uppercase', marginBottom: 8 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  typeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: Brand.slate100 },
  typeChipActive: { backgroundColor: Brand.slate900 },
  typeChipText: { fontSize: 12, fontWeight: '700', color: Brand.slate600 },
  typeChipTextActive: { color: '#fff' },
  textarea: { borderWidth: 2, borderColor: Brand.slate100, borderRadius: 16, padding: 12, minHeight: 100, textAlignVertical: 'top', marginBottom: 12 },
  skillRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  skillInput: { flex: 1, borderWidth: 2, borderColor: Brand.slate100, borderRadius: 12, padding: 10 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  tag: { backgroundColor: Brand.slate50, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  tagText: { fontWeight: '700', fontSize: 12 },
  soDropdown: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: Brand.slate200, marginBottom: 10, overflow: 'hidden' },
  soDropdownHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: Brand.amber50, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  soDropdownTitle: { fontSize: 11, fontWeight: '800', color: Brand.amber600, textTransform: 'uppercase' },
  soItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  soItemName: { fontWeight: '800', color: Brand.slate900, fontSize: 14 },
  soItemCount: { fontSize: 11, color: Brand.slate500 },
  filtersScroll: { marginBottom: 12 },
  filterChip: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.7)', marginRight: 8 },
  filterChipActive: { backgroundColor: Brand.slate900 },
  filterText: { fontWeight: '800', fontSize: 13, color: Brand.slate600 },
  filterTextActive: { color: '#fff' },
  searchWrap: { position: 'relative', marginBottom: 16 },
  searchIcon: { position: 'absolute', left: 14, top: 14, zIndex: 1 },
  searchInput: { backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 999, paddingVertical: 12, paddingLeft: 40, paddingRight: 16, borderWidth: 1, borderColor: Brand.slate200 },
  trendingCard: { marginBottom: 16 },
  trendingTitle: { fontWeight: '900', fontSize: 16, marginBottom: 12 },
  trendRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  trendName: { fontWeight: '700', color: Brand.indigo600 },
  trendCount: { color: Brand.slate500, fontSize: 13 },
  empty: { alignItems: 'center', padding: 32 },
  emptyTitle: { fontWeight: '800', fontSize: 18 },
  emptySub: { color: Brand.slate500, marginTop: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
  modalCard: { maxWidth: 400, alignSelf: 'center', width: '100%' },
  modalTitle: { fontWeight: '900', fontSize: 18, marginBottom: 12 },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 12 },
});
