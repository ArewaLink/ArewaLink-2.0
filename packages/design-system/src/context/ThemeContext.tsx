import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { SemanticColorScheme, lightSemanticTokens, darkSemanticTokens } from '../tokens/semantic.ts';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  tokens: SemanticColorScheme;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export interface ThemeProviderProps {
  children: ReactNode;
  defaultMode?: ThemeMode;
  storageKey?: string;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  defaultMode = 'dark',
  storageKey = 'arewalink_theme_mode',
}) => {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          return saved;
        }
      } catch {
        // Fallback if localStorage is inaccessible
      }
    }
    return defaultMode;
  });

  const [systemIsDark, setSystemIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemIsDark(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const setMode = (newMode: ThemeMode) => {
    setModeState(newMode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, newMode);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const resolvedTheme: 'light' | 'dark' =
    mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode;

  const toggleTheme = () => {
    setMode(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const tokens = resolvedTheme === 'dark' ? darkSemanticTokens : lightSemanticTokens;

  return (
    <ThemeContext.Provider
      value={{
        mode,
        resolvedTheme,
        setMode,
        toggleTheme,
        tokens,
      }}
    >
      <div
        data-theme={resolvedTheme}
        className={resolvedTheme === 'dark' ? 'dark' : ''}
        style={{ colorScheme: resolvedTheme }}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    // Fallback safe default context if rendered outside provider
    return {
      mode: 'dark',
      resolvedTheme: 'dark',
      setMode: () => {},
      toggleTheme: () => {},
      tokens: darkSemanticTokens,
    };
  }
  return context;
};
