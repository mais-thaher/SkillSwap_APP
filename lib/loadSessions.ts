import { getAuthUser } from '@/lib/auth';
import { getSupabaseClient } from '@/services/supabase/client';

export type SessionItem = {
  id: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  meetingUrl: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  skills: { name: string }[];
  partner?: { id: string; name: string; avatar: string | null };
  hasReviewed?: boolean;
};

export async function loadUserSessions(): Promise<{ sessions: SessionItem[]; userId: string | null; message: string }> {
  const user = await getAuthUser();
  if (!user) return { sessions: [], userId: null, message: 'Please sign in to view your sessions.' };

  const db = getSupabaseClient() as any;
  const userId = user.id;

  const { data: convRows } = await db.from('conversation_participants').select('conversation_id').eq('user_id', userId);
  const conversationIds = Array.from(new Set((convRows ?? []).map((r: { conversation_id: string }) => r.conversation_id)));

  const { data: partRows } = await db.from('meeting_participants').select('meeting_id').eq('user_id', userId);
  const directIds = Array.from(new Set((partRows ?? []).map((r: { meeting_id: string }) => r.meeting_id)));

  let byConv: any[] = [];
  if (conversationIds.length) {
    const { data } = await db.from('meetings').select('*').in('conversation_id', conversationIds);
    byConv = data ?? [];
  }
  let byPart: any[] = [];
  if (directIds.length) {
    const { data } = await db.from('meetings').select('*').in('id', directIds);
    byPart = data ?? [];
  }

  const map = new Map<string, any>();
  [...byConv, ...byPart].forEach((m) => map.set(m.id, m));
  const meetings = Array.from(map.values()).sort(
    (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
  );

  const meetingIds = meetings.map((m) => m.id);
  if (!meetingIds.length) return { sessions: [], userId, message: '' };

  const { data: skillsData } = await db
    .from('meeting_skills')
    .select('meeting_id, skills(name)')
    .in('meeting_id', meetingIds);

  const skillsByMeeting = new Map<string, { name: string }[]>();
  (skillsData ?? []).forEach((row: any) => {
    const list = skillsByMeeting.get(row.meeting_id) ?? [];
    if (row.skills?.name) list.push({ name: row.skills.name });
    skillsByMeeting.set(row.meeting_id, list);
  });

  const { data: allParticipants } = await db
    .from('meeting_participants')
    .select('meeting_id, user_id, profiles(full_name, avatar_url)')
    .in('meeting_id', meetingIds);

  const partnersByMeeting = new Map<string, any>();
  (allParticipants ?? []).forEach((row: any) => {
    if (row.user_id !== userId) {
      partnersByMeeting.set(row.meeting_id, {
        id: row.user_id,
        name: row.profiles?.full_name || 'Unknown',
        avatar: row.profiles?.avatar_url || null,
      });
    }
  });

  const { data: userReviews } = await db
    .from('meeting_reviews')
    .select('meeting_id')
    .eq('reviewer_id', userId)
    .in('meeting_id', meetingIds);
  const reviewedMeetings = new Set((userReviews ?? []).map((r: any) => r.meeting_id));

  const sessions: SessionItem[] = meetings.map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description || '',
    startAt: m.start_at,
    endAt: m.end_at,
    meetingUrl: m.meeting_url || '',
    status: m.status,
    skills: skillsByMeeting.get(m.id) ?? [],
    partner: partnersByMeeting.get(m.id),
    hasReviewed: reviewedMeetings.has(m.id),
  }));

  return { sessions, userId, message: '' };
}

export async function cancelSession(meetingId: string, userId: string, reason: string) {
  const db = getSupabaseClient() as any;
  await db
    .from('meetings')
    .update({
      status: 'cancelled',
      cancelled_by: userId,
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason || null,
    })
    .eq('id', meetingId);
}

export async function submitReview(meetingId: string, reviewerId: string, reviewedUserId: string, rating: number, comment: string) {
  const db = getSupabaseClient() as any;
  const { error } = await db.from('meeting_reviews').insert({
    meeting_id: meetingId,
    reviewer_id: reviewerId,
    reviewed_user_id: reviewedUserId,
    rating,
    comment: comment.trim() || null,
  });
  if (error) throw error;
}
