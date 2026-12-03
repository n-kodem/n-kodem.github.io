import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import type { Locale, WorkbenchCopy, WorkspaceView } from '../data/graphModel';
import type { ResolvedTheme, ThemeTransitionOrigin } from '../hooks/useTheme';
import { ArrowUpRightIcon, DownloadIcon, GitHubIcon, MoonIcon, SearchIcon, SunIcon } from './Icons';

export interface TabIndicatorHandle {
  scrub: (
    fromView: WorkspaceView,
    toView: WorkspaceView | null,
    progress: number,
    previewCommit: boolean,
    boundarySide?: 'start' | 'end'
  ) => void;
  reset: (animate?: boolean) => void;
}

interface WorkspaceBarProps {
  locale: Locale;
  onChangeLocale: (next: Locale) => void;
  resolvedTheme: ResolvedTheme;
  onToggleTheme: (origin?: ThemeTransitionOrigin) => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenPalette: () => void;
  indicatorHandleRef?: RefObject<TabIndicatorHandle | null>;
  copy: WorkbenchCopy;
}

export function WorkspaceBar({
  locale,
  onChangeLocale,
  resolvedTheme,
  onToggleTheme,
  activeView,
  onSelectView,
  onOpenPalette,
  indicatorHandleRef,
  copy,
}: WorkspaceBarProps) {
  const themeLabel =
    resolvedTheme === 'dark' ? copy.bar.themeToLight : copy.bar.themeToDark;
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const tabRefs = useRef<Partial<Record<WorkspaceView, HTMLButtonElement | null>>>({});
  const activeViewRef = useRef<WorkspaceView>(activeView);
  const mountedRef = useRef<boolean>(false);
  activeViewRef.current = activeView;

  const clearPreviewAttrs = () => {
    for (const el of Object.values(tabRefs.current)) {
      if (!el) continue;
      el.removeAttribute('data-swipe-preview');
      el.removeAttribute('data-swipe-soft');
    }
  };

  const measureAndPlace = (view: WorkspaceView, animate: boolean) => {
    const tabEl = tabRefs.current[view];
    const indEl = indicatorRef.current;
    if (!tabEl || !indEl) return;
    const left = tabEl.offsetLeft;
    const width = tabEl.offsetWidth;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    indEl.style.transition =
      animate && !prefersReduced ? 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1)' : 'none';
    indEl.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0) scaleX(${width.toFixed(1)})`;
    indEl.style.opacity = '1';
  };

  useLayoutEffect(() => {
    clearPreviewAttrs();
    const hasVt =
      typeof (document as Document & { startViewTransition?: unknown }).startViewTransition ===
      'function';
    measureAndPlace(activeView, mountedRef.current && !hasVt);
    mountedRef.current = true;
  }, [activeView, locale]);

  useEffect(() => {
    const syncStatic = () => measureAndPlace(activeViewRef.current, false);
    const tabsEl = tabsRef.current;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncStatic) : null;
    if (ro && tabsEl) {
      ro.observe(tabsEl);
      for (const el of Object.values(tabRefs.current)) {
        if (el) ro.observe(el);
      }
    }
    window.addEventListener('resize', syncStatic);
    let disposed = false;
    document.fonts?.ready?.then(() => {
      if (!disposed) syncStatic();
    });

    const handle: TabIndicatorHandle = {
      scrub: (fromView, toView, progress, previewCommit, boundarySide) => {
        const fromEl = tabRefs.current[fromView];
        const indEl = indicatorRef.current;
        if (!fromEl || !indEl) return;

        const p = Math.max(0, Math.min(1, progress));
        const toEl = toView ? tabRefs.current[toView] : null;
        clearPreviewAttrs();

        if (toEl) {
          const left = fromEl.offsetLeft + (toEl.offsetLeft - fromEl.offsetLeft) * p;
          const width = fromEl.offsetWidth + (toEl.offsetWidth - fromEl.offsetWidth) * p;
          indEl.style.transition = 'none';
          indEl.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0) scaleX(${width.toFixed(1)})`;
          indEl.style.opacity = '1';
          if (previewCommit) {
            toEl.setAttribute('data-swipe-preview', 'true');
            fromEl.setAttribute('data-swipe-soft', 'true');
          }
          return;
        }

        const compress = 1 - p * 0.14;
        const width = fromEl.offsetWidth * compress;
        const left =
          boundarySide === 'end' ? fromEl.offsetLeft + (fromEl.offsetWidth - width) : fromEl.offsetLeft;
        indEl.style.transition = 'none';
        indEl.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0) scaleX(${width.toFixed(1)})`;
        indEl.style.opacity = '1';
      },
      reset: (animate = true) => {
        clearPreviewAttrs();
        measureAndPlace(activeViewRef.current, animate);
      },
    };

    if (indicatorHandleRef) {
      indicatorHandleRef.current = handle;
    }

    return () => {
      disposed = true;
      ro?.disconnect();
      window.removeEventListener('resize', syncStatic);
      if (indicatorHandleRef && indicatorHandleRef.current === handle) {
        indicatorHandleRef.current = null;
      }
    };
  }, [indicatorHandleRef]);

  const selectTabAndFocus = (nextView: WorkspaceView) => {
    onSelectView(nextView);
    tabRefs.current[nextView]?.focus({ preventScroll: true });
    window.requestAnimationFrame(() => {
      tabRefs.current[nextView]?.focus({ preventScroll: true });
    });
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const order: WorkspaceView[] = ['graph', 'vat', 'life', 'dossier'];
    const idx = order.indexOf(activeView);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectTabAndFocus(order[(idx + 1) % order.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectTabAndFocus(order[(idx - 1 + order.length) % order.length]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectTabAndFocus(order[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectTabAndFocus(order[order.length - 1]);
    }
  };

  return (
    <header className="workspace-bar site-masthead">
      <div
        ref={tabsRef}
        className="bar-tabs"
        role="tablist"
        aria-label={copy.bar.tabsAriaLabel}
        onKeyDown={handleTabKeyDown}
      >
        {copy.bar.tabs.map((tab) => {
          const selected = activeView === tab.id;
          return (
            <button
              key={tab.id}
              id={`workspace-tab-${tab.id}`}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="workspace-stage"
              tabIndex={selected ? 0 : -1}
              className="bar-tab"
              onClick={() => onSelectView(tab.id)}
              title={`${tab.label} (${tab.shortcut})`}
            >
              <span className="bar-tab-label">{tab.label}</span>
            </button>
          );
        })}
        <span ref={indicatorRef} className="bar-tab-indicator" aria-hidden="true" />
      </div>

      <div className="bar-actions">
        <a
          className="bar-cv-link"
          href={copy.bar.cvHref}
          download={copy.bar.cvFilename}
          aria-label={copy.inspector.heroCtaPrimary}
        >
          <DownloadIcon size={13} />
          <span className="bar-cv-full">{copy.bar.cvShort}</span>
          <span className="bar-cv-compact" aria-hidden="true">
            CV
          </span>
        </a>

        <a
          className="bar-util-btn bar-github-link"
          href={copy.contact.githubUrl}
          target="_blank"
          rel="noreferrer noopener"
          aria-label="GitHub"
          title="github.com/n-kodem"
        >
          <GitHubIcon size={14} />
          <span className="bar-github-label">
            <span>{copy.bar.githubLabel}</span>
            <ArrowUpRightIcon size={12} />
          </span>
        </a>

        <span className="masthead-sep" aria-hidden="true" />

        <button
          type="button"
          className="bar-util-btn bar-lang-btn"
          aria-label={
            locale === 'en'
              ? 'Switch language to Polish'
              : 'Zmień język na angielski'
          }
          onClick={() => onChangeLocale(locale === 'en' ? 'pl' : 'en')}
        >
          <span className={locale === 'en' ? 'lang-code is-active' : 'lang-code'}>
            EN
          </span>
          <span className="lang-slash" aria-hidden="true">
            /
          </span>
          <span className={locale === 'pl' ? 'lang-code is-active' : 'lang-code'}>
            PL
          </span>
        </button>

        <button
          type="button"
          className="bar-util-btn bar-util-icon palette-trigger"
          onClick={onOpenPalette}
          aria-label={`${copy.palette.title} (Ctrl+K)`}
          title={`${copy.bar.paletteBtn} (Ctrl+K)`}
        >
          <SearchIcon size={15} />
        </button>

        <button
          type="button"
          className="bar-util-btn bar-util-icon theme-toggle"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onToggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
        >
          <span className="theme-icon-light" aria-hidden="true">
            <MoonIcon size={15} />
          </span>
          <span className="theme-icon-dark" aria-hidden="true">
            <SunIcon size={15} />
          </span>
        </button>
      </div>
    </header>
  );
}
