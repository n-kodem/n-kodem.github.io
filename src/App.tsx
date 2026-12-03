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
import { WorkspaceBar, type TabIndicatorHandle } from './components/WorkspaceBar';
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
const TAB_ORDER: WorkspaceView[] = ['graph', 'vat', 'life', 'dossier'];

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

  const shellRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageTrackRef = useRef<HTMLDivElement | null>(null);
  const tabIndicatorRef = useRef<TabIndicatorHandle | null>(null);
  const syncingHashRef = useRef<boolean>(false);
  const snapTimerRef = useRef<number | null>(null);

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
    (nextView: WorkspaceView, explicitDir?: 'next' | 'prev') => {
      setInspectorOpen(false);
      commitRouteHash(nextView, graphSelectedId, false);

      if (nextView === activeView) return;

      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }

      const dir: 'next' | 'prev' =
        explicitDir ??
        (TAB_ORDER.indexOf(nextView) > TAB_ORDER.indexOf(activeView) ? 'next' : 'prev');

      const clearTrackStyles = () => {
        if (stageTrackRef.current) {
          stageTrackRef.current.style.transition = '';
          stageTrackRef.current.style.transform = '';
          stageTrackRef.current.style.opacity = '';
        }
      };

      const applySelection = () => {
        clearTrackStyles();
        setActiveView(nextView);
        if (nextView !== 'dossier' && window.scrollY > 0) {
          window.scrollTo(0, 0);
        }
      };
      const restoreLostFocusToStage = () => {
        window.requestAnimationFrame(() => {
          if (!document.activeElement || document.activeElement === document.body) {
            stageRef.current?.focus({ preventScroll: true });
          }
        });
      };
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready?: Promise<void>;
          finished: Promise<void>;
        };
      };
      if (!doc.startViewTransition || prefersReduced) {
        applySelection();
        restoreLostFocusToStage();
        return;
      }
      delete document.documentElement.dataset.themeTransition;
      document.documentElement.dataset.navDir = dir;
      const vt = doc.startViewTransition(() => {
        flushSync(applySelection);
      });
      vt?.ready?.catch(() => {});
      vt?.finished
        ?.finally(() => {
          delete document.documentElement.dataset.navDir;
          restoreLostFocusToStage();
        })
        ?.catch(() => {});
    },
    [activeView, commitRouteHash, graphSelectedId]
  );

  const activeViewRef = useRef(activeView);
  const inspectorOpenRef = useRef(inspectorOpen);
  const paletteOpenRef = useRef(paletteOpen);
  const selectViewRef = useRef(selectView);
  activeViewRef.current = activeView;
  inspectorOpenRef.current = inspectorOpen;
  paletteOpenRef.current = paletteOpen;
  selectViewRef.current = selectView;

  // Mobile horizontal swipe between views (<=900px), yielding cleanly to canvas & scrollable areas
  useEffect(() => {
    const shellEl = shellRef.current;
    if (!shellEl) return;

    const swipeState = {
      mode: 'none' as 'none' | 'pending' | 'swipe' | 'scroll',
      startX: 0,
      startY: 0,
      lastX: 0,
      lastTime: 0,
      vx: 0,
      target: null as HTMLElement | null,
    };

    const canScrollHorizontally = (startEl: Element | null, dx: number): boolean => {
      let cur = startEl;
      while (cur && cur !== shellEl) {
        if (cur instanceof HTMLElement) {
          const style = getComputedStyle(cur);
          const ox = style.overflowX;
          if ((ox === 'auto' || ox === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) {
            if (dx < 0 && cur.scrollLeft < cur.scrollWidth - cur.clientWidth - 2) return true;
            if (dx > 0 && cur.scrollLeft > 2) return true;
          }
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const snapStageBack = () => {
      tabIndicatorRef.current?.reset(true);
      const trackEl = stageTrackRef.current;
      if (!trackEl || (!trackEl.style.transform && !trackEl.style.opacity)) return;
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      trackEl.style.transition = reduced
        ? 'none'
        : 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1), opacity 220ms cubic-bezier(0.23, 1, 0.32, 1)';
      trackEl.style.transform = 'translate3d(0, 0, 0)';
      trackEl.style.opacity = '1';
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        if (stageTrackRef.current) {
          stageTrackRef.current.style.transition = '';
          stageTrackRef.current.style.transform = '';
          stageTrackRef.current.style.opacity = '';
        }
      }, reduced ? 20 : 230);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        window.innerWidth > 900 ||
        inspectorOpenRef.current ||
        paletteOpenRef.current ||
        e.touches.length !== 1
      ) {
        swipeState.mode = 'none';
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target?.closest('input, select, textarea, [data-swipe-ignore], .inspector-layer, dialog')
      ) {
        swipeState.mode = 'none';
        return;
      }
      if (target instanceof HTMLCanvasElement && target.dataset.swipeAllow !== '1') {
        swipeState.mode = 'none';
        return;
      }

      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      if (stageTrackRef.current) {
        stageTrackRef.current.style.transition = '';
        stageTrackRef.current.style.transform = '';
        stageTrackRef.current.style.opacity = '';
      }

      const t = e.touches[0];
      swipeState.mode = 'pending';
      swipeState.startX = t.clientX;
      swipeState.startY = t.clientY;
      swipeState.lastX = t.clientX;
      swipeState.lastTime = performance.now();
      swipeState.vx = 0;
      swipeState.target = target;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (swipeState.mode === 'none' || swipeState.mode === 'scroll') return;
      if (e.touches.length !== 1) {
        if (swipeState.mode === 'swipe') snapStageBack();
        swipeState.mode = 'none';
        return;
      }
      if (
        swipeState.target instanceof HTMLCanvasElement &&
        swipeState.target.dataset.swipeAllow === '0'
      ) {
        if (swipeState.mode === 'swipe') snapStageBack();
        swipeState.mode = 'none';
        return;
      }

      const t = e.touches[0];
      const dx = t.clientX - swipeState.startX;
      const dy = t.clientY - swipeState.startY;

      if (swipeState.mode === 'pending') {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dy) >= Math.abs(dx) * 0.88) {
          swipeState.mode = 'scroll';
          return;
        }
        if (canScrollHorizontally(swipeState.target, dx)) {
          swipeState.mode = 'scroll';
          return;
        }
        swipeState.mode = 'swipe';
      }

      if (swipeState.mode === 'swipe') {
        if (e.cancelable) e.preventDefault();
        const now = performance.now();
        const dt = Math.max(4, now - swipeState.lastTime);
        const instVx = (t.clientX - swipeState.lastX) / dt;
        swipeState.vx = swipeState.vx * 0.55 + instVx * 0.45;
        swipeState.lastX = t.clientX;
        swipeState.lastTime = now;

        const idx = TAB_ORDER.indexOf(activeViewRef.current);
        const targetIdx = dx < 0 ? idx + 1 : idx - 1;
        const hasTarget = targetIdx >= 0 && targetIdx < TAB_ORDER.length;
        const toView = hasTarget ? TAB_ORDER[targetIdx] : null;
        const swipeSpan = Math.min(180, window.innerWidth * 0.48);
        const distThreshold = Math.min(76, window.innerWidth * 0.21);
        const progress = Math.min(1, Math.abs(dx) / swipeSpan);

        const trackEl = stageTrackRef.current;
        if (trackEl) {
          const visualX = hasTarget
            ? Math.sign(dx) * (16 * (1 - Math.exp(-Math.abs(dx) / 110)))
            : Math.sign(dx) * (6 * (1 - Math.exp(-Math.abs(dx) / 90)));
          const visualOpacity = hasTarget ? 1 - progress * 0.45 : 1;
          trackEl.style.transition = 'none';
          trackEl.style.transform = `translate3d(${visualX.toFixed(1)}px, 0, 0)`;
          trackEl.style.opacity = visualOpacity.toFixed(3);
        }

        tabIndicatorRef.current?.scrub(
          activeViewRef.current,
          toView,
          progress,
          hasTarget && Math.abs(dx) >= distThreshold,
          dx > 0 ? 'start' : 'end'
        );
      }
    };

    const onTouchEnd = () => {
      if (swipeState.mode !== 'swipe') {
        swipeState.mode = 'none';
        return;
      }
      if (performance.now() - swipeState.lastTime > 85) {
        swipeState.vx = 0;
      }

      const dx = swipeState.lastX - swipeState.startX;
      const idx = TAB_ORDER.indexOf(activeViewRef.current);
      const distThreshold = Math.min(76, window.innerWidth * 0.21);
      const commitNext =
        dx < 0 &&
        idx < TAB_ORDER.length - 1 &&
        (Math.abs(dx) >= distThreshold || (Math.abs(dx) >= 24 && swipeState.vx <= -0.42));
      const commitPrev =
        dx > 0 &&
        idx > 0 &&
        (Math.abs(dx) >= distThreshold || (Math.abs(dx) >= 24 && swipeState.vx >= 0.42));

      swipeState.mode = 'none';
      swipeState.target = null;

      if (commitNext || commitPrev) {
        const nextView = TAB_ORDER[idx + (commitNext ? 1 : -1)];
        selectViewRef.current(nextView, commitNext ? 'next' : 'prev');
      } else {
        snapStageBack();
      }
    };

    shellEl.addEventListener('touchstart', onTouchStart, { passive: true });
    shellEl.addEventListener('touchmove', onTouchMove, { passive: false });
    shellEl.addEventListener('touchend', onTouchEnd, { passive: true });
    shellEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      delete document.documentElement.dataset.navDir;
      shellEl.removeEventListener('touchstart', onTouchStart);
      shellEl.removeEventListener('touchmove', onTouchMove);
      shellEl.removeEventListener('touchend', onTouchEnd);
      shellEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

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
      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !paletteOpen) {
        if (e.code === 'Digit1' || e.key === '1') {
          e.preventDefault();
          selectView('graph');
        } else if (e.code === 'Digit2' || e.key === '2') {
          e.preventDefault();
          selectView('vat');
        } else if (e.code === 'Digit3' || e.key === '3') {
          e.preventDefault();
          selectView('life');
        } else if (e.code === 'Digit4' || e.key === '4') {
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
    <div
      ref={shellRef}
      className={isScrollablePage ? 'app-shell is-scroll' : 'app-shell is-spatial'}
    >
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
        indicatorHandleRef={tabIndicatorRef}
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
          <div ref={stageTrackRef} className="workspace-stage-track">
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
