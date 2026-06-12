import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { BRAND_ASSETS } from '@/constants/brandAssets';
import { formatPostTime, getPostTypeLabel, getPostTypeStyle } from '@/lib/postUtils';
import {
    deleteCommunityPost,
    getCurrentUserId,
    loadBookmarkedPosts,
    loadLikedPosts,
    loadMyPosts,
    toggleCommunityPostBookmark,
    toggleCommunityPostLike,
    type CommunityPostRecord,
} from '@/services/api/communityPosts';

type Mode = 'create' | 'liked' | 'saved';

const TITLES: Record<Mode, { badge: string; title: string; sub: string }> = {
  create: {
    badge: 'Your Dashboard',
    title: 'Manage Your Posts',
    sub: 'Track, edit, or remove your contributions to the SkillSwap community.',
  },
  liked: {
    badge: 'Saved Interactions',
    title: 'Liked Posts',
    sub: 'Posts you have appreciated in the community feed.',
  },
  saved: {
    badge: 'Bookmarks',
    title: 'Saved Posts',
    sub: 'Posts you bookmarked to revisit later.',
  },
};

export function CommunityPostsScreen({ mode }: { mode: Mode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const meta = TITLES[mode];
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [userId, setUserId] = useState<string | null>(null);

  const loadPageData = useCallback(async () => {
    try {
      setLoading(true);
      const uid = await getCurrentUserId();
      setUserId(uid);
      if (!uid) {
        setPosts([]);
        return;
      }
      let result;
      if (mode === 'create') result = await loadMyPosts(uid);
      else if (mode === 'liked') result = await loadLikedPosts(uid);
      else result = await loadBookmarkedPosts(uid);
      if (result.error) {
        setErrorMessage('Could not load posts right now.');
        return;
      }
      setPosts(Array.isArray(result.data) ? result.data : []);
      setErrorMessage('');
    } catch {
      setErrorMessage('Could not load the page right now.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    loadPageData();
  }, [loadPageData]);

  const handleDelete = (postId: string) => {
    Alert.alert('Delete post', 'Remove this post permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!userId) return;
          await deleteCommunityPost(postId, userId);
          loadPageData();
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadPageData} />}>
      <Card style={styles.headerCard}>
        <View style={styles.badge}>
          <Ionicons name="person" size={14} color={Brand.indigo600} />
          <Text style={styles.badgeText}>{meta.badge}</Text>
        </View>
        <Text style={styles.title}>{meta.title}</Text>
        <Text style={styles.sub}>{meta.sub}</Text>
        <Button title="Back to Community Feed" size="sm" onPress={() => router.push('/(tabs)/dashboard')} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
      </Card>

      {loading ? (
        <ActivityIndicator color={Brand.indigo600} style={{ marginTop: 40 }} />
      ) : errorMessage ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </Card>
      ) : posts.length === 0 ? (
        <Card style={styles.empty}>
          <Ionicons name="document-text-outline" size={40} color={Brand.slate400} />
          <Text style={styles.emptyTitle}>No posts found</Text>
          <Button title="Start sharing now" variant="outline" onPress={() => router.push('/(tabs)/dashboard')} style={{ marginTop: 12 }} />
        </Card>
      ) : (
        posts.map((post) => {
          const displayName = post.author?.full_name?.trim() || 'SkillSwap Member';
          const typeStyle = getPostTypeStyle(post.post_type);
          return (
            <Card key={post.id} style={styles.postCard}>
              <View style={styles.postHeader}>
                <View style={styles.avatarFb}>
                  <View style={styles.avatarLogoWrap}>
                    <Image source={BRAND_ASSETS.iconSquare} style={styles.avatarLogo} contentFit="cover" />
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.postName}>{displayName}</Text>
                  <Text style={styles.postTime}>{formatPostTime(post.created_at)}</Text>
                </View>
                <View style={[styles.typePill, { backgroundColor: typeStyle.bg }]}>
                  <Text style={[styles.typePillText, { color: typeStyle.text }]}>{getPostTypeLabel(post.post_type)}</Text>
                </View>
              </View>
              <Text style={styles.postContent}>{post.content}</Text>
              {post.skill_tags?.map((tag) => (
                <Text key={tag} style={styles.tag}>#{tag}</Text>
              ))}
              <View style={styles.postActions}>
                {mode === 'create' && (
                  <Button title="Delete" size="sm" onPress={() => handleDelete(post.id)} style={{ backgroundColor: Brand.rose600 }} />
                )}
                {mode === 'liked' && userId && (
                  <Button
                    title="Unlike"
                    variant="outline"
                    size="sm"
                    onPress={async () => {
                      await toggleCommunityPostLike(post.id, userId);
                      loadPageData();
                    }}
                  />
                )}
                {mode === 'saved' && userId && (
                  <Button
                    title="Remove bookmark"
                    variant="outline"
                    size="sm"
                    onPress={async () => {
                      await toggleCommunityPostBookmark(post.id, userId);
                      loadPageData();
                    }}
                  />
                )}
              </View>
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.pageBg },
  headerCard: { marginBottom: 16 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#eef2ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800', color: Brand.indigo600 },
  title: { fontSize: 28, fontWeight: '900', marginTop: 12 },
  sub: { color: Brand.slate600, marginTop: 8, lineHeight: 20 },
  errorCard: { backgroundColor: Brand.rose50 },
  errorText: { color: Brand.rose600, fontWeight: '700' },
  empty: { alignItems: 'center', padding: 32 },
  emptyTitle: { fontWeight: '800', marginTop: 12, fontSize: 18 },
  postCard: { marginBottom: 12 },
  postHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  avatarFb: { width: 48, height: 48, borderRadius: 14, backgroundColor: Brand.white, borderWidth: 1, borderColor: Brand.slate200, alignItems: 'center', justifyContent: 'center' },
  avatarLogoWrap: { width: 36, height: 36, borderRadius: 10, overflow: 'hidden' },
  avatarLogo: { width: '100%', height: '100%' },
  postName: { fontWeight: '800' },
  postTime: { fontSize: 12, color: Brand.slate500 },
  typePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  typePillText: { fontSize: 10, fontWeight: '800' },
  postContent: { fontSize: 15, lineHeight: 22, color: Brand.slate700 },
  tag: { color: Brand.indigo600, fontWeight: '700', marginTop: 8 },
  postActions: { marginTop: 12, alignSelf: 'flex-start' },
});
