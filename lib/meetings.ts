import { getAuthUser } from '@/lib/auth';
import { getSupabaseClient } from '@/services/supabase/client';

export type CreateMeetingInput = {
  conversationId: string;
  title: string;
  description?: string;
  startAt: string;
  endAt: string;
  meetingUrl?: string;
  skillIds?: string[];
};

async function getConversationParticipants(conversationId: string): Promise<string[]> {
  const db = getSupabaseClient() as any;
  const { data } = await db.from('conversation_participants').select('user_id').eq('conversation_id', conversationId);
  return Array.from(new Set((data ?? []).map((r: { user_id: string }) => r.user_id)));
}

function jitsiUrl(title: string) {
  const safe = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  return `https://meet.jit.si/skillswap-${safe || 'meeting'}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createMeeting(input: CreateMeetingInput) {
  const user = await getAuthUser();
  if (!user) throw new Error('Not authenticated');

  const db = getSupabaseClient() as any;
  const participantIds = await getConversationParticipants(input.conversationId);
  if (!participantIds.includes(user.id)) participantIds.push(user.id);

  const url = input.meetingUrl?.trim() || jitsiUrl(input.title);
  const { data: meeting, error } = await db
    .from('meetings')
    .insert({
      conversation_id: input.conversationId,
      created_by: user.id,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      start_at: new Date(input.startAt).toISOString(),
      end_at: new Date(input.endAt).toISOString(),
      meeting_url: url,
      provider: input.meetingUrl?.trim() ? 'manual' : 'jitsi',
      status: 'scheduled',
    })
    .select('id')
    .single();

  if (error) throw error;

  await db.from('meeting_participants').insert(
    participantIds.map((uid) => ({
      meeting_id: meeting.id,
      user_id: uid,
      role: uid === user.id ? 'host' : 'participant',
      response_status: uid === user.id ? 'accepted' : 'pending',
    }))
  );

  if (input.skillIds?.length) {
    await db.from('meeting_skills').insert(input.skillIds.map((skill_id) => ({ meeting_id: meeting.id, skill_id })));
  }

  return meeting.id as string;
}

export async function cancelMeeting(meetingId: string, reason: string) {
  const user = await getAuthUser();
  if (!user) throw new Error('Not authenticated');
  const db = getSupabaseClient() as any;
  await db
    .from('meetings')
    .update({
      status: 'cancelled',
      cancelled_by: user.id,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason || null,
    })
    .eq('id', meetingId);
}

export async function loadConversationMeetings(conversationId: string) {
  const db = getSupabaseClient() as any;
  const { data } = await db
    .from('meetings')
    .select('id, title, start_at, end_at, status, meeting_url')
    .eq('conversation_id', conversationId)
    .order('start_at', { ascending: true });
  return data ?? [];
}
