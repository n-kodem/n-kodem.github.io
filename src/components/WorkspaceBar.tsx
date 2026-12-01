import type { KeyboardEvent } from 'react';
import type { Locale, WorkbenchCopy, WorkspaceView } from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import {
  DownloadIcon,
  GraphIcon,
  GridIcon,
  MoonIcon,
  ScatterIcon,
  SearchIcon,
  SunIcon,
  TableIcon,
} from './Icons';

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

function viewIcon(id: WorkspaceView) {
  switch (id) {
    case 'graph':
      return <GraphIcon size={14} />;
    case 'vat':
      return <ScatterIcon size={14} />;
    case 'life':
      return <GridIcon size={14} />;
    case 'dossier':
      return <TableIcon size={14} />;
  }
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

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const order: WorkspaceView[] = ['graph', 'vat', 'life', 'dossier'];
    const idx = order.indexOf(activeView);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelectView(order[(idx + 1) % order.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectView(order[(idx - 1 + order.length) % order.length]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectView(order[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectView(order[order.length - 1]);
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
          <span className="status-dot" aria-hidden="true" />
          <span className="bar-brand-name">Nikodem Reszka</span>
        </button>
        <span className="bar-meta-sep" aria-hidden="true">
          /
        </span>
        <span className="bar-meta-text">{copy.bar.location}</span>
        <span className="bar-avail-pill">{copy.bar.availability}</span>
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
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="bar-tab"
              onClick={() => onSelectView(tab.id)}
            >
              {viewIcon(tab.id)}
              <span>{tab.label}</span>
              <kbd className="bar-kbd" aria-hidden="true">
                {tab.shortcut}
              </kbd>
            </button>
          );
        })}
      </div>

      <div className="bar-actions">
        <button
          type="button"
          className="btn btn-compact palette-trigger"
          onClick={onOpenPalette}
          aria-label={copy.palette.title}
        >
          <SearchIcon size={14} />
          <span className="palette-label">{copy.bar.paletteBtn}</span>
          <kbd className="bar-kbd" aria-hidden="true">
            Ctrl+K
          </kbd>
        </button>

        <div className="segmented" role="group" aria-label={copy.bar.langLabel}>
          <button
            type="button"
            aria-pressed={locale === 'en'}
            onClick={() => onChangeLocale('en')}
          >
            EN
          </button>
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
          className="btn btn-compact theme-toggle"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={onToggleTheme}
        >
          <span className="theme-icon-light" aria-hidden="true">
            <MoonIcon size={15} />
            <span className="sr-only">{copy.bar.themeToDark}</span>
          </span>
          <span className="theme-icon-dark" aria-hidden="true">
            <SunIcon size={15} />
            <span className="sr-only">{copy.bar.themeToLight}</span>
          </span>
        </button>

        <a
          className="btn btn-primary btn-compact bar-cv-link"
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
