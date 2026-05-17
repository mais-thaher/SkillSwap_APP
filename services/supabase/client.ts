import Constants from 'expo-constants';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { appStorage } from '@/lib/storage';

type SupabaseClientType = ReturnType<typeof createClient>;

function resolveSupabaseEnv() {
  const extra = Constants.expoConfig?.extra as
    | { supabaseUrl?: string; supabaseAnonKey?: string }
    | undefined;

  const url =
    process.env.EXPO_PUBLIC_SUPABASE_URL ??
    extra?.supabaseUrl ??
    process.env.VITE_SUPABASE_URL ??
    '';

  const anonKey =
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    extra?.supabaseAnonKey ??
    process.env.VITE_SUPABASE_ANON_KEY ??
    '';

  return { url: url.trim(), anonKey: anonKey.trim() };
}

let supabaseInstance: SupabaseClientType | null = null;

export const isSupabaseConfigured = () => {
  const { url, anonKey } = resolveSupabaseEnv();
  return Boolean(url && anonKey);
};

export const getSupabaseClient = (): SupabaseClientType => {
  const { url, anonKey } = resolveSupabaseEnv();

  if (!url || !anonKey) {
    throw new Error(
      'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env (same values as VITE_SUPABASE_* on web), then restart Expo with: npx expo start -c'
    );
  }

  if (!supabaseInstance) {
    supabaseInstance = createClient(url, anonKey, {
      auth: {
        storage: appStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }

  return supabaseInstance;
};

/** Lazy client — does not call createClient until first use (routes can load without .env). */
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop: string | symbol) {
    const client = getSupabaseClient();
    const value = (client as unknown as Record<string | symbol, unknown>)[prop];
    if (typeof value === 'function') {
      return (value as (...args: unknown[]) => unknown).bind(client);
    }
    return value;
  },
});
