import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { notificationsAPI, type NotificationRecord } from '@/services/api/notifications';
import { supabase } from '@/services/supabase/client';

const TYPE_META: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; bg: string; color: string; accent: string }> = {
  community_post: { label: 'Post like', icon: 'heart', bg: '#fff1f2', color: '#be123c', accent: '#f43f5e' },
  request: { label: 'Messaging request', icon: 'chatbubble-ellipses', bg: '#eef2ff', color: Brand.indigo600, accent: Brand.indigo600 },
  post_deleted: { label: 'Post deleted', icon: 'trash', bg: Brand.slate100, color: Brand.slate700, accent: '#64748b' },
  meeting_created: { label: 'Meeting', icon: 'calendar', bg: Brand.emerald50, color: Brand.emerald700, accent: Brand.emerald500 },
  meeting_cancelled: { label: 'Meeting', icon: 'calendar-outline', bg: Brand.amber50, color: Brand.amber600, accent: '#f59e0b' },
  meeting_review_received: { label: 'Review', icon: 'checkmark-done', bg: Brand.sky50, color: Brand.sky700, accent: '#0ea5e9' },
};

const formatTime = (value?: string | null) => {
  if (!value) return 'Just now';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
};

export function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const unreadCount = useMemo(
    () => items.filter((i) => i.is_read === false || i.is_read === undefined).length,
    [items]
  );

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage('');
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      if (!authUser) {
        setUserId(null);
        setItems([]);
        return;
      }
      setUserId(authUser.id);
      const { data, error } = await notificationsAPI.getNotificationsForUser(authUser.id);
      if (error) {
        setErrorMessage('Could not load notifications right now.');
        return;
      }
      setItems(data);
    } catch {
      setErrorMessage('Could not load notifications right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = notificationsAPI.subscribeToNotifications(() => {
      if (userId) loadData();
    });
    return unsub;
  }, [loadData, userId]);

  const handleMarkAllRead = async () => {
    if (!userId) return;
    setMarkingAllRead(true);
    await notificationsAPI.markAllAsRead(userId);
    await loadData();
    setMarkingAllRead(false);
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    await notificationsAPI.deleteNotification(deletingId);
    setShowDeleteConfirm(false);
    setDeletingId(null);
    await loadData();
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}>
        <Card style={styles.headerCard}>
          <View style={styles.badge}>
            <Ionicons name="notifications" size={16} color={Brand.indigo600} />
            <Text style={styles.badgeText}>Notifications</Text>
          </View>
          <Text style={styles.title}>What happened across your account</Text>
          <Text style={styles.subtitle}>Likes, message requests, post deletions, and session updates appear here.</Text>
          <View style={styles.headerActions}>
            <Button title="Back to feed" variant="outline" size="sm" onPress={() => router.push('/(tabs)/dashboard')} />
            <Button title="Mark all read" size="sm" loading={markingAllRead} disabled={unreadCount === 0} onPress={handleMarkAllRead} />
          </View>
        </Card>

        <Card style={styles.listCard}>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Recent notifications</Text>
            <View style={styles.countPill}>
              <Text style={styles.countText}>{items.length} items</Text>
            </View>
          </View>

          {loading ? (
            <ActivityIndicator color={Brand.indigo600} style={{ marginVertical: 24 }} />
          ) : errorMessage ? (
            <Text style={styles.error}>{errorMessage}</Text>
          ) : items.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No notifications yet.</Text>
              <Text style={styles.emptySub}>When someone likes your post or sends a request, it will show up here.</Text>
            </View>
          ) : (
            items.map((item) => {
              const unread = item.is_read === false || item.is_read === undefined;
              const meta = TYPE_META[item.reference_type ?? ''] ?? {
                label: 'Notification',
                icon: 'notifications' as const,
                bg: '#f5f3ff',
                color: Brand.violet600,
                accent: Brand.violet600,
              };
              return (
                <View key={item.id} style={[styles.item, unread && styles.itemUnread]}>
                  {unread && <View style={[styles.accentBar, { backgroundColor: meta.accent }]} />}
                  <View style={[styles.iconTile, { backgroundColor: meta.bg }]}>
                    <Ionicons name={meta.icon} size={20} color={meta.color} />
                  </View>
                  <View style={styles.itemBody}>
                    <View style={styles.itemTop}>
                      <View style={[styles.typePill, { backgroundColor: meta.bg }]}>
                        <Text style={[styles.typePillText, { color: meta.color }]}>{meta.label}</Text>
                      </View>
                      {unread && (
                        <View style={styles.unreadPill}>
                          <Text style={styles.unreadText}>Unread</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    {item.body ? <Text style={styles.itemBodyText}>{item.body}</Text> : null}
                    <Text style={styles.itemTime}>{formatTime(item.created_at)}</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setDeletingId(item.id);
                      setShowDeleteConfirm(true);
                    }}
                    style={styles.deleteBtn}>
                    <Ionicons name="trash-outline" size={20} color={Brand.slate400} />
                  </Pressable>
                </View>
              );
            })
          )}
        </Card>
      </ScrollView>

      <Modal visible={showDeleteConfirm} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete notification?</Text>
            <Text style={styles.modalSub}>This action cannot be undone.</Text>
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="outline" onPress={() => setShowDeleteConfirm(false)} style={{ flex: 1 }} />
              <Button title="Delete" onPress={handleDelete} style={{ flex: 1, backgroundColor: Brand.rose600 }} />
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  scroll: { padding: 16 },
  headerCard: { marginBottom: 16 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: '#eef2ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '800', color: Brand.indigo600 },
  title: { fontSize: 26, fontWeight: '900', marginTop: 12, color: Brand.slate950 },
  subtitle: { fontSize: 14, color: Brand.slate600, marginTop: 8, lineHeight: 20 },
  headerActions: { flexDirection: 'row', gap: 10, marginTop: 16, flexWrap: 'wrap' },
  listCard: { padding: 0, overflow: 'hidden' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  listTitle: { fontSize: 17, fontWeight: '800' },
  countPill: { backgroundColor: '#eef2ff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  countText: { fontSize: 11, fontWeight: '800', color: Brand.indigo600 },
  error: { color: Brand.rose600, padding: 16 },
  empty: { padding: 24, alignItems: 'center' },
  emptyTitle: { fontWeight: '700', color: Brand.slate700 },
  emptySub: { color: Brand.slate500, marginTop: 8, textAlign: 'center' },
  item: { flexDirection: 'row', padding: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100, position: 'relative' },
  itemUnread: { backgroundColor: 'rgba(238,242,255,0.5)' },
  accentBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  iconTile: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1 },
  itemTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  typePill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  typePillText: { fontSize: 10, fontWeight: '800' },
  unreadPill: { backgroundColor: Brand.indigo600, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  unreadText: { color: '#fff', fontSize: 9, fontWeight: '900', textTransform: 'uppercase' },
  itemTitle: { fontWeight: '800', fontSize: 15, color: Brand.slate950 },
  itemBodyText: { fontSize: 13, color: Brand.slate600, marginTop: 4 },
  itemTime: { fontSize: 12, color: Brand.slate400, marginTop: 6 },
  deleteBtn: { padding: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalCard: {},
  modalTitle: { fontSize: 18, fontWeight: '900' },
  modalSub: { color: Brand.slate500, marginTop: 8 },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
});
