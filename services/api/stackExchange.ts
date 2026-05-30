import { supabase } from '@/services/supabase/client';

export interface StackOverflowTag {
  name: string;
  count: number;
}

export async function searchStackOverflowTags(query: string): Promise<StackOverflowTag[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = new URL('https://api.stackexchange.com/2.3/tags');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('sort', 'popular');
  url.searchParams.set('inname', trimmed);
  url.searchParams.set('site', 'stackoverflow');
  url.searchParams.set('pagesize', '8');

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error('Unable to search Stack Overflow tags.');
  }

  const data = await response.json();
  if (!data?.items || !Array.isArray(data.items)) {
    return [];
  }

  return data.items
    .filter((item: any) => typeof item.name === 'string')
    .map((item: any) => ({
      name: item.name,
      count: item.count || 0,
    })) as StackOverflowTag[];
}

export async function getOrCreateSkillByName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Skill name is required.');
  }

  const { data: existing, error: searchError } = await supabase
    .from('skills')
    .select('id, name, category')
    .ilike('name', trimmed)
    .limit(1)
    .maybeSingle();

  if (searchError) {
    throw searchError;
  }

  if (existing?.id) {
    return existing;
  }

  const { data: inserted, error: insertError } = await supabase
    .from('skills')
    .insert({
      name: trimmed,
      category: 'Stack Overflow',
      status: 'pending',
    })
    .select('id, name, category')
    .maybeSingle();

  if (insertError) {
    const { data: recheck, error: recheckError } = await supabase
      .from('skills')
      .select('id, name, category')
      .ilike('name', trimmed)
      .limit(1)
      .maybeSingle();

    if (recheckError || !recheck?.id) {
      throw insertError;
    }

    return recheck;
  }

  if (!inserted?.id) {
    throw new Error('Unable to save selected skill.');
  }

  return inserted;
}
