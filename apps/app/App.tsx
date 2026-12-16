import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  DEFAULT_GRADING_CONFIG,
  SchoolGradingConfig,
} from '@school-saas/shared';
import {
  appFetch,
  LinkedChild,
  Membership,
  setActiveSessionToken,
  setUnauthorizedHandler,
  UserContextResponse,
} from './src/api';
import {
  setActiveSocketToken,
  setSchoolDisabledHandler,
  setSessionRevokedHandler,
} from './src/socket';
import { ThemeColors, ThemeProvider, useAppTheme } from './src/theme';
import { AppIcon, AppIconName } from './src/components/AppIcon';
import {
  ActionSheetConfig,
  MessageActionSheet,
} from './src/components/MessageActionSheet';
import { LoginScreen } from './src/screens/LoginScreen';
import {
  AcademicScreen,
  AppGradeItem,
  AppHomeworkItem,
  AppTimetableSlot,
} from './src/screens/AcademicScreen';
import { ChatScreen, ConversationItem } from './src/screens/ChatScreen';
import { GroupItem, GroupsScreen } from './src/screens/GroupsScreen';
import {
  NotificationItem,
  NotificationsScreen,
} from './src/screens/NotificationsScreen';
import { StudentSummaryScreen } from './src/screens/StudentSummaryScreen';

type AppTab = 'groups' | 'academic' | 'chat' | 'notifications' | 'student_info';

function AppContent() {
  const { isDark, colors, sharedStyles, toggleTheme } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width > 500;
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<UserContextResponse | null>(null);
  const [authNotice, setAuthNotice] = useState('');
  const [error, setError] = useState('');

  const [activeMembership, setActiveMembership] = useState<Membership | null>(null);
  const [activeChild, setActiveChild] = useState<LinkedChild | null>(null);
  const [linkCodeInput, setLinkCodeInput] = useState('');
  const [showLinkChild, setShowLinkChild] = useState(false);

  const [tab, setTab] = useState<AppTab>('groups');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [actionSheet, setActionSheet] = useState<ActionSheetConfig | null>(null);
  const drawerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (drawerOpen) {
      setDrawerMounted(true);
      Animated.timing(drawerAnim, {
        toValue: 1,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    } else if (drawerMounted) {
      Animated.timing(drawerAnim, {
        toValue: 0,
        duration: 140,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => {
        if (finished) setDrawerMounted(false);
      });
    }
  }, [drawerOpen, drawerMounted, drawerAnim]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [seenPostsByGroup, setSeenPostsByGroup] = useState<Record<string, number>>({});
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [attendanceList, setAttendanceList] = useState<
    { id: string; date: string; status: string }[]
  >([]);
  const [behaviorNotes, setBehaviorNotes] = useState<
    { id: string; points: number; category: string; note: string }[]
  >([]);
  const [invoicesList, setInvoicesList] = useState<
    {
      id: string;
      title: string;
      amount: string;
      status: string;
      dueDate?: string;
      payments?: { amount: string }[];
    }[]
  >([]);
  const [busEvents, setBusEvents] = useState<
    {
      id: string;
      eventType: 'BOARDED' | 'DROPPED_OFF';
      timestamp: string;
      bus: { routeName: string; plateNumber: string };
    }[]
  >([]);

  const [homeworks, setHomeworks] = useState<AppHomeworkItem[]>([]);
  const [grades, setGrades] = useState<AppGradeItem[]>([]);
  const [gradingConfig, setGradingConfig] = useState<SchoolGradingConfig>(
    DEFAULT_GRADING_CONFIG,
  );
  const [timetable, setTimetable] = useState<AppTimetableSlot[]>([]);
  const [inSubScreen, setInSubScreen] = useState(false);

  useEffect(() => {
    if (tab !== 'groups' && tab !== 'chat') {
      setInSubScreen(false);
    }
  }, [tab]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (actionSheet) {
        setActionSheet(null);
        return true;
      }
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      if (!inSubScreen && tab !== 'groups') {
        setTab('groups');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [actionSheet, drawerOpen, inSubScreen, tab]);

  const clearSessionState = useCallback((noticeMessage = '') => {
    setDrawerOpen(false);
    setDrawerMounted(false);
    drawerAnim.setValue(0);
    setInSubScreen(false);
    setSeenPostsByGroup({});
    setActiveSessionToken(null);
    setActiveSocketToken(null);
    setToken(null);
    setSession(null);
    setAuthNotice(noticeMessage);
  }, [drawerAnim]);

  const handleLogout = useCallback(async () => {
    const activeToken = token;
    clearSessionState('');
    if (activeToken) {
      // Best-effort server revocation: if the device is offline, local session
      // state is cleared immediately while server-side token revocation only
      // takes effect once /auth/logout reaches the API.
      await appFetch('/auth/logout', { method: 'POST', token: activeToken }).catch(() => {});
    }
  }, [token, clearSessionState]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSessionState('انتهت جلستك أو تم تسجيل خروجك. يرجى تسجيل الدخول مجدداً.');
    });
    setSessionRevokedHandler((reason) => {
      clearSessionState(reason || 'تم إنهاء الجلسة، يرجى إعادة تسجيل الدخول');
    });
    setSchoolDisabledHandler((payload) => {
      const disabledSchoolId = payload?.schoolId;
      if (!disabledSchoolId) {
        clearSessionState(payload?.message || 'تم تعطيل المدرسة الحالية.');
        return;
      }
      setSession((prev) => {
        if (!prev) return prev;
        const remainingMemberships = prev.memberships.filter(
          (m) => m.schoolId !== disabledSchoolId,
        );
        const remainingChildren = prev.children.filter(
          (c) => c.school.id !== disabledSchoolId,
        );
        if (remainingMemberships.length === 0) {
          setActiveSessionToken(null);
          setActiveSocketToken(null);
          setToken(null);
          setAuthNotice(payload?.message || 'تم تعطيل المدرسة الحالية.');
          return null;
        }
        const nextChild = remainingChildren[0] ?? null;
        const nextMem = nextChild
          ? remainingMemberships.find((m) => m.schoolId === nextChild.school.id) ||
            remainingMemberships[0]
          : remainingMemberships[0];
        setActiveChild(nextChild);
        setActiveMembership(nextMem);
        return {
          ...prev,
          memberships: remainingMemberships,
          children: remainingChildren,
        };
      });
    });
    return () => {
      setUnauthorizedHandler(null);
      setSessionRevokedHandler(null);
      setSchoolDisabledHandler(null);
    };
  }, [clearSessionState]);

  function applySession(data: UserContextResponse, newToken?: string) {
    setAuthNotice('');
    setDrawerOpen(false);
    setDrawerMounted(false);
    drawerAnim.setValue(0);
    setInSubScreen(false);
    setTab('groups');
    setSeenPostsByGroup({});
    if (newToken) {
      setActiveSessionToken(newToken);
      setActiveSocketToken(newToken);
      setToken(newToken);
    }
    setSession(data);
    if (data.children.length > 0) {
      const child = data.children[0];
      setActiveChild(child);
      const mem =
        data.memberships.find((m) => m.schoolId === child.school.id) ||
        data.memberships[0] ||
        null;
      setActiveMembership(mem);
    } else {
      setActiveChild(null);
      setActiveMembership(data.memberships[0] || null);
    }
  }

  const refreshData = useCallback(() => {
    if (!token || !activeMembership) return;
    const sid = activeMembership.schoolId;
    const mods = activeMembership.activeModules;

    if (mods.includes('GROUPS')) {
      const groupUrl = activeChild
        ? `/groups?studentProfileId=${activeChild.studentProfileId}`
        : '/groups';
      appFetch<GroupItem[]>(groupUrl, { token, schoolId: sid })
        .then(setGroups)
        .catch(() => {});
    } else {
      setGroups([]);
    }

    if (mods.includes('COMMUNICATION')) {
      appFetch<ConversationItem[]>('/communication/conversations', { token, schoolId: sid })
        .then(setConversations)
        .catch(() => {});
      appFetch<NotificationItem[]>('/communication/notifications', { token, schoolId: sid })
        .then(setNotifications)
        .catch(() => {});
    }

    const targetStudentId = activeChild?.studentProfileId || session?.studentProfile?.id;
    const targetClassroomId =
      activeChild?.classroom?.id || session?.studentProfile?.classroom?.id;

    if (targetStudentId && mods.includes('ATTENDANCE')) {
      appFetch<{
        attendance: typeof attendanceList;
        behaviorNotes: typeof behaviorNotes;
      }>(`/attendance/student/${targetStudentId}`, { token, schoolId: sid })
        .then((res) => {
          setAttendanceList(res.attendance);
          setBehaviorNotes(res.behaviorNotes ?? []);
        })
        .catch(() => {});
    }

    if (targetStudentId && mods.includes('FINANCE')) {
      appFetch<typeof invoicesList>(`/finance/invoices/student/${targetStudentId}`, {
        token,
        schoolId: sid,
      })
        .then(setInvoicesList)
        .catch(() => {});
    }

    if (targetStudentId && mods.includes('TRANSPORT')) {
      appFetch<typeof busEvents>(`/transport/student/${targetStudentId}/events`, {
        token,
        schoolId: sid,
      })
        .then(setBusEvents)
        .catch(() => {});
    }

    if (mods.includes('HOMEWORK')) {
      if (targetClassroomId) {
        appFetch<AppHomeworkItem[]>(`/homework/classroom/${targetClassroomId}`, {
          token,
          schoolId: sid,
        })
          .then(setHomeworks)
          .catch(() => {});
      }
      if (targetStudentId) {
        appFetch<AppGradeItem[]>(`/homework/grades/student/${targetStudentId}`, {
          token,
          schoolId: sid,
        })
          .then(setGrades)
          .catch(() => {});
      }
      appFetch<{ config: SchoolGradingConfig }>('/homework/grading-config', {
        token,
        schoolId: sid,
      })
        .then((res) => {
          if (res?.config) setGradingConfig(res.config);
        })
        .catch(() => {});
    }

    if (targetClassroomId) {
      appFetch<AppTimetableSlot[]>(
        `/school-admin/timetable?classroomId=${targetClassroomId}`,
        { token, schoolId: sid },
      )
        .then(setTimetable)
        .catch(() => {});
    }
  }, [
    token,
    activeMembership,
    activeChild,
    session?.studentProfile?.id,
    session?.studentProfile?.classroom?.id,
  ]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (!token || !activeMembership) return;
    const timer = setInterval(() => {
      refreshData();
    }, 8000);
    return () => clearInterval(timer);
  }, [token, activeMembership, refreshData]);

  async function handleLinkChild() {
    if (!token || !linkCodeInput.trim()) return;
    setError('');
    try {
      const data = await appFetch<UserContextResponse>('/auth/link-child', {
        method: 'POST',
        token,
        body: JSON.stringify({ inviteCode: linkCodeInput.trim() }),
      });
      applySession(data);
      setLinkCodeInput('');
      setShowLinkChild(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر ربط الابن');
    }
  }

  if (!token || !session) {
    return <LoginScreen onAuthenticated={applySession} notice={authNotice} />;
  }

  const roles = activeMembership?.roles || [];
  const canPost = roles.some((r) =>
    ['SCHOOL_ADMIN', 'VICE_PRINCIPAL', 'SUPERVISOR', 'TEACHER'].includes(r),
  );
  const isTeacherOrAdmin = canPost;
  const isStudent = roles.includes('STUDENT') && !canPost;
  const roleLabel = isStudent
    ? 'طالب'
    : roles.includes('PARENT') && !canPost
      ? 'ولي أمر'
      : roles.includes('TEACHER')
        ? 'معلم'
        : 'إدارة';
  const targetStudentId = activeChild?.studentProfileId || session.studentProfile?.id;
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navTabs: {
    id: AppTab;
    icon: AppIconName;
    label: string;
    drawerLabel: string;
    badge?: number;
  }[] = [
    {
      id: 'groups',
      icon: 'groups',
      label: 'القنوات',
      drawerLabel: 'المجموعات والقنوات',
    },
    ...(!isTeacherOrAdmin
      ? [
          {
            id: 'academic' as const,
            icon: 'academic' as const,
            label: 'الأكاديمي',
            drawerLabel: 'الواجبات والدرجات والجدول',
          },
        ]
      : []),
    {
      id: 'chat',
      icon: 'chat',
      label: 'المحادثات',
      drawerLabel: 'المحادثات الخاصة',
    },
    {
      id: 'notifications',
      icon: 'notifications',
      label: 'الإشعارات',
      drawerLabel: 'التنبيهات والإشعارات',
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    ...(!isTeacherOrAdmin
      ? [
          {
            id: 'student_info' as const,
            icon: 'profile' as const,
            label: isStudent ? 'ملفي' : 'الابن',
            drawerLabel: isStudent
              ? 'ملفي (الحضور والسلوك والفواتير)'
              : 'متابعة الابن (الحضور والفواتير)',
          },
        ]
      : []),
  ];

  return (
    <View style={[styles.webBackdrop, isWideWeb && styles.webBackdropWide]}>
      <View
        style={[
          styles.container,
          isWideWeb && styles.containerWide,
          {
            paddingTop: Math.max(
              insets.top,
              Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) : 0,
            ),
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
        >
        <StatusBar style={isDark ? 'light' : 'dark'} />

        {/* Top Bar */}
        {!inSubScreen && (
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerLeftActions}>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{roleLabel}</Text>
              </View>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={toggleTheme}
                accessibilityLabel="Toggle dark mode"
              >
                <AppIcon
                  name={isDark ? 'sun' : 'moon'}
                  color={isDark ? '#FBBF24' : colors.text}
                  size={16}
                />
              </TouchableOpacity>
            </View>
            <View style={styles.headerRight}>
              <View style={styles.headerBrand}>
                <Text style={styles.schoolTitle}>
                  {activeMembership?.schoolName || 'المدرسة'}
                </Text>
                <Text style={styles.userSub}>{session.user.fullName}</Text>
              </View>
              <TouchableOpacity
                style={styles.menuBtn}
                onPress={() => setDrawerOpen(true)}
                accessibilityLabel="Open navigation drawer"
              >
                <AppIcon name="menu" color={colors.text} size={18} />
              </TouchableOpacity>
            </View>
          </View>

        {session.children.length > 0 && (
          <View style={styles.childBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {session.children.map((c) => {
                const isSelected = activeChild?.studentProfileId === c.studentProfileId;
                return (
                  <TouchableOpacity
                    key={c.studentProfileId}
                    style={[styles.childPill, isSelected && styles.childPillActive]}
                    onPress={() => {
                      setActiveChild(c);
                      const m = session.memberships.find((x) => x.schoolId === c.school.id);
                      if (m) setActiveMembership(m);
                    }}
                  >
                    <Text
                      style={[
                        styles.childPillText,
                        isSelected && styles.childPillTextActive,
                      ]}
                    >
                      {c.fullName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={styles.addChildBtn}
                onPress={() => setShowLinkChild(!showLinkChild)}
              >
                <Text style={styles.addChildText}>+ ربط ابن</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        {showLinkChild && (
          <View style={styles.linkChildRow}>
            <TextInput
              style={[sharedStyles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="كود ربط الابن (PAR-xxxx)"
              placeholderTextColor={colors.muted}
              value={linkCodeInput}
              onChangeText={setLinkCodeInput}
            />
            <TouchableOpacity style={sharedStyles.primaryBtn} onPress={handleLinkChild}>
              <Text style={sharedStyles.primaryBtnText}>ربط</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
        )}

      {tab === 'groups' || tab === 'chat' ? (
        <View style={[styles.body, { padding: 14 }]}>
          {error ? <Text style={sharedStyles.errorBox}>{error}</Text> : null}

          {tab === 'groups' && activeMembership && (
            <GroupsScreen
              token={token}
              schoolId={activeMembership.schoolId}
              currentUserId={session.user.id}
              currentUserFullName={session.user.fullName}
              groups={groups}
              canPost={canPost}
              seenPostsByGroup={seenPostsByGroup}
              onMarkGroupRead={(groupId, count) =>
                setSeenPostsByGroup((prev) => ({
                  ...prev,
                  [groupId]: Math.max(prev[groupId] ?? 0, count),
                }))
              }
              onSubScreenChange={setInSubScreen}
              onOpenActionSheet={setActionSheet}
            />
          )}

          {tab === 'chat' && activeMembership && (
            <ChatScreen
              token={token}
              schoolId={activeMembership.schoolId}
              currentUserId={session.user.id}
              currentUserFullName={session.user.fullName}
              conversations={conversations}
              onRefreshConversations={refreshData}
              onSubScreenChange={setInSubScreen}
              onOpenActionSheet={setActionSheet}
            />
          )}
        </View>
      ) : (
        <ScrollView
          style={styles.body}
          contentContainerStyle={{ padding: 14 }}
          showsVerticalScrollIndicator={false}
        >
          {error ? <Text style={sharedStyles.errorBox}>{error}</Text> : null}

          {tab === 'academic' && activeMembership && (
            <AcademicScreen
              token={token}
              schoolId={activeMembership.schoolId}
              studentProfileId={targetStudentId}
              isStudent={isStudent}
              homeworks={homeworks}
              grades={grades}
              gradingConfig={gradingConfig}
              timetable={timetable}
              onRefresh={refreshData}
            />
          )}

          {tab === 'notifications' && (
            <NotificationsScreen
              token={token}
              schoolId={activeMembership?.schoolId}
              notifications={notifications}
              onRefresh={refreshData}
            />
          )}

          {tab === 'student_info' && (
            <StudentSummaryScreen
              attendanceList={attendanceList}
              behaviorNotes={behaviorNotes}
              invoicesList={invoicesList}
              busEvents={busEvents}
            />
          )}
        </ScrollView>
      )}

      {/* Bottom Tab Bar */}
      {!inSubScreen && (
      <View style={styles.tabBar}>
        {navTabs.map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => setTab(t.id)}
            >
              <View style={styles.tabIconWrap}>
                <AppIcon
                  name={t.icon}
                  color={active ? colors.primary : colors.muted}
                  size={17}
                />
                {t.badge !== undefined && (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{t.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      )}
        </KeyboardAvoidingView>

      {/* Slide-out Navigation Drawer (fast in-tree animated overlay) */}
      {drawerMounted && (
        <View style={styles.drawerOverlay} pointerEvents="box-none">
          <Animated.View
            style={[
              styles.drawerBackdropWrap,
              { opacity: drawerAnim },
            ]}
          >
            <TouchableOpacity
              style={styles.drawerBackdrop}
              activeOpacity={1}
              onPress={() => setDrawerOpen(false)}
            />
          </Animated.View>
          <Animated.View
            style={[
              styles.drawerPanel,
              {
                paddingTop: Math.max(
                  insets.top,
                  Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) : 0,
                ),
                paddingBottom: insets.bottom,
                transform: [
                  {
                    translateX: drawerAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [280, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.drawerHeader}>
              <TouchableOpacity
                style={styles.drawerCloseBtn}
                onPress={() => setDrawerOpen(false)}
              >
                <AppIcon name="close" color={colors.muted} size={15} />
              </TouchableOpacity>
              <View style={styles.drawerBrand}>
                <Text style={styles.schoolTitle}>
                  {activeMembership?.schoolName || 'المدرسة'}
                </Text>
                <Text style={styles.userSub}>{session.user.fullName}</Text>
                <View style={[styles.rolePill, { marginTop: 4 }]}>
                  <Text style={styles.rolePillText}>
                    {roleLabel} · {session.user.username}
                  </Text>
                </View>
              </View>
            </View>

            <ScrollView style={styles.drawerNav} showsVerticalScrollIndicator={false}>
              <Text style={styles.drawerSectionTitle}>الأقسام المتاحة</Text>
              {navTabs.map((t) => {
                const active = tab === t.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.drawerItem, active && styles.drawerItemActive]}
                    onPress={() => {
                      setTab(t.id);
                      setDrawerOpen(false);
                    }}
                  >
                    {t.badge !== undefined ? (
                      <View style={styles.drawerBadge}>
                        <Text style={styles.tabBadgeText}>{t.badge}</Text>
                      </View>
                    ) : null}
                    <View style={styles.drawerItemRight}>
                      <Text
                        style={[
                          styles.drawerItemText,
                          active && styles.drawerItemTextActive,
                        ]}
                      >
                        {t.drawerLabel}
                      </Text>
                      <AppIcon
                        name={t.icon}
                        color={active ? colors.primary : colors.muted}
                        size={17}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.drawerFooter}>
              <TouchableOpacity
                style={styles.drawerThemeBtn}
                onPress={toggleTheme}
              >
                <Text style={styles.drawerThemeText}>
                  {isDark ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
                </Text>
                <AppIcon
                  name={isDark ? 'sun' : 'moon'}
                  color={isDark ? '#FBBF24' : colors.text}
                  size={16}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.drawerLogoutBtn}
                onPress={() => {
                  void handleLogout();
                }}
              >
                <Text style={styles.drawerLogoutText}>تسجيل الخروج</Text>
                <AppIcon name="logout" color={colors.dangerText} size={16} />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      )}

      <MessageActionSheet
        visible={Boolean(actionSheet)}
        anchorY={actionSheet?.anchorY}
        anchorRect={actionSheet?.anchorRect}
        align={actionSheet?.align}
        author={actionSheet?.author}
        quote={actionSheet?.quote}
        preview={actionSheet?.preview}
        time={actionSheet?.time}
        actions={actionSheet?.actions ?? []}
        onClose={() => setActionSheet(null)}
      />
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function createStyles(COLORS: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
  webBackdrop: {
    flex: 1,
    backgroundColor: COLORS.bg,
    ...(Platform.OS === 'web' ? ({ height: '100vh' } as object) : {}),
  },
  webBackdropWide: {
    backgroundColor: isDark ? '#080B09' : '#E6E8E3',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: COLORS.bg,
  },
  containerWide: {
    maxWidth: 430,
    maxHeight: 860,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 20,
  },
  header: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBrand: {
    alignItems: 'flex-end',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rolePill: {
    backgroundColor: COLORS.selected,
    borderWidth: 1,
    borderColor: COLORS.primary + '33',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  schoolTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  userSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 1,
  },
  logoutBtn: {
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: COLORS.dangerBg,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  logoutText: {
    fontSize: 11,
    color: COLORS.dangerText,
    fontWeight: '600',
  },
  childBar: {
    marginTop: 8,
  },
  childPill: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 6,
    backgroundColor: COLORS.surfaceAlt,
  },
  childPillActive: {
    backgroundColor: COLORS.selected,
    borderColor: COLORS.primary,
  },
  childPillText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  childPillTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  addChildBtn: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addChildText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
  linkChildRow: {
    flexDirection: 'row-reverse',
    gap: 8,
    marginTop: 8,
    alignItems: 'center',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row-reverse',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  tabItemActive: {
    borderTopWidth: 2,
    borderTopColor: COLORS.primary,
    backgroundColor: COLORS.selected,
  },
  tabIconWrap: {
    position: 'relative',
    marginBottom: 3,
  },
  tabBadge: {
    position: 'absolute',
    top: -5,
    right: -10,
    backgroundColor: COLORS.dangerText,
    borderRadius: 8,
    minWidth: 15,
    height: 15,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  tabLabel: {
    fontSize: 10,
    color: COLORS.muted,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: COLORS.primary,
  },
  drawerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawerBackdropWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  drawerBackdrop: {
    flex: 1,
  },
  drawerPanel: {
    width: 270,
    maxWidth: '82%',
    alignSelf: 'stretch',
    flexDirection: 'column',
    backgroundColor: COLORS.surface,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
  },
  drawerHeader: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  drawerCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerBrand: {
    alignItems: 'flex-end',
    flex: 1,
  },
  drawerNav: {
    flex: 1,
    flexGrow: 1,
    padding: 10,
  },
  drawerSectionTitle: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '600',
    textAlign: 'right',
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 5,
    marginBottom: 4,
  },
  drawerItemActive: {
    backgroundColor: COLORS.selected,
    borderRightWidth: 3,
    borderRightColor: COLORS.primary,
  },
  drawerItemRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
  drawerItemText: {
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.muted,
  },
  drawerBadge: {
    backgroundColor: COLORS.dangerText,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  drawerItemTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  drawerFooter: {
    marginTop: 'auto',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  drawerThemeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
  },
  drawerThemeText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  drawerLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: COLORS.dangerBg,
  },
  drawerLogoutText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.dangerText,
  },
});
}
