import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, sharedStyles } from '../theme';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
}

export function NotificationsScreen({
  notifications,
}: {
  notifications: NotificationItem[];
}) {
  return (
    <View>
      <Text style={sharedStyles.sectionTitle}>التنبيهات والإشعارات</Text>
      {notifications.length === 0 ? (
        <Text style={sharedStyles.emptyText}>لا توجد إشعارات جديدة.</Text>
      ) : (
        notifications.map((n) => (
          <View
            key={n.id}
            style={[sharedStyles.card, !n.isRead && styles.unreadCard]}
          >
            <Text style={sharedStyles.cardTitle}>{n.title}</Text>
            <Text style={sharedStyles.cardSub}>{n.body}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  unreadCard: {
    borderRightWidth: 3,
    borderRightColor: COLORS.primary,
  },
});
