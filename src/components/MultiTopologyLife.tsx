import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { Locale, WorkbenchCopy } from '../data/graphModel';
import {
  buildTopologySpec,
  hitTestTopologyCell,
  seedGrid,
  seedLocalCluster,
  stepTopology,
  type GridTopology,
  type InheritanceMode,
  type TopologySpec,
} from '../engine/lifeTopology';
import type { ResolvedTheme } from '../hooks/useTheme';
import { PauseIcon, PlayIcon, ResetIcon } from './Icons';

interface MultiTopologyLifeProps {
  locale: Locale;
  resolvedTheme: ResolvedTheme;
  copy: WorkbenchCopy;
  onOpenContext?: () => void;
}

export function MultiTopologyLife({
  locale,
  resolvedTheme,
  copy,
  onOpenContext,
}: MultiTopologyLifeProps) {
  const prefersReduced = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const [topology, setTopology] = useState<GridTopology>('hex');
  const [mode, setMode] = useState<InheritanceMode>('quadlife');
  const [running, setRunning] = useState<boolean>(!prefersReduced);
  const [generation, setGeneration] = useState<number>(0);
  const [aliveCount, setAliveCount] = useState<number>(0);
  const [ruleLabel, setRuleLabel] = useState<string>('B2/S34');
  const [fps, setFps] = useState<number>(10);
  const [canUndoClear, setCanUndoClear] = useState<boolean>(false);
  const [cursorIdx, setCursorIdx] = useState<number>(0);
  const [canvasFocused, setCanvasFocused] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerDownTimeRef = useRef<number>(0);
  const topoBtnRefs = useRef<Partial<Record<GridTopology, HTMLButtonElement | null>>>({});
  const specRef = useRef<TopologySpec | null>(null);
  const gridRef = useRef<Uint8Array>(new Uint8Array(0));
  const undoRef = useRef<{ grid: Uint8Array; generation: number } | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 640 });
  const inViewRef = useRef<boolean>(true);
  const cursorIdxRef = useRef<number>(0);
  const focusedRef = useRef<boolean>(false);
  const themeRef = useRef<ResolvedTheme>(resolvedTheme);
  const topologyRef = useRef<GridTopology>(topology);
  const modeRef = useRef<InheritanceMode>(mode);
  const drawingRef = useRef<{ active: boolean; lastPt: [number, number] | null }>({
    active: false,
    lastPt: null,
  });

  themeRef.current = resolvedTheme;
  topologyRef.current = topology;
  modeRef.current = mode;
  cursorIdxRef.current = cursorIdx;
  focusedRef.current = canvasFocused;

  const drawGrid = useCallback(() => {
    const canvas = canvasRef.current;
    const spec = specRef.current;
    if (!canvas || !spec) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const tw = Math.round(w * dpr);
    const th = Math.round(h * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const isDark = themeRef.current === 'dark';
    const bg = isDark ? '#090d12' : '#f1f4f8';
    const gridStroke = isDark ? 'rgba(148, 163, 184, 0.11)' : 'rgba(15, 23, 42, 0.095)';
    const palette = isDark
      ? ['', '#2dd4bf', '#f97056', '#38bdf8', '#c084fc']
      : ['', '#0d7466', '#c23b22', '#1d4ed8', '#7c3aed'];

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const g = gridRef.current;
    let alive = 0;

    // 1. Batched single-path grid lattice stroke (10x faster than per-polygon strokes)
    ctx.beginPath();
    for (let i = 0; i < spec.polygons.length; i++) {
      const pts = spec.polygons[i];
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        ctx.lineTo(pts[k][0], pts[k][1]);
      }
      ctx.closePath();
    }
    ctx.strokeStyle = gridStroke;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 2. Group filled cells by species color (at most 4 path flushes)
    const buckets: number[][] = [[], [], [], [], []];
    for (let i = 0; i < g.length; i++) {
      const v = g[i];
      if (v > 0 && v <= 4) {
        alive++;
        buckets[v].push(i);
      }
    }

    for (let color = 1; color <= 4; color++) {
      const list = buckets[color];
      if (list.length === 0) continue;
      ctx.beginPath();
      for (let m = 0; m < list.length; m++) {
        const pts = spec.polygons[list[m]];
        if (!pts) continue;
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k][0], pts[k][1]);
        }
        ctx.closePath();
      }
      ctx.fillStyle = palette[color];
      ctx.fill();
    }

    // 3. Highlight keyboard cursor cell when canvas is keyboard-focused
    if (focusedRef.current && spec.polygons[cursorIdxRef.current]) {
      const pts = spec.polygons[cursorIdxRef.current];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        ctx.lineTo(pts[k][0], pts[k][1]);
      }
      ctx.closePath();
      ctx.strokeStyle = isDark ? '#f8fafc' : '#0d1520';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    ctx.restore();
    setAliveCount(alive);
  }, []);

  const rebuildSpec = useCallback(
    (topo: GridTopology, inhMode: InheritanceMode, randomFill: boolean) => {
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const w = rect && rect.width > 0 ? rect.width : sizeRef.current.w;
      const h = rect && rect.height > 0 ? rect.height : sizeRef.current.h;
      sizeRef.current = { w, h };

      const targetPx = w < 640 ? 20 : 24;
      const spec = buildTopologySpec(topo, w, h, targetPx, 1750);
      specRef.current = spec;
      setRuleLabel(spec.ruleLabel);
      gridRef.current = seedGrid(spec, topo, inhMode, randomFill, false);
      undoRef.current = null;
      setCanUndoClear(false);
      setGeneration(0);
      const centerIdx = Math.floor(spec.rows / 2) * spec.cols + Math.floor(spec.cols / 2);
      setCursorIdx(centerIdx);
      cursorIdxRef.current = centerIdx;
      drawGrid();
    },
    [drawGrid]
  );

  // Build initial full-bleed board & handle ResizeObserver smoothly
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleResize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      if (
        specRef.current &&
        Math.abs(rect.width - sizeRef.current.w) < 20 &&
        Math.abs(rect.height - sizeRef.current.h) < 20
      ) {
        return;
      }
      rebuildSpec(topologyRef.current, modeRef.current, false);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [rebuildSpec]);

  useEffect(() => {
    rebuildSpec(topology, mode, false);
  }, [topology, mode, rebuildSpec]);

  useLayoutEffect(() => {
    drawGrid();
  }, [resolvedTheme, canvasFocused, cursorIdx, drawGrid]);

  const advance = useCallback(() => {
    const spec = specRef.current;
    if (!spec) return;
    undoRef.current = null;
    setCanUndoClear(false);
    gridRef.current = stepTopology(gridRef.current, spec, topologyRef.current, modeRef.current);
    setGeneration((n) => n + 1);
    drawGrid();
  }, [drawGrid]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (inViewRef.current && document.visibilityState === 'visible') advance();
    }, Math.round(1000 / fps));
    return () => window.clearInterval(id);
  }, [running, fps, advance]);

  const paintStroke = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const spec = specRef.current;
    if (!canvas || !spec) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) * spec.width) / rect.width;
    const y = ((clientY - rect.top) * spec.height) / rect.height;

    const maxColors = mode === 'standard' ? 1 : mode === 'immigration' ? 2 : 4;
    const prev = drawingRef.current.lastPt;
    const dist = prev ? Math.hypot(x - prev[0], y - prev[1]) : 0;
    const steps = prev ? Math.max(1, Math.ceil(dist / 6)) : 1;

    undoRef.current = null;
    setCanUndoClear(false);

    for (let s = 0; s <= steps; s++) {
      const ix = prev ? prev[0] + ((x - prev[0]) * s) / steps : x;
      const iy = prev ? prev[1] + ((y - prev[1]) * s) / steps : y;
      const idx = hitTestTopologyCell(spec, topology, ix, iy);
      if (idx >= 0) {
        gridRef.current[idx] = 1 + (idx % maxColors);
      }
    }
    drawingRef.current.lastPt = [x, y];
    drawGrid();
  };

  const resetBoard = (randomFill: boolean) => {
    const spec = specRef.current;
    if (!spec) return;
    undoRef.current = null;
    setCanUndoClear(false);
    gridRef.current = seedGrid(spec, topology, mode, randomFill, false);
    setGeneration(0);
    drawGrid();
  };

  const clearBoard = () => {
    const spec = specRef.current;
    if (!spec) return;
    undoRef.current = {
      grid: new Uint8Array(gridRef.current),
      generation,
    };
    setCanUndoClear(true);
    setRunning(false);
    gridRef.current = new Uint8Array(spec.cols * spec.rows);
    setGeneration(0);
    drawGrid();
  };

  const undoClear = () => {
    if (!undoRef.current) return;
    gridRef.current = new Uint8Array(undoRef.current.grid);
    setGeneration(undoRef.current.generation);
    undoRef.current = null;
    setCanUndoClear(false);
    drawGrid();
  };

  const handleCanvasKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.altKey) return;
    const isUndoZ = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z';
    if ((e.ctrlKey || e.metaKey) && !isUndoZ) return;

    const spec = specRef.current;
    if (!spec) return;
    const cur = cursorIdxRef.current;
    const row = Math.floor(cur / spec.cols);
    const col = cur % spec.cols;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setCursorIdx(row * spec.cols + ((col + 1) % spec.cols));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setCursorIdx(row * spec.cols + ((col - 1 + spec.cols) % spec.cols));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursorIdx(((row + 1) % spec.rows) * spec.cols + col);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursorIdx(((row - 1 + spec.rows) % spec.rows) * spec.cols + col);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      undoRef.current = null;
      setCanUndoClear(false);
      seedLocalCluster(gridRef.current, spec, mode, cur);
      drawGrid();
    } else if (e.key === ' ') {
      e.preventDefault();
      setRunning((r) => !r);
    } else if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      advance();
    } else if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      resetBoard(true);
    } else if (e.key.toLowerCase() === 'c') {
      e.preventDefault();
      clearBoard();
    } else if (e.key.toLowerCase() === 'u' || isUndoZ) {
      if (undoRef.current) {
        e.preventDefault();
        undoClear();
      }
    }
  };

  const topoOrder: GridTopology[] = ['square', 'hex', 'triangle'];
  const handleTopologyKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const activeEl = document.activeElement;
    const curIdx = topoOrder.findIndex((t) => topoBtnRefs.current[t] === activeEl);
    if (curIdx < 0) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (curIdx + 1) % topoOrder.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (curIdx - 1 + topoOrder.length) % topoOrder.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = topoOrder.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      topoBtnRefs.current[topoOrder[nextIdx]]?.focus();
    }
  };

  return (
    <div className="gol-fullbleed">
      <canvas
        ref={canvasRef}
        className="gol-canvas-full"
        tabIndex={0}
        onFocus={() => {
          if (performance.now() - pointerDownTimeRef.current > 180) {
            setCanvasFocused(true);
          }
        }}
        onBlur={() => setCanvasFocused(false)}
        onKeyDown={handleCanvasKeyDown}
        onPointerDown={(e) => {
          pointerDownTimeRef.current = performance.now();
          const isMobileEdgeTouch =
            e.pointerType === 'touch' &&
            window.innerWidth <= 900 &&
            (e.clientX <= 36 || e.clientX >= window.innerWidth - 36);
          if (isMobileEdgeTouch) {
            e.currentTarget.dataset.swipeAllow = '1';
            drawingRef.current = { active: false, lastPt: null };
            return;
          }
          e.currentTarget.dataset.swipeAllow = '0';
          drawingRef.current = { active: true, lastPt: null };
          e.currentTarget.setPointerCapture(e.pointerId);
          paintStroke(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (drawingRef.current.active) {
            paintStroke(e.clientX, e.clientY);
          }
        }}
        onPointerUp={() => {
          drawingRef.current = { active: false, lastPt: null };
        }}
        onPointerCancel={() => {
          drawingRef.current = { active: false, lastPt: null };
        }}
        aria-label={
          locale === 'en'
            ? 'Full-screen cellular automaton; drag pointer to draw cells, or use arrows to move cursor, Enter to seed, Space to play or pause'
            : 'Pełnoekranowy automat komórkowy; rysuj kursorem lub użyj strzałek, Enter aby zasiać komórki, Spacja aby zatrzymać'
        }
      />

      <div className="gol-top-bar">
        <div className="gol-telemetry-pill mono tabular">
          <span>{topology.toUpperCase()}</span>
          <span>·</span>
          <span>{ruleLabel}</span>
          <span>·</span>
          <span>
            {locale === 'en' ? 'Gen' : 'Gen'} {generation}
          </span>
          <span>·</span>
          <span>
            {aliveCount} {locale === 'en' ? 'alive' : 'żywych'}
          </span>
        </div>

        {onOpenContext && (
          <button
            type="button"
            className="gol-context-btn btn btn-compact"
            onClick={onOpenContext}
          >
            {copy.inspector.labContextBtn}
          </button>
        )}
      </div>

      <div className="gol-floating-dock">
        <div
          className="segmented"
          role="group"
          aria-label={locale === 'en' ? 'Grid topology' : 'Topologia siatki'}
          onKeyDown={handleTopologyKeyDown}
        >
          <button
            ref={(el) => {
              topoBtnRefs.current.square = el;
            }}
            type="button"
            aria-pressed={topology === 'square'}
            onClick={() => setTopology('square')}
          >
            {locale === 'en' ? 'Square' : 'Kwadrat'}
          </button>
          <button
            ref={(el) => {
              topoBtnRefs.current.hex = el;
            }}
            type="button"
            aria-pressed={topology === 'hex'}
            onClick={() => setTopology('hex')}
          >
            Hex
          </button>
          <button
            ref={(el) => {
              topoBtnRefs.current.triangle = el;
            }}
            type="button"
            aria-pressed={topology === 'triangle'}
            onClick={() => setTopology('triangle')}
          >
            {locale === 'en' ? 'Triangle' : 'Trójkąt'}
          </button>
        </div>

        <div className="gol-dock-actions">
          <button
            type="button"
            className="btn btn-compact btn-primary"
            onClick={() => setRunning((r) => !r)}
          >
            {running ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
            <span>{running ? (locale === 'en' ? 'Pause' : 'Pauza') : (locale === 'en' ? 'Play' : 'Start')}</span>
          </button>

          <button type="button" className="btn btn-compact" onClick={advance}>
            <span>{locale === 'en' ? 'Step' : 'Krok'}</span>
          </button>

          <button type="button" className="btn btn-compact" onClick={() => resetBoard(true)}>
            <span>{locale === 'en' ? 'Random' : 'Losuj'}</span>
          </button>

          <button type="button" className="btn btn-compact" onClick={clearBoard}>
            <span>{locale === 'en' ? 'Clear' : 'Wyczyść'}</span>
          </button>

          {canUndoClear && (
            <button type="button" className="btn btn-compact" onClick={undoClear}>
              <ResetIcon size={13} />
              <span>{locale === 'en' ? 'Undo' : 'Cofnij'}</span>
            </button>
          )}
        </div>

        <div className="gol-dock-params">
          <select
            className="gol-select"
            aria-label={locale === 'en' ? 'Color inheritance mode' : 'Tryb dziedziczenia'}
            value={mode}
            onChange={(e) => setMode(e.target.value as InheritanceMode)}
          >
            <option value="standard">Standard</option>
            <option value="immigration">Immigration (2)</option>
            <option value="quadlife">QuadLife (4)</option>
          </select>

          <label className="gol-speed-label mono" data-swipe-ignore="true">
            <input
              type="range"
              className="gol-speed-slider"
              min={3}
              max={20}
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              aria-label={locale === 'en' ? 'Simulation speed' : 'Prędkość symulacji'}
            />
            <span className="tabular">{fps} Hz</span>
          </label>
        </div>
      </div>
    </div>
  );
}
