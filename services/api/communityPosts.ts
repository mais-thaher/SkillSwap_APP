// src/services/api/communityPosts.ts

import { supabase } from '../supabase/client';
import { messagesAPI } from './messages';
import { notificationsAPI } from './notifications';

export type CommunityPostType = 'offer' | 'learn' | 'collab' | 'general';

export type CommunityPostAuthor = {
  full_name: string | null;
  avatar_url: string | null;
};

export type CommunityPostRecord = {
  id: string;
  content: string;
  author_id: string;
  post_type: CommunityPostType;
  skill_tags: string[] | null;
  created_at: string;
  author: CommunityPostAuthor | null;
};

export type CommunityPostLikeRecord = {
  post_id: string;
  user_id: string;
};

const db = supabase as any;

export const getCurrentUserId = async () => {
  const { getAuthUser } = await import('@/lib/auth');
  const user = await getAuthUser();
  return user?.id ?? null;
};

export const loadCommunityPosts = async () => {
  const { data, error } = await db
    .from('community_posts')
    .select(
      'id, content, author_id, post_type, skill_tags, created_at, author:profiles!community_posts_author_id_fkey(full_name, avatar_url)'
    )
    .order('created_at', { ascending: false });

  return {
    data: (data ?? []) as CommunityPostRecord[],
    error,
  };
};

export const loadPostsLikes = async (postIds: string[]) => {
  if (postIds.length === 0) {
    return { data: [] as CommunityPostLikeRecord[], error: null };
  }

  const { data, error } = await db
    .from('community_post_likes')
    .select('post_id, user_id')
    .in('post_id', postIds);

  return {
    data: (data ?? []) as CommunityPostLikeRecord[],
    error,
  };
};

export const loadMyPosts = async (userId: string) => {
  const { data, error } = await db
    .from('community_posts')
    .select(
      'id, content, author_id, post_type, skill_tags, created_at, author:profiles!community_posts_author_id_fkey(full_name, avatar_url)'
    )
    .eq('author_id', userId)
    .order('created_at', { ascending: false });

  const posts = (data ?? []) as CommunityPostRecord[];
  const likesResult = await loadPostsLikes(posts.map((post) => post.id));

  return {
    data: posts,
    likes: likesResult.data,
    error: error ?? likesResult.error,
  };
};

export const loadLikedPosts = async (userId: string) => {
  const { data: likesData, error: likesError } = await db
    .from('community_post_likes')
    .select('post_id, user_id')
    .eq('user_id', userId)
    .order('post_id', { ascending: false });

  if (likesError) {
    return {
      data: [] as CommunityPostRecord[],
      likes: [] as CommunityPostLikeRecord[],
      error: likesError,
    };
  }

  const likedPostIds: string[] = Array.from(
    new Set(((likesData ?? []) as CommunityPostLikeRecord[]).map((row) => row.post_id))
  );

  if (likedPostIds.length === 0) {
    return {
      data: [] as CommunityPostRecord[],
      likes: [] as CommunityPostLikeRecord[],
      error: null,
    };
  }

  const { data: postsData, error: postsError } = await db
    .from('community_posts')
    .select(
      'id, content, author_id, post_type, skill_tags, created_at, author:profiles!community_posts_author_id_fkey(full_name, avatar_url)'
    )
    .in('id', likedPostIds)
    .order('created_at', { ascending: false });

  const likesResult = await loadPostsLikes(likedPostIds);

  return {
    data: (postsData ?? []) as CommunityPostRecord[],
    likes: likesResult.data,
    error: postsError ?? likesResult.error,
  };
};

export const createCommunityPost = async ({
  authorId,
  content,
  postType,
  skillTags,
}: {
  authorId: string;
  content: string;
  postType: CommunityPostType;
  skillTags: string[];
}) => {
  await messagesAPI.assertCurrentUserCanInteract();

  const { data, error } = await db
    .from('community_posts')
    .insert({
      author_id: authorId,
      content,
      post_type: postType,
      skill_tags: skillTags,
    })
    .select()
    .single();

  if (!error) {
    try {
      const authorName = await messagesAPI.getProfileName(authorId);
      await notificationsAPI.createNotification({
        recipient_id: null, // Global notification
        title: 'New Post Published',
        body: 'A new post has been published',
        reference_type: 'post_published',
        reference_id: data?.id,
      });
    } catch (notifyErr) {
      console.warn('[communityPosts] Post notification failed:', notifyErr);
    }
  }

  return { data, error };
};

export const toggleCommunityPostLike = async (postId: string, userId: string) => {
  const { data: existingLike, error: existingError } = await db
    .from('community_post_likes')
    .select('post_id, user_id')
    .eq('post_id', postId)
    .eq('user_id', userId)
    .maybeSingle();

  if (existingError) {
    return { error: existingError, liked: false };
  }

  if (existingLike) {
    const { error } = await db
      .from('community_post_likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);

    return { error, liked: false };
  }

  const { error } = await db.from('community_post_likes').insert({
    post_id: postId,
    user_id: userId,
  });

  if (error) {
    return { error, liked: false };
  }

  const { data: postRow, error: authorLookupError } = await db
    .from('community_posts')
    .select('author_id')
    .eq('id', postId)
    .maybeSingle();

  if (!authorLookupError && postRow?.author_id && postRow.author_id !== userId) {
    try {
      const likerName = await messagesAPI.getProfileName(userId);
      await notificationsAPI.createNotification({
        recipient_id: postRow.author_id,
        title: 'New like on your post',
        body: `${likerName} liked one of your community posts.`,
        reference_type: 'community_post',
        reference_id: postId,
      });
    } catch (notifyErr) {
      console.warn('[communityPosts] Like notification failed:', notifyErr);
    }
  }

  return { error: null, liked: true };
};

export const loadBookmarkedPosts = async (userId: string) => {
  const { data: bookmarksData, error: bookmarksError } = await db
    .from('community_post_bookmarks')
    .select('post_id, user_id')
    .eq('user_id', userId)
    .order('post_id', { ascending: false });

  if (bookmarksError) {
    return {
      data: [] as CommunityPostRecord[],
      bookmarks: [] as { post_id: string; user_id: string }[],
      error: bookmarksError,
    };
  }

  const bookmarkedPostIds = Array.from(new Set((bookmarksData ?? []).map((row: any) => row.post_id)));

  if (bookmarkedPostIds.length === 0) {
    return {
      data: [] as CommunityPostRecord[],
      bookmarks: [] as { post_id: string; user_id: string }[],
      error: null,
    };
  }

  const { data: postsData, error: postsError } = await db
    .from('community_posts')
    .select(
      'id, content, author_id, post_type, skill_tags, created_at, author:profiles!community_posts_author_id_fkey(full_name, avatar_url)'
    )
    .in('id', bookmarkedPostIds)
    .order('created_at', { ascending: false });

  return {
    data: (postsData ?? []) as CommunityPostRecord[],
    bookmarks: bookmarksData as { post_id: string; user_id: string }[],
    error: postsError,
  };
};

export const toggleCommunityPostBookmark = async (postId: string, userId: string) => {
  const { data: existingBookmark, error: existingError } = await db
    .from('community_post_bookmarks')
    .select('post_id, user_id')
    .eq('post_id', postId)
    .eq('user_id', userId)
    .maybeSingle();

  if (existingError) {
    return { error: existingError, bookmarked: false };
  }

  if (existingBookmark) {
    const { error } = await db
      .from('community_post_bookmarks')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);

    return { error, bookmarked: false };
  }

  const { error } = await db.from('community_post_bookmarks').insert({
    post_id: postId,
    user_id: userId,
  });

  return { error, bookmarked: !error };
};

export const deleteCommunityPost = async (postId: string, userId?: string) => {
  if (userId) {
    const { error } = await db
      .from('community_posts')
      .delete()
      .eq('id', postId)
      .eq('author_id', userId);

    return { error };
  }

  const { error } = await db.from('community_posts').delete().eq('id', postId);
  return { error };
};

// Admin RPC wrapper - calls a Postgres function `admin_delete_community_post(p_post_id uuid)`
// Server-side function should verify the caller is an admin (via profiles table) and perform the delete.
export const adminDeleteCommunityPost = async (postId: string) => {
  return db.rpc('admin_delete_community_post', { p_post_id: postId });
};
