'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  MessageSquare,
  MoreVertical,
  Pencil,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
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
  Modal,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';

export interface GroupItem {
  id: string;
  name: string;
  description?: string | null;
  type: string;
  _count: { members: number; posts: number };
}

interface PostItem {
  id: string;
  content: string;
  allowComments: boolean;
  isPinned: boolean;
  createdAt: string;
  author: { fullName: string };
  _count: { comments: number };
}

interface CommentItem {
  id: string;
  content: string;
  createdAt: string;
  author: { id?: string; fullName: string };
}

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

const TYPE_LABELS: Record<string, { ar: string; en: string }> = {
  CLASS: { ar: 'قناة فصل', en: 'Classroom' },
  GENERAL: { ar: 'عامة / نشاط', en: 'General' },
  ACTIVITY: { ar: 'نشاط', en: 'Activity' },
};

export function GroupsPanel({
  schoolId,
  groups,
  classrooms,
  staff,
  students,
  locale,
  onRefresh,
}: {
  schoolId: string;
  groups: GroupItem[];
  classrooms: { id: string; name: string; grade: { name: string } }[];
  staff: { user: { id: string; fullName: string } }[];
  students: { user: { id: string; fullName: string } }[];
  locale: Locale;
  onRefresh: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const currentUserId = getSession()?.user.id;
  const currentUserFullName = getSession()?.user.fullName;
  const [search, setSearch] = useState('');
  const [activeGroupId, setActiveGroupId] = useState<string>(groups[0]?.id || '');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [postContent, setPostContent] = useState('');
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [replyCommentByPost, setReplyCommentByPost] = useState<Record<string, CommentItem | null>>({});
  const [editingComment, setEditingComment] = useState<{ postId: string; id: string; content: string; quote: string | null } | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const postRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupClassId, setGroupClassId] = useState('');
  const [groupDesc, setGroupDesc] = useState('');

  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newMemberCanPost, setNewMemberCanPost] = useState(false);

  // Members Modal state
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [members, setMembers] = useState<
    {
      id: string;
      userId: string;
      canPost: boolean;
      user: { id: string; fullName: string; username: string };
    }[]
  >([]);

  // 3-dot menus
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [openCommentMenuId, setOpenCommentMenuId] = useState<string | null>(null);
  const [openChannelMenu, setOpenChannelMenu] = useState(false);
  const [openMemberMenuId, setOpenMemberMenuId] = useState<string | null>(null);

  // Edit / Delete Channel & Post state
  const [editGroupModal, setEditGroupModal] = useState<{
    id: string;
    name: string;
    description: string;
  } | null>(null);
  const [editPostModal, setEditPostModal] = useState<{
    id: string;
    content: string;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) || null,
    [groups, activeGroupId],
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(q));
  }, [groups, search]);

  const sortedPosts = useMemo(
    () => [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [posts],
  );

  const loadPosts = useCallback(
    async (groupId: string) => {
      if (!groupId) return;
      try {
        const list = await apiFetch<PostItem[]>(`/groups/${groupId}/posts`, { schoolId });
        setPosts(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load posts');
      }
    },
    [schoolId],
  );

  useEffect(() => {
    if (groups.length === 0) {
      if (activeGroupId) setActiveGroupId('');
      setPosts([]);
      return;
    }
    if (!groups.some((g) => g.id === activeGroupId)) {
      setActiveGroupId(groups[0].id);
    }
  }, [groups, activeGroupId]);

  useEffect(() => {
    if (activeGroupId && groups.some((g) => g.id === activeGroupId)) {
      setError('');
      loadPosts(activeGroupId);
    }
  }, [activeGroupId, groups, loadPosts]);

  useEffect(() => {
    if (!activeGroupId) return;
    const socket = createCommunicationSocket(schoolId);
    if (!socket) return;
    socket.emit('join_group', activeGroupId);

    socket.on('group_post', (payload: { groupId: string; post: PostItem }) => {
      if (payload.groupId !== activeGroupId) return;
      setPosts((prev) =>
        prev.some((p) => p.id === payload.post.id) ? prev : [...prev, payload.post],
      );
    });

    socket.on(
      'group_comment',
      (payload: { groupId: string; postId: string; comment: CommentItem }) => {
        if (payload.groupId !== activeGroupId) return;
        setPosts((prev) =>
          prev.map((p) =>
            p.id === payload.postId
              ? { ...p, _count: { ...p._count, comments: p._count.comments + 1 } }
              : p,
          ),
        );
        setCommentsByPost((prev) => {
          const existing = prev[payload.postId];
          if (!existing) return prev;
          if (existing.some((c) => c.id === payload.comment.id)) return prev;
          return { ...prev, [payload.postId]: [...existing, payload.comment] };
        });
      },
    );

    return () => {
      socket.disconnect();
    };
  }, [activeGroupId, schoolId]);

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    setError('');
    setBusy(true);
    try {
      const created = await apiFetch<{ id: string }>('/groups', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          name: groupName,
          description: groupDesc.trim() || undefined,
          type: groupClassId ? 'CLASS' : 'GENERAL',
          classroomId: groupClassId || undefined,
        }),
      });
      setGroupName('');
      setGroupDesc('');
      setGroupClassId('');
      setShowCreateModal(false);
      await onRefresh();
      setActiveGroupId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create channel');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroupId || !postContent.trim()) return;
    setError('');
    setBusy(true);
    try {
      await apiFetch(`/groups/${activeGroupId}/posts`, {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ content: postContent }),
      });
      setPostContent('');
      await loadPosts(activeGroupId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdatePost(postId: string, patch: { allowComments?: boolean; isPinned?: boolean }) {
    await apiFetch(`/groups/posts/${postId}/settings`, {
      method: 'PATCH',
      schoolId,
      body: JSON.stringify(patch),
    });
    if (activeGroupId) await loadPosts(activeGroupId);
  }

  async function loadComments(postId: string) {
    if (commentsByPost[postId]) {
      setCommentsByPost((prev) => {
        const next = { ...prev };
        delete next[postId];
        return next;
      });
      return;
    }
    const list = await apiFetch<CommentItem[]>(`/groups/posts/${postId}/comments`, { schoolId });
    setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
  }

  async function handleAddComment(postId: string) {
    const text = commentDraft[postId]?.trim();
    if (!text) return;
    await apiFetch(`/groups/posts/${postId}/comments`, {
      method: 'POST',
      schoolId,
      body: JSON.stringify({ content: text }),
    });
    setCommentDraft((prev) => ({ ...prev, [postId]: '' }));
    const list = await apiFetch<CommentItem[]>(`/groups/posts/${postId}/comments`, { schoolId });
    setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
    if (activeGroupId) await loadPosts(activeGroupId);
  }

  async function loadMembers(groupId: string) {
    try {
      const list = await apiFetch<typeof members>(`/groups/${groupId}/members`, { schoolId });
      setMembers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members');
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroupId || !selectedUserId) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/groups/${activeGroupId}/members`, {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ userIds: [selectedUserId] }),
      });
      if (newMemberCanPost) {
        await apiFetch(`/groups/${activeGroupId}/members/${selectedUserId}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({ canPost: true }),
        });
      }
      setSelectedUserId('');
      setNewMemberCanPost(false);
      setShowAddMemberModal(false);
      await onRefresh();
      if (showMembersModal) await loadMembers(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'المجموعات والقنوات الطلابية' : 'Academic Channels & Groups'}
        subtitle={
          isAr
            ? 'قنوات منظمة للفصول والأنشطة: الإدارة والمعلمون ينشرون، والطلاب والأهالي يتفاعلون بالتعليقات'
            : 'Organized broadcast channels for classrooms and school activities'
        }
      />

      <div className="flex justify-end">
        <Button size="sm" onClick={() => setShowCreateModal(true)}>
          <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{isAr ? 'إنشاء قناة جديدة' : 'New Channel'}</span>
        </Button>
      </div>

      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        {/* Channels Sidebar */}
        <div className="space-y-2.5">
          <div className="relative w-full">
            <Search
              className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
              strokeWidth={1.75}
            />
            <Input
              placeholder={isAr ? 'بحث في القنوات...' : 'Search channels...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-8 h-8 text-[12px] w-full"
            />
          </div>
          <Surface className="divide-y divide-academic-border overflow-hidden">
          {filteredGroups.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-academic-muted">
              {isAr ? 'لا توجد قنوات مطابقة' : 'No matching channels'}
            </div>
          ) : (
            filteredGroups.map((g) => {
              const typeMeta = TYPE_LABELS[g.type];
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGroupId(g.id)}
                  className={`w-full text-start p-3.5 transition-colors duration-150 ${
                    activeGroupId === g.id
                      ? 'bg-academic-selected !border-s-[3px] !border-s-academic-primary'
                      : 'hover:bg-academic-bg'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-academic-text truncate">
                      {g.name}
                    </p>
                    <Badge tone="neutral">
                      {typeMeta ? (isAr ? typeMeta.ar : typeMeta.en) : g.type}
                    </Badge>
                  </div>
                  <p className="text-[11px] font-mono text-academic-muted mt-1">
                    {g._count.members} {isAr ? 'عضو' : 'members'} · {g._count.posts}{' '}
                    {isAr ? 'منشور' : 'posts'}
                  </p>
                </button>
              );
            })
          )}
          </Surface>
        </div>

        {/* Channel Feed */}
        <Surface className="md:col-span-2 p-4 space-y-4">
          {!activeGroup ? (
            <EmptyState
              title={isAr ? 'اختر قناة لعرض المنشورات' : 'Select a channel'}
              description={
                isAr
                  ? 'اختر قناة من القائمة الجانبية أو أنشئ قناة جديدة.'
                  : 'Select a channel or create a new one.'
              }
            />
          ) : (
            <>
              <div className="pb-3 border-b border-academic-border flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-semibold text-academic-text">
                      {activeGroup.name}
                    </h3>
                    <Badge tone="primary">
                      {TYPE_LABELS[activeGroup.type]
                        ? isAr
                          ? TYPE_LABELS[activeGroup.type].ar
                          : TYPE_LABELS[activeGroup.type].en
                        : activeGroup.type}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      loadMembers(activeGroup.id);
                      setShowMembersModal(true);
                    }}
                    className="text-[11px] text-academic-primary hover:underline mt-1 flex items-center gap-1.5 font-medium"
                  >
                    <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>
                      {isAr
                        ? `عرض الأعضاء (${activeGroup._count.members})`
                        : `View Members (${activeGroup._count.members})`}
                    </span>
                  </button>
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenChannelMenu((v) => !v)}
                    className="p-1.5 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text"
                    title={isAr ? 'خيارات القناة' : 'Channel options'}
                  >
                    <MoreVertical className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  {openChannelMenu && (
                    <div className="absolute end-0 top-9 z-20 w-48 rounded-[6px] border border-academic-border bg-academic-surface py-1 text-[12px]">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenChannelMenu(false);
                          loadMembers(activeGroup.id);
                          setShowMembersModal(true);
                        }}
                        className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                      >
                        <Users className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
                        <span>
                          {isAr
                            ? `أعضاء القناة (${activeGroup._count.members})`
                            : `Members (${activeGroup._count.members})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenChannelMenu(false);
                          setShowAddMemberModal(true);
                        }}
                        className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                      >
                        <UserPlus className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                        <span>{isAr ? 'إضافة أعضاء' : 'Add Member'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenChannelMenu(false);
                          setEditGroupModal({
                            id: activeGroup.id,
                            name: activeGroup.name,
                            description: activeGroup.description || '',
                          });
                        }}
                        className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                      >
                        <Pencil className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                        <span>{isAr ? 'تعديل القناة' : 'Edit Channel'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenChannelMenu(false);
                          setConfirmState({
                            title: isAr ? 'حذف القناة' : 'Delete Channel',
                            message: isAr
                              ? `هل أنت متأكد من حذف قناة "${activeGroup.name}" وجميع منشوراتها؟`
                              : `Delete channel "${activeGroup.name}" and all its posts?`,
                            onConfirm: async () => {
                              await apiFetch(`/groups/${activeGroup.id}`, {
                                method: 'DELETE',
                                schoolId,
                              });
                              setPosts([]);
                              await onRefresh();
                            },
                          });
                        }}
                        className="w-full text-start px-3 py-1.5 hover:bg-red-50 flex items-center gap-2 text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{isAr ? 'حذف القناة' : 'Delete Channel'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {(() => {
                const pinnedPosts = sortedPosts.filter((p) => p.isPinned);
                if (pinnedPosts.length === 0) return null;
                const activePinned = pinnedPosts[pinnedIndex % pinnedPosts.length];
                return (
                  <button
                    type="button"
                    onClick={() => {
                      postRefs.current[activePinned.id]?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                      if (pinnedPosts.length > 1) {
                        setPinnedIndex((i) => (i + 1) % pinnedPosts.length);
                      }
                    }}
                    className="w-full text-start flex items-center gap-2.5 bg-amber-50/90 hover:bg-amber-50 border border-amber-200 border-s-4 border-s-amber-500 rounded-[8px] px-3 py-2 transition-colors"
                  >
                    <Pin className="w-4 h-4 text-amber-600 shrink-0" strokeWidth={2} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-amber-700">
                        {isAr ? 'رسالة مثبتة' : 'Pinned Message'}
                        {pinnedPosts.length > 1
                          ? ` (${(pinnedIndex % pinnedPosts.length) + 1}/${pinnedPosts.length})`
                          : ''}
                      </p>
                      <p className="text-[12.5px] text-academic-text truncate">
                        {activePinned.content}
                      </p>
                    </div>
                  </button>
                );
              })()}

              {/* Post Composer */}
              <form onSubmit={handlePublishPost} className="space-y-2">
                <textarea
                  rows={2}
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder={isAr ? 'اكتب إعلاناً أو منشوراً جديداً في القناة...' : 'Write an announcement...'}
                  className="w-full rounded-[4px] border border-academic-border bg-academic-bg/40 p-2.5 text-[13px] text-academic-text focus:border-academic-primary focus:bg-academic-surface focus:outline-none"
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={busy || !postContent.trim()}>
                    <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'نشر في القناة' : 'Publish'}</span>
                  </Button>
                </div>
              </form>

              {/* Posts Feed */}
              {sortedPosts.length === 0 ? (
                <EmptyState
                  title={isAr ? 'لا توجد منشورات في هذه القناة بعد' : 'No posts yet'}
                  description={isAr ? 'اكتب أول منشور أو إعلان للطلاب والأهالي.' : 'Publish the first post above.'}
                />
              ) : (
                <div className="flex flex-col space-y-3">
                  {sortedPosts.map((post) => (
                    <div
                      key={post.id}
                      ref={(el) => {
                        postRefs.current[post.id] = el;
                      }}
                      className="max-w-[90%] p-3.5 rounded-2xl rounded-ss-sm border border-academic-border bg-academic-surface shadow-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-semibold text-academic-primary">
                            {post.author.fullName}
                          </span>
                          <span className="text-[10px] font-mono text-academic-muted">
                            {post.createdAt.slice(0, 10)}
                          </span>
                          {post.isPinned && (
                            <span title={isAr ? 'مثبت' : 'Pinned'}>
                              <Pin className="w-3.5 h-3.5 text-amber-600" strokeWidth={2} />
                            </span>
                          )}
                          {!post.allowComments && (
                            <Badge tone="neutral">{isAr ? 'التعليقات مقفلة' : 'Locked'}</Badge>
                          )}
                        </div>

                        {/* 3-dot actions menu */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuPostId((prev) => (prev === post.id ? null : post.id))
                            }
                            className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text"
                            title={isAr ? 'خيارات المنشور' : 'Post actions'}
                          >
                            <MoreVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>

                          {openMenuPostId === post.id && (
                            <div className="absolute end-0 top-8 z-20 w-44 rounded-[6px] border border-academic-border bg-academic-surface py-1 text-[12px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuPostId(null);
                                  handleUpdatePost(post.id, { isPinned: !post.isPinned });
                                }}
                                className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                              >
                                <Pin className="w-3.5 h-3.5 text-academic-accent" strokeWidth={1.75} />
                                <span>
                                  {post.isPinned
                                    ? isAr
                                      ? 'إلغاء التثبيت'
                                      : 'Unpin'
                                    : isAr
                                      ? 'تثبيت المنشور'
                                      : 'Pin post'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuPostId(null);
                                  handleUpdatePost(post.id, { allowComments: !post.allowComments });
                                }}
                                className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                              >
                                {post.allowComments ? (
                                  <Lock className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
                                )}
                                <span>
                                  {post.allowComments
                                    ? isAr
                                      ? 'قفل التعليقات'
                                      : 'Lock comments'
                                    : isAr
                                      ? 'فتح التعليقات'
                                      : 'Open comments'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuPostId(null);
                                  setEditPostModal({ id: post.id, content: post.content });
                                }}
                                className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                              >
                                <Pencil className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                                <span>{isAr ? 'تعديل المنشور' : 'Edit post'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuPostId(null);
                                  setConfirmState({
                                    title: isAr ? 'حذف المنشور' : 'Delete Post',
                                    message: isAr
                                      ? 'هل أنت متأكد من حذف هذا المنشور؟'
                                      : 'Are you sure you want to delete this post?',
                                    onConfirm: async () => {
                                      await apiFetch(`/groups/posts/${post.id}`, {
                                        method: 'DELETE',
                                        schoolId,
                                      });
                                      await loadPosts(activeGroupId);
                                      await onRefresh();
                                    },
                                  });
                                }}
                                className="w-full text-start px-3 py-1.5 hover:bg-red-50 flex items-center gap-2 text-red-700"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                <span>{isAr ? 'حذف المنشور' : 'Delete post'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="text-[13px] text-academic-text whitespace-pre-wrap leading-relaxed">
                        {post.content}
                      </p>

                      <div className="pt-2 border-t border-academic-border space-y-2">
                        <button
                          type="button"
                          onClick={() => loadComments(post.id)}
                          className="inline-flex items-center gap-1.5 text-[12px] text-academic-primary font-medium hover:underline"
                        >
                          <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>
                            {isAr
                              ? `التعليقات (${post._count.comments})`
                              : `Comments (${post._count.comments})`}
                          </span>
                        </button>

                        {commentsByPost[post.id] && (
                          <div className="flex flex-col space-y-2 pt-1">
                            {commentsByPost[post.id].map((c, cIdx) => {
                              const { quote, body } = splitReplyMessage(
                                c.content,
                                currentUserFullName,
                                isAr ? 'أنت' : 'You',
                              );
                              const isMineComment = Boolean(currentUserId && c.author?.id === currentUserId);
                              return (
                                <div
                                  key={c.id}
                                  className={`max-w-[82%] text-[12px] px-3.5 py-2 rounded-2xl border ${
                                    isMineComment
                                      ? 'self-start bg-academic-primary text-white border-academic-primary rounded-ss-sm'
                                      : 'self-end bg-academic-surface text-academic-text border-academic-border rounded-se-sm'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-3 mb-0.5">
                                    <span
                                      className={`font-semibold text-[11px] ${
                                        isMineComment ? 'text-emerald-100' : 'text-academic-primary'
                                      }`}
                                    >
                                      {isMineComment ? (isAr ? 'أنت' : 'You') : c.author.fullName}
                                    </span>
                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setOpenCommentMenuId((prev) => (prev === c.id ? null : c.id))
                                        }
                                        className={`p-1 rounded-[4px] transition-colors ${
                                          isMineComment
                                            ? 'text-white/80 hover:text-white hover:bg-white/10'
                                            : 'text-academic-muted hover:text-academic-text hover:bg-academic-bg'
                                        }`}
                                        title={isAr ? 'خيارات التعليق' : 'Comment options'}
                                      >
                                        <MoreVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                                      </button>
                                      {openCommentMenuId === c.id && (
                                        <div
                                          className={`absolute end-0 z-20 w-40 rounded-[8px] border border-academic-border bg-academic-surface py-1 text-[12px] shadow-lg ${
                                            cIdx === commentsByPost[post.id].length - 1 &&
                                            commentsByPost[post.id].length > 1
                                              ? 'bottom-7'
                                              : 'top-7'
                                          }`}
                                        >
                                          {post.allowComments && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setOpenCommentMenuId(null);
                                                setReplyCommentByPost((prev) => ({
                                                  ...prev,
                                                  [post.id]: c,
                                                }));
                                              }}
                                              className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                                            >
                                              <Reply className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                                              <span>{isAr ? 'رد على التعليق' : 'Reply'}</span>
                                            </button>
                                          )}
                                          {isMineComment && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setOpenCommentMenuId(null);
                                                setEditingComment({
                                                  postId: post.id,
                                                  id: c.id,
                                                  content: body,
                                                  quote,
                                                });
                                                setCommentDraft((prev) => ({
                                                  ...prev,
                                                  [post.id]: body,
                                                }));
                                              }}
                                              className="w-full text-start px-3 py-1.5 hover:bg-academic-bg flex items-center gap-2 text-academic-text"
                                            >
                                              <Pencil className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
                                              <span>{isAr ? 'تعديل التعليق' : 'Edit'}</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenCommentMenuId(null);
                                              setConfirmState({
                                                title: isAr ? 'حذف التعليق' : 'Delete Comment',
                                                message: isAr
                                                  ? 'هل أنت متأكد من حذف هذا التعليق؟'
                                                  : 'Delete this comment?',
                                                onConfirm: async () => {
                                                  await apiFetch(`/groups/comments/${c.id}`, {
                                                    method: 'DELETE',
                                                    schoolId,
                                                  });
                                                  await loadComments(post.id);
                                                  await loadPosts(activeGroupId);
                                                },
                                              });
                                            }}
                                            className="w-full text-start px-3 py-1.5 hover:bg-red-50 flex items-center gap-2 text-red-600"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                            <span>{isAr ? 'حذف التعليق' : 'Delete'}</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {quote && (
                                    <div
                                      className={`rounded-[6px] px-2 py-1 mb-1 text-[11px] border-s-[3px] ${
                                        isMineComment
                                          ? 'bg-white/15 border-s-emerald-200 text-emerald-100'
                                          : 'bg-[#EAF4EC] border-s-academic-primary text-academic-primary'
                                      }`}
                                    >
                                      <p className="line-clamp-2">{quote}</p>
                                    </div>
                                  )}
                                  <p className="whitespace-pre-wrap leading-relaxed">{body}</p>
                                </div>
                              );
                            })}
                            {post.allowComments && (
                              <div className="space-y-1.5 pt-1">
                                {(replyCommentByPost[post.id] || editingComment?.postId === post.id) && (
                                  <div className="flex items-center justify-between gap-2 bg-academic-selected border border-academic-primary/25 rounded-[6px] px-2.5 py-1 text-[11.5px]">
                                    <span className="text-academic-primary font-medium truncate">
                                      {editingComment?.postId === post.id
                                        ? `${isAr ? 'تعديل:' : 'Edit:'} ${editingComment.content}`
                                        : `${isAr ? 'رد على' : 'Reply to'} ${
                                            currentUserId &&
                                            replyCommentByPost[post.id]?.author?.id === currentUserId
                                              ? isAr
                                                ? 'أنت'
                                                : 'You'
                                              : replyCommentByPost[post.id]?.author.fullName
                                          }: ${stripReplyPrefix(replyCommentByPost[post.id]?.content || '')}`}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (editingComment?.postId === post.id) {
                                          setEditingComment(null);
                                          setCommentDraft((prev) => ({ ...prev, [post.id]: '' }));
                                        } else {
                                          setReplyCommentByPost((prev) => ({ ...prev, [post.id]: null }));
                                        }
                                      }}
                                      className="p-0.5 rounded-full hover:bg-academic-primary/15 text-academic-primary"
                                    >
                                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                                    </button>
                                  </div>
                                )}
                                <div className="flex gap-1.5">
                                  <Input
                                    placeholder={isAr ? 'أضف رداً...' : 'Write a reply...'}
                                    value={commentDraft[post.id] || ''}
                                    onChange={(e) =>
                                      setCommentDraft((prev) => ({
                                        ...prev,
                                        [post.id]: e.target.value,
                                      }))
                                    }
                                    className="h-8 text-[12px]"
                                  />
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={async () => {
                                      const text = (commentDraft[post.id] || '').trim();
                                      if (!text) return;
                                      if (editingComment?.postId === post.id) {
                                        const updated = editingComment.quote
                                          ? `↩ ${editingComment.quote}\n${text}`
                                          : text;
                                        await apiFetch(`/groups/comments/${editingComment.id}`, {
                                          method: 'PATCH',
                                          schoolId,
                                          body: JSON.stringify({ content: updated }),
                                        });
                                        setEditingComment(null);
                                        setCommentDraft((prev) => ({ ...prev, [post.id]: '' }));
                                        await loadComments(post.id);
                                        return;
                                      }
                                      const r = replyCommentByPost[post.id];
                                      if (r) {
                                        const finalContent = `↩ ${r.author.fullName}: ${stripReplyPrefix(r.content).slice(0, 50)}\n${text}`;
                                        await apiFetch(`/groups/posts/${post.id}/comments`, {
                                          method: 'POST',
                                          schoolId,
                                          body: JSON.stringify({ content: finalContent }),
                                        });
                                        setReplyCommentByPost((prev) => ({ ...prev, [post.id]: null }));
                                        setCommentDraft((prev) => ({ ...prev, [post.id]: '' }));
                                        await loadComments(post.id);
                                        await loadPosts(activeGroupId);
                                        return;
                                      }
                                      await handleAddComment(post.id);
                                    }}
                                  >
                                    {isAr ? 'إرسال' : 'Reply'}
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Surface>
      </div>

      {/* Create Channel Modal */}
      <Modal
        open={showCreateModal}
        title={isAr ? 'إنشاء قناة / مجموعة جديدة' : 'Create Channel / Group'}
        onClose={() => setShowCreateModal(false)}
      >
        <form onSubmit={handleCreateGroup} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم القناة' : 'Channel Name'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثال: قناة الصف الأول — 1-أ' : 'Channel name'}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'النوع / الفصل المرتبط' : 'Type / Classroom'}
            </label>
            <Select value={groupClassId} onChange={(e) => setGroupClassId(e.target.value)}>
              <option value="">{isAr ? 'مجموعة عامة / نشاط' : 'General / Activity'}</option>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'وصف مختصر (اختياري)' : 'Description (optional)'}
            </label>
            <Input
              placeholder={isAr ? 'الهدف من القناة...' : 'Channel description'}
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={busy} className="w-full">
            {busy ? (isAr ? 'جاري الإنشاء...' : 'Creating...') : isAr ? 'إنشاء القناة' : 'Create'}
          </Button>
        </form>
      </Modal>

      {/* Add Member Modal */}
      <Modal
        open={showAddMemberModal}
        title={isAr ? 'إضافة عضو إلى القناة' : 'Add Member to Channel'}
        onClose={() => setShowAddMemberModal(false)}
      >
        <form onSubmit={handleAddMember} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اختر طالباً أو معلماً' : 'Select Student or Staff'}
            </label>
            <Select
              required
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              <option value="">{isAr ? 'اختر عضواً...' : 'Select member...'}</option>
              <optgroup label={isAr ? 'الطاقم التعليمي' : 'Staff'}>
                {staff.map((s) => (
                  <option key={s.user.id} value={s.user.id}>
                    {s.user.fullName}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isAr ? 'الطلاب' : 'Students'}>
                {students.map((st) => (
                  <option key={st.user.id} value={st.user.id}>
                    {st.user.fullName}
                  </option>
                ))}
              </optgroup>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer">
            <input
              type="checkbox"
              checked={newMemberCanPost}
              onChange={(e) => setNewMemberCanPost(e.target.checked)}
            />
            <span>{isAr ? 'السماح له بالنشر وإرسال الرسائل في القناة' : 'Allow posting messages'}</span>
          </label>
          <Button type="submit" size="sm" disabled={busy || !selectedUserId} className="w-full">
            {isAr ? 'إضافة للقناة' : 'Add to Channel'}
          </Button>
        </form>
      </Modal>

      {/* Members List & Permissions Modal */}
      <Modal
        open={showMembersModal}
        maxWidthClass="max-w-lg"
        overflowClass="overflow-visible"
        title={isAr ? `أعضاء القناة (${members.length})` : `Channel Members (${members.length})`}
        subtitle={
          isAr
            ? 'تحكم في صلاحية النشر وإرسال الرسائل لكل عضو'
            : 'Manage posting permissions for each member'
        }
        onClose={() => setShowMembersModal(false)}
      >
        <div className="space-y-2 min-h-[220px]">
          {members.length === 0 ? (
            <EmptyState title={isAr ? 'لا يوجد أعضاء في هذه القناة' : 'No members'} />
          ) : (
            <Surface className="divide-y divide-academic-border">
              {members.map((m, idx) => (
                <div
                  key={m.id}
                  className="p-2.5 flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-academic-text truncate">{m.user.fullName}</p>
                    <p className="text-[11px] font-mono text-academic-muted">{m.user.username}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={m.canPost ? 'primary' : 'neutral'}>
                      {m.canPost
                        ? isAr
                          ? 'يمكنه النشر'
                          : 'Can post'
                        : isAr
                          ? 'قراءة فقط'
                          : 'Read only'}
                    </Badge>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMemberMenuId((prev) => (prev === m.id ? null : m.id))
                        }
                        className="p-1 rounded-[4px] border border-academic-border bg-academic-surface text-academic-muted hover:text-academic-text"
                        title={isAr ? 'خيارات العضو' : 'Member options'}
                      >
                        <MoreVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>

                      {openMemberMenuId === m.id && (
                        <div
                          className={`absolute end-0 z-30 w-48 rounded-[6px] border border-academic-border bg-academic-surface py-1 text-[12px] ${
                            idx >= members.length - 1 && members.length > 1
                              ? 'bottom-7'
                              : 'top-7'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={async () => {
                              setOpenMemberMenuId(null);
                              await apiFetch(`/groups/${activeGroupId}/members/${m.userId}`, {
                                method: 'PATCH',
                                schoolId,
                                body: JSON.stringify({ canPost: !m.canPost }),
                              });
                              await loadMembers(activeGroupId);
                            }}
                            className="w-full text-start px-3 py-1.5 hover:bg-academic-bg text-academic-text"
                          >
                            {m.canPost
                              ? isAr
                                ? 'تحويل إلى قراءة فقط'
                                : 'Set read-only'
                              : isAr
                                ? 'منح صلاحية النشر'
                                : 'Allow posting'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMemberMenuId(null);
                              setConfirmState({
                                title: isAr ? 'إزالة العضو من القناة' : 'Remove Member',
                                message: isAr
                                  ? `هل تريد إزالة "${m.user.fullName}" من هذه القناة؟`
                                  : `Remove "${m.user.fullName}" from this channel?`,
                                onConfirm: async () => {
                                  await apiFetch(`/groups/${activeGroupId}/members/${m.userId}`, {
                                    method: 'DELETE',
                                    schoolId,
                                  });
                                  await loadMembers(activeGroupId);
                                  await onRefresh();
                                },
                              });
                            }}
                            className="w-full text-start px-3 py-1.5 hover:bg-red-50 flex items-center gap-2 text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>{isAr ? 'إزالة من القناة' : 'Remove from channel'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </Surface>
          )}
        </div>
      </Modal>

      {/* Edit Channel Modal */}
      <Modal
        open={Boolean(editGroupModal)}
        title={isAr ? 'تعديل بيانات القناة' : 'Edit Channel'}
        onClose={() => setEditGroupModal(null)}
      >
        {editGroupModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                await apiFetch(`/groups/${editGroupModal.id}`, {
                  method: 'PATCH',
                  schoolId,
                  body: JSON.stringify({
                    name: editGroupModal.name,
                    description: editGroupModal.description,
                  }),
                });
                setEditGroupModal(null);
                await onRefresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to update channel');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'اسم القناة' : 'Channel Name'}
              </label>
              <Input
                required
                value={editGroupModal.name}
                onChange={(e) =>
                  setEditGroupModal({ ...editGroupModal, name: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'الوصف' : 'Description'}
              </label>
              <Input
                value={editGroupModal.description}
                onChange={(e) =>
                  setEditGroupModal({ ...editGroupModal, description: e.target.value })
                }
              />
            </div>
            <Button type="submit" size="sm" disabled={busy} className="w-full">
              {busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديلات' : 'Save'}
            </Button>
          </form>
        )}
      </Modal>

      {/* Edit Post Modal */}
      <Modal
        open={Boolean(editPostModal)}
        title={isAr ? 'تعديل المنشور' : 'Edit Post'}
        onClose={() => setEditPostModal(null)}
      >
        {editPostModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                await apiFetch(`/groups/posts/${editPostModal.id}`, {
                  method: 'PATCH',
                  schoolId,
                  body: JSON.stringify({ content: editPostModal.content }),
                });
                setEditPostModal(null);
                if (activeGroupId) await loadPosts(activeGroupId);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to update post');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <textarea
              required
              rows={4}
              value={editPostModal.content}
              onChange={(e) =>
                setEditPostModal({ ...editPostModal, content: e.target.value })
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
