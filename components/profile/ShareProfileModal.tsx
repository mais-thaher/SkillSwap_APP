import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';

type Props = {
  visible: boolean;
  profile: any;
  isOwnProfile: boolean;
  onClose: () => void;
};

const getVisibilityInfo = (status: string) => {
  if (status === 'private') {
    return {
      title: 'Private profile',
      description: 'Only you can see this profile. Others cannot open your link.',
      boxStyle: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
      textColor: Brand.rose600,
    };
  }
  if (status === 'restricted') {
    return {
      title: 'Restricted profile',
      description: 'Only signed-in members who meet your privacy rules can view this profile.',
      boxStyle: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
      textColor: Brand.amber600,
    };
  }
  return {
    title: 'Public profile',
    description: 'Anyone with the link can open your profile page.',
    boxStyle: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
    textColor: Brand.emerald600,
  };
};

export function ShareProfileModal({ visible, profile, isOwnProfile, onClose }: Props) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const visibility = getVisibilityInfo(profile?.visibility_status ?? 'public');
  const link = `skillswap://profile/${profile?.id}`;

  const copy = async () => {
    await Clipboard.setStringAsync(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Share profile</Text>
              <Text style={styles.subtitle}>Copy your public profile link and check who can open it.</Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={26} color={Brand.slate500} />
            </Pressable>
          </View>

          {isOwnProfile && (
            <View style={[styles.visibilityBox, { backgroundColor: visibility.boxStyle.backgroundColor, borderColor: visibility.boxStyle.borderColor }]}>
              <Text style={[styles.visibilityTitle, { color: visibility.textColor }]}>{visibility.title}</Text>
              <Text style={styles.visibilityDesc}>{visibility.description}</Text>
              <Pressable
                onPress={() => {
                  onClose();
                  router.push('/settings');
                }}>
                <Text style={styles.visibilityLink}>Change visibility from Settings</Text>
              </Pressable>
            </View>
          )}

          <Text style={styles.label}>Profile link</Text>
          <View style={styles.linkRow}>
            <TextInput value={link} editable={false} style={styles.linkInput} />
            <Button title={copied ? 'Copied' : 'Copy'} onPress={copy} size="sm" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 20 },
  header: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  title: { fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  subtitle: { marginTop: 4, fontSize: 13, color: Brand.slate500, lineHeight: 20 },
  visibilityBox: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 16 },
  visibilityTitle: { fontWeight: '900', fontSize: 15 },
  visibilityDesc: { marginTop: 4, fontSize: 13, color: Brand.slate600, lineHeight: 20 },
  visibilityLink: { marginTop: 10, fontWeight: '800', color: Brand.indigo600, fontSize: 13 },
  label: { fontWeight: '900', color: Brand.slate900, marginBottom: 8 },
  linkRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  linkInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Brand.slate200,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Brand.slate50,
    fontWeight: '600',
    color: Brand.slate700,
    fontSize: 12,
  },
});
