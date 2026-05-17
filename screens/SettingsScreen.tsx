import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

type SettingsTab = 'privacy' | 'messaging' | 'presence' | 'matching' | 'notifications' | 'account';

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'privacy', label: 'Privacy' },
  { id: 'messaging', label: 'Messaging' },
  { id: 'presence', label: 'Presence' },
  { id: 'matching', label: 'Matching' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'account', label: 'Account' },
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

      const [profileRes, privacyRes, messagingRes, matchingRes, notifRes, presenceRes] = await Promise.all([
        supabase.from('profiles').select('id, plan, role, is_verified, visibility_status').eq('id', uid).single(),
        supabase.from('profile_privacy_settings').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('messaging_privacy_rules').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('matching_preferences').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('notification_settings').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('user_presence').select('is_presence_enabled').eq('user_id', uid).maybeSingle(),
      ]);

      setProfile(profileRes.data);
      if (privacyRes.data) setPrivacy(privacyRes.data as Record<string, boolean>);
      if (messagingRes.data) setMessaging(messagingRes.data as Record<string, boolean | number>);
      if (matchingRes.data) setMatching(matchingRes.data as Record<string, boolean>);
      if (notifRes.data) setNotifications(notifRes.data as Record<string, boolean>);
      if (presenceRes.data) setPresenceEnabled(presenceRes.data.is_presence_enabled ?? true);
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

  const renderToggle = (key: string, label: string, state: Record<string, boolean>, setter: (s: Record<string, boolean>) => void) => (
    <View key={key} style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch
        value={Boolean(state[key])}
        onValueChange={(v) => setter({ ...state, [key]: v })}
        trackColor={{ true: Brand.indigo600 }}
      />
    </View>
  );

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>Account Control Center</Text>
        </View>
        <Text style={styles.headerTitle}>Settings</Text>
        {profile?.plan && (
          <Text style={styles.planText}>Plan: {profile.plan} {profile.role === 'admin' ? '· Admin' : ''}</Text>
        )}
        {successMessage ? <Text style={styles.success}>{successMessage}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Save changes" loading={saving} onPress={handleSave} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={{ paddingHorizontal: 16 }}>
        {TABS.map((t) => (
          <Pressable key={t.id} onPress={() => setActiveTab(t.id)} style={[styles.tab, activeTab === t.id && styles.tabActive]}>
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
                {renderToggle('allow_messages', 'Allow messages', messaging as Record<string, boolean>, setMessaging)}
                {renderToggle('verified_only_messages', 'Verified users only', messaging as Record<string, boolean>, setMessaging)}
                {renderToggle('block_non_matches_messages', 'Block non-matches', messaging as Record<string, boolean>, setMessaging)}
              </>
            )}
            {activeTab === 'presence' && (
              <>
                <Text style={styles.panelTitle}>Online Presence</Text>
                <View style={styles.toggleRow}>
                  <Text style={styles.toggleLabel}>Show online status</Text>
                  <Switch value={presenceEnabled} onValueChange={setPresenceEnabled} trackColor={{ true: Brand.indigo600 }} />
                </View>
              </>
            )}
            {activeTab === 'matching' && (
              <>
                <Text style={styles.panelTitle}>Matching Preferences</Text>
                {renderToggle('prioritize_mutual_exchange', 'Prioritize mutual exchange', matching, setMatching)}
                {renderToggle('show_people_who_can_teach_me', 'Show mentors', matching, setMatching)}
                {renderToggle('show_people_who_need_my_skills', 'Show learners', matching, setMatching)}
                {renderToggle('prefer_same_language', 'Prefer same language', matching, setMatching)}
              </>
            )}
            {activeTab === 'notifications' && (
              <>
                <Text style={styles.panelTitle}>Notification Preferences</Text>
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
                <Text style={styles.accountRow}>Visibility: {profile?.visibility_status || 'public'}</Text>
                <Text style={styles.accountRow}>Verified: {profile?.is_verified ? 'Yes' : 'No'}</Text>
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
  headerBadge: { alignSelf: 'flex-start', backgroundColor: '#eef2ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  headerBadgeText: { fontSize: 12, fontWeight: '800', color: Brand.indigo600 },
  headerTitle: { fontSize: 28, fontWeight: '900', marginTop: 12 },
  planText: { color: Brand.slate500, marginTop: 4, fontWeight: '600' },
  success: { color: Brand.emerald700, marginTop: 8, fontWeight: '700' },
  error: { color: Brand.rose600, marginTop: 8 },
  tabBar: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  tab: { paddingHorizontal: 16, paddingVertical: 12, marginRight: 8 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: Brand.indigo600 },
  tabText: { fontWeight: '700', color: Brand.slate500 },
  tabTextActive: { color: Brand.indigo600 },
  panelTitle: { fontSize: 18, fontWeight: '900', marginBottom: 16 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  toggleLabel: { flex: 1, fontWeight: '600', color: Brand.slate700, paddingRight: 12 },
  accountRow: { fontWeight: '600', color: Brand.slate600, marginBottom: 8 },
});
