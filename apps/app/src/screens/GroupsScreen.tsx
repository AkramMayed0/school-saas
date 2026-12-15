import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { ActionSheetConfig, SheetAction } from '../components/MessageActionSheet';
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

export interface GroupItem {
  id: string;
  name: string;
  type: string;
  _count: { members: number; posts: number };
  unreadCount?: number;
  posts?: {
    content: string;
    createdAt?: string;
    author?: { fullName: string };
  }[];
}

interface PostItem {
  id: string;
  content: string;
  allowComments: boolean;
  isPinned?: boolean;
  createdAt?: string;
  author: { fullName: string };
  _count: { comments: number };
}

interface CommentItem {
  id: string;
  content: string;
  authorId?: string;
  createdAt?: string;
  author: { id?: string; fullName: string };
}

export function GroupsScreen({
  token,
  schoolId,
  currentUserId,
  currentUserFullName,
  groups,
  canPost,
  seenPostsByGroup,
  onMarkGroupRead,
  onSubScreenChange,
  onOpenActionSheet,
}: {
  token: string;
  schoolId: string;
  currentUserId?: string;
  currentUserFullName?: string;
  groups: GroupItem[];
  canPost: boolean;
  seenPostsByGroup?: Record<string, number>;
  onMarkGroupRead?: (groupId: string, count: number) => void;
  onSubScreenChange?: (active: boolean) => void;
  onOpenActionSheet?: (cfg: ActionSheetConfig | null) => void;
}) {
  const { isDark, colors, sharedStyles } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [selectedGroup, setSelectedGroup] = useState<GroupItem | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [newPostText, setNewPostText] = useState('');
  const [activeCommentPost, setActiveCommentPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);
  const [editingComment, setEditingComment] = useState<CommentItem | null>(null);
  const [replyToComment, setReplyToComment] = useState<CommentItem | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const postYOffsets = useRef<Record<string, number>>({});
  const commentsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const postsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bubbleRefs = useRef<Record<string, React.ComponentRef<typeof TouchableOpacity> | null>>({});

  useEffect(() => {
    return () => onSubScreenChange?.(false);
  }, [onSubScreenChange]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeCommentPost) {
        setActiveCommentPost(null);
        setComments([]);
        setError('');
        return true;
      }
      if (selectedGroup) {
        onSubScreenChange?.(false);
        setSelectedGroup(null);
        setPosts([]);
        setError('');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeCommentPost, selectedGroup, onSubScreenChange]);

  useEffect(() => {
    if (!activeCommentPost) return;
    const t = setTimeout(() => {
      commentsScrollRef.current?.scrollToEnd({ animated: false });
    }, 80);
    return () => clearTimeout(t);
  }, [comments.length, activeCommentPost?.id]);

  useEffect(() => {
    if (!selectedGroup || activeCommentPost) return;
    const t = setTimeout(() => {
      postsScrollRef.current?.scrollToEnd({ animated: false });
    }, 80);
    return () => clearTimeout(t);
  }, [posts.length, selectedGroup?.id, activeCommentPost]);

  useEffect(() => {
    if (!token || !selectedGroup?.id) return;
    const groupId = selectedGroup.id;
    const socket = createCommunicationSocket(token, schoolId);
    socket.emit('join_group', groupId);

    socket.on('group_post', (payload: { groupId: string; post: PostItem }) => {
      if (payload.groupId !== groupId) return;
      setPosts((prev) => {
        if (prev.some((p) => p.id === payload.post.id)) return prev;
        const next = [...prev, payload.post];
        onMarkGroupRead?.(groupId, next.length);
        appFetch(`/groups/${groupId}/read`, {
          method: 'POST',
          token,
          schoolId,
        }).catch(() => {});
        return next;
      });
    });

    socket.on(
      'group_comment',
      (payload: { groupId: string; postId: string; comment: CommentItem }) => {
        if (payload.groupId !== groupId) return;
        setPosts((prev) =>
          prev.map((p) =>
            p.id === payload.postId
              ? { ...p, _count: { ...p._count, comments: p._count.comments + 1 } }
              : p,
          ),
        );
        if (activeCommentPost?.id === payload.postId) {
          setComments((prev) =>
            prev.some((c) => c.id === payload.comment.id)
              ? prev
              : [...prev, payload.comment],
          );
        }
      },
    );

    return () => {
      socket.disconnect();
    };
  }, [token, schoolId, selectedGroup?.id, activeCommentPost?.id, onMarkGroupRead]);

  async function fetchGroupPosts(g: GroupItem) {
    try {
      const list = await appFetch<PostItem[]>(`/groups/${g.id}/posts`, {
        token,
        schoolId,
      });
      setPosts(list);
      onMarkGroupRead?.(g.id, Math.max(g._count.posts, list.length));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحميل المنشورات');
    } finally {
      setLoadingPosts(false);
    }
  }

  function openGroup(g: GroupItem) {
    setError('');
    onSubScreenChange?.(true);
    onMarkGroupRead?.(g.id, g._count.posts);
    appFetch(`/groups/${g.id}/read`, {
      method: 'POST',
      token,
      schoolId,
    }).catch(() => {});
    setSelectedGroup(g);
    setActiveCommentPost(null);
    setPosts([]);
    setLoadingPosts(true);
    requestAnimationFrame(() => {
      void fetchGroupPosts(g);
    });
  }

  async function publishPost() {
    if (!selectedGroup || !newPostText.trim()) return;
    setError('');
    setSending(true);
    try {
      if (editingPost) {
        await appFetch(`/groups/posts/${editingPost.id}`, {
          method: 'PATCH',
          token,
          schoolId,
          body: JSON.stringify({ content: newPostText.trim() }),
        });
        const updatedText = newPostText.trim();
        setPosts((prev) =>
          prev.map((p) => (p.id === editingPost.id ? { ...p, content: updatedText } : p)),
        );
        setEditingPost(null);
        setNewPostText('');
        return;
      }
      await appFetch(`/groups/${selectedGroup.id}/posts`, {
        method: 'POST',
        token,
        schoolId,
        body: JSON.stringify({ content: newPostText.trim() }),
      });
      setNewPostText('');
      await fetchGroupPosts(selectedGroup);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'لا تملك صلاحية النشر');
    } finally {
      setSending(false);
    }
  }

  async function togglePinPost(post: PostItem) {
    setError('');
    try {
      await appFetch(`/groups/posts/${post.id}/settings`, {
        method: 'PATCH',
        token,
        schoolId,
        body: JSON.stringify({ isPinned: !post.isPinned }),
      });
      if (selectedGroup) await fetchGroupPosts(selectedGroup);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تغيير حالة التثبيت');
    }
  }

  async function togglePostComments(post: PostItem) {
    setError('');
    try {
      await appFetch(`/groups/posts/${post.id}/settings`, {
        method: 'PATCH',
        token,
        schoolId,
        body: JSON.stringify({ allowComments: !post.allowComments }),
      });
      if (selectedGroup) await fetchGroupPosts(selectedGroup);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحديث إعدادات التعليقات');
    }
  }

  async function deletePost(post: PostItem) {
    setError('');
    try {
      await appFetch(`/groups/posts/${post.id}`, {
        method: 'DELETE',
        token,
        schoolId,
      });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر حذف المنشور');
    }
  }

  function openCommentsScreen(post: PostItem) {
    setError('');
    setActiveCommentPost(post);
    setCommentText('');
    setComments([]);
    setLoadingComments(true);
    requestAnimationFrame(async () => {
      try {
        const list = await appFetch<CommentItem[]>(`/groups/posts/${post.id}/comments`, {
          token,
          schoolId,
        });
        setComments(list);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'تعذر تحميل التعليقات');
      } finally {
        setLoadingComments(false);
      }
    });
  }

  async function sendComment() {
    if (!activeCommentPost || !commentText.trim()) return;
    setError('');
    setSending(true);
    try {
      if (editingComment) {
        const { quote } = splitReplyMessage(editingComment.content);
        const updatedContent = quote
          ? `↩ ${quote}\n${commentText.trim()}`
          : commentText.trim();
        await appFetch(`/groups/comments/${editingComment.id}`, {
          method: 'PATCH',
          token,
          schoolId,
          body: JSON.stringify({ content: updatedContent }),
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === editingComment.id ? { ...c, content: updatedContent } : c,
          ),
        );
        setEditingComment(null);
        setCommentText('');
        return;
      }

      const targetAuthorName = replyToComment?.author.fullName || '';
      const finalContent = replyToComment
        ? `↩ ${targetAuthorName}: ${stripReplyPrefix(replyToComment.content).slice(0, 50)}\n${commentText.trim()}`
        : commentText.trim();
      await appFetch(`/groups/posts/${activeCommentPost.id}/comments`, {
        method: 'POST',
        token,
        schoolId,
        body: JSON.stringify({ content: finalContent }),
      });
      setCommentText('');
      setReplyToComment(null);
      const list = await appFetch<CommentItem[]>(
        `/groups/posts/${activeCommentPost.id}/comments`,
        { token, schoolId },
      );
      setComments(list);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === activeCommentPost.id
            ? { ...p, _count: { ...p._count, comments: list.length } }
            : p,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'التعليقات مغلقة');
    } finally {
      setSending(false);
    }
  }

  async function deleteComment(comment: CommentItem) {
    setError('');
    try {
      await appFetch(`/groups/comments/${comment.id}`, {
        method: 'DELETE',
        token,
        schoolId,
      });
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      if (activeCommentPost) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === activeCommentPost.id
              ? { ...p, _count: { ...p._count, comments: Math.max(0, p._count.comments - 1) } }
              : p,
          ),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر حذف التعليق');
    }
  }

  // View 3: Dedicated Telegram-style Post Comments Screen
  if (selectedGroup && activeCommentPost) {
    return (
      <View style={styles.channelContainer}>
        <View style={styles.channelHeader}>
          <TouchableOpacity
            style={styles.backIconBtn}
            onPress={() => {
              setActiveCommentPost(null);
              setComments([]);
              setError('');
            }}
            accessibilityLabel="رجوع إلى القناة"
          >
            <AppIcon name="back" size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>
              {selectedGroup.name.trim().charAt(0)}
            </Text>
          </View>
          <View style={styles.channelHeaderText}>
            <Text style={sharedStyles.cardTitle}>
              التعليقات ({comments.length})
            </Text>
            <Text style={styles.channelSub} numberOfLines={1}>
              {selectedGroup.name}
            </Text>
          </View>
        </View>

        {error ? <Text style={sharedStyles.errorBox}>{error}</Text> : null}

        <ScrollView
          ref={commentsScrollRef}
          style={styles.feedScroll}
          contentContainerStyle={styles.commentsFeedContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          onContentSizeChange={() => commentsScrollRef.current?.scrollToEnd({ animated: true })}
        >
          {/* Original post pinned at top of thread */}
          <View style={styles.originalPostCard}>
            <View style={styles.tgHeader}>
              <Text style={styles.tgTime}>
                {activeCommentPost.createdAt
                  ? activeCommentPost.createdAt.slice(11, 16)
                  : ''}
              </Text>
              <Text style={styles.tgAuthor}>{activeCommentPost.author.fullName}</Text>
            </View>
            <Text style={styles.tgBody}>{activeCommentPost.content}</Text>
          </View>

          <View style={styles.threadDividerRow}>
            <View style={styles.threadDividerLine} />
            <Text style={styles.threadDividerText}>
              {comments.length > 0 ? `${comments.length} تعليق` : 'لا توجد تعليقات بعد'}
            </Text>
            <View style={styles.threadDividerLine} />
          </View>

          {/* Compact Telegram-style comment bubbles */}
          {loadingComments ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 16 }} />
          ) : (
            comments.map((c) => {
              const isMine = Boolean(
                currentUserId &&
                  (c.authorId === currentUserId || c.author?.id === currentUserId),
              );
              const { quote, body } = splitReplyMessage(c.content, currentUserFullName);
              return (
                <SwipeToReply
                  key={c.id}
                  enabled={activeCommentPost.allowComments}
                  onReply={() => {
                    setEditingComment(null);
                    setReplyToComment(c);
                  }}
                >
                  <TouchableOpacity
                    ref={(el) => {
                      bubbleRefs.current[c.id] = el;
                    }}
                    activeOpacity={1}
                    delayLongPress={260}
                    onLongPress={(e) => {
                      if (!(isMine || canPost) || !onOpenActionSheet) return;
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
                          align: isMine ? 'right' : 'left',
                          author: isMine ? undefined : c.author.fullName,
                          quote,
                          preview: body,
                          time: c.createdAt ? c.createdAt.slice(11, 16) : undefined,
                          actions: [
                            ...(isMine
                              ? [
                                  {
                                    label: 'تعديل التعليق',
                                    onPress: () => {
                                      setReplyToComment(null);
                                      setEditingComment(c);
                                      setCommentText(stripReplyPrefix(c.content));
                                    },
                                  },
                                ]
                              : []),
                            {
                              label: 'حذف التعليق',
                              danger: true,
                              onPress: () => {
                                void deleteComment(c);
                              },
                            },
                          ],
                        });
                      const node = bubbleRefs.current[c.id];
                      if (node?.measureInWindow) {
                        node.measureInWindow((x, y, width, height) => {
                          openWithRect(width > 0 ? { x, y, width, height } : undefined);
                        });
                      } else {
                        openWithRect(undefined);
                      }
                    }}
                    style={[
                      styles.commentBubble,
                      isMine ? styles.commentMine : styles.commentTheirs,
                    ]}
                  >
                    {!isMine && (
                      <Text style={styles.commentAuthor}>{c.author.fullName}</Text>
                    )}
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
                    <Text
                      style={[
                        styles.commentText,
                        isMine && styles.commentTextMine,
                      ]}
                    >
                      {body}
                    </Text>
                    {c.createdAt ? (
                      <Text
                        style={[
                          styles.commentTime,
                          isMine && styles.commentTimeMine,
                        ]}
                      >
                        {c.createdAt.slice(11, 16)}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                </SwipeToReply>
              );
            })
          )}
        </ScrollView>

        {activeCommentPost.allowComments ? (
          <View style={styles.bottomBar}>
            {(replyToComment || editingComment) && (
              <View style={styles.contextBanner}>
                <TouchableOpacity
                  style={styles.contextCancelBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() => {
                    setReplyToComment(null);
                    setEditingComment(null);
                    if (editingComment) setCommentText('');
                  }}
                  accessibilityLabel="إلغاء"
                >
                  <AppIcon name="close" size={12} color={colors.primary} />
                </TouchableOpacity>
                <Text style={styles.contextText} numberOfLines={1}>
                  {editingComment
                    ? `تعديل: ${stripReplyPrefix(editingComment.content)}`
                    : `رد على ${
                        currentUserId &&
                        (replyToComment?.authorId === currentUserId ||
                          replyToComment?.author?.id === currentUserId)
                          ? 'أنت'
                          : replyToComment?.author.fullName
                      }: ${replyToComment ? stripReplyPrefix(replyToComment.content) : ''}`}
                </Text>
              </View>
            )}
            <View style={styles.composerRow}>
              <TouchableOpacity
                style={[
                  styles.sendCircleBtn,
                  (!commentText.trim() || sending) && styles.sendCircleBtnDisabled,
                ]}
                disabled={!commentText.trim() || sending}
                onPress={sendComment}
                accessibilityLabel="إرسال التعليق"
              >
                <AppIcon name="send" size={17} color="#FFFFFF" />
              </TouchableOpacity>
              <TextInput
                style={[sharedStyles.input, styles.composerInput]}
                placeholder="اكتب تعليقاً..."
                placeholderTextColor={colors.muted}
                value={commentText}
                onChangeText={setCommentText}
                returnKeyType="send"
                blurOnSubmit={false}
                onSubmitEditing={sendComment}
              />
            </View>
          </View>
        ) : (
          <View style={styles.readOnlyBar}>
            <Text style={styles.readOnlyText}>التعليقات مغلقة على هذا المنشور</Text>
          </View>
        )}
      </View>
    );
  }

  // View 2: Channel Feed
  if (selectedGroup) {
    const pinnedPosts = posts.filter((p) => p.isPinned);
    const activePinned =
      pinnedPosts.length > 0
        ? pinnedPosts[pinnedIndex % pinnedPosts.length]
        : null;

    return (
      <View style={styles.channelContainer}>
        <View style={styles.channelHeader}>
          <TouchableOpacity
            style={styles.backIconBtn}
            onPress={() => {
              onSubScreenChange?.(false);
              setSelectedGroup(null);
              setActiveCommentPost(null);
              setPosts([]);
            }}
            accessibilityLabel="رجوع إلى القنوات"
          >
            <AppIcon name="back" size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>
              {selectedGroup.name.trim().charAt(0)}
            </Text>
          </View>
          <View style={styles.channelHeaderText}>
            <Text style={sharedStyles.cardTitle}>{selectedGroup.name}</Text>
            <Text style={styles.channelSub}>
              {selectedGroup._count.members} عضو · {posts.length} منشور
            </Text>
          </View>
        </View>

        {activePinned ? (
          <TouchableOpacity
            style={styles.pinnedBanner}
            activeOpacity={0.75}
            onPress={() => {
              const targetY = postYOffsets.current[activePinned.id] ?? 0;
              postsScrollRef.current?.scrollTo({ y: targetY, animated: true });
              if (pinnedPosts.length > 1) {
                setPinnedIndex((i) => (i + 1) % pinnedPosts.length);
              }
            }}
          >
            <AppIcon name="pin" size={14} color={colors.warningText} />
            <View style={styles.pinnedBannerBody}>
              <Text style={styles.pinnedBannerLabel}>
                رسالة مثبتة
                {pinnedPosts.length > 1
                  ? ` (${(pinnedIndex % pinnedPosts.length) + 1}/${pinnedPosts.length})`
                  : ''}
              </Text>
              <Text style={styles.pinnedBannerText} numberOfLines={1}>
                {activePinned.content}
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}

        {error ? <Text style={sharedStyles.errorBox}>{error}</Text> : null}

        <ScrollView
          ref={postsScrollRef}
          style={styles.feedScroll}
          contentContainerStyle={styles.feedContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          onContentSizeChange={() => postsScrollRef.current?.scrollToEnd({ animated: true })}
        >
          {loadingPosts ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 24 }} />
          ) : posts.length === 0 ? (
            <Text style={sharedStyles.emptyText}>لا توجد منشورات بعد.</Text>
          ) : (
            posts.map((p) => (
              <TouchableOpacity
                key={p.id}
                ref={(el) => {
                  bubbleRefs.current[p.id] = el;
                }}
                onLayout={(e) => {
                  postYOffsets.current[p.id] = e.nativeEvent.layout.y;
                }}
                activeOpacity={1}
                delayLongPress={260}
                onLongPress={(e) => {
                  if (!onOpenActionSheet) return;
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
                      author: p.author.fullName,
                      preview: p.content,
                      time: p.createdAt ? p.createdAt.slice(11, 16) : undefined,
                      actions: [
                        {
                          label: `التعليقات (${p._count.comments})`,
                          onPress: () => openCommentsScreen(p),
                        },
                        ...(canPost
                          ? [
                              {
                                label: p.isPinned
                                  ? 'إلغاء التثبيت'
                                  : 'تثبيت في أعلى القناة',
                                onPress: () => {
                                  void togglePinPost(p);
                                },
                              },
                              {
                                label: p.allowComments
                                  ? 'إغلاق التعليقات'
                                  : 'فتح التعليقات',
                                onPress: () => {
                                  void togglePostComments(p);
                                },
                              },
                              {
                                label: 'تعديل المنشور',
                                onPress: () => {
                                  setEditingPost(p);
                                  setNewPostText(p.content);
                                },
                              },
                              {
                                label: 'حذف المنشور',
                                danger: true,
                                onPress: () => {
                                  void deletePost(p);
                                },
                              },
                            ]
                          : []),
                      ] as SheetAction[],
                    });
                  const node = bubbleRefs.current[p.id];
                  if (node?.measureInWindow) {
                    node.measureInWindow((x, y, width, height) => {
                      openWithRect(width > 0 ? { x, y, width, height } : undefined);
                    });
                  } else {
                    openWithRect(undefined);
                  }
                }}
                style={styles.tgBubble}
              >
                <View style={styles.tgHeader}>
                  <View style={styles.tgHeaderLeft}>
                    <Text style={styles.tgTime}>
                      {p.createdAt ? p.createdAt.slice(11, 16) : ''}
                    </Text>
                    {p.isPinned ? (
                      <AppIcon name="pin" size={13} color={colors.warningText} />
                    ) : null}
                  </View>
                  <Text style={styles.tgAuthor}>{p.author.fullName}</Text>
                </View>

                <Text style={styles.tgBody}>{p.content}</Text>

                <TouchableOpacity
                  style={styles.tgCommentBar}
                  onPress={() => openCommentsScreen(p)}
                >
                  <Text style={styles.tgCommentArrow}>‹</Text>
                  <Text style={styles.tgCommentLink}>
                    {p.allowComments
                      ? p._count.comments > 0
                        ? `عرض التعليقات (${p._count.comments})`
                        : 'اترك تعليقاً'
                      : `التعليقات مغلقة (${p._count.comments})`}
                  </Text>
                </TouchableOpacity>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>

        {canPost ? (
          <View style={styles.bottomBar}>
            {editingPost && (
              <View style={styles.contextBanner}>
                <TouchableOpacity
                  style={styles.contextCancelBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() => {
                    setEditingPost(null);
                    setNewPostText('');
                  }}
                  accessibilityLabel="إلغاء التعديل"
                >
                  <AppIcon name="close" size={12} color={colors.primary} />
                </TouchableOpacity>
                <Text style={styles.contextText} numberOfLines={1}>
                  تعديل المنشور: {editingPost.content}
                </Text>
              </View>
            )}
            <View style={styles.composerRow}>
              <TouchableOpacity
                style={[
                  styles.sendCircleBtn,
                  (!newPostText.trim() || sending) && styles.sendCircleBtnDisabled,
                ]}
                disabled={!newPostText.trim() || sending}
                onPress={publishPost}
                accessibilityLabel="نشر في القناة"
              >
                <AppIcon name="send" size={17} color="#FFFFFF" />
              </TouchableOpacity>
              <TextInput
                style={[sharedStyles.input, styles.composerInput]}
                placeholder="اكتب منشوراً في القناة..."
                placeholderTextColor={colors.muted}
                value={newPostText}
                onChangeText={setNewPostText}
                returnKeyType="send"
                blurOnSubmit={false}
                onSubmitEditing={publishPost}
              />
            </View>
          </View>
        ) : (
          <View style={styles.readOnlyBar}>
            <Text style={styles.readOnlyText}>قناة للقراءة فقط</Text>
          </View>
        )}
      </View>
    );
  }

  // View 1: Channels List
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 12 }}
      showsVerticalScrollIndicator={false}
    >
      <Text style={sharedStyles.sectionTitle}>القنوات والمجموعات</Text>
      {groups.length === 0 ? (
        <Text style={sharedStyles.emptyText}>لا توجد قنوات مضافة لحسابك.</Text>
      ) : (
        <View style={styles.listCard}>
          {groups.map((g, idx) => {
            const isLast = idx === groups.length - 1;
            const serverUnread = g.unreadCount ?? g._count.posts;
            const locallySeen = seenPostsByGroup?.[g.id] ?? 0;
            const unreadCount =
              locallySeen >= g._count.posts
                ? 0
                : Math.max(0, serverUnread - locallySeen);
            const latestPost = g.posts?.[0];
            return (
              <TouchableOpacity
                key={g.id}
                style={[styles.listRow, !isLast && styles.listRowBorder]}
                onPress={() => openGroup(g)}
                activeOpacity={0.7}
              >
                <View style={styles.rowAvatar}>
                  <Text style={styles.rowAvatarText}>
                    {g.name.trim().charAt(0)}
                  </Text>
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text
                    style={styles.rowSub}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {latestPost?.content || 'لا توجد رسائل بعد'}
                  </Text>
                </View>
                <View style={styles.rowMeta}>
                  <Text style={styles.rowChevron}>‹</Text>
                  {unreadCount > 0 ? (
                    <View style={styles.countPill}>
                      <Text style={styles.countPillText}>{unreadCount}</Text>
                    </View>
                  ) : null}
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
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    width: '100%',
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'right',
  },
  typePill: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.muted,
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
  countPill: {
    backgroundColor: COLORS.selected,
    borderRadius: 10,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  rowChevron: {
    fontSize: 18,
    color: COLORS.muted,
    fontWeight: '600',
  },
  channelContainer: {
    flex: 1,
  },
  channelHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backIconBtn: {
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
  channelHeaderText: {
    alignItems: 'flex-end',
    flex: 1,
  },
  channelSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 1,
  },
  feedScroll: {
    flex: 1,
  },
  feedContent: {
    paddingVertical: 10,
    gap: 10,
  },
  commentsFeedContent: {
    paddingVertical: 10,
    gap: 8,
  },
  tgBubble: {
    alignSelf: 'flex-end',
    minWidth: '62%',
    maxWidth: '88%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 13,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  tgBubblePinned: {
    backgroundColor: COLORS.warningBg,
    borderColor: isDark ? '#78541A' : '#FDE68A',
    borderRightWidth: 3,
    borderRightColor: '#D97706',
  },
  tgHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pinnedBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.warningBg,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? '#78541A' : '#FDE68A',
    borderRightWidth: 3,
    borderRightColor: '#D97706',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pinnedBannerBody: {
    flex: 1,
    alignItems: 'flex-end',
  },
  pinnedBannerLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  pinnedBannerText: {
    fontSize: 12.5,
    color: COLORS.text,
    textAlign: 'right',
    marginTop: 1,
  },
  originalPostCard: {
    backgroundColor: COLORS.selected,
    borderWidth: 1,
    borderColor: COLORS.primary + '33',
    borderRadius: 12,
    padding: 12,
  },
  tgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  tgAuthor: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  tgTime: {
    fontSize: 10,
    color: COLORS.muted,
  },
  tgBody: {
    fontSize: 13.5,
    color: COLORS.text,
    lineHeight: 20,
    textAlign: 'right',
  },
  tgCommentBar: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tgCommentLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  tgCommentArrow: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  threadDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 4,
  },
  threadDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  threadDividerText: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '600',
  },
  commentBubble: {
    minWidth: 72,
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  commentMine: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  commentTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  commentAuthor: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
    textAlign: 'right',
    marginBottom: 2,
  },
  commentText: {
    fontSize: 13.5,
    color: COLORS.text,
    textAlign: 'right',
    lineHeight: 19,
  },
  commentTextMine: {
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
  commentTime: {
    fontSize: 10,
    color: COLORS.muted,
    textAlign: 'left',
    marginTop: 3,
  },
  commentTimeMine: {
    color: '#D5E3DC',
  },
  bottomBar: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.bg,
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
  composerRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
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
  readOnlyBar: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
  },
  readOnlyText: {
    fontSize: 11,
    color: COLORS.muted,
  },
});
}
