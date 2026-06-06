import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { formatRenewalDate, formatRenewalFrequency } from '@/lib/discoverAiUtils';

type Props = {
  visible: boolean;
  usage: {
    used: number;
    limit: number;
    remaining: number | null;
    renewal: 'daily' | 'weekly' | 'monthly';
    renewsAt: string;
  } | null;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function AiSearchConfirmModal({ visible, usage, loading, onCancel, onConfirm }: Props) {
  const hasNoCredit = usage?.remaining === 0;

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.iconBox}>
              <Ionicons name="flash" size={24} color={Brand.amber600} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Smart matching</Text>
              <Text style={styles.subtitle}>
                This will analyze your profile, skills, goals, languages, and availability, then rank people and
                posts that look most relevant to you.
              </Text>
            </View>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Remaining</Text>
                <Text style={styles.statValue}>{usage?.remaining ?? '...'}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Used</Text>
                <Text style={styles.statValue}>{usage?.used ?? '...'}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Credit</Text>
                <Text style={styles.statValue}>{usage?.limit ?? '...'}</Text>
              </View>
            </View>

            {usage && (
              <View style={styles.renewalBox}>
                <Text style={styles.renewalText}>
                  Your search credit renews{' '}
                  <Text style={styles.renewalBold}>{formatRenewalFrequency(usage.renewal)}</Text>:{' '}
                  <Text style={styles.renewalBold}>{formatRenewalDate(usage.renewsAt)}</Text>.
                </Text>
              </View>
            )}

            <View style={styles.checklist}>
              <Text style={styles.checklistTitle}>What smart matching checks</Text>
              {[
                'Skills you offer and skills you want to learn',
                'Profile bio, headline, languages, and availability',
                'Visible people and community posts',
              ].map((item) => (
                <View key={item} style={styles.checkItem}>
                  <Ionicons name="checkmark-circle" size={18} color={Brand.emerald500} />
                  <Text style={styles.checkText}>{item}</Text>
                </View>
              ))}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Button title="Cancel" variant="outline" onPress={onCancel} style={{ flex: 1 }} />
            <Button
              title={loading ? 'Running...' : 'Start matching'}
              onPress={onConfirm}
              disabled={loading || hasNoCredit}
              style={{ flex: 1 }}
            />
            {loading && <ActivityIndicator size="small" color={Brand.indigo600} style={{ marginLeft: 8 }} />}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 16 },
  card: { backgroundColor: '#fff', borderRadius: 24, maxHeight: '85%', overflow: 'hidden' },
  header: { flexDirection: 'row', gap: 14, padding: 20, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '900', color: Brand.slate900 },
  subtitle: { marginTop: 4, fontSize: 13, color: Brand.slate600, lineHeight: 20 },
  body: { padding: 20 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statBox: { flex: 1, backgroundColor: Brand.slate50, borderRadius: 14, padding: 14 },
  statLabel: { fontSize: 10, fontWeight: '900', color: Brand.slate400, textTransform: 'uppercase' },
  statValue: { marginTop: 6, fontSize: 24, fontWeight: '900', color: Brand.slate900 },
  renewalBox: {
    marginTop: 14,
    backgroundColor: '#eef2ff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  renewalText: { fontSize: 13, color: Brand.indigo700 },
  renewalBold: { fontWeight: '900' },
  checklist: { marginTop: 16, borderWidth: 1, borderColor: Brand.slate200, borderRadius: 14, padding: 14 },
  checklistTitle: { fontWeight: '900', color: Brand.slate900, marginBottom: 10 },
  checkItem: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  checkText: { flex: 1, fontSize: 13, color: Brand.slate600 },
  footer: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: Brand.slate100 },
});
