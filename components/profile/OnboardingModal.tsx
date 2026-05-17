import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { getAuthUser } from '@/lib/auth';
import { getSupabaseClient } from '@/services/supabase/client';

type Props = {
  visible: boolean;
  onClose: () => void;
  onDismiss: () => void;
  onSaved: () => void;
};

const AVAILABILITY = ['Weekdays', 'Weekends', 'Evenings', 'Flexible'];

export function OnboardingModal({ visible, onClose, onDismiss, onSaved }: Props) {
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [languages, setLanguages] = useState('');
  const [skillsOffered, setSkillsOffered] = useState('');
  const [skillsWanted, setSkillsWanted] = useState('');
  const [availability, setAvailability] = useState('Flexible');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const split = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);

  const upsertSkill = async (name: string) => {
    const db = getSupabaseClient() as any;
    const { data: existing } = await db.from('skills').select('id').ilike('name', name.trim()).maybeSingle();
    if (existing?.id) return existing.id as string;
    const { data: created } = await db.from('skills').insert({ name: name.trim(), category: 'General', status: 'approved' }).select('id').single();
    return created.id as string;
  };

  const saveSkills = async (userId: string, names: string[], type: 'offer' | 'learn') => {
    const db = getSupabaseClient() as any;
    for (const name of names) {
      const skillId = await upsertSkill(name);
      await db.from('user_skills').upsert(
        { user_id: userId, skill_id: skillId, type, level: 'beginner', is_active: true, visibility: 'public' },
        { onConflict: 'user_id,skill_id,type' }
      );
    }
  };

  const handleSave = async () => {
    if (!fullName.trim() || !skillsOffered.trim() || !skillsWanted.trim()) {
      setError('Name and both skill lists are required.');
      return;
    }
    const user = await getAuthUser();
    if (!user) {
      setError('Please sign in first.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const db = getSupabaseClient() as any;
      await db
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          bio: bio.trim() || null,
          location: location.trim() || null,
          languages: split(languages),
          availability,
          profile_completed: true,
          onboarding_dismissed: false,
        })
        .eq('id', user.id);
      await saveSkills(user.id, split(skillsOffered), 'offer');
      await saveSkills(user.id, split(skillsWanted), 'learn');
      onSaved();
    } catch {
      setError('Could not save profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = async () => {
    const user = await getAuthUser();
    if (user) {
      await (getSupabaseClient() as any).from('profiles').update({ onboarding_dismissed: true }).eq('id', user.id);
    }
    onDismiss();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Welcome to SkillSwap</Text>
        <Text style={styles.headerSub}>Complete your profile for better matches</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>Full name *</Text>
        <TextInput value={fullName} onChangeText={setFullName} style={styles.input} />
        <Text style={styles.label}>Bio</Text>
        <TextInput value={bio} onChangeText={setBio} multiline style={[styles.input, { minHeight: 80 }]} />
        <Text style={styles.label}>Location</Text>
        <TextInput value={location} onChangeText={setLocation} style={styles.input} />
        <Text style={styles.label}>Languages (comma separated)</Text>
        <TextInput value={languages} onChangeText={setLanguages} style={styles.input} />
        <Text style={styles.label}>Skills I can offer *</Text>
        <TextInput value={skillsOffered} onChangeText={setSkillsOffered} multiline style={styles.input} placeholder="React, Guitar..." />
        <Text style={styles.label}>Skills I want to learn *</Text>
        <TextInput value={skillsWanted} onChangeText={setSkillsWanted} multiline style={styles.input} placeholder="Design, Python..." />
        <Text style={styles.label}>Availability</Text>
        <View style={styles.chips}>
          {AVAILABILITY.map((a) => (
            <Button
              key={a}
              title={a}
              size="sm"
              variant={availability === a ? 'primary' : 'outline'}
              onPress={() => setAvailability(a)}
            />
          ))}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button title="Later" variant="outline" onPress={handleDismiss} style={{ flex: 1 }} />
        <Button title="Save Profile" loading={loading} onPress={handleSave} style={{ flex: 1 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: Brand.indigo600, padding: 20, paddingTop: 48 },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  headerSub: { color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  body: { padding: 16, paddingBottom: 32 },
  label: { fontWeight: '800', marginTop: 12, marginBottom: 6, color: Brand.slate700 },
  input: { borderWidth: 2, borderColor: Brand.slate200, borderRadius: 12, padding: 12, backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  error: { color: Brand.rose600, marginBottom: 8 },
  footer: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: Brand.slate200 },
});
