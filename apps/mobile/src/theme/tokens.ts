import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemePreference } from '@hospital/shared';

const THEME_STORAGE_KEY = 'hospital.theme_preference';

export interface ThemePalette {
  mode: 'light' | 'dark';
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceNested: string;
  primary: string;
  primaryTint: string;
  danger: string;
  dangerTint: string;
  success: string;
  successTint: string;
  warning: string;
  warningTint: string;
  border: string;
  borderAccent: string;
  textPrimary: string;
  textMuted: string;
  textOnPrimary: string;
  overlay: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F5F9',
  surfaceNested: '#F8FAFC',
  primary: '#0284C7',
  primaryTint: '#E0F2FE',
  danger: '#FF3B30',
  dangerTint: '#FEE2E2',
  success: '#16A34A',
  successTint: '#DCFCE7',
  warning: '#B45309',
  warningTint: '#FEF3C7',
  border: '#E2E8F0',
  borderAccent: 'rgba(2, 132, 199, 0.35)',
  textPrimary: '#0F172A',
  textMuted: '#64748B',
  textOnPrimary: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.5)',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  background: '#2A3252',
  surface: '#20263E',
  surfaceAlt: '#252E4B',
  surfaceNested: '#1B2036',
  primary: '#42A5F5',
  primaryTint: '#182B5E',
  danger: '#FF3B30',
  dangerTint: '#3C191E',
  success: '#2E7D32',
  successTint: '#E8F5E9',
  warning: '#F57C00',
  warningTint: '#3C2814',
  border: '#3A4570',
  borderAccent: 'rgba(66, 165, 245, 0.45)',
  textPrimary: '#FFFFFF',
  textMuted: '#8E9BB8',
  textOnPrimary: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.7)',
};

export const RADII = {
  card: 16,
  button: 12,
  input: 14,
  nested: 10,
  badge: 8,
  pill: 999,
} as const;

interface ThemeContextValue {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
  palette: ThemePalette;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'light',
  setPreference: () => {},
  palette: LIGHT_PALETTE,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('light');

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((val) => {
        if (val === 'light' || val === 'dark' || val === 'auto') {
          setPreferenceState(val);
        }
      })
      .catch(() => {});
  }, []);

  const setPreference = useCallback((pref: ThemePreference) => {
    setPreferenceState(pref);
    AsyncStorage.setItem(THEME_STORAGE_KEY, pref).catch(() => {});
  }, []);

  const palette = useMemo(() => {
    const resolved =
      preference === 'auto' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;
    return resolved === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  }, [preference, systemScheme]);

  return React.createElement(
    ThemeContext.Provider,
    { value: { preference, setPreference, palette } },
    children,
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
