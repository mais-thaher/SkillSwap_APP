import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

type SettingsTab = 'privacy' | 'messaging' | 'presence' | 'matching' | 'notifications' | 'account';

const TABS: { id: SettingsTab; label: string; icon: string }[] = [
  { id: 'privacy', label: 'Privacy', icon: 'lock-closed-outline' },
  { id: 'messaging', label: 'Messaging', icon: 'chatbubble-outline' },
  { id: 'presence', label: 'Presence', icon: 'radio-outline' },
  { id: 'matching', label: 'Matching', icon: 'git-compare-outline' },
  { id: 'notifications', label: 'Notifications', icon: 'notifications-outline' },
  { id: 'account', label: 'Account', icon: 'person-outline' },
];

export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<SettingsTab>('privacy');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [privacy, setPrivacy] = useState<Record<string, boolean>>({});
  const [messaging, setMessaging] = useState<Record<string, boolean | number>>({});
  const [matching, setMatching] = useState<Record<string, boolean>>({});
  const [notifications, setNotifications] = useState<Record<string, boolean>>({});
  const [presenceEnabled, setPresenceEnabled] = useState(true);
  const [featureFlags, setFeatureFlags] = useState<any>(null);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      if (!authUser) {
        setError('You must be logged in to view settings.');
        return;
      }
      const uid = authUser.id;
      setUserId(uid);

      const [profileRes, privacyRes, messagingRes, matchingRes, notifRes, presenceRes, flagsRes] = await Promise.all([
        supabase.from('profiles').select('id, plan, role, is_verified, visibility_status').eq('id', uid).single(),
        supabase.from('profile_privacy_settings').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('messaging_privacy_rules').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('matching_preferences').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('notification_settings').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('user_presence').select('is_presence_enabled').eq('user_id', uid).maybeSingle(),
        supabase.from('platform_feature_flags').select('*').maybeSingle(),
      ]);

      setProfile(profileRes.data);
      if (privacyRes.data) setPrivacy(privacyRes.data as Record<string, boolean>);
      if (messagingRes.data) {
        setMessaging(messagingRes.data as Record<string, boolean | number>);
      } else {
        // Default messaging values
        setMessaging({
          allow_messages: true,
          verified_only_messages: false,
          block_non_matches_messages: false,
          min_rating_threshold: 0,
          min_completed_sessions: 0,
        });
      }
      if (matchingRes.data) setMatching(matchingRes.data as Record<string, boolean>);
      if (notifRes.data) setNotifications(notifRes.data as Record<string, boolean>);
      if (presenceRes.data) setPresenceEnabled(presenceRes.data.is_presence_enabled ?? true);
      if (flagsRes.data) setFeatureFlags(flagsRes.data);
    } catch {
      setError('Could not load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!userId) return;
    try {
      setSaving(true);
      setError('');
      await supabase.from('profile_privacy_settings').upsert({ user_id: userId, ...privacy });
      await supabase.from('messaging_privacy_rules').upsert({ user_id: userId, ...messaging });
      await supabase.from('matching_preferences').upsert({ user_id: userId, ...matching });
      await supabase.from('notification_settings').upsert({ user_id: userId, ...notifications });
      await supabase.rpc('set_my_presence_visibility', { p_enabled: presenceEnabled });
      setSuccessMessage('Settings saved successfully.');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch {
      setError('Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const isPremium = profile?.plan === 'premium';

  const renderToggle = (key: string, label: string, state: Record<string, boolean>, setter: (s: Record<string, boolean>) => void, locked?: boolean) => (
    <View key={key} style={styles.toggleRow}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {locked && (
          <View style={styles.premiumLock}>
            <Ionicons name="diamond" size={10} color={Brand.amber600} />
            <Text style={styles.premiumLockText}>Premium</Text>
          </View>
        )}
      </View>
      <Switch
        value={Boolean(state[key])}
        onValueChange={(v) => {
          if (locked) return;
          setter({ ...state, [key]: v });
        }}
        trackColor={{ true: Brand.indigo600, false: Brand.slate200 }}
        disabled={locked}
      />
    </View>
  );

  const renderNumberInput = (key: string, label: string, description: string, locked?: boolean) => (
    <View key={key} style={styles.numberRow}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.toggleLabel}>{label}</Text>
          {locked && (
            <View style={styles.premiumLock}>
              <Ionicons name="diamond" size={10} color={Brand.amber600} />
              <Text style={styles.premiumLockText}>Premium</Text>
            </View>
          )}
        </View>
        <Text style={styles.numberDesc}>{description}</Text>
      </View>
      <TextInput
        value={String(messaging[key] ?? 0)}
        onChangeText={(v) => {
          if (locked) return;
          const num = parseInt(v, 10);
          setMessaging({ ...messaging, [key]: isNaN(num) ? 0 : num });
        }}
        keyboardType="numeric"
        style={[styles.numberInput, locked && { opacity: 0.5 }]}
        editable={!locked}
      />
    </View>
  );

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headerBadge}>
          <Ionicons name="settings-outline" size={14} color={Brand.indigo600} />
          <Text style={styles.headerBadgeText}>Account Control Center</Text>
        </View>
        <Text style={styles.headerTitle}>Settings</Text>
        {profile?.plan && (
          <View style={styles.planRow}>
            <Text style={styles.planText}>Plan: {profile.plan} {profile.role === 'admin' ? '· Admin' : ''}</Text>
            {isPremium && (
              <View style={styles.premiumIndicator}>
                <Ionicons name="diamond" size={12} color={Brand.amber600} />
                <Text style={styles.premiumIndicatorText}>Premium</Text>
              </View>
            )}
          </View>
        )}
        {successMessage ? (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={16} color={Brand.emerald700} />
            <Text style={styles.success}>{successMessage}</Text>
          </View>
        ) : null}
        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color={Brand.rose600} />
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}
        <Button title="Save changes" loading={saving} onPress={handleSave} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={{ paddingHorizontal: 16 }}>
        {TABS.map((t) => (
          <Pressable key={t.id} onPress={() => setActiveTab(t.id)} style={[styles.tab, activeTab === t.id && styles.tabActive]}>
            <Ionicons name={t.icon as any} size={16} color={activeTab === t.id ? Brand.indigo600 : Brand.slate500} />
            <Text style={[styles.tabText, activeTab === t.id && styles.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={Brand.indigo600} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
          <Card>
            {activeTab === 'privacy' && (
              <>
                <Text style={styles.panelTitle}>Profile Privacy</Text>
                <Text style={styles.panelDesc}>Control what information is visible on your profile</Text>
                {renderToggle('show_location', 'Show location', privacy, setPrivacy)}
                {renderToggle('show_languages', 'Show languages', privacy, setPrivacy)}
                {renderToggle('show_availability', 'Show availability', privacy, setPrivacy)}
                {renderToggle('show_points', 'Show points', privacy, setPrivacy)}
                {renderToggle('show_reviews', 'Show reviews', privacy, setPrivacy)}
                {renderToggle('show_exchange_history', 'Show exchange history', privacy, setPrivacy)}
                {renderToggle('show_learning_skills', 'Show learning skills', privacy, setPrivacy)}
              </>
            )}
            {activeTab === 'messaging' && (
              <>
                <Text style={styles.panelTitle}>Messaging Rules</Text>
                <Text style={styles.panelDesc}>Control who can message you and set quality thresholds</Text>
                {renderToggle('allow_messages', 'Allow messages', messaging as Record<string, boolean>, setMessaging)}
                {renderToggle('verified_only_messages', 'Verified users only', messaging as Record<string, boolean>, setMessaging)}
                {renderToggle('block_non_matches_messages', 'Block non-matches', messaging as Record<string, boolean>, setMessaging)}

                <View style={styles.divider} />
                <Text style={styles.subSectionTitle}>Quality Thresholds</Text>
                <Text style={styles.panelDesc}>Set minimum requirements for users who can message you</Text>

                {renderNumberInput(
                  'min_rating_threshold',
                  'Minimum Rating',
                  'Only users with this rating or higher can message you (0 = no limit)',
                  !isPremium && featureFlags?.messaging_quality_filters === false
                )}
                {renderNumberInput(
                  'min_completed_sessions',
                  'Minimum Completed Sessions',
                  'Only users with this many completed sessions can message you (0 = no limit)',
                  !isPremium && featureFlags?.messaging_quality_filters === false
                )}
              </>
            )}
            {activeTab === 'presence' && (
              <>
                <Text style={styles.panelTitle}>Online Presence</Text>
                <Text style={styles.panelDesc}>Control your online visibility status</Text>
                <View style={styles.toggleRow}>
                  <Text style={styles.toggleLabel}>Show online status</Text>
                  <Switch value={presenceEnabled} onValueChange={setPresenceEnabled} trackColor={{ true: Brand.indigo600, false: Brand.slate200 }} />
                </View>
              </>
            )}
            {activeTab === 'matching' && (
              <>
                <Text style={styles.panelTitle}>Matching Preferences</Text>
                <Text style={styles.panelDesc}>Fine-tune how we find the best skill exchange partners for you</Text>
                {renderToggle('prioritize_mutual_exchange', 'Prioritize mutual exchange', matching, setMatching)}
                {renderToggle('show_people_who_can_teach_me', 'Show mentors', matching, setMatching)}
                {renderToggle('show_people_who_need_my_skills', 'Show learners', matching, setMatching)}
                {renderToggle('prefer_same_language', 'Prefer same language', matching, setMatching)}
              </>
            )}
            {activeTab === 'notifications' && (
              <>
                <Text style={styles.panelTitle}>Notification Preferences</Text>
                <Text style={styles.panelDesc}>Choose which notifications you want to receive</Text>
                {renderToggle('new_exchange_request', 'Exchange requests', notifications, setNotifications)}
                {renderToggle('new_message', 'New messages', notifications, setNotifications)}
                {renderToggle('session_reminder', 'Session reminders', notifications, setNotifications)}
                {renderToggle('new_review', 'New reviews', notifications, setNotifications)}
                {renderToggle('matching_suggestions', 'Matching suggestions', notifications, setNotifications)}
              </>
            )}
            {activeTab === 'account' && (
              <>
                <Text style={styles.panelTitle}>Account</Text>
                <Text style={styles.panelDesc}>Manage your account settings and visibility</Text>
                <View style={styles.accountItem}>
                  <Ionicons name="eye-outline" size={20} color={Brand.slate600} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.accountLabel}>Visibility</Text>
                    <Text style={styles.accountValue}>{profile?.visibility_status || 'public'}</Text>
                  </View>
                </View>
                <View style={styles.accountItem}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={Brand.slate600} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.accountLabel}>Verification Status</Text>
                    <Text style={[styles.accountValue, profile?.is_verified ? { color: Brand.emerald600 } : {}]}>
                      {profile?.is_verified ? 'Verified' : 'Not Verified'}
                    </Text>
                  </View>
                </View>
                <View style={styles.accountItem}>
                  <Ionicons name="diamond-outline" size={20} color={Brand.slate600} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.accountLabel}>Plan</Text>
                    <Text style={styles.accountValue}>{profile?.plan || 'free'}</Text>
                  </View>
                </View>
              </>
            )}
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  header: { paddingHorizontal: 16, paddingBottom: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Brand.slate200 },
  headerBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#eef2ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  headerBadgeText: { fontSize: 12, fontWeight: '800', color: Brand.indigo600 },
  headerTitle: { fontSize: 28, fontWeight: '900', marginTop: 12 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  planText: { color: Brand.slate500, fontWeight: '600' },
  premiumIndicator: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Brand.amber50, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  premiumIndicatorText: { fontSize: 11, fontWeight: '800', color: Brand.amber600 },
  successBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Brand.emerald50, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, marginTop: 8 },
  success: { color: Brand.emerald700, fontWeight: '700', flex: 1 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Brand.rose50, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, marginTop: 8 },
  error: { color: Brand.rose600, fontWeight: '700', flex: 1 },
  tabBar: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 12, marginRight: 8 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: Brand.indigo600 },
  tabText: { fontWeight: '700', color: Brand.slate500 },
  tabTextActive: { color: Brand.indigo600 },
  panelTitle: { fontSize: 18, fontWeight: '900', marginBottom: 4 },
  panelDesc: { fontSize: 13, color: Brand.slate500, marginBottom: 16 },
  subSectionTitle: { fontSize: 15, fontWeight: '800', color: Brand.slate700, marginBottom: 4, marginTop: 4 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  toggleLabel: { fontWeight: '600', color: Brand.slate700, paddingRight: 12 },
  premiumLock: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: Brand.amber50, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  premiumLockText: { fontSize: 9, fontWeight: '800', color: Brand.amber600 },
  divider: { height: 1, backgroundColor: Brand.slate200, marginVertical: 16 },
  numberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100, gap: 12 },
  numberDesc: { fontSize: 12, color: Brand.slate400, marginTop: 2 },
  numberInput: { width: 64, borderWidth: 2, borderColor: Brand.slate200, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, textAlign: 'center', fontWeight: '800', fontSize: 16, color: Brand.slate900 },
  accountItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  accountLabel: { fontWeight: '600', color: Brand.slate700 },
  accountValue: { fontSize: 13, color: Brand.slate500, marginTop: 2, textTransform: 'capitalize' },
});
