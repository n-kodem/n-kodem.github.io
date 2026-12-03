import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export type ResolvedTheme = 'light' | 'dark';

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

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

function resolveTransitionOrigin(origin?: ThemeTransitionOrigin): ThemeTransitionOrigin {
  if (origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
    return origin;
  }
  const toggleBtn = document.querySelector('.theme-toggle');
  if (toggleBtn) {
    const r = toggleBtn.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

export function useTheme() {
  const [resolved, setResolved] = useState<ResolvedTheme>(() => readStoredTheme());
  const resolvedRef = useRef<ResolvedTheme>(resolved);
  const transitionTokenRef = useRef<number>(0);
  const fadeTimerRef = useRef<number | null>(null);
  resolvedRef.current = resolved;

  useEffect(() => {
    applyMetaTheme(resolved);
  }, [resolved]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next: ResolvedTheme = e.newValue === 'light' ? 'light' : 'dark';
        resolvedRef.current = next;
        setResolved(next);
        applyMetaTheme(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      delete document.documentElement.dataset.themeFade;
      delete document.documentElement.dataset.themeTransition;
    };
  }, []);

  const toggleTheme = useCallback((origin?: ThemeTransitionOrigin) => {
    const next: ResolvedTheme = resolvedRef.current === 'dark' ? 'light' : 'dark';
    resolvedRef.current = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }

    const commitTheme = () => {
      applyMetaTheme(next);
      setResolved(next);
    };

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };

    if (!doc.startViewTransition || prefersReduced) {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
      delete document.documentElement.dataset.themeTransition;
      document.documentElement.dataset.themeFade = 'true';
      commitTheme();
      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null;
        delete document.documentElement.dataset.themeFade;
      }, 270);
      return;
    }

    const { x, y } = resolveTransitionOrigin(origin);
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );
    const token = ++transitionTokenRef.current;

    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    delete document.documentElement.dataset.navDir;
    delete document.documentElement.dataset.themeFade;
    document.documentElement.dataset.themeTransition = 'true';

    const vt = doc.startViewTransition(() => {
      flushSync(commitTheme);
    });

    vt.ready
      .then(() => {
        if (transitionTokenRef.current !== token) return;
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`,
              `circle(${endRadius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`,
            ],
          },
          {
            duration: 560,
            easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {});

    vt.finished
      .finally(() => {
        if (transitionTokenRef.current === token) {
          delete document.documentElement.dataset.themeTransition;
        }
      })
      .catch(() => {});
  }, []);

  return { resolved, toggleTheme };
}
