import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { adminDeleteCommunityPost, loadCommunityPosts, type CommunityPostRecord } from '@/services/api/communityPosts';
import { supabase } from '@/services/supabase/client';

type AdminTab = 'overview' | 'users' | 'posts';

export function AdminScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [postsSearch, setPostsSearch] = useState('');

  const loadAdminData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      if (!authUser) {
        setError('You must be logged in.');
        return;
      }
      const { data: adminProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', authUser.id)
        .single();
      if (!adminProfile || adminProfile.role !== 'admin') {
        setError('You do not have permission to access the admin dashboard.');
        return;
      }
      const { data: usersData } = await supabase
        .from('profiles')
        .select('id, full_name, role, status, plan, is_verified, created_at')
        .order('created_at', { ascending: false });
      setUsers(usersData ?? []);
      const postsResult = await loadCommunityPosts();
      if (!postsResult.error) setPosts(postsResult.data ?? []);
    } catch {
      setError('Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const stats = useMemo(
    () => ({
      users: users.length,
      active: users.filter((u) => u.status === 'active').length,
      banned: users.filter((u) => u.status === 'banned').length,
      posts: posts.length,
    }),
    [users, posts]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => (u.full_name || '').toLowerCase().includes(q) || u.id.includes(q));
  }, [users, userSearch]);

  const filteredPosts = useMemo(() => {
    const q = postsSearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((p) => p.content.toLowerCase().includes(q));
  }, [posts, postsSearch]);

  const toggleUserStatus = async (user: any) => {
    const next = user.status === 'banned' ? 'active' : 'banned';
    const { error: err } = await supabase.from('profiles').update({ status: next }).eq('id', user.id);
    if (err) Alert.alert('Error', err.message);
    else loadAdminData();
  };

  const deletePost = async (postId: string) => {
    Alert.alert('Delete post', 'Remove this community post?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await adminDeleteCommunityPost(postId);
          loadAdminData();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Brand.indigo600} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centered, { padding: 24, paddingTop: insets.top }]}>
        <Text style={styles.errorTitle}>Admin Access Denied</Text>
        <Text style={styles.errorBody}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>Admin Dashboard</Text>
        <Text style={styles.sub}>Platform management</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={{ paddingHorizontal: 16 }}>
        {(['overview', 'users', 'posts'] as AdminTab[]).map((tab) => (
          <Pressable key={tab} onPress={() => setActiveTab(tab)} style={[styles.tab, activeTab === tab && styles.tabActive]}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
        {activeTab === 'overview' && (
          <View style={styles.statGrid}>
            <Card style={styles.statCard}>
              <Text style={styles.statVal}>{stats.users}</Text>
              <Text style={styles.statLbl}>Total Users</Text>
            </Card>
            <Card style={styles.statCard}>
              <Text style={styles.statVal}>{stats.active}</Text>
              <Text style={styles.statLbl}>Active</Text>
            </Card>
            <Card style={styles.statCard}>
              <Text style={[styles.statVal, { color: Brand.rose600 }]}>{stats.banned}</Text>
              <Text style={styles.statLbl}>Banned</Text>
            </Card>
            <Card style={styles.statCard}>
              <Text style={styles.statVal}>{stats.posts}</Text>
              <Text style={styles.statLbl}>Posts</Text>
            </Card>
          </View>
        )}

        {activeTab === 'users' && (
          <>
            <TextInput value={userSearch} onChangeText={setUserSearch} placeholder="Search users..." style={styles.search} />
            {filteredUsers.map((user) => (
              <Card key={user.id} style={styles.rowCard}>
                <Text style={styles.rowTitle}>{user.full_name || 'Unnamed'}</Text>
                <Text style={styles.rowSub}>{user.role} · {user.plan} · {user.status}</Text>
                <Button
                  title={user.status === 'banned' ? 'Unban' : 'Ban'}
                  variant="outline"
                  size="sm"
                  onPress={() => toggleUserStatus(user)}
                  style={{ marginTop: 8, alignSelf: 'flex-start' }}
                />
              </Card>
            ))}
          </>
        )}

        {activeTab === 'posts' && (
          <>
            <TextInput value={postsSearch} onChangeText={setPostsSearch} placeholder="Search posts..." style={styles.search} />
            {filteredPosts.map((post) => (
              <Card key={post.id} style={styles.rowCard}>
                <Text style={styles.rowTitle} numberOfLines={2}>{post.content}</Text>
                <Text style={styles.rowSub}>{post.post_type} · {post.author?.full_name}</Text>
                <Button title="Delete post" size="sm" onPress={() => deletePost(post.id)} style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: Brand.rose600 }} />
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { padding: 16, backgroundColor: Brand.slate900 },
  title: { fontSize: 26, fontWeight: '900', color: '#fff' },
  sub: { color: Brand.slate400, marginTop: 4 },
  errorTitle: { fontSize: 22, fontWeight: '900' },
  errorBody: { textAlign: 'center', color: Brand.slate600, marginTop: 8 },
  tabs: { maxHeight: 48, backgroundColor: '#fff' },
  tab: { paddingHorizontal: 16, paddingVertical: 12, marginRight: 8 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: Brand.indigo600 },
  tabText: { fontWeight: '700', color: Brand.slate500, textTransform: 'capitalize' },
  tabTextActive: { color: Brand.indigo600 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statCard: { width: '47%', alignItems: 'center' },
  statVal: { fontSize: 28, fontWeight: '900', color: Brand.indigo600 },
  statLbl: { fontSize: 12, fontWeight: '800', color: Brand.slate500, marginTop: 4, textTransform: 'uppercase' },
  search: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: Brand.slate200, padding: 12, marginBottom: 12 },
  rowCard: { marginBottom: 12 },
  rowTitle: { fontWeight: '800', fontSize: 15 },
  rowSub: { color: Brand.slate500, fontSize: 12, marginTop: 4, textTransform: 'capitalize' },
});
