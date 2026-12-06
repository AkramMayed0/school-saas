import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ThemeColors, useAppTheme } from '../theme';

const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء'];

function getSaturdayOfWeek(weekOffset: number): Date {
  const now = new Date();
  const day = now.getDay();
  const diffToSat = (day + 1) % 7;
  const sat = new Date(now);
  sat.setDate(now.getDate() - diffToSat + weekOffset * 7);
  sat.setHours(0, 0, 0, 0);
  return sat;
}

export function StudentSummaryScreen({
  attendanceList,
  behaviorNotes,
  invoicesList,
  busEvents,
}: {
  attendanceList: { id: string; date: string; status: string }[];
  behaviorNotes: { id: string; points: number; category: string; note: string }[];
  invoicesList: {
    id: string;
    title: string;
    amount: string;
    status: string;
    dueDate?: string;
    payments?: { amount: string }[];
  }[];
  busEvents: {
    id: string;
    eventType: 'BOARDED' | 'DROPPED_OFF';
    timestamp: string;
    bus: { routeName: string; plateNumber: string };
  }[];
}) {
  const { colors, sharedStyles } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [weekOffset, setWeekOffset] = useState(0);

  const weekDates = useMemo(() => {
    const sat = getSaturdayOfWeek(weekOffset);
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(sat);
      d.setDate(sat.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [weekOffset]);

  const presentCount = attendanceList.filter((r) => r.status === 'PRESENT').length;
  const absentCount = attendanceList.filter((r) => r.status === 'ABSENT').length;
  const lateCount = attendanceList.filter((r) => r.status === 'LATE').length;
  const netBehavior = behaviorNotes.reduce((s, b) => s + b.points, 0);

  return (
    <View>
      {/* KPI Strip */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>السلوك</Text>
          <Text style={[styles.kpiValue, { color: netBehavior >= 0 ? colors.primary : colors.dangerText }]}>
            {netBehavior > 0 ? `+${netBehavior}` : netBehavior}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>التأخر</Text>
          <Text style={[styles.kpiValue, { color: colors.warningText }]}>{lateCount}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>الغياب</Text>
          <Text style={[styles.kpiValue, { color: colors.dangerText }]}>{absentCount}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>الحضور</Text>
          <Text style={[styles.kpiValue, { color: colors.primary }]}>{presentCount}</Text>
        </View>
      </View>

      {/* Weekly Attendance Grid (Full Colored Boxes) */}
      <View style={styles.sectionHeader}>
        <View style={styles.weekNav}>
          <TouchableOpacity
            style={styles.navBtn}
            onPress={() => setWeekOffset((w) => w - 1)}
          >
            <Text style={styles.navBtnText}>‹</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navBtn} onPress={() => setWeekOffset(0)}>
            <Text style={styles.navBtnText}>الحالي</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.navBtn}
            onPress={() => setWeekOffset((w) => w + 1)}
          >
            <Text style={styles.navBtnText}>›</Text>
          </TouchableOpacity>
        </View>
        <Text style={sharedStyles.sectionTitle}>جدول الحضور الأسبوعي</Text>
      </View>

      <View style={styles.weekGrid}>
        {DAYS_AR.map((dayName, idx) => {
          const dateStr = weekDates[idx];
          const rec = attendanceList.find((r) => r.date.slice(0, 10) === dateStr);
          const cellStyle =
            rec?.status === 'PRESENT'
              ? { bg: colors.successBg, text: colors.successText, label: 'حاضر' }
              : rec?.status === 'ABSENT'
                ? { bg: colors.dangerBg, text: colors.dangerText, label: 'غائب' }
                : rec?.status === 'LATE'
                  ? { bg: colors.warningBg, text: colors.warningText, label: 'متأخر' }
                  : rec?.status === 'EXCUSED'
                    ? { bg: colors.neutralBg, text: colors.neutralText, label: 'بعذر' }
                    : { bg: colors.surface, text: colors.muted, label: '—' };

          return (
            <View
              key={dateStr}
              style={[styles.dayCell, { backgroundColor: cellStyle.bg }]}
            >
              <Text style={[styles.dayName, { color: cellStyle.text }]}>{dayName}</Text>
              <Text style={[styles.dayDate, { color: cellStyle.text }]}>
                {dateStr.slice(5)}
              </Text>
              <Text style={[styles.dayStatus, { color: cellStyle.text }]}>
                {cellStyle.label}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Behavior Log */}
      {behaviorNotes.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Text style={sharedStyles.sectionTitle}>سجل السلوك والملاحظات</Text>
          {behaviorNotes.map((b) => (
            <View key={b.id} style={styles.rowCard}>
              <Text
                style={[
                  styles.pointsBadge,
                  b.points >= 0 ? styles.pointsPos : styles.pointsNeg,
                ]}
              >
                {b.points > 0 ? `+${b.points}` : b.points}
              </Text>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={sharedStyles.cardTitle}>{b.category}</Text>
                <Text style={sharedStyles.cardSub}>{b.note}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Bus Tracking */}
      {busEvents.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Text style={sharedStyles.sectionTitle}>حركة الحافلة المدرسية</Text>
          {busEvents.slice(0, 5).map((ev) => (
            <View key={ev.id} style={styles.rowCard}>
              <Text style={styles.busTime}>{ev.timestamp.slice(0, 16).replace('T', ' ')}</Text>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={sharedStyles.cardTitle}>
                  {ev.eventType === 'BOARDED' ? 'صعود للحافلة ✓' : 'نزول من الحافلة'}
                </Text>
                <Text style={sharedStyles.cardSub}>
                  {ev.bus.routeName} ({ev.bus.plateNumber})
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Invoices */}
      <Text style={[sharedStyles.sectionTitle, { marginTop: 16 }]}>
        الرسوم والفواتير
      </Text>
      {invoicesList.length === 0 ? (
        <Text style={sharedStyles.emptyText}>لا توجد فواتير.</Text>
      ) : (
        invoicesList.map((inv) => {
          const total = Number(inv.amount);
          const paid = (inv.payments ?? []).reduce((s, p) => s + Number(p.amount), 0);
          const rem = Math.max(0, total - paid);
          const statusAr =
            inv.status === 'PAID'
              ? 'مدفوعة'
              : inv.status === 'PARTIAL'
                ? 'جزئية'
                : 'معلقة';

          return (
            <View key={inv.id} style={sharedStyles.card}>
              <View style={styles.invHeader}>
                <Text style={styles.invBadge}>{statusAr}</Text>
                <Text style={sharedStyles.cardTitle}>{inv.title}</Text>
              </View>
              <Text style={sharedStyles.cardSub}>
                الإجمالي: {total.toLocaleString()} · المدفوع: {paid.toLocaleString()} · المتبقي:{' '}
                {rem.toLocaleString()}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}

function createStyles(COLORS: ThemeColors) {
  return StyleSheet.create({
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  kpiLabel: {
    fontSize: 10,
    color: COLORS.muted,
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  weekNav: {
    flexDirection: 'row',
    gap: 4,
  },
  navBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  navBtnText: {
    fontSize: 11,
    color: COLORS.text,
  },
  weekGrid: {
    flexDirection: 'row-reverse',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dayCell: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
  },
  dayName: {
    fontSize: 11,
    fontWeight: '700',
  },
  dayDate: {
    fontSize: 10,
    marginTop: 2,
  },
  dayStatus: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  rowCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pointsBadge: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  pointsPos: {
    backgroundColor: COLORS.selected,
    color: COLORS.primary,
  },
  pointsNeg: {
    backgroundColor: COLORS.dangerBg,
    color: COLORS.dangerText,
  },
  busTime: {
    fontSize: 10,
    color: COLORS.muted,
  },
  invHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  invBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.selected,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
});
}
