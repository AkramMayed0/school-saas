export const TOKENS = {
  colors: {
    primary: '#204D3B',
    primaryHover: '#163B2D',
    accent: '#B49A65',
    bg: '#F7F7F3',
    surface: '#FFFFFF',
    text: '#222824',
    textSecondary: '#687169',
    border: '#E0E3DD',
    selected: '#E9F0EA',
  },
  radius: {
    sm: '4px',
    md: '6px',
  },
  spacing: {
    unit: 4,
    compact: 8,
    section: 16,
    page: 24,
  },
} as const;

export type Locale = 'ar' | 'en';

export function applyDocumentDirection(locale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  localStorage.setItem('school_saas_locale', locale);
}

export function getSavedLocale(): Locale {
  if (typeof window === 'undefined') return 'ar';
  const saved = localStorage.getItem('school_saas_locale');
  return saved === 'en' ? 'en' : 'ar';
}
