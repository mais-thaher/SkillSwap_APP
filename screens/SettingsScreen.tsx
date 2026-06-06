import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import {
  buildFeatureMap,
  createCanUseFeature,
  getLockedBoolean,
  getLockedNumber,
  getLockedVisibility,
  type FeatureAccess,
  type FeatureFlag,
} from '@/lib/featureFlags';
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

const VISIBILITY_OPTIONS: Array<{ value: 'public' | 'restricted' | 'private'; label: string; featureKey?: string }> = [
  { value: 'public', label: 'Public' },
  { value: 'restricted', label: 'Restricted', featureKey: 'advanced_profile_visibility' },
  { value: 'private', label: 'Private', featureKey: 'private_profile' },
];

export function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<SettingsTab>('privacy');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [features, setFeatures] = useState<FeatureFlag[]>([]);
  const [privacy, setPrivacy] = useState<Record<string, boolean>>({});
  const [messaging, setMessaging] = useState<Record<string, boolean | number>>({});
  const [matching, setMatching] = useState<Record<string, boolean>>({});
  const [notifications, setNotifications] = useState<Record<string, boolean>>({});
  const [presenceSettings, setPresenceSettings] = useState({ is_presence_enabled: true, is_online: false });

  const featureMap = useMemo(() => buildFeatureMap(features), [features]);
  const canUseFeature = useMemo(
    () => createCanUseFeature(featureMap, profile?.plan),
    [featureMap, profile?.plan]
  );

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

      const [profileRes, featureRes, privacyRes, messagingRes, matchingRes, notifRes, presenceRes] =
        await Promise.all([
          supabase.from('profiles').select('id, plan, role, is_verified, visibility_status').eq('id', uid).single(),
          supabase.from('platform_feature_flags').select('*'),
          supabase.from('profile_privacy_settings').select('*').eq('user_id', uid).maybeSingle(),
          supabase.from('messaging_privacy_rules').select('*').eq('user_id', uid).maybeSingle(),
          supabase.from('matching_preferences').select('*').eq('user_id', uid).maybeSingle(),
          supabase.from('notification_settings').select('*').eq('user_id', uid).maybeSingle(),
          supabase.from('user_presence').select('is_presence_enabled, is_online').eq('user_id', uid).maybeSingle(),
        ]);

      setProfile(profileRes.data);
      setFeatures((featureRes.data ?? []) as FeatureFlag[]);
      setPrivacy(
        (privacyRes.data as Record<string, boolean>) ?? {
          show_location: true,
          show_languages: true,
          show_availability: true,
          show_points: true,
          show_reviews: true,
          show_exchange_history: true,
          show_learning_skills: true,
        }
      );
      setMessaging(
        (messagingRes.data as Record<string, boolean | number>) ?? {
          allow_messages: true,
          messages_after_acceptance_only: false,
          block_non_matches_messages: false,
          verified_only_messages: false,
          min_rating: 0,
          min_completed_sessions: 0,
        }
      );
      setMatching(
        (matchingRes.data as Record<string, boolean>) ?? {
          prioritize_mutual_exchange: true,
          show_people_who_can_teach_me: true,
          show_people_who_need_my_skills: true,
          prefer_same_language: true,
          prefer_similar_availability: true,
          hide_low_activity_users: false,
        }
      );
      setNotifications(
        (notifRes.data as Record<string, boolean>) ?? {
          new_exchange_request: true,
          request_updates: true,
          new_message: true,
          session_reminder: true,
          new_review: true,
          matching_suggestions: true,
          profile_visibility_tips: true,
        }
      );
      if (presenceRes.data) {
        setPresenceSettings({
          is_presence_enabled: presenceRes.data.is_presence_enabled ?? true,
          is_online: presenceRes.data.is_online ?? false,
        });
      }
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
    if (!userId || !profile) return;
    try {
      setSaving(true);
      setError('');

      const effectiveVisibility = getLockedVisibility(canUseFeature, profile.visibility_status);
      const effectivePrivacy = {
        show_location: getLockedBoolean(canUseFeature, 'show_location', Boolean(privacy.show_location)),
        show_languages: getLockedBoolean(canUseFeature, 'show_languages', Boolean(privacy.show_languages)),
        show_availability: getLockedBoolean(canUseFeature, 'show_availability', Boolean(privacy.show_availability)),
        show_points: getLockedBoolean(canUseFeature, 'hide_points', Boolean(privacy.show_points)),
        show_reviews: getLockedBoolean(canUseFeature, 'hide_rating', Boolean(privacy.show_reviews)),
        show_exchange_history: getLockedBoolean(canUseFeature, 'hide_exchange_history', Boolean(privacy.show_exchange_history)),
        show_learning_skills: getLockedBoolean(canUseFeature, 'hide_learning_skills', Boolean(privacy.show_learning_skills)),
      };
      const effectiveMessaging = {
        allow_messages: getLockedBoolean(canUseFeature, 'allow_messages', Boolean(messaging.allow_messages)),
        messages_after_acceptance_only: getLockedBoolean(
          canUseFeature,
          'messages_after_acceptance_only',
          Boolean(messaging.messages_after_acceptance_only)
        ),
        block_non_matches_messages: getLockedBoolean(
          canUseFeature,
          'block_non_matches_messages',
          Boolean(messaging.block_non_matches_messages)
        ),
        verified_only_messages: getLockedBoolean(
          canUseFeature,
          'verified_only_messages',
          Boolean(messaging.verified_only_messages)
        ),
        min_rating: getLockedNumber(canUseFeature, 'min_rating_to_contact', Number(messaging.min_rating ?? 0)),
        min_completed_sessions: getLockedNumber(
          canUseFeature,
          'min_sessions_to_message',
          Number(messaging.min_completed_sessions ?? 0)
        ),
      };
      const effectiveMatching = {
        prioritize_mutual_exchange: getLockedBoolean(
          canUseFeature,
          'matching_priority_mutual',
          Boolean(matching.prioritize_mutual_exchange)
        ),
        show_people_who_can_teach_me: getLockedBoolean(
          canUseFeature,
          'show_people_who_can_teach_me',
          Boolean(matching.show_people_who_can_teach_me)
        ),
        show_people_who_need_my_skills: getLockedBoolean(
          canUseFeature,
          'show_people_who_need_my_skills',
          Boolean(matching.show_people_who_need_my_skills)
        ),
        prefer_same_language: getLockedBoolean(canUseFeature, 'prefer_same_language', Boolean(matching.prefer_same_language)),
        prefer_similar_availability: getLockedBoolean(
          canUseFeature,
          'prefer_similar_availability',
          Boolean(matching.prefer_similar_availability)
        ),
        hide_low_activity_users: getLockedBoolean(
          canUseFeature,
          'hide_low_activity_users',
          Boolean(matching.hide_low_activity_users)
        ),
      };
      const effectiveNotifications = {
        new_exchange_request: Boolean(notifications.new_exchange_request),
        request_updates: Boolean(notifications.request_updates),
        new_message: getLockedBoolean(canUseFeature, 'notification_messages', Boolean(notifications.new_message)),
        session_reminder: getLockedBoolean(
          canUseFeature,
          'notification_session_reminders',
          Boolean(notifications.session_reminder)
        ),
        new_review: getLockedBoolean(canUseFeature, 'notification_reviews', Boolean(notifications.new_review)),
        matching_suggestions: getLockedBoolean(
          canUseFeature,
          'notification_matching_suggestions',
          Boolean(notifications.matching_suggestions)
        ),
        profile_visibility_tips: Boolean(notifications.profile_visibility_tips),
      };
      const effectivePresenceEnabled = getLockedBoolean(
        canUseFeature,
        'presence_visibility',
        presenceSettings.is_presence_enabled
      );

      await Promise.all([
        supabase.from('profiles').update({ visibility_status: effectiveVisibility }).eq('id', userId),
        supabase.from('profile_privacy_settings').upsert({ user_id: userId, ...effectivePrivacy }),
        supabase.from('messaging_privacy_rules').upsert({ user_id: userId, ...effectiveMessaging }),
        supabase.from('matching_preferences').upsert({ user_id: userId, ...effectiveMatching }),
        supabase.from('notification_settings').upsert({ user_id: userId, ...effectiveNotifications }),
        supabase.rpc('set_my_presence_visibility', { p_enabled: effectivePresenceEnabled }),
      ]);

      setProfile((prev: any) => (prev ? { ...prev, visibility_status: effectiveVisibility } : prev));
      setPrivacy(effectivePrivacy);
      setMessaging(effectiveMessaging);
      setMatching(effectiveMatching);
      setNotifications(effectiveNotifications);
      setPresenceSettings((prev) => ({ ...prev, is_presence_enabled: effectivePresenceEnabled }));
      setSuccessMessage('Settings saved successfully.');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch {
      setError('Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const renderLockBadge = (access: FeatureAccess) => {
    if (access.allowed) return null;
    return (
      <View style={[styles.lockBadge, access.premium ? styles.premiumBadge : styles.adminBadge]}>
        <Ionicons name={access.premium ? 'diamond' : 'lock-closed'} size={10} color={access.premium ? Brand.amber600 : Brand.slate500} />
        <Text style={[styles.lockText, access.premium && { color: Brand.amber600 }]}>
          {access.premium ? 'Premium' : 'Locked'}
        </Text>
      </View>
    );
  };

  const renderToggle = (
    key: string,
    label: string,
    description: string,
    state: Record<string, boolean>,
    setter: (s: Record<string, boolean>) => void,
    featureKey: string
  ) => {
    const access = canUseFeature(featureKey);
    const displayValue = access.allowed
      ? Boolean(state[key])
      : getLockedBoolean(canUseFeature, featureKey, Boolean(state[key]));

    return (
      <View key={key} style={styles.settingRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.settingTitleRow}>
            <Text style={styles.toggleLabel}>{label}</Text>
            {renderLockBadge(access)}
          </View>
          <Text style={styles.settingDesc}>{description}</Text>
          {!access.allowed && access.reason ? <Text style={styles.lockReason}>{access.reason}</Text> : null}
        </View>
        <Switch
          value={displayValue}
          onValueChange={(v) => {
            if (!access.allowed) return;
            setter({ ...state, [key]: v });
          }}
          trackColor={{ true: Brand.indigo600, false: Brand.slate200 }}
          disabled={!access.allowed}
        />
      </View>
    );
  };

  const renderNumberInput = (key: string, label: string, description: string, featureKey: string) => {
    const access = canUseFeature(featureKey);
    const displayValue = access.allowed
      ? Number(messaging[key] ?? 0)
      : getLockedNumber(canUseFeature, featureKey, Number(messaging[key] ?? 0));

    return (
      <View key={key} style={styles.settingRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.settingTitleRow}>
            <Text style={styles.toggleLabel}>{label}</Text>
            {renderLockBadge(access)}
          </View>
          <Text style={styles.settingDesc}>{description}</Text>
          {!access.allowed && access.reason ? <Text style={styles.lockReason}>{access.reason}</Text> : null}
        </View>
        <TextInput
          value={String(displayValue)}
          onChangeText={(v) => {
            if (!access.allowed) return;
            const num = parseFloat(v);
            setMessaging({ ...messaging, [key]: Number.isNaN(num) ? 0 : num });
          }}
          keyboardType="decimal-pad"
          style={[styles.numberInput, !access.allowed && { opacity: 0.5 }]}
          editable={access.allowed}
        />
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headerBadge}>
          <Ionicons name="settings-outline" size={14} color={Brand.indigo600} />
          <Text style={styles.headerBadgeText}>Account Control Center</Text>
        </View>
        <Text style={styles.headerTitle}>Settings</Text>
        {profile?.plan && (
          <Text style={styles.planText}>
            Plan: {profile.plan} {profile.role === 'admin' ? '· Admin' : ''}
          </Text>
        )}
        {successMessage ? <Text style={styles.success}>{successMessage}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.headerActions}>
          <Button title="Refresh" variant="outline" onPress={loadSettings} style={{ flex: 1 }} />
          <Button title="Save changes" loading={saving} onPress={handleSave} style={{ flex: 1 }} />
        </View>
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
                <Text style={styles.panelTitle}>Privacy & Visibility</Text>
                <Text style={styles.panelDesc}>Control what others can see about you.</Text>

                <Text style={styles.subSectionTitle}>Account visibility</Text>
                <View style={styles.chipRow}>
                  {VISIBILITY_OPTIONS.map((opt) => {
                    const access = opt.featureKey ? canUseFeature(opt.featureKey) : { allowed: true, reason: '', featureName: '' };
                    const selected = profile?.visibility_status === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        disabled={!access.allowed}
                        onPress={() => access.allowed && setProfile((p: any) => ({ ...p, visibility_status: opt.value }))}
                        style={[styles.visChip, selected && styles.visChipOn, !access.allowed && { opacity: 0.5 }]}>
                        <Text style={[styles.visChipText, selected && styles.visChipTextOn]}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {renderToggle('show_languages', 'Show languages', 'Allow others to see your languages.', privacy, setPrivacy, 'show_languages')}
                {renderToggle('show_availability', 'Show availability', 'Allow others to see your availability.', privacy, setPrivacy, 'show_availability')}
                {renderToggle('show_points', 'Show points and rank', 'Let others see your points and rank.', privacy, setPrivacy, 'hide_points')}
                {renderToggle('show_reviews', 'Show reviews', 'Let others see your public reviews.', privacy, setPrivacy, 'hide_rating')}
                {renderToggle('show_exchange_history', 'Show session history', 'Let others see completed sessions.', privacy, setPrivacy, 'hide_exchange_history')}
                {renderToggle('show_learning_skills', 'Show learning skills', 'Let others see skills you want to learn.', privacy, setPrivacy, 'hide_learning_skills')}
              </>
            )}

            {activeTab === 'messaging' && (
              <>
                <Text style={styles.panelTitle}>Messaging</Text>
                <Text style={styles.panelDesc}>Control who can message you.</Text>
                {renderToggle('allow_messages', 'Allow messages', 'Allow users to send you messages.', messaging as Record<string, boolean>, setMessaging, 'allow_messages')}
                {renderToggle('messages_after_acceptance_only', 'Messages after acceptance only', 'Only after you approve contact.', messaging as Record<string, boolean>, setMessaging, 'messages_after_acceptance_only')}
                {renderToggle('block_non_matches_messages', 'Block non-matches', 'Only matched users can message you.', messaging as Record<string, boolean>, setMessaging, 'block_non_matches_messages')}
                {renderToggle('verified_only_messages', 'Verified users only', 'Only verified users can message you.', messaging as Record<string, boolean>, setMessaging, 'verified_only_messages')}
                {renderNumberInput('min_rating', 'Minimum rating to message me', 'Users below this rating cannot contact you.', 'min_rating_to_contact')}
                {renderNumberInput('min_completed_sessions', 'Minimum completed sessions', 'Users below this session count cannot contact you.', 'min_sessions_to_message')}
              </>
            )}

            {activeTab === 'presence' && (
              <>
                <Text style={styles.panelTitle}>Activity Status</Text>
                <Text style={styles.panelDesc}>Control your online visibility.</Text>
                {renderToggle('is_presence_enabled', 'Show online status', 'Let others see when you are active.', { is_presence_enabled: presenceSettings.is_presence_enabled }, (s) => setPresenceSettings((p) => ({ ...p, is_presence_enabled: s.is_presence_enabled })), 'presence_visibility')}
              </>
            )}

            {activeTab === 'matching' && (
              <>
                <Text style={styles.panelTitle}>Matching Preferences</Text>
                <Text style={styles.panelDesc}>Fine-tune how we find exchange partners.</Text>
                {renderToggle('prioritize_mutual_exchange', 'Prioritize mutual exchange', 'Prefer two-way skill matches.', matching, setMatching, 'matching_priority_mutual')}
                {renderToggle('show_people_who_can_teach_me', 'Show mentors', 'Show people who can teach you.', matching, setMatching, 'show_people_who_can_teach_me')}
                {renderToggle('show_people_who_need_my_skills', 'Show learners', 'Show people who need your skills.', matching, setMatching, 'show_people_who_need_my_skills')}
                {renderToggle('prefer_same_language', 'Prefer same language', 'Prioritize users with shared languages.', matching, setMatching, 'prefer_same_language')}
                {renderToggle('prefer_similar_availability', 'Prefer similar availability', 'Prioritize similar schedules.', matching, setMatching, 'prefer_similar_availability')}
                {renderToggle('hide_low_activity_users', 'Hide low activity users', 'Hide inactive profiles from matching.', matching, setMatching, 'hide_low_activity_users')}
              </>
            )}

            {activeTab === 'notifications' && (
              <>
                <Text style={styles.panelTitle}>Notifications</Text>
                <Text style={styles.panelDesc}>Choose which notifications you receive.</Text>
                {renderToggle('new_exchange_request', 'Exchange requests', 'When someone sends a request.', notifications, setNotifications, 'new_exchange_request')}
                {renderToggle('new_message', 'New messages', 'When you receive a message.', notifications, setNotifications, 'notification_messages')}
                {renderToggle('session_reminder', 'Session reminders', 'Before upcoming sessions.', notifications, setNotifications, 'notification_session_reminders')}
                {renderToggle('new_review', 'New reviews', 'When someone reviews you.', notifications, setNotifications, 'notification_reviews')}
                {renderToggle('matching_suggestions', 'Matching suggestions', 'When new matches are found.', notifications, setNotifications, 'notification_matching_suggestions')}
              </>
            )}

            {activeTab === 'account' && (
              <>
                <Text style={styles.panelTitle}>Account</Text>
                <Text style={styles.panelDesc}>Plan, verification, and upgrade options.</Text>
                <View style={styles.accountItem}>
                  <Text style={styles.accountLabel}>Visibility</Text>
                  <Text style={styles.accountValue}>{profile?.visibility_status || 'public'}</Text>
                </View>
                <View style={styles.accountItem}>
                  <Text style={styles.accountLabel}>Verification</Text>
                  <Text style={styles.accountValue}>{profile?.is_verified ? 'Verified' : 'Not verified'}</Text>
                </View>
                <View style={styles.accountItem}>
                  <Text style={styles.accountLabel}>Plan</Text>
                  <Text style={styles.accountValue}>{profile?.plan || 'free'}</Text>
                </View>
                {profile?.plan !== 'premium' && (
                  <Button title="Upgrade to Premium" onPress={() => router.push('/premium')} style={{ marginTop: 12 }} />
                )}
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
  planText: { color: Brand.slate500, fontWeight: '600', marginTop: 4 },
  success: { color: Brand.emerald700, fontWeight: '700', marginTop: 8 },
  error: { color: Brand.rose600, fontWeight: '700', marginTop: 8 },
  headerActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  tabBar: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 12, marginRight: 8 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: Brand.indigo600 },
  tabText: { fontWeight: '700', color: Brand.slate500 },
  tabTextActive: { color: Brand.indigo600 },
  panelTitle: { fontSize: 18, fontWeight: '900', marginBottom: 4 },
  panelDesc: { fontSize: 13, color: Brand.slate500, marginBottom: 16 },
  subSectionTitle: { fontWeight: '800', color: Brand.slate700, marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  visChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Brand.slate200 },
  visChipOn: { backgroundColor: Brand.indigo600, borderColor: Brand.indigo600 },
  visChipText: { fontWeight: '700', color: Brand.slate600 },
  visChipTextOn: { color: '#fff' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100, gap: 12 },
  settingTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  toggleLabel: { fontWeight: '700', color: Brand.slate700 },
  settingDesc: { fontSize: 12, color: Brand.slate400, marginTop: 2 },
  lockReason: { fontSize: 11, color: Brand.slate500, marginTop: 4, fontStyle: 'italic' },
  lockBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  premiumBadge: { backgroundColor: Brand.amber50 },
  adminBadge: { backgroundColor: Brand.slate100 },
  lockText: { fontSize: 9, fontWeight: '800', color: Brand.slate500 },
  numberInput: { width: 72, borderWidth: 2, borderColor: Brand.slate200, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, textAlign: 'center', fontWeight: '800' },
  accountItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  accountLabel: { fontWeight: '700', color: Brand.slate700 },
  accountValue: { fontSize: 13, color: Brand.slate500, marginTop: 2, textTransform: 'capitalize' },
});
