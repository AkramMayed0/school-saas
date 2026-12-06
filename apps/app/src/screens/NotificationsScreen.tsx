import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { appFetch } from '../api';
import { ThemeColors, useAppTheme } from '../theme';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt?: string;
}

export function NotificationsScreen({
  token,
  schoolId,
  notifications,
  onRefresh,
}: {
  token?: string | null;
  schoolId?: string;
  notifications: NotificationItem[];
  onRefresh?: () => void;
}) {
  const { colors, sharedStyles } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const unreadItems = notifications.filter((n) => !n.isRead);

  async function markOneRead(id: string) {
    if (!token || !schoolId) return;
    setBusyId(id);
    try {
      await appFetch(`/communication/notifications/${id}/read`, {
        method: 'PATCH',
        token,
        schoolId,
      });
      onRefresh?.();
    } catch {
      // ignore transient error
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (!token || !schoolId || unreadItems.length === 0) return;
    setBusyId('ALL');
    try {
      await Promise.all(
        unreadItems.map((n) =>
          appFetch(`/communication/notifications/${n.id}/read`, {
            method: 'PATCH',
            token,
            schoolId,
          }),
        ),
      );
      onRefresh?.();
    } catch {
      // ignore transient error
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View>
      <View style={styles.headerRow}>
        {unreadItems.length > 0 ? (
          <TouchableOpacity
            style={styles.markAllBtn}
            disabled={busyId === 'ALL'}
            onPress={markAllRead}
          >
            <Text style={styles.markAllText}>
              {busyId === 'ALL' ? 'جاري التحديث...' : 'تحديد الكل كمقروء'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        <Text style={[sharedStyles.sectionTitle, { marginBottom: 0 }]}>
          التنبيهات والإشعارات
        </Text>
      </View>

      {notifications.length === 0 ? (
        <View style={sharedStyles.card}>
          <Text style={sharedStyles.emptyText}>لا توجد إشعارات جديدة.</Text>
        </View>
      ) : (
        notifications.map((n) => (
          <TouchableOpacity
            key={n.id}
            activeOpacity={n.isRead ? 1 : 0.75}
            disabled={n.isRead || busyId === n.id}
            onPress={() => markOneRead(n.id)}
            style={[sharedStyles.card, !n.isRead && styles.unreadCard]}
          >
            <View style={styles.titleRow}>
              {!n.isRead && <View style={styles.unreadDot} />}
              <Text style={[sharedStyles.cardTitle, { flex: 1 }]}>{n.title}</Text>
            </View>
            <Text style={sharedStyles.cardSub}>{n.body}</Text>
            {!n.isRead && (
              <Text style={styles.tapHint}>اضغط لتحديد كمقروء</Text>
            )}
          </TouchableOpacity>
        ))
      )}
    </View>
  );
}

function createStyles(COLORS: ThemeColors) {
  return StyleSheet.create({
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    markAllBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: COLORS.primary + '44',
      backgroundColor: COLORS.selected,
    },
    markAllText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.primary,
    },
    unreadCard: {
      borderRightWidth: 3,
      borderRightColor: COLORS.primary,
      backgroundColor: COLORS.selected + '55',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: COLORS.primary,
    },
    tapHint: {
      fontSize: 10.5,
      color: COLORS.primary,
      marginTop: 6,
      textAlign: 'left',
      fontWeight: '600',
    },
  });
}
