import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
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

type AdminTab = 'overview' | 'users' | 'posts' | 'skills' | 'flags' | 'ai' | 'premium' | 'audit';

const TAB_LIST: { id: AdminTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'grid-outline' },
  { id: 'users', label: 'Users', icon: 'people-outline' },
  { id: 'posts', label: 'Posts', icon: 'document-text-outline' },
  { id: 'skills', label: 'Skills', icon: 'code-slash-outline' },
  { id: 'flags', label: 'Features', icon: 'flag-outline' },
  { id: 'ai', label: 'AI Search', icon: 'flash-outline' },
  { id: 'premium', label: 'Premium', icon: 'diamond-outline' },
  { id: 'audit', label: 'Audit', icon: 'time-outline' },
];

type SkillRow = { id: string; name: string; category: string; status: string; created_at: string };
type PremiumRequestRow = { id: string; user_id: string; status: string; created_at: string; profiles?: { full_name: string | null } | { full_name: string | null }[] };
type UserPlan = 'free' | 'requested' | 'premium';
type UserRole = 'user' | 'admin';
type UserStatus = 'active' | 'banned';
type ProfileRow = {
  id: string;
  full_name: string | null;
  role: UserRole;
  status: UserStatus;
  plan: UserPlan;
  is_verified: boolean;
  created_at: string | null;
  premium_started_at?: string | null;
  premium_expires_at?: string | null;
};
type FeatureFlagRow = {
  id: string;
  feature_key: string;
  feature_name: string;
  description?: string | null;
  category?: string;
  is_enabled: boolean;
  required_plan: string;
  disabled_message?: string | null;
  premium_message?: string | null;
  locked_value?: string | null;
};

type AiSettingsRow = {
  id: string;
  is_enabled: boolean;
  allowed_plan: string;
  require_completed_profile: boolean;
  min_rating: number;
  min_completed_sessions: number;
  max_candidates: number;
  max_results: number;
  daily_search_limit: number;
  search_credit_renewal: 'daily' | 'weekly' | 'monthly';
  ai_weight: number;
  model_name: string;
};

type AiEventRow = {
  id: string;
  query: string;
  candidate_count: number;
  result_count: number;
  status: string;
  error_message?: string | null;
  latency_ms?: number | null;
  created_at: string;
};

export function AdminScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [postsSearch, setPostsSearch] = useState('');

  // Skills state
  const [pendingSkills, setPendingSkills] = useState<SkillRow[]>([]);
  const [allSkills, setAllSkills] = useState<SkillRow[]>([]);
  const [skillsSearch, setSkillsSearch] = useState('');
  const [skillsFilter, setSkillsFilter] = useState<'all' | 'pending' | 'active' | 'rejected'>('all');

  // Feature flags state
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagRow[]>([]);
  const [savingFeatureId, setSavingFeatureId] = useState<string | null>(null);
  const [flagsSuccess, setFlagsSuccess] = useState('');

  // AI settings state
  const [aiSettings, setAiSettings] = useState<AiSettingsRow | null>(null);
  const [aiEvents, setAiEvents] = useState<AiEventRow[]>([]);
  const [savingAiSettings, setSavingAiSettings] = useState(false);

  // Premium requests state
  const [premiumRequests, setPremiumRequests] = useState<PremiumRequestRow[]>([]);
  const [premiumFilter, setPremiumFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');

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

      const [usersRes, skillsRes, flagsRes, premiumRes, aiSettingsRes, aiEventsRes] = await Promise.all([
        supabase.from('profiles').select('id, full_name, role, status, plan, is_verified, created_at, premium_started_at, premium_expires_at').order('created_at', { ascending: false }),
        supabase.from('skills').select('id, name, category, status, created_at').order('created_at', { ascending: false }),
        supabase.from('platform_feature_flags').select('*').order('category', { ascending: true }),
        supabase.from('premium_requests').select('id, user_id, status, created_at, profiles:profiles!premium_requests_user_id_fkey(full_name)').order('created_at', { ascending: false }),
        supabase.from('ai_feature_settings').select('*').eq('feature_key', 'discover_ai_search').maybeSingle(),
        supabase.from('ai_search_events').select('*').order('created_at', { ascending: false }).limit(30),
      ]);

      setUsers((usersRes.data ?? []) as ProfileRow[]);
      setAllSkills(skillsRes.data ?? []);
      setPendingSkills((skillsRes.data ?? []).filter((s: SkillRow) => s.status === 'pending'));
      setFeatureFlags((flagsRes.data ?? []) as FeatureFlagRow[]);
      setPremiumRequests((premiumRes.data ?? []) as PremiumRequestRow[]);
      setAiSettings((aiSettingsRes.data ?? null) as AiSettingsRow | null);
      setAiEvents((aiEventsRes.data ?? []) as AiEventRow[]);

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
      pendingSkills: pendingSkills.length,
      premiumPending: premiumRequests.filter((r) => r.status === 'pending').length,
      premiumUsers: users.filter((u) => u.plan === 'premium').length,
      requestedPremiumUsers: users.filter((u) => u.plan === 'requested').length,
      premiumFeatures: featureFlags.filter((feature) => feature.required_plan === 'premium').length,
    }),
    [users, posts, pendingSkills, premiumRequests, featureFlags]
  );

  const premiumManagedUsers = useMemo(() => {
    return users
      .filter((user) => user.plan === 'requested' || user.plan === 'premium')
      .sort((a, b) => {
        if (a.plan === 'requested' && b.plan !== 'requested') return -1;
        if (a.plan !== 'requested' && b.plan === 'requested') return 1;

        return (
          new Date(b.premium_expires_at ?? b.created_at ?? 0).getTime() -
          new Date(a.premium_expires_at ?? a.created_at ?? 0).getTime()
        );
      });
  }, [users]);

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

  const filteredSkills = useMemo(() => {
    let list = skillsFilter === 'all' ? allSkills : allSkills.filter((s) => s.status === skillsFilter);
    const q = skillsSearch.trim().toLowerCase();
    if (q) list = list.filter((s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q));
    return list;
  }, [allSkills, skillsFilter, skillsSearch]);

  const filteredPremium = useMemo(() => {
    if (premiumFilter === 'all') return premiumRequests;
    return premiumRequests.filter((r) => r.status === premiumFilter);
  }, [premiumRequests, premiumFilter]);

  const toggleUserStatus = async (user: any) => {
    const next = user.status === 'banned' ? 'active' : 'banned';
    const { error: err } = await supabase.from('profiles').update({ status: next }).eq('id', user.id);
    if (err) Alert.alert('Error', err.message);
    else loadAdminData();
  };

  const updateUserRole = async (userId: string, role: UserRole) => {
    try {
      const { error: err } = await supabase.from('profiles').update({ role }).eq('id', userId);
      if (err) throw err;

      loadAdminData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update user role.');
    }
  };

  const deleteUser = async (userId: string, name: string) => {
    Alert.alert('Delete user', `Permanently delete "${name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error: rpcError } = await supabase.rpc('admin_delete_profile', {
              p_user_id: userId,
            });

            if (rpcError) {
              const { error: deleteError } = await supabase.from('profiles').delete().eq('id', userId);
              if (deleteError) throw deleteError;
            }

            loadAdminData();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Could not delete user.');
          }
        },
      },
    ]);
  };

  const updatePremiumUser = async (userId: string, plan: UserPlan) => {
    try {
      const nowIso = new Date().toISOString();
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 1);

      const payload =
        plan === 'premium'
          ? { plan, updated_at: nowIso, premium_started_at: nowIso, premium_expires_at: expiresAt.toISOString() }
          : { plan, updated_at: nowIso, premium_started_at: null, premium_expires_at: null };

      const { error: err } = await supabase.from('profiles').update(payload).eq('id', userId);
      if (err) throw err;

      loadAdminData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update premium status.');
    }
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

  // Skills actions
  const handleSkillAction = async (skillId: string, action: 'active' | 'rejected') => {
    const { error: err } = await supabase.from('skills').update({ status: action }).eq('id', skillId);
    if (err) Alert.alert('Error', err.message);
    else loadAdminData();
  };

  const handleDeleteSkill = (skillId: string, name: string) => {
    Alert.alert('Delete Skill', `Permanently delete "${name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error: err } = await supabase.from('skills').delete().eq('id', skillId);
          if (err) Alert.alert('Error', err.message);
          else loadAdminData();
        },
      },
    ]);
  };

  const updateFeature = async (featureId: string, changes: Partial<FeatureFlagRow>) => {
    try {
      setSavingFeatureId(featureId);
      const { error: updateError } = await supabase.rpc('admin_update_feature_flag', {
        p_feature_id: featureId,
        p_changes: changes,
      });
      if (updateError) throw updateError;
      const { data: updated } = await supabase.from('platform_feature_flags').select('*').eq('id', featureId).single();
      if (updated) {
        setFeatureFlags((prev) => prev.map((f) => (f.id === featureId ? (updated as FeatureFlagRow) : f)));
      }
      setFlagsSuccess('Feature updated successfully.');
      setTimeout(() => setFlagsSuccess(''), 3000);
    } catch {
      Alert.alert('Error', 'Could not update feature.');
    } finally {
      setSavingFeatureId(null);
    }
  };

  const updateAiSettings = async () => {
    if (!aiSettings) return;
    try {
      setSavingAiSettings(true);
      const { data, error } = await supabase.rpc('admin_update_ai_settings', {
        p_changes: {
          is_enabled: aiSettings.is_enabled,
          allowed_plan: aiSettings.allowed_plan,
          require_completed_profile: aiSettings.require_completed_profile,
          min_rating: Number(aiSettings.min_rating),
          min_completed_sessions: Number(aiSettings.min_completed_sessions),
          max_candidates: Number(aiSettings.max_candidates),
          max_results: Number(aiSettings.max_results),
          daily_search_limit: Number(aiSettings.daily_search_limit),
          search_credit_renewal: aiSettings.search_credit_renewal,
          ai_weight: Number(aiSettings.ai_weight),
          model_name: aiSettings.model_name,
        },
      });
      if (error) throw error;
      if (data) setAiSettings(data as AiSettingsRow);
      setFlagsSuccess('AI settings updated successfully.');
      setTimeout(() => setFlagsSuccess(''), 3000);
    } catch {
      Alert.alert('Error', 'Could not save AI settings.');
    } finally {
      setSavingAiSettings(false);
    }
  };

  const aiOverview = useMemo(() => {
    const successful = aiEvents.filter((e) => e.status === 'success').length;
    const failed = aiEvents.filter((e) => e.status === 'error').length;
    const averageLatency =
      aiEvents.length > 0
        ? Math.round(aiEvents.reduce((sum, e) => sum + Number(e.latency_ms ?? 0), 0) / aiEvents.length)
        : 0;
    return { total: aiEvents.length, successful, failed, averageLatency };
  }, [aiEvents]);

  // Premium request actions
  const handlePremiumAction = async (requestId: string, userId: string, action: 'approved' | 'rejected') => {
    try {
      await supabase.from('premium_requests').update({ status: action }).eq('id', requestId);
      if (action === 'approved') {
        await supabase.from('profiles').update({ plan: 'premium' }).eq('id', userId);
      }
      loadAdminData();
    } catch {
      Alert.alert('Error', `Failed to ${action} request.`);
    }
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
        <Ionicons name="shield" size={48} color={Brand.rose600} />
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
        {TAB_LIST.map((tab) => (
          <Pressable key={tab.id} onPress={() => setActiveTab(tab.id)} style={[styles.tab, activeTab === tab.id && styles.tabActive]}>
            <Ionicons name={tab.icon as any} size={16} color={activeTab === tab.id ? Brand.indigo600 : Brand.slate500} />
            <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>{tab.label}</Text>
            {tab.id === 'skills' && stats.pendingSkills > 0 && (
              <View style={styles.badge}><Text style={styles.badgeText}>{stats.pendingSkills}</Text></View>
            )}
            {tab.id === 'premium' && stats.premiumPending > 0 && (
              <View style={styles.badge}><Text style={styles.badgeText}>{stats.premiumPending}</Text></View>
            )}
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <View style={styles.statGrid}>
            <Card style={styles.statCard}>
              <Ionicons name="people" size={24} color={Brand.indigo600} />
              <Text style={styles.statVal}>{stats.users}</Text>
              <Text style={styles.statLbl}>Total Users</Text>
            </Card>
            <Card style={styles.statCard}>
              <Ionicons name="checkmark-circle" size={24} color={Brand.emerald500} />
              <Text style={[styles.statVal, { color: Brand.emerald600 }]}>{stats.active}</Text>
              <Text style={styles.statLbl}>Active</Text>
            </Card>
            <Card style={styles.statCard}>
              <Ionicons name="ban" size={24} color={Brand.rose600} />
              <Text style={[styles.statVal, { color: Brand.rose600 }]}>{stats.banned}</Text>
              <Text style={styles.statLbl}>Banned</Text>
            </Card>
            <Card style={styles.statCard}>
              <Ionicons name="document-text" size={24} color={Brand.purple600} />
              <Text style={styles.statVal}>{stats.posts}</Text>
              <Text style={styles.statLbl}>Posts</Text>
            </Card>
            <Card style={styles.statCard}>
              <Ionicons name="code-slash" size={24} color={Brand.amber600} />
              <Text style={[styles.statVal, { color: Brand.amber600 }]}>{stats.pendingSkills}</Text>
              <Text style={styles.statLbl}>Pending Skills</Text>
            </Card>
            <Card style={styles.statCard}>
              <Ionicons name="diamond" size={24} color={Brand.violet600} />
              <Text style={[styles.statVal, { color: Brand.violet600 }]}>{stats.premiumPending}</Text>
              <Text style={styles.statLbl}>Premium Requests</Text>
            </Card>
          </View>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <>
            <TextInput value={userSearch} onChangeText={setUserSearch} placeholder="Search users..." style={styles.search} />
            {filteredUsers.map((user) => (
              <Card key={user.id} style={styles.rowCard}>
                <View style={styles.rowHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{user.full_name || 'Unnamed'}</Text>
                    <Text style={styles.rowSub}>{user.role} · {user.plan} · {user.status}</Text>
                  </View>
                  {user.is_verified && <Ionicons name="shield-checkmark" size={18} color={Brand.indigo600} />}
                </View>
                <View style={styles.roleActions}>
                  <Button
                    title="User"
                    variant={user.role === 'user' ? 'primary' : 'outline'}
                    size="sm"
                    onPress={() => updateUserRole(user.id, 'user')}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Admin"
                    variant={user.role === 'admin' ? 'primary' : 'outline'}
                    size="sm"
                    onPress={() => updateUserRole(user.id, 'admin')}
                    style={{ flex: 1 }}
                  />
                </View>
                <Button
                  title={user.status === 'banned' ? 'Unban' : 'Ban'}
                  variant="outline"
                  size="sm"
                  onPress={() => toggleUserStatus(user)}
                  style={{ marginTop: 8, alignSelf: 'flex-start' }}
                />
                <Button
                  title="Delete"
                  variant="outline"
                  size="sm"
                  onPress={() => deleteUser(user.id, user.full_name || 'Unnamed')}
                  style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: Brand.rose50, borderColor: Brand.rose200 }}
                />
              </Card>
            ))}
          </>
        )}

        {/* Posts Tab */}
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

        {/* Skills Tab */}
        {activeTab === 'skills' && (
          <>
            <TextInput value={skillsSearch} onChangeText={setSkillsSearch} placeholder="Search skills..." style={styles.search} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {(['all', 'pending', 'active', 'rejected'] as const).map((f) => (
                <Pressable key={f} onPress={() => setSkillsFilter(f)} style={[styles.filterChip, skillsFilter === f && styles.filterChipActive]}>
                  <Text style={[styles.filterText, skillsFilter === f && styles.filterTextActive]}>
                    {f === 'all' ? `All (${allSkills.length})` : f === 'pending' ? `Pending (${pendingSkills.length})` : f}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {filteredSkills.map((skill) => (
              <Card key={skill.id} style={styles.rowCard}>
                <View style={styles.rowHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{skill.name}</Text>
                    <Text style={styles.rowSub}>{skill.category} · {skill.status}</Text>
                  </View>
                  <View style={[styles.statusDot, skill.status === 'active' ? styles.dotActive : skill.status === 'pending' ? styles.dotPending : styles.dotRejected]} />
                </View>
                <View style={styles.skillActions}>
                  {skill.status !== 'active' && (
                    <Button title="Approve" size="sm" onPress={() => handleSkillAction(skill.id, 'active')} style={{ backgroundColor: Brand.emerald600 }} />
                  )}
                  {skill.status !== 'rejected' && (
                    <Button title="Reject" size="sm" variant="outline" onPress={() => handleSkillAction(skill.id, 'rejected')} />
                  )}
                  <Pressable onPress={() => handleDeleteSkill(skill.id, skill.name)} style={styles.deleteBtn}>
                    <Ionicons name="trash-outline" size={18} color={Brand.rose600} />
                  </Pressable>
                </View>
              </Card>
            ))}
            {filteredSkills.length === 0 && (
              <Card style={{ alignItems: 'center', padding: 32 }}>
                <Ionicons name="search" size={32} color={Brand.slate400} />
                <Text style={{ color: Brand.slate500, marginTop: 8, fontWeight: '600' }}>No skills found</Text>
              </Card>
            )}
          </>
        )}

        {/* Feature Flags Tab */}
        {activeTab === 'flags' && (
          <Card>
            <Text style={styles.flagsTitle}>Feature Controls</Text>
            <Text style={styles.flagsDesc}>Enable, premium-gate, or lock platform features.</Text>
            {flagsSuccess ? (
              <View style={styles.flagsSuccess}>
                <Ionicons name="checkmark-circle" size={16} color={Brand.emerald700} />
                <Text style={{ color: Brand.emerald700, fontWeight: '700' }}>{flagsSuccess}</Text>
              </View>
            ) : null}
            {featureFlags.map((feature) => (
              <View key={feature.id} style={styles.flagRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.flagLabel}>{feature.feature_name}</Text>
                  <Text style={styles.rowSub}>{feature.feature_key} · {feature.category}</Text>
                </View>
                <Switch
                  value={feature.is_enabled}
                  disabled={savingFeatureId === feature.id}
                  onValueChange={(v) => updateFeature(feature.id, { is_enabled: v })}
                  trackColor={{ true: Brand.indigo600, false: Brand.slate200 }}
                />
              </View>
            ))}
          </Card>
        )}

        {activeTab === 'ai' && (
          <Card>
            <Text style={styles.flagsTitle}>AI Search Control</Text>
            <Text style={styles.flagsDesc}>Manage smart Discover search and usage visibility.</Text>
            {!aiSettings ? (
              <Text style={styles.rowSub}>AI settings are not ready. Run the AI Discover migration first.</Text>
            ) : (
              <>
                <View style={styles.statGrid}>
                  <View style={styles.statCard}>
                    <Text style={styles.statVal}>{aiSettings.is_enabled ? 'On' : 'Off'}</Text>
                    <Text style={styles.statLbl}>AI Status</Text>
                  </View>
                  <View style={styles.statCard}>
                    <Text style={styles.statVal}>{aiOverview.total}</Text>
                    <Text style={styles.statLbl}>Recent</Text>
                  </View>
                  <View style={styles.statCard}>
                    <Text style={styles.statVal}>{aiOverview.averageLatency}ms</Text>
                    <Text style={styles.statLbl}>Latency</Text>
                  </View>
                </View>
                <View style={styles.flagRow}>
                  <Text style={styles.flagLabel}>Enabled</Text>
                  <Switch
                    value={aiSettings.is_enabled}
                    onValueChange={(v) => setAiSettings({ ...aiSettings, is_enabled: v })}
                    trackColor={{ true: Brand.indigo600, false: Brand.slate200 }}
                  />
                </View>
                <View style={styles.flagRow}>
                  <Text style={styles.flagLabel}>Allowed plan: {aiSettings.allowed_plan}</Text>
                  <Pressable onPress={() => setAiSettings({ ...aiSettings, allowed_plan: aiSettings.allowed_plan === 'premium' ? 'free' : 'premium' })}>
                    <Text style={{ color: Brand.indigo600, fontWeight: '800' }}>Toggle</Text>
                  </Pressable>
                </View>
                <View style={styles.flagRow}>
                  <Text style={styles.flagLabel}>Daily search limit</Text>
                  <TextInput
                    value={String(aiSettings.daily_search_limit)}
                    onChangeText={(v) => setAiSettings({ ...aiSettings, daily_search_limit: Number(v) || 0 })}
                    keyboardType="numeric"
                    style={styles.aiInput}
                  />
                </View>
                <Button title={savingAiSettings ? 'Saving...' : 'Save AI Settings'} onPress={updateAiSettings} loading={savingAiSettings} style={{ marginTop: 12 }} />
                <Text style={[styles.flagsTitle, { marginTop: 20 }]}>Recent AI Searches</Text>
                {aiEvents.length === 0 ? (
                  <Text style={styles.rowSub}>No AI searches logged yet.</Text>
                ) : (
                  aiEvents.slice(0, 10).map((event) => (
                    <View key={event.id} style={styles.aiEventRow}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{event.query || 'Empty query'}</Text>
                      <Text style={styles.rowSub}>{event.status} · {event.result_count} results · {new Date(event.created_at).toLocaleString()}</Text>
                    </View>
                  ))
                )}
              </>
            )}
          </Card>
        )}

        {activeTab === 'audit' && (
          <Card style={{ alignItems: 'center', padding: 32 }}>
            <Ionicons name="time-outline" size={40} color={Brand.slate400} />
            <Text style={styles.flagsTitle}>Audit Logs</Text>
            <Text style={[styles.flagsDesc, { textAlign: 'center' }]}>
              Audit logs are not connected yet. Recommended later: store every admin action such as changing user plans,
              disabling features, suspending users, approving skills, and moderation decisions.
            </Text>
          </Card>
        )}

        {/* Premium Requests Tab */}
        {activeTab === 'premium' && (
          <>
            <View style={styles.premiumGrid}>
              <Card style={styles.premiumMetricCard}>
                <Ionicons name="diamond" size={22} color={Brand.violet600} />
                <Text style={styles.premiumMetricValue}>{stats.premiumUsers}</Text>
                <Text style={styles.premiumMetricLabel}>Premium Users</Text>
              </Card>
              <Card style={styles.premiumMetricCard}>
                <Ionicons name="time-outline" size={22} color={Brand.amber600} />
                <Text style={styles.premiumMetricValue}>{stats.requestedPremiumUsers}</Text>
                <Text style={styles.premiumMetricLabel}>Pending Requests</Text>
              </Card>
              <Card style={styles.premiumMetricCard}>
                <Ionicons name="sparkles" size={22} color={Brand.indigo600} />
                <Text style={styles.premiumMetricValue}>{stats.premiumFeatures}</Text>
                <Text style={styles.premiumMetricLabel}>Premium Features</Text>
              </Card>
              <Card style={styles.premiumMetricCard}>
                <Ionicons name="people" size={22} color={Brand.emerald600} />
                <Text style={styles.premiumMetricValue}>{stats.users - stats.premiumUsers}</Text>
                <Text style={styles.premiumMetricLabel}>Free Users</Text>
              </Card>
            </View>

            <Card style={styles.premiumPanel}>
              <View style={styles.premiumPanelHeader}>
                <View>
                  <Text style={styles.flagsTitle}>Premium Control</Text>
                  <Text style={styles.flagsDesc}>Manage Premium users and premium-only access like the web dashboard.</Text>
                </View>
              </View>

              <View style={styles.premiumList}>
                {premiumManagedUsers.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="diamond-outline" size={32} color={Brand.slate400} />
                    <Text style={styles.emptyStateTitle}>No Premium users or pending requests yet.</Text>
                  </View>
                ) : (
                  premiumManagedUsers.map((user) => (
                    <View key={user.id} style={styles.premiumRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{user.full_name || 'Unnamed user'}</Text>
                        <Text style={styles.rowSub}>
                          {user.plan === 'requested'
                            ? 'Waiting for admin approval'
                            : user.premium_expires_at
                              ? `Ends ${new Date(user.premium_expires_at).toLocaleDateString()}`
                              : 'No expiry date set'}
                        </Text>
                        <Text style={[styles.rowSub, { marginTop: 2 }]}>Started: {user.premium_started_at ? new Date(user.premium_started_at).toLocaleDateString() : '—'}</Text>
                      </View>
                      <View style={[styles.statusDot, user.plan === 'premium' ? styles.dotActive : styles.dotPending]} />
                      <View style={styles.premiumActionsColumn}>
                        <Card style={styles.premiumPlanPill}>
                          <Text style={styles.premiumPlanText}>{user.plan}</Text>
                        </Card>
                        <View style={styles.premiumActions}>
                          {user.plan === 'requested' && (
                            <Button title="Approve" size="sm" onPress={() => updatePremiumUser(user.id, 'premium')} style={{ flex: 1, backgroundColor: Brand.emerald600 }} />
                          )}
                          {user.plan === 'premium' && (
                            <Button title="Set Free" size="sm" variant="outline" onPress={() => updatePremiumUser(user.id, 'free')} style={{ flex: 1 }} />
                          )}
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { padding: 16, backgroundColor: Brand.slate900 },
  title: { fontSize: 26, fontWeight: '900', color: '#fff' },
  sub: { color: Brand.slate400, marginTop: 4 },
  errorTitle: { fontSize: 22, fontWeight: '900', marginTop: 8 },
  errorBody: { textAlign: 'center', color: Brand.slate600, marginTop: 8 },
  tabs: { maxHeight: 48, backgroundColor: '#fff' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 12, marginRight: 4 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: Brand.indigo600 },
  tabText: { fontWeight: '700', color: Brand.slate500, textTransform: 'capitalize', fontSize: 13 },
  tabTextActive: { color: Brand.indigo600 },
  badge: { backgroundColor: Brand.rose600, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statCard: { width: '47%', alignItems: 'center', gap: 8 },
  statVal: { fontSize: 28, fontWeight: '900', color: Brand.indigo600 },
  statLbl: { fontSize: 12, fontWeight: '800', color: Brand.slate500, textTransform: 'uppercase' },
  search: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: Brand.slate200, padding: 12, marginBottom: 12 },
  rowCard: { marginBottom: 12 },
  rowHeader: { flexDirection: 'row', alignItems: 'center' },
  rowTitle: { fontWeight: '800', fontSize: 15 },
  rowSub: { color: Brand.slate500, fontSize: 12, marginTop: 4, textTransform: 'capitalize' },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', marginRight: 8, borderWidth: 1, borderColor: Brand.slate200 },
  filterChipActive: { backgroundColor: Brand.slate900, borderColor: Brand.slate900 },
  filterText: { fontWeight: '800', fontSize: 12, color: Brand.slate600, textTransform: 'capitalize' },
  filterTextActive: { color: '#fff' },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  dotActive: { backgroundColor: Brand.emerald500 },
  dotPending: { backgroundColor: Brand.amber600 },
  dotRejected: { backgroundColor: Brand.rose600 },
  skillActions: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  roleActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  deleteBtn: { padding: 8, borderRadius: 8, backgroundColor: Brand.rose50 },
  flagsTitle: { fontSize: 18, fontWeight: '900', marginBottom: 4 },
  flagsDesc: { fontSize: 13, color: Brand.slate500, marginBottom: 16 },
  flagsSuccess: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Brand.emerald50, padding: 10, borderRadius: 10, marginBottom: 12 },
  flagRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  flagLabel: { fontWeight: '600', color: Brand.slate700, textTransform: 'capitalize' },
  premiumActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  premiumGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 12 },
  premiumMetricCard: { flexBasis: '47%', alignItems: 'center', gap: 8, paddingVertical: 18 },
  premiumMetricValue: { fontSize: 28, fontWeight: '900', color: Brand.indigo600 },
  premiumMetricLabel: { fontSize: 12, fontWeight: '800', color: Brand.slate500, textTransform: 'uppercase', textAlign: 'center' },
  premiumPanel: { marginTop: 4, padding: 16 },
  premiumPanelHeader: { marginBottom: 8 },
  premiumList: { gap: 12, marginTop: 8 },
  premiumRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  premiumActionsColumn: { minWidth: 140, alignItems: 'stretch', gap: 8 },
  premiumPlanPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: Brand.slate100 },
  premiumPlanText: { fontSize: 11, fontWeight: '900', color: Brand.slate700, textTransform: 'capitalize' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, gap: 8 },
  emptyStateTitle: { color: Brand.slate500, marginTop: 4, fontWeight: '600', textAlign: 'center' },
  aiInput: { width: 72, borderWidth: 1, borderColor: Brand.slate200, borderRadius: 10, padding: 8, textAlign: 'center', fontWeight: '800' },
  aiEventRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
});
