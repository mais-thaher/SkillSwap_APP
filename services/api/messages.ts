// src/services/api/messages.ts
import { supabase } from '../supabase/client';
import { notificationsAPI } from './notifications';
const db = supabase as any;

/** Table missing from schema / PostgREST cache (404 PGRST205) */
export const isMessagingSchemaMissing = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null;
  const msg = typeof e?.message === 'string' ? e.message : '';
  return (
    e?.code === 'PGRST205' ||
    e?.code === '42P01' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  );
};

/** Missing GRANT to role `authenticated` (42501 permission denied for table …) */
export const isMessagingTablePermissionDenied = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null;
  const msg = typeof e?.message === 'string' ? e.message : '';
  return e?.code === '42501' || msg.includes('permission denied for table');
};

export type MessageRecord = {
  id: string;
  conversation_id: string;
  sender_id?: string | null;
  sender_name?: string | null;
  text: string;
  created_at: string;
};

export type ConversationRecord = {
  id: string;
  opened_from_request_id?: string | null;
  created_by?: string | null;
  name?: string | null;
  role?: string | null;
  status?: string | null;
  last_message?: string | null;
  updated_at?: string | null;
  unread?: number | null;
};

export type RequestRecord = {
  id: string;
  post_id?: string | null;
  sender_id?: string | null;
  sender_name?: string | null;
  receiver_id?: string | null;
  receiver_name?: string | null;
  message?: string | null;
  status?: 'pending' | 'accepted' | 'rejected';
  created_at?: string | null;
  responded_at?: string | null;
};

export type UserAccessStatus = 'active' | 'banned';

export type UserAccessRecord = {
  id: string;
  full_name: string | null;
  plan: string | null;
  status: UserAccessStatus | null;
};

export type ParticipantRecord = {
  id: string;
  conversation_id: string;
  user_id: string;
  role?: string | null;
  created_at?: string | null;
};

export type ContactState =
  | { status: 'none'; conversationId?: null; requestId?: null }
  | { status: 'pending'; conversationId?: null; requestId?: string | null }
  | { status: 'conversation'; conversationId: string; requestId?: null };

type MessagingPrivacyRules = {
  allow_messages: boolean;
  messages_after_acceptance_only: boolean;
  block_non_matches_messages: boolean;
  verified_only_messages: boolean;
  min_rating: number;
  min_completed_sessions: number;
};

const defaultMessagingRules: MessagingPrivacyRules = {
  allow_messages: true,
  messages_after_acceptance_only: false,
  block_non_matches_messages: false,
  verified_only_messages: false,
  min_rating: 0,
  min_completed_sessions: 0,
};

const getMessagingRules = async (userId: string): Promise<MessagingPrivacyRules> => {
  const { data, error } = await db
    .from('messaging_privacy_rules')
    .select(
      'allow_messages, messages_after_acceptance_only, block_non_matches_messages, verified_only_messages, min_rating, min_completed_sessions'
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMessagingSchemaMissing(error) || isMessagingTablePermissionDenied(error)) {
      return defaultMessagingRules;
    }
    throw error;
  }

  return {
    ...defaultMessagingRules,
    ...(data ?? {}),
    min_rating: Number(data?.min_rating ?? 0),
    min_completed_sessions: Number(data?.min_completed_sessions ?? 0),
  };
};

const usersHaveSharedSkill = async (senderId: string, receiverId: string) => {
  const { data, error } = await db
    .from('user_skills')
    .select('user_id, skill_id')
    .in('user_id', [senderId, receiverId])
    .eq('is_active', true)
    .eq('visibility', 'public');

  if (error) throw error;

  const senderSkills = new Set(
    (data ?? [])
      .filter((row: any) => row.user_id === senderId)
      .map((row: any) => row.skill_id)
      .filter(Boolean)
  );

  return (data ?? []).some(
    (row: any) => row.user_id === receiverId && senderSkills.has(row.skill_id)
  );
};

const usersHaveAcceptedContact = async (senderId: string, receiverId: string) => {
  const { data, error } = await db
    .from('requests')
    .select('id')
    .eq('status', 'accepted')
    .or(
      `and(sender_id.eq.${senderId},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${senderId})`
    )
    .limit(1);

  if (error) {
    if (isMessagingSchemaMissing(error) || isMessagingTablePermissionDenied(error)) {
      return false;
    }
    throw error;
  }

  return Boolean(data?.length);
};

const getExistingRequestBetweenUsers = async (senderId: string, receiverId: string) => {
  const { data, error } = await db
    .from('requests')
    .select('id, status')
    .in('status', ['pending', 'accepted'])
    .or(
      `and(sender_id.eq.${senderId},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${senderId})`
    )
    .limit(1);

  if (error) {
    if (isMessagingSchemaMissing(error) || isMessagingTablePermissionDenied(error)) {
      return null;
    }
    throw error;
  }

  return data?.[0] ?? null;
};

const getActiveConversationBetweenUsers = async (senderId: string, receiverId: string) => {
  const { data: senderParticipants, error: senderParticipantsError } = await db
    .from('conversation_participants')
    .select('conversation_id')
    .eq('user_id', senderId);

  if (senderParticipantsError) {
    if (
      isMessagingSchemaMissing(senderParticipantsError) ||
      isMessagingTablePermissionDenied(senderParticipantsError)
    ) {
      return null;
    }
    throw senderParticipantsError;
  }

  const senderConversationIds = (senderParticipants ?? [])
    .map((row: { conversation_id?: string | null }) => row.conversation_id)
    .filter((id: string | null | undefined): id is string => Boolean(id));

  if (senderConversationIds.length === 0) return null;

  const { data: receiverParticipants, error: receiverParticipantsError } = await db
    .from('conversation_participants')
    .select('conversation_id')
    .eq('user_id', receiverId)
    .in('conversation_id', senderConversationIds);

  if (receiverParticipantsError) {
    if (
      isMessagingSchemaMissing(receiverParticipantsError) ||
      isMessagingTablePermissionDenied(receiverParticipantsError)
    ) {
      return null;
    }
    throw receiverParticipantsError;
  }

  const sharedConversationIds = (receiverParticipants ?? [])
    .map((row: { conversation_id?: string | null }) => row.conversation_id)
    .filter((id: string | null | undefined): id is string => Boolean(id));

  if (sharedConversationIds.length === 0) return null;

  const { data: conversations, error: conversationsError } = await db
    .from('conversations')
    .select('id, status')
    .in('id', sharedConversationIds)
    .limit(1);

  if (conversationsError) {
    if (isMessagingSchemaMissing(conversationsError) || isMessagingTablePermissionDenied(conversationsError)) {
      return { id: sharedConversationIds[0], status: 'active' };
    }
    throw conversationsError;
  }

  return (
    (conversations ?? []).find(
      (conversation: { status?: string | null }) =>
        !['deleted', 'archived', 'closed'].includes(String(conversation.status ?? 'active'))
    ) ?? null
  );
};

const getUserAverageRating = async (userId: string) => {
  const ratings: number[] = [];
  const [{ data: meetingReviews }, { data: legacyReviews }] = await Promise.all([
    db.from('meeting_reviews').select('rating').eq('reviewed_user_id', userId),
    db.from('reviews').select('rating').eq('reviewed_user_id', userId),
  ]);

  (meetingReviews ?? []).forEach((review: any) => {
    const rating = Number(review.rating);
    if (!Number.isNaN(rating)) ratings.push(rating);
  });
  (legacyReviews ?? []).forEach((review: any) => {
    const rating = Number(review.rating);
    if (!Number.isNaN(rating)) ratings.push(rating);
  });

  if (ratings.length === 0) return 0;
  return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
};

const getCompletedSessionCount = async (userId: string) => {
  const { data: participantRows, error: participantError } = await db
    .from('meeting_participants')
    .select('meeting_id')
    .eq('user_id', userId);

  if (participantError) {
    if (isMessagingSchemaMissing(participantError) || isMessagingTablePermissionDenied(participantError)) {
      return 0;
    }
    throw participantError;
  }

  const meetingIds = Array.from(
    new Set((participantRows ?? []).map((row: any) => row.meeting_id).filter(Boolean))
  );
  if (meetingIds.length === 0) return 0;

  const { data: meetings, error: meetingsError } = await db
    .from('meetings')
    .select('id, status, end_at')
    .in('id', meetingIds);

  if (meetingsError) throw meetingsError;

  const now = Date.now();
  return (meetings ?? []).filter((meeting: any) => {
    if (meeting.status === 'cancelled') return false;
    if (meeting.status === 'completed') return true;
    return meeting.end_at ? new Date(meeting.end_at).getTime() < now : false;
  }).length;
};

export const messagesAPI = {
  getCurrentUser: async () => {
    const { getAuthUser } = await import('@/lib/auth');
    return getAuthUser();
  },

  getCurrentUserAccess: async (): Promise<UserAccessRecord | null> => {
    const { getAuthUser } = await import('@/lib/auth');
    const authUser = await getAuthUser();
    if (!authUser) return null;
    const authData = { user: authUser };

    const { data, error } = await db
      .from('profiles')
      .select('id, full_name, plan, status')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return {
        id: authData.user.id,
        full_name: null,
        plan: null,
        status: null,
      };
    }

    return data as UserAccessRecord;
  },

  assertCurrentUserCanInteract: async () => {
    const access = await messagesAPI.getCurrentUserAccess();

    if (!access) {
      throw new Error('Not authenticated');
    }

    if (access.status === 'banned') {
      throw new Error('ACCOUNT_BANNED');
    }

    

    return access;
  },

  getProfileName: async (userId: string) => {
    const { data, error } = await db
      .from('profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    return data?.full_name || 'SkillSwap Member';
  },

  getContactStateWithUser: async (
    senderId: string,
    receiverId: string
  ): Promise<ContactState> => {
    if (!senderId || !receiverId || senderId === receiverId) {
      return { status: 'none' };
    }

    const activeConversation = await getActiveConversationBetweenUsers(senderId, receiverId);
    if (activeConversation?.id) {
      return { status: 'conversation', conversationId: activeConversation.id };
    }

    const existingRequest = await getExistingRequestBetweenUsers(senderId, receiverId);
    if (existingRequest?.status === 'pending') {
      return { status: 'pending', requestId: existingRequest.id };
    }

    return { status: 'none' };
  },

  getConversationsForUser: async (userId: string): Promise<ConversationRecord[]> => {
    const { data: participants, error: participantsError } = await db
      .from('conversation_participants')
      .select('conversation_id')
      .eq('user_id', userId);
    if (participantsError) {
      if (isMessagingSchemaMissing(participantsError)) return [];
      throw participantsError;
    }

    const conversationIds = (participants || [])
      .map((row: { conversation_id?: string | null }) => row.conversation_id)
      .filter((id: string | null | undefined): id is string => Boolean(id));

    if (conversationIds.length === 0) return [];

    const { data, error } = await db
      .from('conversations')
      .select('id,created_by,name,role,status,last_message,updated_at,unread')
      .in('id', conversationIds)
      .order('updated_at', { ascending: false });
    if (error) {
      if (isMessagingSchemaMissing(error)) return [];
      throw error;
    }
    return (data || []) as ConversationRecord[];
  },

  getMessages: async (conversationId: string): Promise<MessageRecord[]> => {
    const { data, error } = await db
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data || []) as MessageRecord[];
  },

  sendMessage: async (conversationId: string, text: string, senderId?: string, senderName?: string) => {
    await messagesAPI.assertCurrentUserCanInteract();

    const payload = {
      conversation_id: conversationId,
      sender_id: senderId || null,
      text,
      sender_name: senderName || null,
    };
    const { data, error } = await db.from('messages').insert([payload]).select();
    if (error) throw error;
    // update conversation last_message and updated_at
    await db
      .from('conversations')
      .update({ last_message: text, updated_at: new Date().toISOString() })
      .eq('id', conversationId);
    return data?.[0] || null;
  },

  onMessage: (conversationId: string, callback: (msg: MessageRecord) => void) => {
    const subscription = db
      .channel('public:messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload: any) => {
        // payload.new contains the inserted row
        callback(payload.new as MessageRecord);
      })
      .subscribe();

    return () => {
      db.removeChannel(subscription);
    };
  },

  /* Requests flow: create a connection request, list requests for a user, and respond */
  createRequest: async (payload: {
    post_id?: string | null;
    sender_id?: string | null;
    sender_name?: string | null;
    receiver_id?: string | null;
    receiver_name?: string | null;
    message?: string | null;
    status?: 'pending' | 'accepted' | 'rejected';
  }) => {
    await messagesAPI.assertCurrentUserCanInteract();

    if (payload.sender_id && payload.receiver_id && payload.sender_id !== payload.receiver_id) {
      const [existingRequest, activeConversation] = await Promise.all([
        getExistingRequestBetweenUsers(payload.sender_id, payload.receiver_id),
        getActiveConversationBetweenUsers(payload.sender_id, payload.receiver_id),
      ]);

      if (activeConversation) {
        const error = new Error('CONVERSATION_ALREADY_EXISTS') as Error & { conversationId?: string };
        error.conversationId = activeConversation.id;
        throw error;
      }

      if (existingRequest) {
        throw new Error('REQUEST_ALREADY_EXISTS');
      }

      const rules = await getMessagingRules(payload.receiver_id);
      if (!rules.allow_messages) throw new Error('MESSAGING_NOT_ALLOWED');

      if (rules.block_non_matches_messages) {
        const [hasAcceptedContact, hasSharedSkill] = await Promise.all([
          usersHaveAcceptedContact(payload.sender_id, payload.receiver_id),
          usersHaveSharedSkill(payload.sender_id, payload.receiver_id),
        ]);
        if (!hasAcceptedContact && !hasSharedSkill) {
          throw new Error('MESSAGING_MATCH_REQUIRED');
        }
      }

      if (rules.min_rating > 0) {
        const senderRating = await getUserAverageRating(payload.sender_id);
        if (senderRating < rules.min_rating) throw new Error('MESSAGING_MIN_RATING_REQUIRED');
      }

      if (rules.min_completed_sessions > 0) {
        const completedSessions = await getCompletedSessionCount(payload.sender_id);
        if (completedSessions < rules.min_completed_sessions) {
          throw new Error('MESSAGING_MIN_SESSIONS_REQUIRED');
        }
      }
    }

    const { data, error } = await db.from('requests').insert([payload]).select();
    if (error) {
      if (isMessagingSchemaMissing(error)) {
        throw new Error('REQUESTS_TABLE_MISSING');
      }
      if (isMessagingTablePermissionDenied(error)) {
        throw new Error('MESSAGING_GRANTS_MISSING');
      }
      throw error;
    }
    if (!error && payload.receiver_id) {
      console.log('[messagesAPI] Request created, triggering notification for:', payload.receiver_id);
      try {
        await notificationsAPI.createNotification({
          recipient_id: payload.receiver_id,
          title: 'Messaging request',
          body: `${payload.sender_name || 'Someone'} sent you a messaging request.`,
          reference_type: 'request',
          reference_id: payload.sender_id || null,
        });
      } catch (notifyErr) {
        console.warn('[messagesAPI] Request notification failed:', notifyErr);
      }
    }
    return data?.[0] || null;
  },

  getIncomingRequests: async (userId: string): Promise<RequestRecord[]> => {
    const { data, error } = await db
      .from('requests')
      .select('*')
      .eq('receiver_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) {
      if (isMessagingSchemaMissing(error)) return [];
      throw error;
    }
    return (data || []) as RequestRecord[];
  },

  getOutgoingRequests: async (userId: string): Promise<RequestRecord[]> => {
    const { data, error } = await db
      .from('requests')
      .select('*')
      .eq('sender_id', userId)
      .eq('status', 'pending')
      .eq('hidden_by_sender', false)
      .order('created_at', { ascending: false });
    if (error) {
      if (isMessagingSchemaMissing(error)) return [];
      throw error;
    }
    return (data || []) as RequestRecord[];
  },

  respondToRequest: async (requestId: string, action: 'accepted' | 'rejected') => {
    await messagesAPI.assertCurrentUserCanInteract();

    // update request status
    const { data: updated, error: updateErr } = await db
      .from('requests')
      .update({ status: action, responded_at: new Date().toISOString() })
      .eq('id', requestId)
      .select()
      .single();
    if (updateErr) {
      if (isMessagingSchemaMissing(updateErr)) {
        throw new Error('REQUESTS_TABLE_MISSING');
      }
      if (isMessagingTablePermissionDenied(updateErr)) {
        throw new Error('MESSAGING_GRANTS_MISSING');
      }
      throw updateErr;
    }

    if (action === 'accepted') {
      // create a new conversation and participants
      const senderId = updated?.sender_id || null;
      const receiverId = updated?.receiver_id || null;
      const convPayload: Partial<ConversationRecord> = {
        opened_from_request_id: requestId,
        name: updated?.sender_name || 'محادثة',
        role: null,
        status: 'online',
        last_message: updated?.message || null,
        updated_at: new Date().toISOString(),
      };
      const { data: convRows, error: convErr } = await db.from('conversations').insert([convPayload]).select();
      if (convErr) {
        if (isMessagingSchemaMissing(convErr)) throw new Error('MESSAGING_TABLES_MISSING');
        if (isMessagingTablePermissionDenied(convErr)) throw new Error('MESSAGING_GRANTS_MISSING');
        throw convErr;
      }
      const conversation = (convRows?.[0] || null) as ConversationRecord | null;

      if (conversation && (senderId || receiverId)) {
        const participants: Partial<ParticipantRecord>[] = [];
        if (senderId) participants.push({ conversation_id: conversation.id, user_id: senderId });
        if (receiverId) participants.push({ conversation_id: conversation.id, user_id: receiverId });
        if (participants.length) {
          const { error: partErr } = await db.from('conversation_participants').insert(participants);
          if (partErr) {
            if (isMessagingSchemaMissing(partErr)) throw new Error('MESSAGING_TABLES_MISSING');
            if (isMessagingTablePermissionDenied(partErr)) throw new Error('MESSAGING_GRANTS_MISSING');
            throw partErr;
          }
        }

        const introMessage = `${updated?.sender_name || 'مستخدم'} قام بمراسلتك وتم قبول الطلب.`;
        const { error: msgErr } = await db.from('messages').insert([
          {
            conversation_id: conversation.id,
            sender_id: senderId,
            sender_name: updated?.sender_name || 'SkillSwap Member',
            text: introMessage,
          },
        ]);
        if (msgErr) {
          if (isMessagingSchemaMissing(msgErr)) throw new Error('MESSAGING_TABLES_MISSING');
          if (isMessagingTablePermissionDenied(msgErr)) throw new Error('MESSAGING_GRANTS_MISSING');
          throw msgErr;
        }
      }

      return { request: updated, conversation };
    }

    return { request: updated };
  },

  deleteConversation: async (conversationId: string) => {
    const { getAuthUser } = await import('@/lib/auth');
    const authUser = await getAuthUser();
    if (!authUser?.id) {
      throw new Error('Not authenticated');
    }
    const user = { data: { user: authUser } };

    // Verify user is a participant in this conversation
    const { data: participant, error: checkErr } = await db
      .from('conversation_participants')
      .select('id')
      .eq('conversation_id', conversationId)
      .eq('user_id', user.data.user.id)
      .maybeSingle();
    
    if (checkErr || !participant) {
      throw new Error('Permission denied');
    }

    // Delete all messages in the conversation first
    const { error: msgErr } = await db
      .from('messages')
      .delete()
      .eq('conversation_id', conversationId);
    if (msgErr) {
      if (isMessagingSchemaMissing(msgErr)) throw new Error('MESSAGING_TABLES_MISSING');
      if (isMessagingTablePermissionDenied(msgErr)) throw new Error('MESSAGING_GRANTS_MISSING');
      throw msgErr;
    }

    // Delete all participants
    const { error: partErr } = await db
      .from('conversation_participants')
      .delete()
      .eq('conversation_id', conversationId);
    if (partErr) {
      if (isMessagingSchemaMissing(partErr)) throw new Error('MESSAGING_TABLES_MISSING');
      if (isMessagingTablePermissionDenied(partErr)) throw new Error('MESSAGING_GRANTS_MISSING');
      throw partErr;
    }

    // Delete the conversation
    const { error: convErr } = await db
      .from('conversations')
      .delete()
      .eq('id', conversationId);
    if (convErr) {
      if (isMessagingSchemaMissing(convErr)) throw new Error('MESSAGING_TABLES_MISSING');
      if (isMessagingTablePermissionDenied(convErr)) throw new Error('MESSAGING_GRANTS_MISSING');
      throw convErr;
    }
  },

  deleteRequest: async (requestId: string) => {
    const { getAuthUser } = await import('@/lib/auth');
    const authUser = await getAuthUser();
    if (!authUser?.id) {
      throw new Error('Not authenticated');
    }
    const user = { data: { user: authUser } };
    
    // First get the request to verify ownership
    const { data: request, error: fetchErr } = await db
      .from('requests')
      .select('sender_id, receiver_id')
      .eq('id', requestId)
      .maybeSingle();
    
    if (fetchErr || !request) {
      throw new Error('Request not found');
    }
    
    // Verify user is either sender or receiver
    const isOwner = request.sender_id === user.data.user.id || request.receiver_id === user.data.user.id;
    if (!isOwner) {
      throw new Error('Permission denied');
    }

    const { error } = await db
      .from('requests')
      .delete()
      .eq('id', requestId);
    if (error) {
      if (isMessagingSchemaMissing(error)) throw new Error('REQUESTS_TABLE_MISSING');
      if (isMessagingTablePermissionDenied(error)) throw new Error('MESSAGING_GRANTS_MISSING');
      throw error;
    }
  },

  hideOutgoingRequest: async (requestId: string) => {
    const { getAuthUser } = await import('@/lib/auth');
    const authUser = await getAuthUser();
    if (!authUser?.id) {
      throw new Error('Not authenticated');
    }
    const user = { data: { user: authUser } };
    
    // Verify user is the sender
    const { data: request, error: fetchErr } = await db
      .from('requests')
      .select('sender_id')
      .eq('id', requestId)
      .maybeSingle();
    
    if (fetchErr || !request) {
      throw new Error('Request not found');
    }
    
    if (request.sender_id !== user.data.user.id) {
      throw new Error('Permission denied');
    }

    // Update the request to mark as hidden_by_sender
    const { error } = await db
      .from('requests')
      .update({ hidden_by_sender: true })
      .eq('id', requestId);
    if (error) {
      if (isMessagingSchemaMissing(error)) throw new Error('REQUESTS_TABLE_MISSING');
      if (isMessagingTablePermissionDenied(error)) throw new Error('MESSAGING_GRANTS_MISSING');
      throw error;
    }
  },
};
