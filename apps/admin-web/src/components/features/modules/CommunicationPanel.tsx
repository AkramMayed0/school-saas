'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, MoreVertical, Pencil, Plus, Reply, Search, Send, Trash2, X } from 'lucide-react';
import { apiFetch, getSession } from '@/lib/api';
import { createCommunicationSocket } from '@/lib/socket';
import { Locale } from '@/lib/design-tokens';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Surface,
} from '@/components/ui';

const ROLE_AR: Record<string, string> = {
  SCHOOL_ADMIN: 'مدير',
  VICE_PRINCIPAL: 'وكيل',
  SUPERVISOR: 'مشرف',
  TEACHER: 'معلم',
  PARENT: 'ولي أمر',
  STUDENT: 'طالب',
};

function splitReplyMessage(
  text: string,
  currentUserFullName?: string,
  youLabel = 'أنت',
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
        rawQuote = `${youLabel}: ${rawQuote.slice(colonIdx + 2)}`;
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

export function CommunicationPanel({
  schoolId,
  locale,
}: {
  schoolId: string;
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [contacts, setContacts] = useState<
    { userId: string; fullName: string; roles: string[] }[]
  >([]);
  const [conversations, setConversations] = useState<
    {
      id: string;
      otherUser: { id: string; fullName: string } | null;
      lastMessage: { content: string; createdAt?: string } | null;
    }[]
  >([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [messages, setMessages] = useState<
    { id: string; content: string; senderId?: string; createdAt?: string; sender: { id?: string; fullName: string } }[]
  >([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<{
    id: string;
    content: string;
    senderId?: string;
    sender: { id?: string; fullName: string };
  } | null>(null);
  const currentUserId = getSession()?.user.id;
  const currentUserFullName = getSession()?.user.fullName;
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [search, setSearch] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [autoReplyNotice, setAutoReplyNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Menus & Edit/Delete modals
  const [openConvMenu, setOpenConvMenu] = useState(false);
  const [openMsgMenuId, setOpenMsgMenuId] = useState<string | null>(null);
  const [editMsgModal, setEditMsgModal] = useState<{ id: string; content: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId],
  );

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.otherUser?.fullName || '').toLowerCase().includes(q) ||
        (c.lastMessage?.content || '').toLowerCase().includes(q),
    );
  }, [conversations, search]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => c.fullName.toLowerCase().includes(q));
  }, [contacts, contactSearch]);

  const openConv = useCallback(
    async (convId: string) => {
      setActiveConvId(convId);
      setAutoReplyNotice('');
      try {
        const msgs = await apiFetch<typeof messages>(
          `/communication/conversations/${convId}/messages`,
          { schoolId },
        );
        setMessages(msgs);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load messages');
      }
    },
    [schoolId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [c, convs] = await Promise.all([
        apiFetch<typeof contacts>('/communication/contacts', { schoolId }),
        apiFetch<typeof conversations>('/communication/conversations', { schoolId }),
      ]);
      setContacts(c);
      setConversations(convs);
      if (convs[0]) {
        setActiveConvId((prev) => prev || convs[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (activeConvId) {
      openConv(activeConvId);
    }
  }, [activeConvId, openConv]);

  useEffect(() => {
    const socket = createCommunicationSocket(schoolId);
    if (!socket) return;
    if (activeConvId) {
      socket.emit('join_conversation', activeConvId);
    }
    socket.on(
      'new_message',
      (msg: {
        id: string;
        conversationId?: string;
        content: string;
        createdAt?: string;
        sender: { fullName: string };
      }) => {
        if (activeConvId && msg.conversationId === activeConvId) {
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
          );
        }
        apiFetch<typeof conversations>('/communication/conversations', { schoolId })
          .then(setConversations)
          .catch(() => {});
      },
    );
    return () => {
      socket.disconnect();
    };
  }, [activeConvId, schoolId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  async function startWith(targetUserId: string) {
    setShowNewModal(false);
    setContactSearch('');
    const conv = await apiFetch<{ id: string }>('/communication/conversations', {
      method: 'POST',
      schoolId,
      body: JSON.stringify({ targetUserId }),
    });
    await load();
    await openConv(conv.id);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConvId || !draft.trim()) return;
    const targetAuthorName = replyTo?.sender.fullName || '';
    const finalContent = replyTo
      ? `↩ ${targetAuthorName ? `${targetAuthorName}: ` : ''}${stripReplyPrefix(replyTo.content).slice(0, 50)}\n${draft.trim()}`
      : draft.trim();
    const res = await apiFetch<{ outsideWorkHoursReply: string | null }>(
      `/communication/conversations/${activeConvId}/messages`,
      {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ content: finalContent }),
      },
    );
    setDraft('');
    setReplyTo(null);
    if (res.outsideWorkHoursReply) setAutoReplyNotice(res.outsideWorkHoursReply);
    await openConv(activeConvId);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'التواصل والمحادثات الخاصة' : 'Direct Communication'}
        subtitle={
          isAr
            ? 'محادثات ثنائية آمنة بدون كشف أرقام الهواتف مع احترام ساعات عمل المعلم'
            : 'Privacy-first 1-on-1 messaging with teacher work-hour auto-replies'
        }
      />

      <div className="flex justify-end">
        <Button size="sm" onClick={() => setShowNewModal(true)}>
          <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{isAr ? 'محادثة جديدة' : 'New Chat'}</span>
        </Button>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {/* Conversations Sidebar */}
          <div className="space-y-2.5">
            <div className="relative w-full">
              <Search
                className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
                strokeWidth={1.75}
              />
              <Input
                placeholder={isAr ? 'بحث في المحادثات...' : 'Search conversations...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-8 h-8 text-[12px] w-full"
              />
            </div>

            <Surface className="divide-y divide-academic-border overflow-hidden">
              {filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-academic-muted">
                  {isAr ? 'لا توجد محادثات مطابقة' : 'No conversations'}
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const name = conv.otherUser?.fullName || (isAr ? 'محادثة' : 'Conversation');
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => openConv(conv.id)}
                      className={`w-full text-start p-3 flex items-center gap-3 transition-colors duration-150 ${
                        activeConvId === conv.id
                          ? 'bg-academic-selected !border-s-[3px] !border-s-academic-primary'
                          : 'hover:bg-academic-bg'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-academic-selected border border-academic-primary/20 text-academic-primary font-bold text-[13px] flex items-center justify-center shrink-0">
                        {name.trim().charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-academic-text truncate">
                          {name}
                        </p>
                        <p className="text-[12px] text-academic-muted truncate mt-0.5">
                          {conv.lastMessage?.content ? stripReplyPrefix(conv.lastMessage.content) : '—'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </Surface>
          </div>

          {/* Active Chat Thread */}
          <Surface className="md:col-span-2 p-4 flex flex-col justify-between min-h-[420px]">
            {!activeConv ? (
              <EmptyState
                title={isAr ? 'اختر محادثة لعرضها' : 'Select a conversation'}
                description={
                  isAr
                    ? 'اختر من القائمة الجانبية أو ابدأ محادثة جديدة من الأعلى.'
                    : 'Choose an existing thread or start a new one above.'
                }
              />
            ) : (
              <>
                <div className="pb-3 mb-3 border-b border-academic-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[14px] font-semibold text-academic-text">
                      {activeConv.otherUser?.fullName || (isAr ? 'محادثة' : 'Conversation')}
                    </h3>
                    <Badge tone="neutral">{isAr ? 'محادثة خاصة' : 'Direct'}</Badge>
                  </div>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenConvMenu((v) => !v)}
                      className="p-1.5 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text"
                      title={isAr ? 'خيارات المحادثة' : 'Conversation options'}
                    >
                      <MoreVertical className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                    {openConvMenu && (
                      <div className="absolute end-0 top-9 z-20 w-44 rounded-[6px] border border-academic-border bg-academic-surface py-1 text-[12px]">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenConvMenu(false);
                            setConfirmState({
                              title: isAr ? 'حذف المحادثة' : 'Delete Conversation',
                              message: isAr
                                ? `هل أنت متأكد من حذف المحادثة مع "${activeConv.otherUser?.fullName ?? ''}"؟`
                                : 'Are you sure you want to delete this conversation?',
                              onConfirm: async () => {
                                await apiFetch(`/communication/conversations/${activeConv.id}`, {
                                  method: 'DELETE',
                                  schoolId,
                                });
                                setActiveConvId('');
                                setMessages([]);
                                await load();
                              },
                            });
                          }}
                          className="w-full text-start px-3 py-1.5 hover:bg-red-50 flex items-center gap-2 text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{isAr ? 'حذف المحادثة' : 'Delete Conversation'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-2 max-h-96 overflow-y-auto mb-3 pe-1 flex flex-col [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
                  {messages.length === 0 ? (
                    <p className="text-[12px] text-academic-muted text-center py-8">
                      {isAr ? 'لا توجد رسائل بعد، ابدأ المحادثة الآن.' : 'No messages yet.'}
                    </p>
                  ) : (
                    messages.map((m, idx) => {
                      const isMine = Boolean(
                        currentUserId &&
                          (m.senderId === currentUserId || m.sender?.id === currentUserId),
                      );
                      const { quote, body } = splitReplyMessage(
                        m.content,
                        currentUserFullName,
                        isAr ? 'أنت' : 'You',
                      );
                      return (
                        <div
                          key={m.id}
                          className={`max-w-[82%] p-3 rounded-2xl border text-[13px] ${
                            isMine
                              ? 'self-start bg-academic-primary text-white border-academic-primary rounded-ss-sm'
                              : 'self-end bg-academic-surface text-academic-text border-academic-border rounded-se-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <div className="flex items-center gap-2">
                              {!isMine && (
                                <span className="font-semibold text-academic-primary text-[11.5px]">
                                  {m.sender.fullName}
                                </span>
                              )}
                              {m.createdAt && (
                                <span
                                  className={`text-[10px] font-mono ${
                                    isMine ? 'text-white/75' : 'text-academic-muted'
                                  }`}
                                >
                                  {m.createdAt.slice(11, 16)}
                                </span>
                              )}
                            </div>
                            <div className="relative flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setReplyTo(m)}
                                className={`p-1 rounded-[4px] transition-colors ${
                                  isMine
                                    ? 'text-white/75 hover:text-white hover:bg-white/10'
                                    : 'text-academic-muted hover:text-academic-primary hover:bg-academic-bg'
                                }`}
                                title={isAr ? 'رد' : 'Reply'}
                              >
                                <Reply className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMsgMenuId((prev) => (prev === m.id ? null : m.id))
                                }
                                className={`p-1 rounded-[4px] transition-colors ${
                                  isMine
                                    ? 'text-white/75 hover:text-white hover:bg-white/10'
                                    : 'text-academic-muted hover:text-academic-text hover:bg-academic-bg'
                                }`}
                                title={isAr ? 'خيارات الرسالة' : 'Message options'}
                              >
                                <MoreVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              {openMsgMenuId === m.id && (
                                <div
                                  className={`absolute end-0 z-20 w-40 rounded-[8px] border border-academic-border bg-academic-surface py-1 text-[12px] shadow-lg ${
                                    idx === messages.length - 1 && messages.length > 1
                                      ? 'bottom-7'
                                      : 'top-7'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMsgMenuId(null);
                                      setReplyTo(m);
                                    }}
                                    className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                                  >
                                    <Reply className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                                    <span>{isAr ? 'رد على الرسالة' : 'Reply'}</span>
                                  </button>
                                  {isMine && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMsgMenuId(null);
                                          setEditMsgModal({ id: m.id, content: m.content });
                                        }}
                                        className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                                      >
                                        <Pencil className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                                        <span>{isAr ? 'تعديل الرسالة' : 'Edit'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMsgMenuId(null);
                                          setConfirmState({
                                            title: isAr ? 'حذف الرسالة' : 'Delete Message',
                                            message: isAr
                                              ? 'هل أنت متأكد من حذف هذه الرسالة؟'
                                              : 'Are you sure you want to delete this message?',
                                            onConfirm: async () => {
                                              await apiFetch(`/communication/messages/${m.id}`, {
                                                method: 'DELETE',
                                                schoolId,
                                              });
                                              await openConv(activeConvId);
                                            },
                                          });
                                        }}
                                        className="w-full text-start px-3 py-1.5 hover:bg-red-50 flex items-center gap-2 text-red-600"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                        <span>{isAr ? 'حذف الرسالة' : 'Delete'}</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          {quote && (
                            <div
                              className={`rounded-[6px] px-2.5 py-1.5 mb-1.5 text-[11.5px] border-s-[3px] ${
                                isMine
                                  ? 'bg-white/15 border-s-emerald-200 text-emerald-100'
                                  : 'bg-[#EAF4EC] border-s-academic-primary text-academic-primary'
                              }`}
                            >
                              <p className="line-clamp-2">{quote}</p>
                            </div>
                          )}
                          <p className="leading-relaxed whitespace-pre-wrap">{body}</p>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {autoReplyNotice && (
                  <div className="flex items-center gap-2 text-[12px] bg-[#F7F3EA] text-[#846E3E] border border-academic-accent/30 rounded-[4px] px-3 py-2 mb-2">
                    <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span>{autoReplyNotice}</span>
                  </div>
                )}

                {replyTo && (
                  <div className="flex items-center justify-between gap-2 bg-academic-selected border border-academic-primary/25 rounded-[6px] px-3 py-1.5 mb-2 text-[12px]">
                    <span className="text-academic-primary font-medium truncate">
                      {isAr ? 'رد على' : 'Replying to'}{' '}
                      {currentUserId &&
                      (replyTo.senderId === currentUserId || replyTo.sender?.id === currentUserId)
                        ? isAr
                          ? 'أنت'
                          : 'You'
                        : replyTo.sender.fullName}
                      : {stripReplyPrefix(replyTo.content)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="p-1 rounded-full hover:bg-academic-primary/15 text-academic-primary"
                      title={isAr ? 'إلغاء' : 'Cancel'}
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                )}

                <form onSubmit={send} className="flex gap-2 pt-2 border-t border-academic-border">
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={isAr ? 'اكتب رسالتك...' : 'Write a message...'}
                  />
                  <Button type="submit" disabled={!draft.trim()}>
                    <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'إرسال' : 'Send'}</span>
                  </Button>
                </form>
              </>
            )}
          </Surface>
        </div>
      )}

      {/* New Conversation Modal */}
      <Modal
        open={showNewModal}
        maxWidthClass="max-w-md"
        title={isAr ? 'بدء محادثة جديدة' : 'Start New Conversation'}
        subtitle={
          isAr ? 'اختر معلماً أو طالباً أو ولي أمر لبدء المراسلة' : 'Select a contact to message'
        }
        onClose={() => setShowNewModal(false)}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
              strokeWidth={1.75}
            />
            <Input
              placeholder={isAr ? 'بحث بالاسم...' : 'Search contacts...'}
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              className="ps-8 h-8 text-[12px]"
            />
          </div>
          <Surface className="divide-y divide-academic-border max-h-72 overflow-y-auto">
            {filteredContacts.length === 0 ? (
              <p className="p-4 text-center text-[12px] text-academic-muted">
                {isAr ? 'لا توجد جهات اتصال مطابقة' : 'No matching contacts'}
              </p>
            ) : (
              filteredContacts.map((c) => (
                <button
                  key={c.userId}
                  type="button"
                  onClick={() => startWith(c.userId)}
                  className="w-full text-start p-2.5 flex items-center justify-between gap-2 hover:bg-academic-bg transition-colors text-[12px]"
                >
                  <span className="font-medium text-academic-text">{c.fullName}</span>
                  <div className="flex gap-1">
                    {c.roles.map((r) => (
                      <Badge key={r} tone="neutral">
                        {isAr ? ROLE_AR[r] || r : r}
                      </Badge>
                    ))}
                  </div>
                </button>
              ))
            )}
          </Surface>
        </div>
      </Modal>

      {/* Edit Message Modal */}
      <Modal
        open={Boolean(editMsgModal)}
        title={isAr ? 'تعديل الرسالة' : 'Edit Message'}
        onClose={() => setEditMsgModal(null)}
      >
        {editMsgModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                await apiFetch(`/communication/messages/${editMsgModal.id}`, {
                  method: 'PATCH',
                  schoolId,
                  body: JSON.stringify({ content: editMsgModal.content }),
                });
                setEditMsgModal(null);
                await openConv(activeConvId);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to edit message');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <textarea
              required
              rows={3}
              value={editMsgModal.content}
              onChange={(e) =>
                setEditMsgModal({ ...editMsgModal, content: e.target.value })
              }
              className="w-full rounded-[4px] border border-academic-border bg-academic-surface p-2.5 text-[13px] text-academic-text focus:border-academic-primary focus:outline-none"
            />
            <Button type="submit" size="sm" disabled={busy} className="w-full">
              {busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديل' : 'Save'}
            </Button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={isAr ? 'حذف' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        loading={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setBusy(true);
          try {
            await confirmState.onConfirm();
            setConfirmState(null);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
