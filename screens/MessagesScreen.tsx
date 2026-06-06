import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Brand } from '@/constants/brand';
import { BRAND_ASSETS } from '@/constants/brandAssets';
import { cancelMeeting, createMeeting, loadConversationMeetings } from '@/lib/meetings';
import { messagesAPI, type ConversationRecord, type MessageRecord, type RequestRecord } from '@/services/api/messages';
import { getSupabaseClient } from '@/services/supabase/client';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';

const formatDateTime = (dateString: string) =>
  new Date(dateString).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

export function MessagesScreen() {
  const router = useRouter();
  const { conversation: conversationParam } = useLocalSearchParams<{ conversation?: string }>();
  const insets = useSafeAreaInsets();
  const [currentUserId, setCurrentUserId] = useState('');
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConversationId, setActiveConversationId] = useState('');
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<RequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<RequestRecord[]>([]);
  const [draftMessage, setDraftMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [meetingModal, setMeetingModal] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('SkillSwap session');
  const [meetingStart, setMeetingStart] = useState(new Date());
  const [meetingEnd, setMeetingEnd] = useState(new Date(Date.now() + 3600000));
  const [showPicker, setShowPicker] = useState<'start' | 'end' | null>(null);
  const [pickerMode, setPickerMode] = useState<'date' | 'time'>('date');
  const [creatingMeeting, setCreatingMeeting] = useState(false);

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowPicker(null);
    }
    if (selectedDate && showPicker === 'start') {
      setMeetingStart(selectedDate);
    } else if (selectedDate && showPicker === 'end') {
      setMeetingEnd(selectedDate);
    }
  };

  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => (c.name || '').toLowerCase().includes(q) || (c.last_message || '').toLowerCase().includes(q));
  }, [conversations, searchTerm]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const user = await messagesAPI.getCurrentUser();
      if (!user) return;
      setCurrentUserId(user.id);
      const [convs, incoming, outgoing] = await Promise.all([
        messagesAPI.getConversationsForUser(user.id),
        messagesAPI.getIncomingRequests(user.id),
        messagesAPI.getOutgoingRequests(user.id),
      ]);
      setConversations(convs);
      setIncomingRequests(incoming);
      setOutgoingRequests(outgoing);
      if (conversationParam && convs.some((c) => c.id === conversationParam)) {
        setActiveConversationId(conversationParam);
      } else if (convs.length > 0 && !activeConversationId) {
        setActiveConversationId(convs[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [activeConversationId, conversationParam]);

  const loadMessages = useCallback(async (conversationId: string) => {
    if (!conversationId) return;
    const data = await messagesAPI.getMessages(conversationId);
    setMessages(data);
  }, []);

  useEffect(() => {
    loadAll();
    const db = getSupabaseClient();
    const sub = db.channel('public:messages_all')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        loadAll();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => {
        loadAll();
      })
      .subscribe();
    return () => {
      db.removeChannel(sub);
    };
  }, [loadAll]);

  useEffect(() => {
    if (activeConversationId) {
      loadMessages(activeConversationId);
      loadConversationMeetings(activeConversationId).then(setMeetings);
      const unsub = messagesAPI.onMessage(activeConversationId, (msg) => {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      });
      return unsub;
    }
  }, [activeConversationId, loadMessages]);

  const refreshMeetings = useCallback(async () => {
    if (!activeConversationId) return;
    setMeetings(await loadConversationMeetings(activeConversationId));
  }, [activeConversationId]);

  const handleSend = async () => {
    const text = draftMessage.trim();
    if (!text || !activeConversationId) return;
    try {
      setSending(true);
      const name = await messagesAPI.getProfileName(currentUserId);
      await messagesAPI.sendMessage(activeConversationId, text, currentUserId, name);
      setDraftMessage('');
      await loadMessages(activeConversationId);
      await loadAll();
    } catch {
      Alert.alert('Error', 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const handleRespondRequest = async (requestId: string, action: 'accepted' | 'rejected') => {
    try {
      await messagesAPI.respondToRequest(requestId, action);
      await loadAll();
      Alert.alert('Done', action === 'accepted' ? 'Request accepted. Conversation opened.' : 'Request rejected.');
    } catch {
      Alert.alert('Error', 'Could not update request.');
    }
  };

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Brand.indigo600} />
      </View>
    );
  }

  if (!currentUserId) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top, padding: 24 }]}>
        <Text style={styles.emptyChatSub}>Sign in to use messages</Text>
        <Button title="Login" onPress={() => router.push('/(auth)/login')} style={{ marginTop: 16, alignSelf: 'stretch' }} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.pageTitle}>Messages</Text>
        <Pressable onPress={() => setShowRequests(!showRequests)} style={styles.requestsBtn}>
          <Ionicons name="mail-unread" size={22} color={Brand.indigo600} />
          {(incomingRequests.length + outgoingRequests.length) > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{incomingRequests.length}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {showRequests && (
        <Card style={styles.requestsCard}>
          <Text style={styles.requestsTitle}>Pending Requests</Text>
          {incomingRequests.map((req) => (
            <View key={req.id} style={styles.requestRow}>
              <Text style={styles.requestName}>{req.sender_name}</Text>
              <Text style={styles.requestMsg} numberOfLines={2}>{req.message}</Text>
              <View style={styles.requestActions}>
                <Button title="Accept" size="sm" onPress={() => handleRespondRequest(req.id!, 'accepted')} style={{ flex: 1 }} />
                <Button title="Reject" variant="outline" size="sm" onPress={() => handleRespondRequest(req.id!, 'rejected')} style={{ flex: 1 }} />
              </View>
            </View>
          ))}
          {incomingRequests.length === 0 && <Text style={styles.noReq}>No incoming requests</Text>}
          {outgoingRequests.length > 0 && (
            <>
              <Text style={[styles.requestsTitle, { marginTop: 12 }]}>Sent Requests</Text>
              {outgoingRequests.map((req) => (
                <View key={req.id} style={styles.requestRow}>
                  <Text style={styles.requestName}>To {req.receiver_name}</Text>
                  <Text style={styles.requestMsg} numberOfLines={2}>{req.message}</Text>
                  <Button
                    title="Hide"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await messagesAPI.hideOutgoingRequest(req.id!);
                      await loadAll();
                    }}
                  />
                </View>
              ))}
            </>
          )}
        </Card>
      )}

      <View style={styles.split}>
        <View style={styles.sidebar}>
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={18} color={Brand.slate400} />
            <TextInput value={searchTerm} onChangeText={setSearchTerm} placeholder="Search conversations" style={styles.searchInput} />
          </View>
          <FlatList
            data={filteredConversations}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => setActiveConversationId(item.id)}
                style={[styles.convItem, activeConversationId === item.id && styles.convItemActive]}>
                <View style={styles.convAvatar}>
                  <Image source={BRAND_ASSETS.iconSquare} style={styles.convAvatarLogo} />
                </View>
                <View style={styles.convText}>
                  <Text style={styles.convName} numberOfLines={1}>{item.name || 'Conversation'}</Text>
                  <Text style={styles.convPreview} numberOfLines={1}>{item.last_message || 'No messages yet'}</Text>
                </View>
                {(item.unread ?? 0) > 0 && (
                  <View style={styles.unreadDot}>
                    <Text style={styles.unreadDotText}>{item.unread}</Text>
                  </View>
                )}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={styles.emptyConv}>No conversations yet</Text>}
          />
        </View>

        <View style={styles.chatPane}>
          {activeConversation ? (
            <>
              <View style={styles.chatHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.chatTitle}>{activeConversation.name || 'Chat'}</Text>
                  <Text style={styles.chatSub}>SkillSwap Exchange</Text>
                </View>
                <Pressable onPress={() => setMeetingModal(true)} style={{ padding: 8 }}>
                  <Ionicons name="calendar-outline" size={22} color={Brand.indigo600} />
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert('Delete conversation?', 'This cannot be undone.', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: async () => {
                          await messagesAPI.deleteConversation(activeConversationId);
                          setActiveConversationId('');
                          await loadAll();
                        },
                      },
                    ])
                  }
                  style={{ padding: 8 }}>
                  <Ionicons name="trash-outline" size={22} color={Brand.rose600} />
                </Pressable>
              </View>
              {meetings.length > 0 && (
                <View style={styles.meetingsWrap}>
                  {meetings.map((m) => (
                    <View key={m.id} style={styles.meetingRow}>
                      <Text style={styles.meetingTitle}>{m.title}</Text>
                      <Text style={styles.meetingTime}>{formatDateTime(m.start_at)}</Text>
                      {m.status === 'scheduled' && m.meeting_url && (
                        <Button
                          title="Join"
                          size="sm"
                          style={{ backgroundColor: Brand.emerald600, marginTop: 4, marginBottom: 4 }}
                          onPress={() => Linking.openURL(m.meeting_url)}
                        />
                      )}
                      {m.status === 'scheduled' && (
                        <Button
                          title="Cancel"
                          size="sm"
                          variant="outline"
                          onPress={async () => {
                            await cancelMeeting(m.id, 'Cancelled from chat');
                            await refreshMeetings();
                          }}
                        />
                      )}
                    </View>
                  ))}
                </View>
              )}
              <FlatList
                data={messages}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.messagesList}
                renderItem={({ item }) => {
                  const incoming = item.sender_id !== currentUserId;
                  return (
                    <View style={[styles.bubble, incoming ? styles.bubbleIn : styles.bubbleOut]}>
                      <Text style={[styles.bubbleText, !incoming && { color: '#fff' }]}>{item.text}</Text>
                      <Text style={[styles.bubbleTime, !incoming && { color: 'rgba(255,255,255,0.7)' }]}>
                        {formatDateTime(item.created_at)}
                      </Text>
                    </View>
                  );
                }}
              />
              <View style={[styles.composer, { paddingBottom: insets.bottom + 8 }]}>
                <TextInput
                  value={draftMessage}
                  onChangeText={setDraftMessage}
                  placeholder="Type a message..."
                  style={styles.composerInput}
                  multiline
                />
                <Pressable onPress={handleSend} disabled={sending} style={styles.sendBtn}>
                  <Ionicons name="send" size={22} color="#fff" />
                </Pressable>
              </View>
            </>
          ) : (
            <View style={styles.emptyChat}>
              <Ionicons name="chatbubbles-outline" size={48} color={Brand.slate400} />
              <Text style={styles.emptyChatTitle}>Select a conversation</Text>
              <Text style={styles.emptyChatSub}>Or accept a message request to start chatting</Text>
            </View>
          )}
        </View>
      </View>

      <Modal visible={meetingModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={styles.chatTitle}>Schedule meeting</Text>
            <TextInput value={meetingTitle} onChangeText={setMeetingTitle} placeholder="Title" style={styles.composerInput} />
            
            <View style={{ marginTop: 12, gap: 12 }}>
              <View>
                <Text style={styles.chatSub}>Start Time</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Button 
                    title={meetingStart.toLocaleDateString()} 
                    variant="outline" 
                    onPress={() => { setPickerMode('date'); setShowPicker('start'); }} 
                    style={{ flex: 1 }} 
                  />
                  <Button 
                    title={meetingStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} 
                    variant="outline" 
                    onPress={() => { setPickerMode('time'); setShowPicker('start'); }} 
                    style={{ flex: 1 }} 
                  />
                </View>
              </View>

              <View>
                <Text style={styles.chatSub}>End Time</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Button 
                    title={meetingEnd.toLocaleDateString()} 
                    variant="outline" 
                    onPress={() => { setPickerMode('date'); setShowPicker('end'); }} 
                    style={{ flex: 1 }} 
                  />
                  <Button 
                    title={meetingEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} 
                    variant="outline" 
                    onPress={() => { setPickerMode('time'); setShowPicker('end'); }} 
                    style={{ flex: 1 }} 
                  />
                </View>
              </View>
            </View>

            {showPicker && (
              <DateTimePicker
                value={showPicker === 'start' ? meetingStart : meetingEnd}
                mode={pickerMode}
                is24Hour={true}
                display="default"
                onChange={handleDateChange}
              />
            )}
            
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 24 }}>
              <Button title="Cancel" variant="outline" onPress={() => setMeetingModal(false)} style={{ flex: 1 }} />
              <Button
                title="Create"
                loading={creatingMeeting}
                style={{ flex: 1 }}
                onPress={async () => {
                  if (!activeConversationId) return;
                  try {
                    setCreatingMeeting(true);
                    await createMeeting({
                      conversationId: activeConversationId,
                      title: meetingTitle,
                      startAt: meetingStart.toISOString(),
                      endAt: meetingEnd.toISOString(),
                    });
                    setMeetingModal(false);
                    await refreshMeetings();
                  } catch (e: any) {
                    Alert.alert('Error', e.message || 'Could not schedule meeting.');
                  } finally {
                    setCreatingMeeting(false);
                  }
                }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.slate50 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Brand.slate200 },
  pageTitle: { fontSize: 24, fontWeight: '900' },
  requestsBtn: { padding: 8 },
  badge: { position: 'absolute', top: 4, right: 4, backgroundColor: Brand.rose600, borderRadius: 10, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  requestsCard: { margin: 12, maxHeight: 200 },
  requestsTitle: { fontWeight: '900', marginBottom: 8 },
  requestRow: { marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  requestName: { fontWeight: '800' },
  requestMsg: { color: Brand.slate500, fontSize: 13, marginVertical: 4 },
  requestActions: { flexDirection: 'row', gap: 8 },
  noReq: { color: Brand.slate400, fontSize: 13 },
  split: { flex: 1, flexDirection: 'column' },
  sidebar: { maxHeight: 220, borderBottomWidth: 1, borderBottomColor: Brand.slate200, backgroundColor: '#fff' },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 12, paddingHorizontal: 12, backgroundColor: Brand.slate50, borderRadius: 12 },
  searchInput: { flex: 1, paddingVertical: 10 },
  convItem: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  convItemActive: { backgroundColor: '#eef2ff' },
  convAvatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: Brand.indigo600, alignItems: 'center', justifyContent: 'center' },
  convAvatarLogo: { width: 30, height: 30, borderRadius: 15 },
  convText: { flex: 1 },
  convName: { fontWeight: '800' },
  convPreview: { fontSize: 12, color: Brand.slate500, marginTop: 2 },
  unreadDot: { backgroundColor: Brand.indigo600, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  unreadDotText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  emptyConv: { textAlign: 'center', padding: 16, color: Brand.slate400 },
  chatPane: { flex: 1 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  meetingsWrap: { padding: 12, backgroundColor: '#eef2ff', borderBottomWidth: 1, borderBottomColor: Brand.slate100 },
  meetingRow: { marginBottom: 8 },
  meetingTitle: { fontWeight: '800' },
  meetingTime: { fontSize: 12, color: Brand.slate500 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
  modalCard: { padding: 16 },
  chatTitle: { fontSize: 18, fontWeight: '900' },
  chatSub: { fontSize: 12, color: Brand.emerald600, fontWeight: '600' },
  messagesList: { padding: 16, flexGrow: 1 },
  bubble: { maxWidth: '85%', marginBottom: 10, padding: 12, borderRadius: 16 },
  bubbleIn: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: Brand.slate200 },
  bubbleOut: { alignSelf: 'flex-end', backgroundColor: Brand.indigo600 },
  bubbleText: { fontSize: 15, lineHeight: 20 },
  bubbleTime: { fontSize: 10, color: Brand.slate400, marginTop: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: Brand.slate200 },
  composerInput: { flex: 1, maxHeight: 100, borderWidth: 1, borderColor: Brand.slate200, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: Brand.indigo600, alignItems: 'center', justifyContent: 'center' },
  emptyChat: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyChatTitle: { fontWeight: '900', fontSize: 18, marginTop: 12 },
  emptyChatSub: { color: Brand.slate500, marginTop: 8, textAlign: 'center' },
});
