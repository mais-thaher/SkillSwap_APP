import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { BRAND_ASSETS } from '@/constants/brandAssets';
import { formatPostTime, getPostTypeLabel, getPostTypeStyle } from '@/lib/postUtils';
import type { CommunityPostRecord } from '@/services/api/communityPosts';

type Props = {
  post: CommunityPostRecord;
  likeCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  isOwnPost: boolean;
  onLike: () => void;
  onBookmark: () => void;
  onMessage: () => void;
  onShare: () => void;
  onAuthorPress: () => void;
};

export function CommunityPostCard({
  post,
  likeCount,
  likedByMe,
  bookmarkedByMe,
  isOwnPost,
  onLike,
  onBookmark,
  onMessage,
  onShare,
  onAuthorPress,
}: Props) {
  const displayName = post.author?.full_name?.trim() || 'SkillSwap Member';
  const typeStyle = getPostTypeStyle(post.post_type);

  return (
    <Card style={styles.card}>
      <View style={[styles.stripe, { backgroundColor: typeStyle.stripe }]} />
      <Pressable onPress={onAuthorPress} style={styles.header}>
        {post.author?.avatar_url ? (
          <Image source={{ uri: post.author.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarFallback}>
            <Image source={BRAND_ASSETS.iconSquare} style={styles.avatarLogo} contentFit="cover" />
          </View>
        )}
        <View style={styles.headerText}>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.time}>{formatPostTime(post.created_at)}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: typeStyle.bg }]}>
          <Text style={[styles.badgeText, { color: typeStyle.text }]}>
            {getPostTypeLabel(post.post_type)}
          </Text>
        </View>
      </Pressable>

      <Text style={styles.content}>{post.content}</Text>

      {post.skill_tags && post.skill_tags.length > 0 && (
        <View style={styles.tags}>
          {post.skill_tags.map((tag) => (
            <View key={tag} style={styles.tag}>
              <Text style={styles.tagText}>#{tag}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.actions}>
        <Pressable onPress={onLike} style={styles.actionBtn}>
          <Ionicons
            name={likedByMe ? 'heart' : 'heart-outline'}
            size={20}
            color={likedByMe ? '#e11d48' : Brand.slate500}
          />
          <Text style={[styles.actionText, likedByMe && { color: '#e11d48' }]}>{likeCount}</Text>
        </Pressable>
        {!isOwnPost && (
          <Pressable onPress={onMessage} style={styles.actionBtn}>
            <Ionicons name="chatbubble-outline" size={20} color={Brand.slate500} />
            <Text style={styles.actionText}>Message</Text>
          </Pressable>
        )}
        <Pressable onPress={onBookmark} style={styles.actionBtn}>
          <Ionicons
            name={bookmarkedByMe ? 'bookmark' : 'bookmark-outline'}
            size={20}
            color={bookmarkedByMe ? '#d97706' : Brand.slate500}
          />
        </Pressable>
        <Pressable onPress={onShare} style={styles.actionBtn}>
          <Ionicons name="share-outline" size={20} color={Brand.slate500} />
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', marginBottom: 16, paddingTop: 20 },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Brand.white,
    borderWidth: 1,
    borderColor: Brand.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLogo: { width: 36, height: 36, borderRadius: 18 },
  headerText: { flex: 1 },
  name: { fontWeight: '800', fontSize: 16, color: Brand.slate900 },
  time: { fontSize: 12, color: Brand.slate500, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  content: { fontSize: 15, lineHeight: 22, color: Brand.slate700, fontWeight: '500' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  tag: {
    backgroundColor: '#eef2ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  tagText: { color: Brand.indigo600, fontWeight: '700', fontSize: 12 },
  actions: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Brand.slate100,
  },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { fontSize: 13, fontWeight: '700', color: Brand.slate500 },
});
