import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';

const FAQ = [
  {
    q: 'How does skill exchange work?',
    a: 'You teach a skill you know and learn a skill from another member. Browse Discover or Community to find partners.',
  },
  {
    q: 'How do I upgrade to Premium?',
    a: 'Open Premium from the More menu, review benefits, and submit a request. An admin will approve your upgrade.',
  },
  {
    q: 'Why was my account suspended?',
    a: 'Suspensions are applied by administrators for policy violations. Contact support if you believe this is a mistake.',
  },
  {
    q: 'How do messaging requests work?',
    a: 'Send a request from a profile or Discover card. Once accepted, a conversation opens for planning your exchange.',
  },
];

export function HelpScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }}>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Ionicons name="arrow-back" size={20} color={Brand.indigo600} />
        <Text style={styles.backText}>Back</Text>
      </Pressable>

      <Text style={styles.title}>Help & Support</Text>
      <Text style={styles.sub}>Answers to common questions about SkillSwap.</Text>

      {FAQ.map((item) => (
        <Card key={item.q} style={styles.faqCard}>
          <Text style={styles.question}>{item.q}</Text>
          <Text style={styles.answer}>{item.a}</Text>
        </Card>
      ))}

      <Card style={styles.contactCard}>
        <Ionicons name="mail-outline" size={28} color={Brand.indigo600} />
        <Text style={styles.contactTitle}>Need more help?</Text>
        <Text style={styles.contactSub}>Reach out to the SkillSwap support team.</Text>
        <Pressable onPress={() => Linking.openURL('mailto:support@skillswap.app')} style={styles.contactBtn}>
          <Text style={styles.contactBtnText}>Email Support</Text>
        </Pressable>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  backText: { color: Brand.indigo600, fontWeight: '800' },
  title: { fontSize: 28, fontWeight: '900', color: Brand.slate900 },
  sub: { color: Brand.slate500, marginTop: 6, marginBottom: 20 },
  faqCard: { marginBottom: 12 },
  question: { fontWeight: '900', color: Brand.slate900, fontSize: 16 },
  answer: { marginTop: 8, color: Brand.slate600, lineHeight: 22 },
  contactCard: { marginTop: 8, alignItems: 'center', padding: 24 },
  contactTitle: { marginTop: 12, fontWeight: '900', fontSize: 18 },
  contactSub: { marginTop: 4, color: Brand.slate500, textAlign: 'center' },
  contactBtn: { marginTop: 16, backgroundColor: Brand.indigo600, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 14 },
  contactBtnText: { color: '#fff', fontWeight: '900' },
});
