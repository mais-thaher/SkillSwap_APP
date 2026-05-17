import type { Session, User } from '@supabase/supabase-js';
import { useRouter, useSegments } from 'expo-router';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { getSupabaseClient } from '@/services/supabase/client';

type AuthResult = { success: boolean; error?: string; message?: string };

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string, name: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    const supabase = getSupabaseClient();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    if (!user && !inAuth && segments[0] === '(tabs)') {
      const protectedTabs = ['dashboard', 'discover', 'messages', 'profile'];
      const tab = segments[1];
      if (tab && protectedTabs.includes(tab)) {
        router.replace('/(auth)/login');
      }
    }
  }, [user, loading, segments, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      loading,
      isAuthenticated: Boolean(user),
      signIn: async (email, password) => {
        const { error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
        if (error) return { success: false, error: error.message };
        return { success: true, message: 'Welcome back!' };
      },
      signUp: async (email, password, name) => {
        const { error } = await getSupabaseClient().auth.signUp({
          email,
          password,
          options: { data: { name, full_name: name } },
        });
        if (error) return { success: false, error: error.message };
        return { success: true, message: 'Account created! You can sign in now.' };
      },
      signOut: async () => {
        const { error } = await getSupabaseClient().auth.signOut();
        if (error) return { success: false, error: error.message };
        router.replace('/(auth)/login');
        return { success: true };
      },
    }),
    [user, session, loading, router]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
