import { useCallback, useEffect, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'nr-theme';

function readStoredTheme(): ResolvedTheme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyMetaTheme(theme: ResolvedTheme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = theme;
  }
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.content = theme === 'dark' ? '#151c23' : '#faf8f4';
  }
}

export function useTheme() {
  const [resolved, setResolved] = useState<ResolvedTheme>(() => readStoredTheme());

  useEffect(() => {
    applyMetaTheme(resolved);
  }, [resolved]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next: ResolvedTheme = e.newValue === 'dark' ? 'dark' : 'light';
        setResolved(next);
        applyMetaTheme(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleTheme = useCallback(() => {
    setResolved((prev) => {
      const next: ResolvedTheme = prev === 'dark' ? 'light' : 'dark';
      try {
        if (next === 'dark') {
          localStorage.setItem(STORAGE_KEY, 'dark');
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
      }
      applyMetaTheme(next);
      return next;
    });
  }, []);

  return { resolved, toggleTheme };
}
