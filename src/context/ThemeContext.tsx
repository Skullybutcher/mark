import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { themes, type AppTheme, type AppearanceMode } from '@/theme';

type ThemeContextValue = {
  mode: AppearanceMode;
  theme: AppTheme;
  setMode: (mode: AppearanceMode) => void;
};

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [mode, setMode] = useState<AppearanceMode>('dark');
  const systemMode = useColorScheme();
  const resolvedMode = mode === 'system' ? systemMode ?? 'dark' : mode;
  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      theme: themes[resolvedMode],
      setMode,
    }),
    [mode, resolvedMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeContext must be used inside ThemeProvider');
  }
  return context;
}

export const useTheme = useThemeContext;
