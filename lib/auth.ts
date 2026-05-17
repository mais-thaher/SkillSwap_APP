import type { Session, User } from '@supabase/supabase-js';

import { getSupabaseClient } from '@/services/supabase/client';

/** Avoid AuthSessionMissingError when guest — prefer session from storage. */
export async function getAuthSession(): Promise<Session | null> {
  try {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error) return null;
    return data.session ?? null;
  } catch {
    return null;
  }
}

export async function getAuthUser(): Promise<User | null> {
  const session = await getAuthSession();
  return session?.user ?? null;
}

export async function requireAuthUser(): Promise<User | null> {
  return getAuthUser();
}
