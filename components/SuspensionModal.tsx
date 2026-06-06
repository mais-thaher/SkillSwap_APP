import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Brand } from '@/constants/brand';
import { supabase } from '@/services/supabase/client';

export function SuspensionModal() {
  const router = useRouter();
  const [suspendedUntil, setSuspendedUntil] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      try {
        const { getAuthUser } = await import('@/lib/auth');
        const authUser = await getAuthUser();
        if (!authUser) return;

        let data: any = null;
        let error: any = null;
        try {
          const res = await supabase
            .from('profiles')
            .select('full_name, status, suspended_until')
            .eq('id', authUser.id)
            .maybeSingle();
          data = res.data;
          error = res.error;
        } catch (e) {
          error = e;
        }

        if (error) {
          const res2 = await supabase
            .from('profiles')
            .select('full_name, status')
            .eq('id', authUser.id)
            .maybeSingle();
          data = res2.data;
        }

        if (!mounted) return;

        if (data?.status === 'suspended') {
          setSuspendedUntil(data.suspended_until ?? new Date(Date.now() + 86400000).toISOString());
        } else {
          setSuspendedUntil(null);
        }
      } catch {
        // ignore
      }
    };

    load();
    const interval = setInterval(load, 30000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  if (!suspendedUntil) return null;

  const untilDate = new Date(suspendedUntil);
  if (Date.now() >= untilDate.getTime()) return null;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Account Suspended</Text>
          <Text style={styles.body}>
            Your account has been suspended until <Text style={styles.bold}>{untilDate.toLocaleString()}</Text>.
          </Text>
          <Text style={styles.sub}>
            While suspended you will not be able to post or send messages. Contact an administrator for help.
          </Text>
          <Button title="Contact Support" onPress={() => router.push('/help')} style={{ marginTop: 20 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 24, alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '900', color: Brand.slate900 },
  body: { marginTop: 12, textAlign: 'center', color: Brand.slate700, lineHeight: 22 },
  bold: { fontWeight: '900' },
  sub: { marginTop: 8, textAlign: 'center', color: Brand.slate500, lineHeight: 20, fontSize: 13 },
});
