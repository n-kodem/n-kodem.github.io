import { useRef, type KeyboardEvent } from 'react';
import type { Locale, WorkbenchCopy, WorkspaceView } from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import { ArrowUpRightIcon, DownloadIcon, GitHubIcon, MoonIcon, SearchIcon, SunIcon } from './Icons';

interface WorkspaceBarProps {
  locale: Locale;
  onChangeLocale: (next: Locale) => void;
  resolvedTheme: ResolvedTheme;
  onToggleTheme: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenPalette: () => void;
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
  copy,
}: WorkspaceBarProps) {
  const themeLabel =
    resolvedTheme === 'dark' ? copy.bar.themeToLight : copy.bar.themeToDark;
  const tabRefs = useRef<Partial<Record<WorkspaceView, HTMLButtonElement | null>>>({});

  const selectTabAndFocus = (nextView: WorkspaceView) => {
    onSelectView(nextView);
    tabRefs.current[nextView]?.focus();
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
          onClick={onToggleTheme}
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
