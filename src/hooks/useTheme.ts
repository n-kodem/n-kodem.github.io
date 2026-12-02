import { useCallback, useEffect, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'nr-theme';

function readStoredTheme(): ResolvedTheme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyMetaTheme(theme: ResolvedTheme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = theme;
  }
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.content = theme === 'dark' ? '#090d12' : '#f1f4f8';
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
        const next: ResolvedTheme = e.newValue === 'light' ? 'light' : 'dark';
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
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      applyMetaTheme(next);
      return next;
    });
  }, []);

  return { resolved, toggleTheme };
}
