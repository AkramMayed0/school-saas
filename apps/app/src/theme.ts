import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, Platform, StyleSheet } from 'react-native';

export interface ThemeColors {
  primary: string;
  primaryHover: string;
  accent: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  muted: string;
  border: string;
  selected: string;
  dangerBg: string;
  dangerText: string;
  successBg: string;
  successText: string;
  warningBg: string;
  warningText: string;
  neutralBg: string;
  neutralText: string;
  quoteBg: string;
  quoteMineBg: string;
}

export const LIGHT_COLORS: ThemeColors = {
  primary: '#204D3B',
  primaryHover: '#163B2D',
  accent: '#B49A65',
  bg: '#F4F5F0',
  surface: '#FFFFFF',
  surfaceAlt: '#F9FAF7',
  text: '#1E2420',
  muted: '#656E66',
  border: '#E2E5DF',
  selected: '#E7F0EA',
  dangerBg: '#FEF2F2',
  dangerText: '#B91C1C',
  successBg: '#ECFDF5',
  successText: '#065F46',
  warningBg: '#FFFBEB',
  warningText: '#92400E',
  neutralBg: '#F3F4F6',
  neutralText: '#4B5563',
  quoteBg: '#EAF4EC',
  quoteMineBg: 'rgba(255,255,255,0.16)',
};

export const DARK_COLORS: ThemeColors = {
  primary: '#2E8B62',
  primaryHover: '#257351',
  accent: '#C9AB6E',
  bg: '#0F1412',
  surface: '#181F1C',
  surfaceAlt: '#1F2824',
  text: '#EDF2EE',
  muted: '#98A59C',
  border: '#2A352F',
  selected: '#1D352A',
  dangerBg: '#3A181A',
  dangerText: '#FCA5A5',
  successBg: '#123326',
  successText: '#6EE7B7',
  warningBg: '#382B13',
  warningText: '#FCD34D',
  neutralBg: '#232B27',
  neutralText: '#B5C0B8',
  quoteBg: '#1D352A',
  quoteMineBg: 'rgba(255,255,255,0.14)',
};

// Backwards-compatible default export for static references
export const COLORS = LIGHT_COLORS;

export function createSharedStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      padding: 14,
      marginBottom: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
      elevation: 1,
    },
    cardTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
      textAlign: 'right',
    },
    cardSub: {
      fontSize: 12.5,
      color: c.muted,
      marginTop: 3,
      lineHeight: 18,
      textAlign: 'right',
    },
    input: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 10,
      backgroundColor: c.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: c.text,
      textAlign: 'right',
      marginBottom: 10,
    },
    primaryBtn: {
      backgroundColor: c.primary,
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
    secondaryBtn: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 10,
      paddingVertical: 8,
      paddingHorizontal: 13,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: {
      color: c.text,
      fontSize: 13,
      fontWeight: '600',
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: c.muted,
      marginBottom: 10,
      textAlign: 'right',
    },
    emptyText: {
      fontSize: 13.5,
      color: c.muted,
      textAlign: 'center',
      paddingVertical: 24,
    },
    errorBox: {
      backgroundColor: c.dangerBg,
      color: c.dangerText,
      padding: 10,
      borderRadius: 10,
      fontSize: 12.5,
      marginBottom: 10,
      textAlign: 'right',
      overflow: 'hidden',
    },
  });
}

export const sharedStyles = createSharedStyles(LIGHT_COLORS);

const APP_THEME_KEY = 'school_saas_app_theme';

interface ThemeContextValue {
  isDark: boolean;
  colors: ThemeColors;
  sharedStyles: ReturnType<typeof createSharedStyles>;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  colors: LIGHT_COLORS,
  sharedStyles,
  toggleTheme: () => {},
});

function getInitialDark(): boolean {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(APP_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  }
  return Appearance.getColorScheme() === 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState<boolean>(getInitialDark);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(APP_THEME_KEY, isDark ? 'dark' : 'light');
      } catch {
        // ignore storage errors
      }
    }
  }, [isDark]);

  const value = useMemo<ThemeContextValue>(() => {
    const colors = isDark ? DARK_COLORS : LIGHT_COLORS;
    return {
      isDark,
      colors,
      sharedStyles: createSharedStyles(colors),
      toggleTheme: () => setIsDark((prev) => !prev),
    };
  }, [isDark]);

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
