import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { cancelSession, loadUserSessions, type SessionItem } from '@/lib/loadSessions';

type Tab = 'upcoming' | 'past' | 'cancelled' | 'all';

export function SessionsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState<Tab>('upcoming');
  const [search, setSearch] = useState('');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [userId, setUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await loadUserSessions();
    setSessions(result.sessions);
    setUserId(result.userId);
    setMessage(result.message);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      const start = new Date(s.startAt).getTime();
      const matchesTab =
        tab === 'all' ||
        (tab === 'upcoming' && s.status === 'scheduled' && start >= now) ||
        (tab === 'past' && (s.status === 'completed' || (s.status === 'scheduled' && start < now))) ||
        (tab === 'cancelled' && s.status === 'cancelled');
      const matchesSearch =
        !q || s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
      return matchesTab && matchesSearch;
    });
  }, [sessions, tab, search]);

  if (message) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <Text style={styles.msg}>{message}</Text>
        <Button title="Sign In" onPress={() => router.push('/(auth)/login')} style={{ marginTop: 16 }} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Text style={styles.title}>My Sessions</Text>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search sessions..." style={styles.search} />
      <View style={styles.tabs}>
        {(['upcoming', 'past', 'cancelled', 'all'] as Tab[]).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabOn]}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{t}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={<Text style={styles.empty}>No sessions in this view.</Text>}
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardMeta}>{new Date(item.startAt).toLocaleString()}</Text>
            <Text style={styles.status}>{item.status}</Text>
            {item.skills.length > 0 && (
              <Text style={styles.skills}>{item.skills.map((s) => s.name).join(', ')}</Text>
            )}
            {item.status === 'scheduled' && userId && (
              <Button title="Cancel session" variant="outline" size="sm" onPress={() => setCancelId(item.id)} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
            )}
          </Card>
        )}
      />
      <Modal visible={Boolean(cancelId)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cancel session?</Text>
            <TextInput value={cancelReason} onChangeText={setCancelReason} placeholder="Reason (optional)" style={styles.search} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Button title="Back" variant="outline" onPress={() => setCancelId(null)} style={{ flex: 1 }} />
              <Button
                title="Confirm"
                style={{ flex: 1, backgroundColor: Brand.rose600 }}
                onPress={async () => {
                  if (cancelId && userId) {
                    await cancelSession(cancelId, userId, cancelReason);
                    setCancelId(null);
                    setCancelReason('');
                    load();
                  }
                }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  msg: { textAlign: 'center', color: Brand.slate600, fontSize: 16 },
  title: { fontSize: 28, fontWeight: '900', paddingHorizontal: 16, marginBottom: 8 },
  search: { marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: Brand.slate200, borderRadius: 12, padding: 12, backgroundColor: '#fff' },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: Brand.slate200 },
  tabOn: { backgroundColor: Brand.slate900, borderColor: Brand.slate900 },
  tabText: { fontWeight: '700', color: Brand.slate600, textTransform: 'capitalize' },
  tabTextOn: { color: '#fff' },
  card: { marginBottom: 12 },
  cardTitle: { fontWeight: '900', fontSize: 17 },
  cardMeta: { color: Brand.slate500, marginTop: 4 },
  status: { marginTop: 6, fontWeight: '800', color: Brand.indigo600, textTransform: 'capitalize' },
  skills: { marginTop: 4, color: Brand.slate600, fontSize: 13 },
  empty: { textAlign: 'center', color: Brand.slate400, marginTop: 40 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalCard: {},
  modalTitle: { fontWeight: '900', fontSize: 18, marginBottom: 8 },
});
