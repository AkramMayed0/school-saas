import React, { useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  computeSubjectCumulativeSummary,
  DEFAULT_GRADING_CONFIG,
  SchoolGradingConfig,
} from '@school-saas/shared';
import { appFetch } from '../api';
import { ThemeColors, useAppTheme } from '../theme';

export interface HomeworkSubmissionItem {
  id: string;
  content: string;
  grade?: number | null;
  feedback?: string | null;
  submittedAt: string;
  studentProfile: { id: string };
}

export interface AppHomeworkItem {
  id: string;
  title: string;
  description: string;
  dueDate?: string | null;
  submissions?: HomeworkSubmissionItem[];
}

export interface AppGradeItem {
  id: string;
  subjectName: string;
  term: string;
  score: string | number;
  maxScore: string | number;
}

export interface AppTimetableSlot {
  id: string;
  dayOfWeek: string | number;
  startTime: string;
  endTime?: string;
  teacherName?: string | null;
  subject: { name: string };
}

const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء'];
const DAY_MAP: Record<string, number> = {
  SATURDAY: 0,
  SUNDAY: 1,
  MONDAY: 2,
  TUESDAY: 3,
  WEDNESDAY: 4,
};

export function AcademicScreen({
  token,
  schoolId,
  studentProfileId,
  isStudent,
  homeworks,
  grades,
  gradingConfig = DEFAULT_GRADING_CONFIG,
  timetable,
  onRefresh,
}: {
  token: string;
  schoolId: string;
  studentProfileId?: string;
  isStudent: boolean;
  homeworks: AppHomeworkItem[];
  grades: AppGradeItem[];
  gradingConfig?: SchoolGradingConfig;
  timetable: AppTimetableSlot[];
  onRefresh: () => void;
}) {
  const { colors, sharedStyles } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [subTab, setSubTab] = useState<'homework' | 'grades' | 'timetable'>('homework');
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const subjectSummaries = useMemo(() => {
    const bySubject = new Map<string, AppGradeItem[]>();
    for (const g of grades) {
      const list = bySubject.get(g.subjectName) ?? [];
      list.push(g);
      bySubject.set(g.subjectName, list);
    }
    return Array.from(bySubject.entries()).map(([subjectName, list]) => ({
      subjectName,
      summary: computeSubjectCumulativeSummary(list, gradingConfig),
    }));
  }, [grades, gradingConfig]);

  const gradeAverage = useMemo(() => {
    const finals = subjectSummaries
      .map((s) => s.summary.finalCumulative)
      .filter((v): v is number => v !== null);
    if (finals.length === 0) return 0;
    return Math.round((finals.reduce((s, v) => s + v, 0) / finals.length) * 10) / 10;
  }, [subjectSummaries]);

  const daySlots = useMemo(() => {
    return timetable
      .filter((slot) => {
        const idx =
          typeof slot.dayOfWeek === 'number'
            ? slot.dayOfWeek
            : (DAY_MAP[String(slot.dayOfWeek).toUpperCase()] ?? -1);
        return idx === selectedDay;
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [timetable, selectedDay]);

  async function submitHomework(homeworkId: string) {
    const content = drafts[homeworkId]?.trim();
    if (!content) return;
    setSubmittingId(homeworkId);
    setError('');
    setNotice('');
    try {
      await appFetch(`/homework/${homeworkId}/submit`, {
        method: 'POST',
        token,
        schoolId,
        body: JSON.stringify({ content }),
      });
      setDrafts((prev) => ({ ...prev, [homeworkId]: '' }));
      setNotice('تم تسليم الواجب بنجاح ✓');
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تسليم الواجب');
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <View>
      {/* Sub-Tabs */}
      <View style={styles.subTabRow}>
        {(
          [
            { id: 'homework', label: `الواجبات (${homeworks.length})` },
            { id: 'grades', label: `الدرجات (${grades.length})` },
            { id: 'timetable', label: 'الجدول' },
          ] as const
        ).map((t) => (
          <TouchableOpacity
            key={t.id}
            style={[styles.subTabBtn, subTab === t.id && styles.subTabBtnActive]}
            onPress={() => setSubTab(t.id)}
          >
            <Text
              style={[styles.subTabText, subTab === t.id && styles.subTabTextActive]}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {error ? <Text style={sharedStyles.errorBox}>{error}</Text> : null}
      {notice ? <Text style={styles.noticeBox}>{notice}</Text> : null}

      {/* Homework View */}
      {subTab === 'homework' && (
        <View>
          {homeworks.length === 0 ? (
            <Text style={sharedStyles.emptyText}>لا توجد واجبات مسندة حالياً.</Text>
          ) : (
            homeworks.map((hw) => {
              const mySub = studentProfileId
                ? hw.submissions?.find((s) => s.studentProfile.id === studentProfileId)
                : undefined;
              return (
                <View key={hw.id} style={sharedStyles.card}>
                  <View style={styles.hwHeader}>
                    <Text
                      style={[
                        styles.statusBadge,
                        mySub ? styles.statusDone : styles.statusPending,
                      ]}
                    >
                      {mySub ? 'تم التسليم ✓' : 'مطلوب'}
                    </Text>
                    <Text style={sharedStyles.cardTitle}>{hw.title}</Text>
                  </View>

                  <Text style={sharedStyles.cardSub}>{hw.description}</Text>

                  {hw.dueDate && (
                    <Text style={styles.dueText}>
                      آخر موعد: {hw.dueDate.slice(0, 10)}
                    </Text>
                  )}

                  {mySub && (
                    <View style={styles.subBox}>
                      <Text style={styles.subLabel}>إجابتك المسلمة:</Text>
                      <Text style={styles.subContent}>{mySub.content}</Text>
                      {mySub.grade !== null && mySub.grade !== undefined && (
                        <Text style={styles.gradeLine}>
                          التقييم: {mySub.grade}
                          {mySub.feedback ? ` — ${mySub.feedback}` : ''}
                        </Text>
                      )}
                    </View>
                  )}

                  {isStudent && (
                    <View style={styles.submitBox}>
                      <TextInput
                        style={[sharedStyles.input, { marginBottom: 6 }]}
                        placeholder={mySub ? 'تعديل الإجابة...' : 'اكتب إجابتك هنا...'}
                        placeholderTextColor={colors.muted}
                        value={drafts[hw.id] ?? ''}
                        onChangeText={(txt) =>
                          setDrafts((prev) => ({ ...prev, [hw.id]: txt }))
                        }
                      />
                      <TouchableOpacity
                        style={sharedStyles.primaryBtn}
                        disabled={submittingId === hw.id}
                        onPress={() => submitHomework(hw.id)}
                      >
                        <Text style={sharedStyles.primaryBtnText}>
                          {submittingId === hw.id
                            ? 'جاري الإرسال...'
                            : mySub
                              ? 'تحديث التسليم'
                              : 'تسليم الواجب'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>
      )}

      {/* Grades View */}
      {subTab === 'grades' && (
        <View>
          {grades.length > 0 && (
            <View style={styles.avgBanner}>
              <Text style={styles.avgValue}>{gradeAverage}%</Text>
              <Text style={styles.avgLabel}>المعدل العام في المواد المرصودة</Text>
            </View>
          )}

          {subjectSummaries.length === 0 ? (
            <Text style={sharedStyles.emptyText}>لا توجد درجات مسجلة بعد.</Text>
          ) : (
            subjectSummaries.map(({ subjectName, summary }) => (
              <View key={subjectName} style={sharedStyles.card}>
                <View style={styles.subjectHeader}>
                  <View style={styles.pctPill}>
                    <Text style={styles.pctText}>
                      {summary.finalCumulative !== null
                        ? `${summary.finalCumulative}% · ${summary.labelAr}`
                        : 'قيد الرصد'}
                    </Text>
                  </View>
                  <Text style={sharedStyles.cardTitle}>{subjectName}</Text>
                </View>

                <View style={styles.cumulativeRow}>
                  <Text style={styles.cumulativeChip}>
                    محصلة النصفي:{' '}
                    {summary.term1Cumulative !== null ? `${summary.term1Cumulative}%` : '—'}
                  </Text>
                  <Text style={styles.cumulativeChip}>
                    المحصلة النهائية:{' '}
                    {summary.finalCumulative !== null ? `${summary.finalCumulative}%` : '—'}
                  </Text>
                </View>

                <View style={styles.periodGrid}>
                  {summary.periods.map((pr) => (
                    <View key={pr.periodId} style={styles.periodCell}>
                      <Text style={styles.periodLabel}>{pr.labelAr}</Text>
                      <Text style={styles.periodScore}>
                        {pr.rawScore !== null ? `${pr.rawScore}/${pr.maxScore}` : '—'}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Timetable View */}
      {subTab === 'timetable' && (
        <View>
          <View style={styles.dayRow}>
            {DAYS_AR.map((dayName, idx) => (
              <TouchableOpacity
                key={dayName}
                style={[styles.dayPill, selectedDay === idx && styles.dayPillActive]}
                onPress={() => setSelectedDay(idx)}
              >
                <Text
                  style={[
                    styles.dayPillText,
                    selectedDay === idx && styles.dayPillTextActive,
                  ]}
                >
                  {dayName}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {daySlots.length === 0 ? (
            <Text style={sharedStyles.emptyText}>
              لا توجد حصص مسجلة ليوم {DAYS_AR[selectedDay]}.
            </Text>
          ) : (
            daySlots.map((slot) => (
              <View key={slot.id} style={styles.slotCard}>
                <Text style={styles.slotTime}>
                  {slot.startTime}
                  {slot.endTime ? ` - ${slot.endTime}` : ''}
                </Text>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={sharedStyles.cardTitle}>{slot.subject.name}</Text>
                  <Text style={sharedStyles.cardSub}>
                    {slot.teacherName || 'معلم المادة'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}

function createStyles(COLORS: ThemeColors) {
  return StyleSheet.create({
  subTabRow: {
    flexDirection: 'row-reverse',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    padding: 4,
    marginBottom: 12,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  subTabBtnActive: {
    backgroundColor: COLORS.selected,
  },
  subTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  subTabTextActive: {
    color: COLORS.primary,
  },
  noticeBox: {
    backgroundColor: COLORS.selected,
    color: COLORS.primary,
    padding: 8,
    borderRadius: 4,
    fontSize: 12,
    marginBottom: 10,
    textAlign: 'right',
    fontWeight: '600',
  },
  hwHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  statusDone: {
    backgroundColor: COLORS.successBg,
    color: COLORS.successText,
  },
  statusPending: {
    backgroundColor: COLORS.warningBg,
    color: COLORS.warningText,
  },
  dueText: {
    fontSize: 11,
    color: COLORS.accent,
    marginTop: 4,
    textAlign: 'right',
    fontWeight: '600',
  },
  subBox: {
    marginTop: 8,
    padding: 8,
    backgroundColor: COLORS.bg,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subLabel: {
    fontSize: 11,
    color: COLORS.muted,
    textAlign: 'right',
  },
  subContent: {
    fontSize: 12,
    color: COLORS.text,
    textAlign: 'right',
    marginTop: 2,
  },
  gradeLine: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    textAlign: 'right',
    marginTop: 4,
  },
  submitBox: {
    marginTop: 10,
  },
  avgBanner: {
    backgroundColor: COLORS.selected,
    borderWidth: 1,
    borderColor: COLORS.primary + '33',
    borderRadius: 6,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  avgLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  avgValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  gradeRow: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pctPill: {
    backgroundColor: COLORS.selected,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  pctText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  subjectHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  cumulativeRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  cumulativeChip: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.selected,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  periodGrid: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 6,
  },
  periodCell: {
    width: '48%',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  periodLabel: {
    fontSize: 11,
    color: COLORS.muted,
    flexShrink: 1,
  },
  periodScore: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  dayRow: {
    flexDirection: 'row-reverse',
    gap: 6,
    marginBottom: 10,
  },
  dayPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  dayPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  dayPillTextActive: {
    color: '#FFFFFF',
  },
  slotCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  slotTime: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    backgroundColor: COLORS.selected,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
});
}
