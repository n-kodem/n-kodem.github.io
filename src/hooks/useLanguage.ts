import { useEffect, useState } from 'react';
import type { Locale } from '../data/graphModel';

const STORAGE_KEY = 'portfolio-lang';

function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'pl') return saved;
  } catch {
    // ignore storage access issues
  }
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('pl')) {
    return 'pl';
  }
  return 'en';
}

export function useLanguage() {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale]);

  return { locale, setLocale };
}
