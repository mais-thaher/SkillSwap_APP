import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/ui/Button';
import { availabilityOptions, countryOptions, languageOptions } from '@/constants/profileOptions';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

type Props = {
  visible: boolean;
  profile: any;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

export function EditProfileModal({ visible, profile, onClose, onSaved }: Props) {
  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [location, setLocation] = useState('');
  const [languages, setLanguages] = useState<string[]>([]);
  const [availability, setAvailability] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showCountries, setShowCountries] = useState(false);
  const [showAvailability, setShowAvailability] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setFullName(profile?.full_name ?? '');
    setHeadline(profile?.headline ?? '');
    setBio(profile?.bio ?? '');
    setAvatarUrl(profile?.avatar_url ?? '');
    setCoverUrl(profile?.cover_url ?? '');
    setLocation(profile?.location ?? '');
    setLanguages(profile?.languages ?? []);
    setAvailability(profile?.availability ?? '');
    setError('');
  }, [visible, profile]);

  const toggleLanguage = (language: string) => {
    setLanguages((current) =>
      current.includes(language) ? current.filter((item) => item !== language) : [...current, language]
    );
  };

  const save = async () => {
    try {
      setSaving(true);
      setError('');
      const { getAuthUser } = await import('@/lib/auth');
      const authUser = await getAuthUser();
      if (!authUser) throw new Error('You must be logged in to edit your profile.');

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          headline: headline.trim() || null,
          bio: bio.trim() || null,
          avatar_url: avatarUrl.trim() || null,
          cover_url: coverUrl.trim() || null,
          location: location || null,
          languages,
          availability: availability || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', authUser.id);

      if (updateError) throw updateError;
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.badge}>EDIT PROFILE</Text>
              <Text style={styles.title}>Update your profile details</Text>
              <Text style={styles.subtitle}>Role, status, and visibility are managed from Settings.</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={28} color={Brand.slate500} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Text style={styles.label}>Full name</Text>
            <TextInput value={fullName} onChangeText={setFullName} style={styles.input} />

            <Text style={styles.label}>Headline</Text>
            <TextInput
              value={headline}
              onChangeText={setHeadline}
              placeholder="Frontend developer, English mentor..."
              style={styles.input}
            />

            <Text style={styles.label}>About</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              multiline
              numberOfLines={4}
              placeholder="Tell people who you are, what you can teach, and what kind of exchanges you like."
              style={[styles.input, styles.textArea]}
            />

            <Text style={styles.label}>Avatar URL</Text>
            <TextInput value={avatarUrl} onChangeText={setAvatarUrl} style={styles.input} autoCapitalize="none" />

            <Text style={styles.label}>Cover URL</Text>
            <TextInput value={coverUrl} onChangeText={setCoverUrl} style={styles.input} autoCapitalize="none" />

            <Text style={styles.label}>Country</Text>
            <Pressable onPress={() => setShowCountries(!showCountries)} style={styles.selectBtn}>
              <Text style={location ? styles.selectValue : styles.selectPlaceholder}>
                {location || 'Choose country'}
              </Text>
              <Ionicons name={showCountries ? 'chevron-up' : 'chevron-down'} size={18} color={Brand.slate500} />
            </Pressable>
            {showCountries && (
              <View style={styles.optionList}>
                {countryOptions.map((country) => (
                  <Pressable
                    key={country}
                    onPress={() => {
                      setLocation(country);
                      setShowCountries(false);
                    }}
                    style={[styles.optionItem, location === country && styles.optionItemOn]}>
                    <Text style={location === country ? styles.optionTextOn : styles.optionText}>{country}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            <Text style={styles.label}>Languages</Text>
            <View style={styles.chipGrid}>
              {languageOptions.map((language) => (
                <Pressable
                  key={language}
                  onPress={() => toggleLanguage(language)}
                  style={[styles.chip, languages.includes(language) && styles.chipOn]}>
                  <Text style={languages.includes(language) ? styles.chipTextOn : styles.chipText}>{language}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Availability</Text>
            <Pressable onPress={() => setShowAvailability(!showAvailability)} style={styles.selectBtn}>
              <Text style={availability ? styles.selectValue : styles.selectPlaceholder}>
                {availability || 'Choose availability'}
              </Text>
              <Ionicons name={showAvailability ? 'chevron-up' : 'chevron-down'} size={18} color={Brand.slate500} />
            </Pressable>
            {showAvailability && (
              <View style={styles.optionList}>
                {availabilityOptions.map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => {
                      setAvailability(option);
                      setShowAvailability(false);
                    }}
                    style={[styles.optionItem, availability === option && styles.optionItemOn]}>
                    <Text style={availability === option ? styles.optionTextOn : styles.optionText}>{option}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Button title="Cancel" variant="outline" onPress={onClose} disabled={saving} style={{ flex: 1 }} />
            <Button title={saving ? 'Saving...' : 'Save changes'} onPress={save} disabled={saving} style={{ flex: 1 }} />
            {saving && <ActivityIndicator size="small" color={Brand.indigo600} />}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  card: { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '92%' },
  header: { flexDirection: 'row', gap: 12, padding: 20, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  badge: { fontSize: 10, fontWeight: '900', color: Brand.indigo600, letterSpacing: 1 },
  title: { marginTop: 4, fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  subtitle: { marginTop: 4, fontSize: 13, color: Brand.slate500 },
  body: { padding: 20 },
  label: { fontSize: 12, fontWeight: '900', color: Brand.slate700, marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: Brand.slate200,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontWeight: '600',
    color: Brand.slate900,
    backgroundColor: '#fff',
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  selectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Brand.slate200,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  selectValue: { fontWeight: '700', color: Brand.slate900 },
  selectPlaceholder: { fontWeight: '600', color: Brand.slate400 },
  optionList: { marginTop: 6, maxHeight: 160, borderWidth: 1, borderColor: Brand.slate200, borderRadius: 14 },
  optionItem: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  optionItemOn: { backgroundColor: '#eef2ff' },
  optionText: { fontWeight: '600', color: Brand.slate700 },
  optionTextOn: { fontWeight: '900', color: Brand.indigo600 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Brand.slate200 },
  chipOn: { backgroundColor: Brand.indigo600, borderColor: Brand.indigo600 },
  chipText: { fontWeight: '700', fontSize: 12, color: Brand.slate700 },
  chipTextOn: { fontWeight: '800', fontSize: 12, color: '#fff' },
  error: { color: Brand.rose600, fontWeight: '700', marginBottom: 8 },
  footer: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: Brand.slate100 },
});
