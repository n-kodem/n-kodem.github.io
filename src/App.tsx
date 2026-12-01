import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { CaseGraphCanvas } from './components/CaseGraphCanvas';
import { CommandPalette } from './components/CommandPalette';
import { DossierInspector } from './components/DossierInspector';
import { DossierTableView } from './components/DossierTableView';
import { FilterRail, type CategoryFilter } from './components/FilterRail';
import { ForceGraphLab } from './components/ForceGraphLab';
import { MultiTopologyLife } from './components/MultiTopologyLife';
import { WorkspaceBar } from './components/WorkspaceBar';
import {
  GRAPH_ENTITIES,
  WORKBENCH_COPY,
  isEntityVisibleByFilters,
  type WorkspaceView,
} from './data/graphModel';
import { useLanguage } from './hooks/useLanguage';
import { useTheme } from './hooks/useTheme';

export function App() {
  const { locale, setLocale } = useLanguage();
  const { resolved: resolvedTheme, toggleTheme } = useTheme();
  const copy = WORKBENCH_COPY[locale];

  const [activeView, setActiveView] = useState<WorkspaceView>('graph');
  const [selectedId, setSelectedId] = useState<string>('subject');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [maxYear, setMaxYear] = useState<number>(2026);
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);

  const visibleIds = useMemo(() => {
    const set = new Set<string>();
    for (const entity of GRAPH_ENTITIES) {
      if (isEntityVisibleByFilters(entity, category, maxYear, selectedSkill)) {
        set.add(entity.id);
      }
    }
    return set;
  }, [category, maxYear, selectedSkill]);

  const selectView = useCallback(
    (nextView: WorkspaceView, overrideEntityId?: string) => {
      const nextEntityId =
        overrideEntityId ??
        (nextView === 'vat' ? 'ambii-2024' : nextView === 'life' ? 'proj-gol' : null);

      if (nextView === activeView) {
        if (nextEntityId) setSelectedId(nextEntityId);
        return;
      }

      const applySelection = () => {
        setActiveView(nextView);
        if (nextEntityId) setSelectedId(nextEntityId);
      };
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { finished: Promise<void> };
      };
      if (!doc.startViewTransition || prefersReduced) {
        applySelection();
        return;
      }
      doc.startViewTransition(() => {
        flushSync(applySelection);
      });
    },
    [activeView]
  );

  const returnToProfile = useCallback(() => selectView('graph', 'subject'), [selectView]);

  const resetAllFilters = useCallback(() => {
    setCategory('all');
    setMaxYear(2026);
    setSelectedSkill(null);
  }, []);

  const toggleSkill = useCallback((skill: string) => {
    setSelectedSkill((prev) => (prev === skill ? null : skill));
  }, []);

  // Global workbench shortcuts: Ctrl/Cmd+K command palette + 1/2/3/4 view switches
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditing || e.ctrlKey || e.metaKey || e.altKey || paletteOpen) return;

      if (e.key === '1') selectView('graph');
      else if (e.key === '2') selectView('vat');
      else if (e.key === '3') selectView('life');
      else if (e.key === '4') selectView('dossier');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, selectView]);

  const showFilterRail = activeView === 'graph' || activeView === 'dossier';
  const mainClass = !showFilterRail
    ? 'workspace-main workspace-main-wide'
    : activeView === 'dossier'
      ? 'workspace-main workspace-main-dossier'
      : 'workspace-main';

  return (
    <div className="workbench-shell">
      <a className="skip-link" href="#workspace-stage">
        {locale === 'en' ? 'Skip to main content' : 'Przejdź do treści'}
      </a>

      <WorkspaceBar
        locale={locale}
        onChangeLocale={setLocale}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        activeView={activeView}
        onSelectView={selectView}
        onSelectSubject={returnToProfile}
        onOpenPalette={() => setPaletteOpen(true)}
        copy={copy}
      />

      <main className={mainClass}>
        {showFilterRail && (
          <FilterRail
            locale={locale}
            copy={copy}
            category={category}
            onChangeCategory={setCategory}
            maxYear={maxYear}
            onChangeMaxYear={setMaxYear}
            selectedSkill={selectedSkill}
            onToggleSkill={toggleSkill}
            visibleIds={visibleIds}
            selectedId={selectedId}
            onSelectEntity={setSelectedId}
            onResetAll={resetAllFilters}
          />
        )}

        <div
          id="workspace-stage"
          ref={stageRef}
          className="workspace-stage"
          role="tabpanel"
          aria-labelledby={`workspace-tab-${activeView}`}
          tabIndex={-1}
        >
          {activeView === 'graph' && (
            <CaseGraphCanvas
              locale={locale}
              resolvedTheme={resolvedTheme}
              copy={copy}
              visibleIds={visibleIds}
              selectedId={selectedId}
              onSelectEntity={setSelectedId}
            />
          )}

          {activeView === 'vat' && (
            <div className="stage-specimen-wrap">
              <ForceGraphLab locale={locale} resolvedTheme={resolvedTheme} />
            </div>
          )}

          {activeView === 'life' && (
            <div className="stage-specimen-wrap">
              <MultiTopologyLife locale={locale} resolvedTheme={resolvedTheme} />
            </div>
          )}

          {activeView === 'dossier' && (
            <DossierTableView
              locale={locale}
              copy={copy}
              visibleIds={visibleIds}
              selectedId={selectedId}
              onSelectEntity={setSelectedId}
              onResetFilters={resetAllFilters}
              onSelectView={selectView}
            />
          )}
        </div>

        <DossierInspector
          locale={locale}
          copy={copy}
          selectedId={selectedId}
          onSelectEntity={setSelectedId}
          activeView={activeView}
          onSelectView={selectView}
          onReturnToProfile={returnToProfile}
        />
      </main>

      <footer className="workbench-statusbar">
        <div className="status-left mono tabular">
          {showFilterRail ? (
            <>
              <span>
                {visibleIds.size}/{GRAPH_ENTITIES.length} {copy.statusBar.entitiesUnit}
              </span>
              <span aria-hidden="true">·</span>
              <span>2021–{maxYear}</span>
            </>
          ) : (
            <span>
              {activeView === 'vat'
                ? locale === 'en'
                  ? 'VAT carousel flow simulator'
                  : 'Symulator przepływów VAT'
                : locale === 'en'
                  ? 'Multi-Topology Game of Life'
                  : 'Wielotopologiczna Gra w Życie'}
            </span>
          )}
        </div>

        <div className="status-right">
          <span>{copy.statusBar.signature}</span>
        </div>
      </footer>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        locale={locale}
        copy={copy}
        onSelectEntity={setSelectedId}
        onSelectView={selectView}
        onToggleTheme={toggleTheme}
        onToggleLocale={() => setLocale(locale === 'en' ? 'pl' : 'en')}
        onResetFilters={resetAllFilters}
      />
    </div>
  );
}

export default App;
