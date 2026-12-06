import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { appFetch } from '../api';
import { AppIcon } from '../components/AppIcon';
import { ActionSheetConfig } from '../components/MessageActionSheet';
import { SwipeToReply } from '../components/SwipeToReply';
import { createCommunicationSocket } from '../socket';
import { ThemeColors, useAppTheme } from '../theme';

function splitReplyMessage(
  text: string,
  currentUserFullName?: string,
): { quote: string | null; body: string } {
  const lines = text.split('\n');
  if (lines.length > 1 && lines[0].startsWith('↩ ')) {
    let rawQuote = lines[0].slice(2).trim();
    const uidMatch = rawQuote.match(/^\[\[uid:[^|\]]+\|([^\]]+)\]\]\s*(.*)$/);
    if (uidMatch) {
      rawQuote = `${uidMatch[1]}: ${uidMatch[2]}`;
    }
    const colonIdx = rawQuote.indexOf(': ');
    if (currentUserFullName && colonIdx > 0) {
      const quoteAuthor = rawQuote.slice(0, colonIdx).trim();
      const me = currentUserFullName.trim();
      if (quoteAuthor === me || quoteAuthor.startsWith(`${me} (`)) {
        rawQuote = `أنت: ${rawQuote.slice(colonIdx + 2)}`;
      }
    }
    return {
      quote: rawQuote,
      body: lines.slice(1).join('\n').trim(),
    };
  }
  return { quote: null, body: text };
}

function stripReplyPrefix(text: string): string {
  return splitReplyMessage(text).body.trim();
}

export interface ConversationItem {
  id: string;
  otherUser: { id?: string; fullName: string } | null;
  lastMessage: { content: string; createdAt?: string } | null;
}

interface MessageItem {
  id: string;
  content: string;
  senderId: string;
  createdAt: string;
  sender?: { id: string; fullName: string };
}

interface ContactItem {
  id: string;
  fullName: string;
  roles: string[];
}

export function ChatScreen({
  token,
  schoolId,
  currentUserId,
  currentUserFullName,
  conversations,
  onRefreshConversations,
  onSubScreenChange,
  onOpenActionSheet,
}: {
  token: string;
  schoolId: string;
  currentUserId: string;
  currentUserFullName?: string;
  conversations: ConversationItem[];
  onRefreshConversations: () => void;
  onSubScreenChange?: (active: boolean) => void;
  onOpenActionSheet?: (cfg: ActionSheetConfig | null) => void;
}) {
  const { isDark, colors, sharedStyles } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [notice, setNotice] = useState('');

  const [showContacts, setShowContacts] = useState(false);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageItem | null>(null);
  const messagesScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bubbleRefs = useRef<Record<string, React.ComponentRef<typeof TouchableOpacity> | null>>({});

  const loadMessages = useCallback(
    async (convId: string, silent = false) => {
      try {
        const list = await appFetch<MessageItem[]>(
          `/communication/conversations/${convId}/messages`,
          { token, schoolId },
        );
        setMessages((prev) =>
          prev.length === list.length &&
          prev[prev.length - 1]?.id === list[list.length - 1]?.id
            ? prev
            : list,
        );
      } catch (e) {
        if (!silent) {
          setChatError(e instanceof Error ? e.message : 'تعذر تحميل الرسائل');
        }
      }
    },
    [token, schoolId],
  );

  useEffect(() => {
    if (!token) return;
    const socket = createCommunicationSocket(token);
    if (activeConv?.id) {
      socket.emit('join_conversation', activeConv.id);
    }
    socket.on('new_message', (msg: MessageItem & { conversationId?: string }) => {
      if (activeConv?.id && msg.conversationId === activeConv.id) {
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
        );
      }
      onRefreshConversations();
    });
    return () => {
      socket.disconnect();
    };
  }, [token, activeConv?.id, onRefreshConversations]);

  useEffect(() => {
    return () => onSubScreenChange?.(false);
  }, [onSubScreenChange]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeConv) {
        onSubScreenChange?.(false);
        setActiveConv(null);
        setMessages([]);
        setNotice('');
        return true;
      }
      if (showContacts) {
        setShowContacts(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeConv, showContacts, onSubScreenChange]);

  useEffect(() => {
    if (!activeConv) return;
    const t = setTimeout(() => {
      messagesScrollRef.current?.scrollToEnd({ animated: false });
    }, 80);
    return () => clearTimeout(t);
  }, [messages.length, activeConv?.id]);

  useEffect(() => {
    onSubScreenChange?.(false);
    setActiveConv(null);
    setMessages([]);
    setShowContacts(false);
    setChatError('');
    setNotice('');
  }, [schoolId, onSubScreenChange]);

  function openConversation(c: ConversationItem) {
    onSubScreenChange?.(true);
    setActiveConv(c);
    setShowContacts(false);
    setChatError('');
    setNotice('');
    setMessages([]);
    setLoadingMessages(true);
    requestAnimationFrame(async () => {
      await loadMessages(c.id);
      setLoadingMessages(false);
    });
  }

  async function openNewChatPicker() {
    setShowContacts((v) => !v);
    setChatError('');
    if (contacts.length === 0) {
      try {
        const list = await appFetch<ContactItem[]>('/communication/contacts', {
          token,
          schoolId,
        });
        setContacts(list);
      } catch (e) {
        setChatError(e instanceof Error ? e.message : 'تعذر تحميل جهات الاتصال');
      }
    }
  }

  async function startConversationWith(contact: ContactItem) {
    setChatError('');
    try {
      const conv = await appFetch<ConversationItem>('/communication/conversations', {
        method: 'POST',
        token,
        schoolId,
        body: JSON.stringify({ targetUserId: contact.id }),
      });
      onRefreshConversations();
      await openConversation({
        id: conv.id,
        otherUser: conv.otherUser ?? { id: contact.id, fullName: contact.fullName },
        lastMessage: conv.lastMessage ?? null,
      });
    } catch (e) {
      setChatError(e instanceof Error ? e.message : 'تعذر بدء المحادثة');
    }
  }

  async function sendMessage() {
    if (!activeConv || !draft.trim()) return;
    setSending(true);
    setChatError('');
    setNotice('');
    try {
      if (editingMsg) {
        await appFetch(`/communication/messages/${editingMsg.id}`, {
          method: 'PATCH',
          token,
          schoolId,
          body: JSON.stringify({ content: draft.trim() }),
        });
        const updatedText = draft.trim();
        setMessages((prev) =>
          prev.map((m) => (m.id === editingMsg.id ? { ...m, content: updatedText } : m)),
        );
        setEditingMsg(null);
        setDraft('');
        onRefreshConversations();
        return;
      }

      const targetAuthorName =
        replyTo?.senderId === currentUserId
          ? currentUserFullName || replyTo?.sender?.fullName || ''
          : replyTo?.sender?.fullName || activeConv.otherUser?.fullName || '';
      const finalContent = replyTo
        ? `↩ ${targetAuthorName ? `${targetAuthorName}: ` : ''}${stripReplyPrefix(replyTo.content).slice(0, 50)}\n${draft.trim()}`
        : draft.trim();
      const res = await appFetch<{
        outsideWorkingHours?: boolean;
        autoReply?: string | null;
      }>(`/communication/conversations/${activeConv.id}/messages`, {
        method: 'POST',
        token,
        schoolId,
        body: JSON.stringify({ content: finalContent }),
      });
      setDraft('');
      setReplyTo(null);
      if (res?.outsideWorkingHours) {
        setNotice(
          res.autoReply ||
            'تم إرسال رسالتك، وهي خارج ساعات عمل المعلم وسيتم الرد عليها في أقرب وقت.',
        );
      }
      await loadMessages(activeConv.id);
      onRefreshConversations();
    } catch (e) {
      setChatError(e instanceof Error ? e.message : 'تعذر إرسال الرسالة');
    } finally {
      setSending(false);
    }
  }

  async function deleteMessage(msg: MessageItem) {
    setChatError('');
    try {
      await appFetch(`/communication/messages/${msg.id}`, {
        method: 'DELETE',
        token,
        schoolId,
      });
      setMessages((prev) => prev.filter((m) => m.id !== msg.id));
      onRefreshConversations();
    } catch (e) {
      setChatError(e instanceof Error ? e.message : 'تعذر حذف الرسالة');
    }
  }

  if (activeConv) {
    return (
      <View style={{ flex: 1 }}>
        <View style={styles.convHeader}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => {
              onSubScreenChange?.(false);
              setActiveConv(null);
              setMessages([]);
              setNotice('');
            }}
            accessibilityLabel="رجوع إلى المحادثات"
          >
            <AppIcon name="back" size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>
              {(activeConv.otherUser?.fullName || 'م').trim().charAt(0)}
            </Text>
          </View>
          <View style={styles.convHeaderText}>
            <Text style={sharedStyles.cardTitle} numberOfLines={1}>
              {activeConv.otherUser?.fullName || 'محادثة'}
            </Text>
            <Text style={styles.convHeaderSub}>محادثة مباشرة</Text>
          </View>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => loadMessages(activeConv.id)}
            accessibilityLabel="تحديث الرسائل"
          >
            <AppIcon name="refresh" size={18} color={colors.muted} />
          </TouchableOpacity>
        </View>

        {chatError ? <Text style={sharedStyles.errorBox}>{chatError}</Text> : null}
        {notice ? <Text style={styles.noticeBox}>{notice}</Text> : null}

        <ScrollView
          ref={messagesScrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          onContentSizeChange={() => messagesScrollRef.current?.scrollToEnd({ animated: true })}
        >
          {loadingMessages ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 24 }} />
          ) : messages.length === 0 ? (
            <Text style={sharedStyles.emptyText}>ابدأ المحادثة بكتابة أول رسالة.</Text>
          ) : (
            messages.map((m) => {
              const isMine = m.senderId === currentUserId;
              const { quote, body } = splitReplyMessage(m.content, currentUserFullName);
              return (
                <SwipeToReply
                  key={m.id}
                  onReply={() => {
                    setEditingMsg(null);
                    setReplyTo(m);
                  }}
                >
                  <TouchableOpacity
                    ref={(el) => {
                      bubbleRefs.current[m.id] = el;
                    }}
                    activeOpacity={1}
                    delayLongPress={260}
                    onLongPress={(e) => {
                      if (!isMine || !onOpenActionSheet) return;
                      const pageY = e.nativeEvent.pageY;
                      const openWithRect = (anchorRect?: {
                        x: number;
                        y: number;
                        width: number;
                        height: number;
                      }) =>
                        onOpenActionSheet({
                          anchorY: pageY,
                          anchorRect,
                          align: 'right',
                          quote,
                          preview: body,
                          time: m.createdAt ? m.createdAt.slice(11, 16) : undefined,
                          actions: [
                            {
                              label: 'تعديل الرسالة',
                              onPress: () => {
                                setReplyTo(null);
                                setEditingMsg(m);
                                setDraft(stripReplyPrefix(m.content));
                              },
                            },
                            {
                              label: 'حذف الرسالة',
                              danger: true,
                              onPress: () => {
                                void deleteMessage(m);
                              },
                            },
                          ],
                        });
                      const node = bubbleRefs.current[m.id];
                      if (node?.measureInWindow) {
                        node.measureInWindow((x, y, width, height) => {
                          openWithRect(width > 0 ? { x, y, width, height } : undefined);
                        });
                      } else {
                        openWithRect(undefined);
                      }
                    }}
                    style={[styles.msgBubble, isMine ? styles.msgMine : styles.msgTheirs]}
                  >
                    {quote ? (
                      <View
                        style={[
                          styles.replyQuoteBox,
                          isMine ? styles.replyQuoteMine : styles.replyQuoteTheirs,
                        ]}
                      >
                        <Text
                          style={[
                            styles.replyQuoteText,
                            isMine && styles.replyQuoteTextMine,
                          ]}
                          numberOfLines={2}
                        >
                          {quote}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={[styles.msgText, isMine && styles.msgTextMine]}>
                      {body}
                    </Text>
                    <Text style={[styles.msgTime, isMine && styles.msgTimeMine]}>
                      {m.createdAt ? m.createdAt.slice(11, 16) : ''}
                    </Text>
                  </TouchableOpacity>
                </SwipeToReply>
              );
            })
          )}
        </ScrollView>

        {(replyTo || editingMsg) && (
          <View style={styles.contextBanner}>
            <TouchableOpacity
              style={styles.contextCancelBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => {
                setReplyTo(null);
                setEditingMsg(null);
                if (editingMsg) setDraft('');
              }}
              accessibilityLabel="إلغاء"
            >
              <AppIcon name="close" size={12} color={colors.primary} />
            </TouchableOpacity>
            <Text style={styles.contextText} numberOfLines={1}>
              {editingMsg
                ? `تعديل: ${stripReplyPrefix(editingMsg.content)}`
                : `رد على ${
                    replyTo?.senderId === currentUserId
                      ? 'أنت'
                      : activeConv.otherUser?.fullName || ''
                  }: ${replyTo ? stripReplyPrefix(replyTo.content) : ''}`}
            </Text>
          </View>
        )}

        <View style={styles.composerRow}>
          <TouchableOpacity
            style={[
              styles.sendCircleBtn,
              (!draft.trim() || sending) && styles.sendCircleBtnDisabled,
            ]}
            disabled={!draft.trim() || sending}
            onPress={sendMessage}
            accessibilityLabel="إرسال الرسالة"
          >
            <AppIcon name="send" size={17} color="#FFFFFF" />
          </TouchableOpacity>
          <TextInput
            style={[sharedStyles.input, styles.composerInput]}
            placeholder={editingMsg ? 'عدّل رسالتك...' : 'اكتب رسالتك...'}
            placeholderTextColor={colors.muted}
            value={draft}
            onChangeText={setDraft}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={sendMessage}
          />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
      <View style={styles.listHeader}>
        <TouchableOpacity style={sharedStyles.primaryBtn} onPress={openNewChatPicker}>
          <Text style={sharedStyles.primaryBtnText}>
            {showContacts ? 'إغلاق القائمة' : '+ محادثة جديدة'}
          </Text>
        </TouchableOpacity>
        <Text style={sharedStyles.sectionTitle}>المحادثات الخاصة</Text>
      </View>

      {chatError ? <Text style={sharedStyles.errorBox}>{chatError}</Text> : null}

      {showContacts && (
        <View style={styles.contactsPanel}>
          <Text style={styles.contactsHeading}>اختر شخصاً للتواصل:</Text>
          {contacts.length === 0 ? (
            <Text style={sharedStyles.cardSub}>لا توجد جهات اتصال متاحة.</Text>
          ) : (
            contacts.map((ct) => (
              <TouchableOpacity
                key={ct.id}
                style={styles.contactRow}
                onPress={() => startConversationWith(ct)}
              >
                <Text style={sharedStyles.cardTitle}>{ct.fullName}</Text>
                <Text style={styles.roleTag}>{ct.roles.join(' / ')}</Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {conversations.length === 0 ? (
        <Text style={sharedStyles.emptyText}>لا توجد محادثات حتى الآن.</Text>
      ) : (
        <View style={styles.listCard}>
          {conversations.map((c, idx) => {
            const name = c.otherUser?.fullName || 'مستخدم';
            const isLast = idx === conversations.length - 1;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.listRow, !isLast && styles.listRowBorder]}
                onPress={() => openConversation(c)}
                activeOpacity={0.7}
              >
                <View style={styles.rowAvatar}>
                  <Text style={styles.rowAvatarText}>
                    {name.trim().charAt(0)}
                  </Text>
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {c.lastMessage?.content
                      ? stripReplyPrefix(c.lastMessage.content)
                      : 'اضغط لفتح المحادثة'}
                  </Text>
                </View>
                <View style={styles.rowMeta}>
                  {c.lastMessage?.createdAt ? (
                    <Text style={styles.rowTime}>
                      {c.lastMessage.createdAt.slice(11, 16)}
                    </Text>
                  ) : null}
                  <Text style={styles.rowChevron}>‹</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(COLORS: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
  listCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  listRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.selected,
    borderWidth: 1,
    borderColor: COLORS.primary + '30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAvatarText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  rowBody: {
    flex: 1,
    alignItems: 'flex-end',
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'right',
  },
  rowSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 3,
    textAlign: 'right',
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowTime: {
    fontSize: 10.5,
    color: COLORS.muted,
  },
  rowChevron: {
    fontSize: 18,
    color: COLORS.muted,
    fontWeight: '600',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  contactsPanel: {
    backgroundColor: COLORS.selected,
    borderWidth: 1,
    borderColor: COLORS.primary + '33',
    borderRadius: 6,
    padding: 10,
    marginBottom: 12,
  },
  contactsHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    textAlign: 'right',
    marginBottom: 6,
  },
  contactRow: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 5,
    padding: 8,
    marginBottom: 6,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roleTag: {
    fontSize: 10,
    color: COLORS.muted,
  },
  convHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.selected,
    borderWidth: 1,
    borderColor: COLORS.primary + '33',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  convHeaderText: {
    flex: 1,
    alignItems: 'flex-end',
  },
  convHeaderSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 1,
  },
  noticeBox: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.accent,
    color: COLORS.warningText,
    fontSize: 12,
    padding: 8,
    borderRadius: 8,
    textAlign: 'right',
    marginBottom: 8,
  },
  messagesList: {
    paddingBottom: 12,
    gap: 8,
  },
  msgBubble: {
    minWidth: 72,
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  msgMine: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  msgTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  msgText: {
    fontSize: 13,
    color: COLORS.text,
    textAlign: 'right',
  },
  msgTextMine: {
    color: '#FFFFFF',
  },
  replyQuoteBox: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginBottom: 6,
    borderRightWidth: 3,
  },
  replyQuoteMine: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRightColor: '#A7F3D0',
  },
  replyQuoteTheirs: {
    backgroundColor: COLORS.quoteBg,
    borderRightColor: COLORS.primary,
  },
  replyQuoteText: {
    fontSize: 12,
    color: COLORS.primary,
    textAlign: 'right',
    lineHeight: 17,
  },
  replyQuoteTextMine: {
    color: '#D1FAE5',
  },
  msgTime: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 3,
    textAlign: 'left',
  },
  msgTimeMine: {
    color: '#D5E3DC',
  },
  composerRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.selected,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
    gap: 8,
  },
  contextText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
    textAlign: 'right',
  },
  contextCancelBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: isDark ? '#253B30' : '#D6E2D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    height: 40,
    marginBottom: 0,
    borderRadius: 20,
    paddingHorizontal: 16,
    backgroundColor: COLORS.surface,
  },
  sendCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleBtnDisabled: {
    backgroundColor: isDark ? '#334039' : '#C7CEC6',
  },
});
}
