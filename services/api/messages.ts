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
