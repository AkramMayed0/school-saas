export type TermGroup = 'TERM_1' | 'TERM_2';

export interface GradingPeriodConfig {
  id: string;
  labelAr: string;
  labelEn: string;
  termGroup: TermGroup;
  maxScore: number;
  weight: number;
  isExam?: boolean;
  enabled: boolean;
}

export interface GradeScaleBand {
  minScore: number;
  letter: string;
  labelAr: string;
  labelEn: string;
}

export interface MonthlyComponentConfig {
  id: string;
  labelAr: string;
  labelEn: string;
  maxScore: number;
  enabled: boolean;
}

export interface SchoolGradingConfig {
  passingScore: number;
  carryPreviousMonthsToMidterm: boolean;
  carryPreviousMonthsToFinal: boolean;
  periods: GradingPeriodConfig[];
  monthlyComponents: MonthlyComponentConfig[];
  scale: GradeScaleBand[];
}

export const DEFAULT_MONTHLY_COMPONENTS: MonthlyComponentConfig[] = [
  { id: 'attendance', labelAr: 'المواظبة والحضور', labelEn: 'Attendance', maxScore: 10, enabled: true },
  { id: 'homework', labelAr: 'الواجبات', labelEn: 'Homework', maxScore: 20, enabled: true },
  { id: 'participation', labelAr: 'المشاركة والتفاعل', labelEn: 'Participation', maxScore: 10, enabled: true },
  { id: 'quizzes', labelAr: 'الاختبارات القصيرة', labelEn: 'Quizzes', maxScore: 20, enabled: true },
  { id: 'monthly_exam', labelAr: 'اختبار الشهر', labelEn: 'Monthly Exam', maxScore: 40, enabled: true },
];

export const DEFAULT_GRADE_SCALE: GradeScaleBand[] = [
  { minScore: 90, letter: 'A+', labelAr: 'ممتاز', labelEn: 'Excellent' },
  { minScore: 80, letter: 'B', labelAr: 'جيد جداً', labelEn: 'Very Good' },
  { minScore: 70, letter: 'C', labelAr: 'جيد', labelEn: 'Good' },
  { minScore: 60, letter: 'D', labelAr: 'مقبول', labelEn: 'Pass' },
  { minScore: 0, letter: 'F', labelAr: 'راسب', labelEn: 'Fail' },
];

export const DEFAULT_GRADING_CONFIG: SchoolGradingConfig = {
  passingScore: 60,
  carryPreviousMonthsToMidterm: true,
  carryPreviousMonthsToFinal: true,
  monthlyComponents: DEFAULT_MONTHLY_COMPONENTS,
  periods: [
    {
      id: 't1_m1',
      labelAr: 'الشهر الأول',
      labelEn: 'Month 1',
      termGroup: 'TERM_1',
      maxScore: 100,
      weight: 10,
      enabled: true,
    },
    {
      id: 't1_m2',
      labelAr: 'الشهر الثاني',
      labelEn: 'Month 2',
      termGroup: 'TERM_1',
      maxScore: 100,
      weight: 10,
      enabled: true,
    },
    {
      id: 't1_m3',
      labelAr: 'الشهر الثالث',
      labelEn: 'Month 3',
      termGroup: 'TERM_1',
      maxScore: 100,
      weight: 10,
      enabled: true,
    },
    {
      id: 't1_mid',
      labelAr: 'اختبار منتصف العام',
      labelEn: 'Midterm Exam',
      termGroup: 'TERM_1',
      maxScore: 100,
      weight: 20,
      isExam: true,
      enabled: true,
    },
    {
      id: 't2_m1',
      labelAr: 'الشهر الرابع',
      labelEn: 'Month 4',
      termGroup: 'TERM_2',
      maxScore: 100,
      weight: 10,
      enabled: true,
    },
    {
      id: 't2_m2',
      labelAr: 'الشهر الخامس',
      labelEn: 'Month 5',
      termGroup: 'TERM_2',
      maxScore: 100,
      weight: 10,
      enabled: true,
    },
    {
      id: 't2_m3',
      labelAr: 'الشهر السادس',
      labelEn: 'Month 6',
      termGroup: 'TERM_2',
      maxScore: 100,
      weight: 10,
      enabled: true,
    },
    {
      id: 't2_final',
      labelAr: 'الاختبار النهائي',
      labelEn: 'Final Exam',
      termGroup: 'TERM_2',
      maxScore: 100,
      weight: 20,
      isExam: true,
      enabled: true,
    },
  ],
  scale: DEFAULT_GRADE_SCALE,
};

export function normalizeGradingConfig(raw?: unknown): SchoolGradingConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_GRADING_CONFIG;
  }
  const obj = raw as Partial<SchoolGradingConfig>;
  const periods = Array.isArray(obj.periods) && obj.periods.length > 0
    ? obj.periods.map((p, idx) => ({
        id: String(p?.id || `period_${idx + 1}`),
        labelAr: String(p?.labelAr || p?.labelEn || `الفترة ${idx + 1}`),
        labelEn: String(p?.labelEn || p?.labelAr || `Period ${idx + 1}`),
        termGroup: (p?.termGroup === 'TERM_2' ? 'TERM_2' : 'TERM_1') as TermGroup,
        maxScore: Number(p?.maxScore) > 0 ? Number(p.maxScore) : 100,
        weight: Number(p?.weight) >= 0 ? Number(p.weight) : 10,
        isExam: Boolean(p?.isExam),
        enabled: p?.enabled !== false,
      }))
    : DEFAULT_GRADING_CONFIG.periods;

  const scale = Array.isArray(obj.scale) && obj.scale.length > 0
    ? [...obj.scale]
        .map((b) => ({
          minScore: Number(b?.minScore) || 0,
          letter: String(b?.letter || '-'),
          labelAr: String(b?.labelAr || ''),
          labelEn: String(b?.labelEn || ''),
        }))
        .sort((a, b) => b.minScore - a.minScore)
    : DEFAULT_GRADE_SCALE;

  const monthlyComponents =
    Array.isArray(obj.monthlyComponents) && obj.monthlyComponents.length > 0
      ? obj.monthlyComponents.map((c, idx) => ({
          id: String(c?.id || `comp_${idx + 1}`),
          labelAr: String(c?.labelAr || c?.labelEn || `بند ${idx + 1}`),
          labelEn: String(c?.labelEn || c?.labelAr || `Component ${idx + 1}`),
          maxScore: Number(c?.maxScore) > 0 ? Number(c.maxScore) : 10,
          enabled: c?.enabled !== false,
        }))
      : DEFAULT_MONTHLY_COMPONENTS;

  return {
    passingScore:
      typeof obj.passingScore === 'number' && obj.passingScore >= 0
        ? obj.passingScore
        : 60,
    carryPreviousMonthsToMidterm: obj.carryPreviousMonthsToMidterm !== false,
    carryPreviousMonthsToFinal: obj.carryPreviousMonthsToFinal !== false,
    periods,
    monthlyComponents,
    scale,
  };
}

export interface GradeInputItem {
  term: string;
  score: string | number;
  maxScore: string | number;
}

export interface PeriodComputedResult {
  periodId: string;
  labelAr: string;
  labelEn: string;
  termGroup: TermGroup;
  rawScore: number | null;
  maxScore: number;
  percentScore: number | null;
  weight: number;
  isExam: boolean;
}

export interface SubjectCumulativeSummary {
  periods: PeriodComputedResult[];
  term1Cumulative: number | null;
  term2Cumulative: number | null;
  finalCumulative: number | null;
  letter: string;
  labelAr: string;
  labelEn: string;
  passed: boolean | null;
}

function matchesPeriod(term: string, period: GradingPeriodConfig): boolean {
  const norm = term.trim().toLowerCase();
  return (
    norm === period.labelAr.trim().toLowerCase() ||
    norm === period.labelEn.trim().toLowerCase() ||
    norm === period.id.trim().toLowerCase()
  );
}

function weightedAverage(
  items: { percentScore: number | null; weight: number }[],
): number | null {
  const entered = items.filter(
    (i): i is { percentScore: number; weight: number } => i.percentScore !== null,
  );
  if (entered.length === 0) return null;

  const totalWeight = entered.reduce((s, i) => s + (i.weight > 0 ? i.weight : 0), 0);
  if (totalWeight <= 0) {
    const avg = entered.reduce((s, i) => s + i.percentScore, 0) / entered.length;
    return Math.round(avg * 10) / 10;
  }

  const weighted = entered.reduce(
    (s, i) => s + i.percentScore * (i.weight > 0 ? i.weight : 0),
    0,
  );
  return Math.round((weighted / totalWeight) * 10) / 10;
}

export function resolveGradeBand(
  score: number | null,
  scale: GradeScaleBand[],
): GradeScaleBand {
  if (score === null) {
    return { minScore: 0, letter: '—', labelAr: 'غير مرصود', labelEn: 'Pending' };
  }
  const sorted = [...scale].sort((a, b) => b.minScore - a.minScore);
  return (
    sorted.find((b) => score >= b.minScore) ??
    sorted[sorted.length - 1] ?? {
      minScore: 0,
      letter: 'F',
      labelAr: 'راسب',
      labelEn: 'Fail',
    }
  );
}

export function computeSubjectCumulativeSummary(
  grades: GradeInputItem[],
  config: SchoolGradingConfig,
): SubjectCumulativeSummary {
  const enabledPeriods = config.periods.filter((p) => p.enabled);

  const periodResults: PeriodComputedResult[] = enabledPeriods.map((period) => {
    const match = grades.find((g) => matchesPeriod(g.term, period));
    if (!match) {
      return {
        periodId: period.id,
        labelAr: period.labelAr,
        labelEn: period.labelEn,
        termGroup: period.termGroup,
        rawScore: null,
        maxScore: period.maxScore,
        percentScore: null,
        weight: period.weight,
        isExam: Boolean(period.isExam),
      };
    }
    const raw = Number(match.score);
    const max = Number(match.maxScore) > 0 ? Number(match.maxScore) : period.maxScore;
    const pct = Math.round((raw / max) * 1000) / 10;
    return {
      periodId: period.id,
      labelAr: period.labelAr,
      labelEn: period.labelEn,
      termGroup: period.termGroup,
      rawScore: raw,
      maxScore: max,
      percentScore: pct,
      weight: period.weight,
      isExam: Boolean(period.isExam),
    };
  });

  const t1Items = periodResults.filter((p) => p.termGroup === 'TERM_1');
  const t2Items = periodResults.filter((p) => p.termGroup === 'TERM_2');

  const term1Cumulative = config.carryPreviousMonthsToMidterm
    ? weightedAverage(t1Items)
    : weightedAverage(t1Items.filter((p) => p.isExam));

  const term2Cumulative = config.carryPreviousMonthsToFinal
    ? weightedAverage(t2Items)
    : weightedAverage(t2Items.filter((p) => p.isExam));

  const finalCumulative = config.carryPreviousMonthsToFinal
    ? weightedAverage(periodResults)
    : weightedAverage(periodResults.filter((p) => p.isExam));

  const band = resolveGradeBand(finalCumulative, config.scale);

  return {
    periods: periodResults,
    term1Cumulative,
    term2Cumulative,
    finalCumulative,
    letter: band.letter,
    labelAr: band.labelAr,
    labelEn: band.labelEn,
    passed: finalCumulative === null ? null : finalCumulative >= config.passingScore,
  };
}
