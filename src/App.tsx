import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AmbientLifeCanvas } from './components/AmbientLifeCanvas';
import { CaseGraphCanvas } from './components/CaseGraphCanvas';
import { CommandPalette } from './components/CommandPalette';
import { CopyButton } from './components/CopyButton';
import { DossierInspector } from './components/DossierInspector';
import { DossierTableView } from './components/DossierTableView';
import { ForceGraphLab } from './components/ForceGraphLab';
import { DownloadIcon } from './components/Icons';
import { MultiTopologyLife } from './components/MultiTopologyLife';
import { WorkspaceBar } from './components/WorkspaceBar';
import {
  GRAPH_ENTITIES,
  WORKBENCH_COPY,
  isEntityVisibleByFilters,
  type CategoryLens,
  type WorkspaceView,
} from './data/graphModel';
import { useLanguage } from './hooks/useLanguage';
import { useTheme } from './hooks/useTheme';

interface ParsedRoute {
  view: WorkspaceView;
  entityId: string | null;
  openDrawer: boolean;
}

const VALID_ENTITY_IDS = new Set(GRAPH_ENTITIES.map((e) => e.id));

function parseUrlHash(): ParsedRoute {
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw || raw === 'about') {
    return { view: 'graph', entityId: null, openDrawer: false };
  }
  if (raw.startsWith('about/')) {
    const id = decodeURIComponent(raw.slice('about/'.length));
    if (VALID_ENTITY_IDS.has(id)) {
      return { view: 'graph', entityId: id, openDrawer: true };
    }
    return { view: 'graph', entityId: null, openDrawer: false };
  }
  if (raw === 'vat') return { view: 'vat', entityId: null, openDrawer: false };
  if (raw === 'life') return { view: 'life', entityId: null, openDrawer: false };
  if (raw === 'cv') return { view: 'dossier', entityId: null, openDrawer: false };
  return { view: 'graph', entityId: null, openDrawer: false };
}

function buildUrlHash(view: WorkspaceView, entityId: string, openDrawer: boolean): string {
  if (view === 'vat') return '#vat';
  if (view === 'life') return '#life';
  if (view === 'dossier') return '#cv';
  return openDrawer ? `#about/${encodeURIComponent(entityId)}` : '#about';
}

export function App() {
  const { locale, setLocale } = useLanguage();
  const { resolved: resolvedTheme, toggleTheme } = useTheme();
  const copy = WORKBENCH_COPY[locale];

  const initialRoute = useMemo(() => parseUrlHash(), []);
  const [activeView, setActiveView] = useState<WorkspaceView>(initialRoute.view);
  // Separate graph memory from lab/dossier drawer memory
  const [graphSelectedId, setGraphSelectedId] = useState<string>(initialRoute.entityId ?? 'subject');
  const [drawerEntityId, setDrawerEntityId] = useState<string>(initialRoute.entityId ?? 'subject');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(initialRoute.openDrawer);
  const [category, setCategory] = useState<CategoryLens>('all');
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [hasInteractedGraph, setHasInteractedGraph] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const syncingHashRef = useRef<boolean>(false);

  const visibleIds = useMemo(() => {
    const skillForView = activeView === 'dossier' ? selectedSkill : null;
    const set = new Set<string>();
    for (const entity of GRAPH_ENTITIES) {
      if (isEntityVisibleByFilters(entity, category, skillForView)) {
        set.add(entity.id);
      }
    }
    return set;
  }, [activeView, category, selectedSkill]);

  const commitRouteHash = useCallback(
    (view: WorkspaceView, entityId: string, openDrawer: boolean) => {
      if (syncingHashRef.current) return;
      const nextHash = buildUrlHash(view, entityId, openDrawer);
      if (window.location.hash !== nextHash) {
        try {
          window.history.pushState(null, '', nextHash);
        } catch {
          window.location.hash = nextHash;
        }
      }
    },
    []
  );

  // Listen to browser Back/Forward & external hash edits
  useEffect(() => {
    const onHashSync = () => {
      const parsed = parseUrlHash();
      syncingHashRef.current = true;
      setActiveView(parsed.view);
      setInspectorOpen(parsed.openDrawer);
      if (parsed.entityId) {
        setGraphSelectedId(parsed.entityId);
        setDrawerEntityId(parsed.entityId);
      }
      requestAnimationFrame(() => {
        syncingHashRef.current = false;
      });
    };
    window.addEventListener('hashchange', onHashSync);
    window.addEventListener('popstate', onHashSync);
    return () => {
      window.removeEventListener('hashchange', onHashSync);
      window.removeEventListener('popstate', onHashSync);
    };
  }, []);

  const selectView = useCallback(
    (nextView: WorkspaceView) => {
      setInspectorOpen(false);
      commitRouteHash(nextView, graphSelectedId, false);

      if (nextView === activeView) return;

      const applySelection = () => {
        setActiveView(nextView);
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
    [activeView, commitRouteHash, graphSelectedId]
  );

  const openEntityDrawer = useCallback(
    (entityId: string) => {
      if (activeView === 'graph') {
        setGraphSelectedId(entityId);
        commitRouteHash('graph', entityId, true);
      }
      setDrawerEntityId(entityId);
      setInspectorOpen(true);
    },
    [activeView, commitRouteHash]
  );

  const closeDrawer = useCallback(() => {
    setInspectorOpen(false);
    if (activeView === 'graph') {
      commitRouteHash('graph', graphSelectedId, false);
    }
  }, [activeView, commitRouteHash, graphSelectedId]);

  const returnToRestingProfile = useCallback(() => {
    setGraphSelectedId('subject');
    setDrawerEntityId('subject');
    setInspectorOpen(false);
    commitRouteHash('graph', 'subject', false);
    if (activeView !== 'graph') {
      selectView('graph');
    }
  }, [activeView, commitRouteHash, selectView]);

  const jumpToEntityFromPalette = useCallback(
    (entityId: string) => {
      setGraphSelectedId(entityId);
      setDrawerEntityId(entityId);
      setInspectorOpen(true);
      commitRouteHash('graph', entityId, true);
      if (activeView !== 'graph') {
        setActiveView('graph');
      }
    },
    [activeView, commitRouteHash]
  );

  const resetAllFilters = useCallback(() => {
    setCategory('all');
    setSelectedSkill(null);
  }, []);

  const toggleSkill = useCallback((skill: string) => {
    setSelectedSkill((prev) => (prev === skill ? null : skill));
  }, []);

  // Accessible keyboard shortcuts: Ctrl/Cmd+K palette + Alt+1..4 tabs (WCAG 2.1.4 safe)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !paletteOpen) {
        if (e.key === '1') {
          e.preventDefault();
          selectView('graph');
        } else if (e.key === '2') {
          e.preventDefault();
          selectView('vat');
        } else if (e.key === '3') {
          e.preventDefault();
          selectView('life');
        } else if (e.key === '4') {
          e.preventDefault();
          selectView('dossier');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, selectView]);

  const isScrollablePage = activeView === 'dossier';
  const showAmbientBackdrop = activeView === 'graph' || activeView === 'vat';

  return (
    <div className={isScrollablePage ? 'app-shell is-scroll' : 'app-shell is-spatial'}>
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
        onOpenPalette={() => setPaletteOpen(true)}
        copy={copy}
      />

      <main className="app-main">
        {showAmbientBackdrop && (
          <AmbientLifeCanvas active={showAmbientBackdrop} resolvedTheme={resolvedTheme} />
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
            <div className="graph-world">
              <section
                className={inspectorOpen ? 'hero-overlay is-recessed' : 'hero-overlay'}
                aria-label={copy.hero.displayTitle}
              >
                <h1 className="hero-display-title">{copy.hero.displayTitle}</h1>
                <p className="hero-thesis">{copy.hero.thesis}</p>
                <p className="hero-proof mono">{copy.hero.proofLine}</p>

                <div className="hero-cta-cluster">
                  <a
                    className="btn btn-primary hero-primary-cta"
                    href={copy.bar.cvHref}
                    download={copy.bar.cvFilename}
                  >
                    <DownloadIcon size={15} />
                    <span>{copy.inspector.heroCtaPrimary}</span>
                  </a>

                  <button
                    type="button"
                    className="btn hero-profile-btn"
                    onClick={() => openEntityDrawer('subject')}
                  >
                    <span>{copy.hero.profileBtn}</span>
                  </button>

                  <CopyButton
                    value={copy.contact.emailValue}
                    label={copy.inspector.heroCopyEmail}
                    ariaLabel={copy.contact.copyEmailAria}
                    successText={copy.contact.copySuccess}
                    failureText={copy.contact.copyFailure}
                  />
                </div>

                <p
                  className={
                    hasInteractedGraph ? 'hero-interact-hint is-faded' : 'hero-interact-hint'
                  }
                >
                  {copy.hero.interactHint}
                </p>
              </section>

              <CaseGraphCanvas
                locale={locale}
                resolvedTheme={resolvedTheme}
                copy={copy}
                visibleIds={visibleIds}
                category={category}
                onChangeCategory={setCategory}
                selectedId={graphSelectedId}
                inspectorOpen={inspectorOpen}
                onSelectEntity={openEntityDrawer}
                onDismissInspector={closeDrawer}
                onInteract={() => setHasInteractedGraph(true)}
              />
            </div>
          )}

          {activeView === 'vat' && (
            <ForceGraphLab
              locale={locale}
              resolvedTheme={resolvedTheme}
              copy={copy}
              onOpenContext={() => openEntityDrawer('ambii-2024')}
            />
          )}

          {activeView === 'life' && (
            <MultiTopologyLife
              locale={locale}
              resolvedTheme={resolvedTheme}
              copy={copy}
              onOpenContext={() => openEntityDrawer('proj-gol')}
            />
          )}

          {activeView === 'dossier' && (
            <DossierTableView
              locale={locale}
              copy={copy}
              category={category}
              onChangeCategory={setCategory}
              selectedSkill={selectedSkill}
              onToggleSkill={toggleSkill}
              visibleIds={visibleIds}
              selectedId={drawerEntityId}
              onSelectEntity={(id) => {
                setDrawerEntityId(id);
                setGraphSelectedId(id);
              }}
              onResetFilters={resetAllFilters}
              onSelectView={selectView}
            />
          )}
        </div>

        <DossierInspector
          open={inspectorOpen}
          onClose={closeDrawer}
          locale={locale}
          copy={copy}
          selectedId={drawerEntityId}
          onSelectEntity={openEntityDrawer}
          activeView={activeView}
          onSelectView={selectView}
          onReturnToProfile={returnToRestingProfile}
        />
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        locale={locale}
        copy={copy}
        onJumpToEntity={jumpToEntityFromPalette}
        onSelectView={selectView}
        onToggleTheme={toggleTheme}
        onToggleLocale={() => setLocale(locale === 'en' ? 'pl' : 'en')}
        onResetFilters={resetAllFilters}
      />
    </div>
  );
}

export default App;
