import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import type { AiResultCard } from '@/lib/discoverAiUtils';

type Props = {
  visible: boolean;
  cards: AiResultCard[];
  page: number;
  onPageChange: (page: number) => void;
  onClose: () => void;
  onPrimaryAction: (card: AiResultCard) => void;
};

export function AiResultsBookModal({ visible, cards, page, onPageChange, onClose, onPrimaryAction }: Props) {
  const currentCard = cards[page];
  const hasPrevious = page > 0;
  const hasNext = page < cards.length - 1;

  if (!currentCard) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={Brand.slate500} />
          </Pressable>

          <LinearGradient colors={['#eef2ff', '#fff', '#fffbeb']} style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="flash" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerBadge}>SMART MATCHING RESULTS</Text>
              <Text style={styles.headerTitle}>{cards.length} matches ranked by fit</Text>
              <Text style={styles.headerPage}>
                Page {page + 1} of {cards.length}
              </Text>
            </View>
          </LinearGradient>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.resultCard}>
              <View style={[styles.typeBadge, currentCard.type === 'user' ? styles.userBadge : styles.postBadge]}>
                <Text style={[styles.typeBadgeText, currentCard.type === 'user' ? styles.userBadgeText : styles.postBadgeText]}>
                  {currentCard.type === 'user' ? 'Person' : 'Post'}
                </Text>
              </View>

              <View style={styles.resultTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultTitle}>{currentCard.title}</Text>
                  <Text style={styles.resultSubtitle}>{currentCard.subtitle}</Text>
                </View>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreLabel}>Match</Text>
                  <Text style={styles.scoreValue}>{currentCard.score}%</Text>
                </View>
              </View>

              <View style={styles.summaryBox}>
                <Text style={styles.summaryLabel}>SMART SUMMARY</Text>
                <Text style={styles.summaryText}>{currentCard.summary}</Text>
              </View>

              {currentCard.body ? (
                <Text style={styles.bodyText} numberOfLines={4}>
                  {currentCard.body}
                </Text>
              ) : null}

              {currentCard.reasons.length > 0 && (
                <View style={styles.reasonsBox}>
                  <Text style={styles.reasonsLabel}>Why this match</Text>
                  {currentCard.reasons.slice(0, 4).map((reason) => (
                    <View key={reason} style={styles.reasonRow}>
                      <Ionicons name="checkmark" size={14} color={Brand.indigo600} />
                      <Text style={styles.reasonText}>{reason}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => onPageChange(page - 1)}
              disabled={!hasPrevious}
              style={[styles.navBtn, !hasPrevious && styles.navBtnDisabled]}>
              <Ionicons name="chevron-back" size={20} color={hasPrevious ? Brand.slate700 : Brand.slate400} />
            </Pressable>

            <Button title={currentCard.primaryActionLabel} onPress={() => onPrimaryAction(currentCard)} style={{ flex: 1 }} />

            <Pressable
              onPress={() => onPageChange(page + 1)}
              disabled={!hasNext}
              style={[styles.navBtn, !hasNext && styles.navBtnDisabled]}>
              <Ionicons name="chevron-forward" size={20} color={hasNext ? Brand.slate700 : Brand.slate400} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  card: { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '92%' },
  closeBtn: {
    position: 'absolute',
    right: 16,
    top: 16,
    zIndex: 2,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: Brand.slate200,
  },
  header: { flexDirection: 'row', gap: 12, padding: 20, paddingRight: 56, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Brand.indigo600,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadge: { fontSize: 10, fontWeight: '900', color: Brand.indigo600, letterSpacing: 0.5 },
  headerTitle: { marginTop: 4, fontSize: 18, fontWeight: '900', color: Brand.slate900 },
  headerPage: { marginTop: 2, fontSize: 13, color: Brand.slate500 },
  body: { padding: 16 },
  resultCard: { backgroundColor: Brand.slate50, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: Brand.slate200 },
  typeBadge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, marginBottom: 10 },
  userBadge: { backgroundColor: '#eef2ff' },
  postBadge: { backgroundColor: '#d1fae5' },
  typeBadgeText: { fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  userBadgeText: { color: Brand.indigo700 },
  postBadgeText: { color: Brand.emerald600 },
  resultTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  resultTitle: { fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  resultSubtitle: { marginTop: 4, fontSize: 13, fontWeight: '700', color: Brand.slate500 },
  scoreBox: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Brand.slate200,
  },
  scoreLabel: { fontSize: 10, fontWeight: '900', color: Brand.slate400, textTransform: 'uppercase' },
  scoreValue: { marginTop: 2, fontSize: 28, fontWeight: '900', color: Brand.indigo600 },
  summaryBox: { marginTop: 14, backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: Brand.slate200 },
  summaryLabel: { fontSize: 10, fontWeight: '900', color: Brand.slate400, textTransform: 'uppercase' },
  summaryText: { marginTop: 6, fontSize: 13, lineHeight: 20, color: Brand.slate700 },
  bodyText: { marginTop: 12, fontSize: 13, lineHeight: 20, color: Brand.slate600, backgroundColor: 'rgba(255,255,255,0.7)', padding: 12, borderRadius: 14 },
  reasonsBox: { marginTop: 14 },
  reasonsLabel: { fontWeight: '900', color: Brand.slate900, marginBottom: 8 },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  reasonText: { flex: 1, fontSize: 13, color: Brand.slate600 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: Brand.slate100 },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Brand.slate200,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  navBtnDisabled: { opacity: 0.4 },
});
