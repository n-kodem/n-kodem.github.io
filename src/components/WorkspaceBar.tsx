import { useRef, type KeyboardEvent } from 'react';
import type { Locale, WorkbenchCopy, WorkspaceView } from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import { DownloadIcon, MoonIcon, SearchIcon, SunIcon } from './Icons';

interface WorkspaceBarProps {
  locale: Locale;
  onChangeLocale: (next: Locale) => void;
  resolvedTheme: ResolvedTheme;
  onToggleTheme: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onSelectSubject: () => void;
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
  onSelectSubject,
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
    <header className="workspace-bar">
      <div className="bar-identity">
        <button
          type="button"
          className="bar-brand-btn"
          onClick={onSelectSubject}
          title={copy.inspector.backToSubject}
        >
          <span className="bar-brand-name">Nikodem Reszka</span>
          <span className="bar-brand-role mono">{copy.bar.availability}</span>
        </button>
      </div>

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
            >
              <span className="bar-tab-index mono" aria-hidden="true">
                {tab.shortcut.padStart(2, '0')}
              </span>
              <span className="bar-tab-label">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="bar-actions">
        <button
          type="button"
          className="bar-util-btn bar-util-icon palette-trigger"
          onClick={onOpenPalette}
          aria-label={copy.palette.title}
          title={`${copy.bar.paletteBtn} (Ctrl+K)`}
        >
          <SearchIcon size={15} />
          <span className="palette-label">{copy.bar.paletteBtn}</span>
        </button>

        <div className="bar-lang segmented" role="group" aria-label={copy.bar.langLabel}>
          <button
            type="button"
            aria-pressed={locale === 'en'}
            onClick={() => onChangeLocale('en')}
          >
            EN
          </button>
          <span className="bar-lang-sep" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            aria-pressed={locale === 'pl'}
            onClick={() => onChangeLocale('pl')}
          >
            PL
          </button>
        </div>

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

        <a
          className="bar-util-btn bar-cv-link"
          href={copy.bar.cvHref}
          download={copy.bar.cvFilename}
        >
          <DownloadIcon size={14} />
          <span>{copy.bar.cvShort}</span>
        </a>
      </div>
    </header>
  );
}
