import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import { PauseIcon, PlayIcon, ResetIcon, StepIcon } from './Icons';

export type GridTopology = 'square' | 'hex' | 'triangle';
export type InheritanceMode = 'standard' | 'immigration' | 'quadlife';

interface MultiTopologyLifeProps {
  locale: Locale;
  resolvedTheme: ResolvedTheme;
}

interface TopologySpec {
  cols: number;
  rows: number;
  neighbors: number[][];
  polygons: Array<Array<[number, number]>>;
  centers: Array<[number, number]>;
  ruleLabel: string;
}

const CANVAS_W = 672;
const CANVAS_H = 390;

function pointInTri(
  px: number,
  py: number,
  [x1, y1]: [number, number],
  [x2, y2]: [number, number],
  [x3, y3]: [number, number]
): boolean {
  const s1 = (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
  const s2 = (px - x3) * (y2 - y3) - (x2 - x3) * (py - y3);
  const s3 = (px - x1) * (y3 - y1) - (x3 - x1) * (py - y1);
  const hasNeg = s1 < 0 || s2 < 0 || s3 < 0;
  const hasPos = s1 > 0 || s2 > 0 || s3 > 0;
  return !(hasNeg && hasPos);
}

function buildTopologySpec(topology: GridTopology): TopologySpec {
  if (topology === 'square') {
    const cols = 48;
    const rows = 27;
    const cell = 14;
    const padX = (CANVAS_W - cols * cell) / 2;
    const padY = (CANVAS_H - rows * cell) / 2;
    const n = cols * rows;
    const neighbors: number[][] = Array.from({ length: n }, () => []);
    const polygons: Array<Array<[number, number]>> = [];
    const centers: Array<[number, number]> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const x = padX + c * cell;
        const y = padY + r * cell;
        polygons.push([
          [x, y],
          [x + cell, y],
          [x + cell, y + cell],
          [x, y + cell],
        ]);
        centers.push([x + cell / 2, y + cell / 2]);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = (r + dr + rows) % rows;
            const nc = (c + dc + cols) % cols;
            neighbors[idx].push(nr * cols + nc);
          }
        }
      }
    }
    return { cols, rows, neighbors, polygons, centers, ruleLabel: 'B3/S23' };
  }

  if (topology === 'hex') {
    const cols = 32;
    const rows = 20;
    const R = 11.4;
    const dx = Math.sqrt(3) * R;
    const dy = 1.5 * R;
    const totalW = cols * dx + 0.5 * dx;
    const totalH = (rows - 1) * dy + 2 * R;
    const padX = (CANVAS_W - totalW) / 2;
    const padY = (CANVAS_H - totalH) / 2;
    const n = cols * rows;
    const neighbors: number[][] = Array.from({ length: n }, () => []);
    const polygons: Array<Array<[number, number]>> = [];
    const centers: Array<[number, number]> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = padX + (c + 0.5 + (r & 1 ? 0.5 : 0)) * dx;
        const cy = padY + R + r * dy;
        centers.push([cx, cy]);
        const pts: Array<[number, number]> = [];
        for (let k = 0; k < 6; k++) {
          const ang = Math.PI / 6 + (k * Math.PI) / 3;
          pts.push([cx + R * Math.cos(ang), cy + R * Math.sin(ang)]);
        }
        polygons.push(pts);

        const offsets =
          r & 1
            ? [
                [1, 0],
                [1, -1],
                [0, -1],
                [-1, 0],
                [0, 1],
                [1, 1],
              ]
            : [
                [1, 0],
                [0, -1],
                [-1, -1],
                [-1, 0],
                [-1, 1],
                [0, 1],
              ];
        for (const [dc, dr] of offsets) {
          const nr = (r + dr + rows) % rows;
          const nc = (c + dc + cols) % cols;
          neighbors[idx].push(nr * cols + nc);
        }
      }
    }
    return { cols, rows, neighbors, polygons, centers, ruleLabel: 'B2/S34' };
  }

  // Triangle 12-neighbor tessellation
  const cols = 44;
  const rows = 16;
  const halfBase = 14.5;
  const triH = 22.5;
  const totalW = (cols + 1) * halfBase;
  const totalH = rows * triH;
  const padX = (CANVAS_W - totalW) / 2;
  const padY = (CANVAS_H - totalH) / 2;
  const n = cols * rows;
  const neighbors: number[][] = Array.from({ length: n }, () => []);
  const polygons: Array<Array<[number, number]>> = [];
  const centers: Array<[number, number]> = [];

  const gridVerts = (c: number, r: number): Array<[number, number]> =>
    (c + r) % 2 === 0
      ? [
          [c + 1, r],
          [c, r + 1],
          [c + 2, r + 1],
        ]
      : [
          [c, r],
          [c + 2, r],
          [c + 1, r + 1],
        ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const isUp = (c + r) % 2 === 0;
      const xLeft = padX + c * halfBase;
      const yTop = padY + r * triH;
      const pts: Array<[number, number]> = isUp
        ? [
            [xLeft + halfBase, yTop],
            [xLeft, yTop + triH],
            [xLeft + 2 * halfBase, yTop + triH],
          ]
        : [
            [xLeft, yTop],
            [xLeft + 2 * halfBase, yTop],
            [xLeft + halfBase, yTop + triH],
          ];
      polygons.push(pts);
      centers.push([
        (pts[0][0] + pts[1][0] + pts[2][0]) / 3,
        (pts[0][1] + pts[1][1] + pts[2][1]) / 3,
      ]);

      const ownKeys = new Set(gridVerts(c, r).map(([vx, vy]) => `${vx},${vy}`));
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const other = gridVerts(nc, nr);
          if (other.some(([vx, vy]) => ownKeys.has(`${vx},${vy}`))) {
            neighbors[idx].push(nr * cols + nc);
          }
        }
      }
    }
  }
  return { cols, rows, neighbors, polygons, centers, ruleLabel: 'B4/S345' };
}

function seedGrid(
  spec: TopologySpec,
  topology: GridTopology,
  mode: InheritanceMode,
  randomFill: boolean
): Uint8Array {
  const g = new Uint8Array(spec.cols * spec.rows);
  const maxColors = mode === 'standard' ? 1 : mode === 'immigration' ? 2 : 4;

  if (randomFill) {
    const density = topology === 'hex' ? 0.23 : topology === 'triangle' ? 0.28 : 0.24;
    for (let i = 0; i < g.length; i++) {
      if (Math.random() < density) {
        g[i] = 1 + Math.floor(Math.random() * maxColors);
      }
    }
    return g;
  }

  const stamp = (c: number, r: number, color: number) => {
    if (c >= 0 && c < spec.cols && r >= 0 && r < spec.rows) {
      g[r * spec.cols + c] = 1 + ((color - 1) % maxColors);
    }
  };

  if (topology === 'square') {
    [
      [5, 4],
      [6, 5],
      [4, 6],
      [5, 6],
      [6, 6],
    ].forEach(([c, r]) => stamp(c, r, 1));
    [
      [40, 19],
      [39, 18],
      [41, 17],
      [40, 17],
      [39, 17],
    ].forEach(([c, r]) => stamp(c, r, 2));
    [
      [23, 12],
      [24, 12],
      [22, 13],
      [23, 13],
      [23, 14],
    ].forEach(([c, r]) => stamp(c, r, 3));
    [
      [14, 19],
      [15, 19],
      [16, 19],
    ].forEach(([c, r]) => stamp(c, r, 4));
    return g;
  }

  if (topology === 'hex') {
    let seed = 4217;
    for (let r = 3; r < spec.rows - 3; r++) {
      for (let c = 4; c < spec.cols - 4; c++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        if (seed % 100 < 22) {
          stamp(c, r, 1 + ((seed >>> 16) % maxColors));
        }
      }
    }
    return g;
  }

  // Triangle deterministic LCG seed tuned for B4/S345
  let seed = 7919;
  for (let r = 2; r < spec.rows - 2; r++) {
    for (let c = 4; c < spec.cols - 4; c++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      if (seed % 100 < 28) {
        stamp(c, r, 1 + ((seed >>> 16) % maxColors));
      }
    }
  }
  return g;
}

function stepTopology(
  prev: Uint8Array,
  spec: TopologySpec,
  topology: GridTopology,
  mode: InheritanceMode
): Uint8Array {
  const next = new Uint8Array(prev.length);
  const birth = topology === 'square' ? [3] : topology === 'hex' ? [2] : [4];
  const survive = topology === 'square' ? [2, 3] : topology === 'hex' ? [3, 4] : [3, 4, 5];

  for (let i = 0; i < prev.length; i++) {
    const self = prev[i];
    const nbrs = spec.neighbors[i];
    let liveCount = 0;
    const counts = [0, 0, 0, 0, 0];

    for (let k = 0; k < nbrs.length; k++) {
      const v = prev[nbrs[k]];
      if (v > 0) {
        liveCount++;
        counts[v]++;
      }
    }

    if (self > 0) {
      next[i] = survive.includes(liveCount) ? self : 0;
    } else if (birth.includes(liveCount)) {
      if (mode === 'standard') {
        next[i] = 1;
      } else if (mode === 'immigration') {
        next[i] = counts[1] >= counts[2] ? 1 : 2;
      } else {
        let winner = 1;
        let maxC = 0;
        for (let c = 1; c <= 4; c++) {
          if (counts[c] > maxC) {
            maxC = counts[c];
            winner = c;
          }
        }
        if (maxC === 1) {
          for (let c = 1; c <= 4; c++) {
            if (counts[c] === 0) {
              winner = c;
              break;
            }
          }
        }
        next[i] = winner;
      }
    }
  }
  return next;
}

export function MultiTopologyLife({ locale, resolvedTheme }: MultiTopologyLifeProps) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [topology, setTopology] = useState<GridTopology>('hex');
  const [mode, setMode] = useState<InheritanceMode>('quadlife');
  const [running, setRunning] = useState<boolean>(!prefersReduced);
  const [generation, setGeneration] = useState<number>(0);
  const [aliveCount, setAliveCount] = useState<number>(0);
  const [fps, setFps] = useState<number>(10);

  const spec = useMemo(() => buildTopologySpec(topology), [topology]);
  const gridRef = useRef<Uint8Array>(seedGrid(spec, topology, mode, false));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef<boolean>(true);
  const drawingRef = useRef<{ active: boolean; lastPt: [number, number] | null }>({
    active: false,
    lastPt: null,
  });

  // Reset grid whenever topology or color inheritance mode changes
  useEffect(() => {
    gridRef.current = seedGrid(spec, topology, mode, false);
    setGeneration(0);
  }, [spec, topology, mode]);

  const drawGrid = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(CANVAS_W * dpr) || canvas.height !== Math.round(CANVAS_H * dpr)) {
      canvas.width = Math.round(CANVAS_W * dpr);
      canvas.height = Math.round(CANVAS_H * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const isDark = resolvedTheme === 'dark';
    const bg = isDark ? '#0f1419' : '#faf8f4';
    const gridStroke = isDark ? '#1e2833' : '#dfd8c8';
    const palette = isDark
      ? ['', '#34c6ad', '#ff694d', '#e5b84b', '#8da9ff']
      : ['', '#0f6b5c', '#c83e26', '#9a6500', '#234f8c'];

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const g = gridRef.current;
    let alive = 0;

    ctx.lineWidth = 1;
    ctx.strokeStyle = gridStroke;

    for (let i = 0; i < spec.polygons.length; i++) {
      const pts = spec.polygons[i];
      const v = g[i];

      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        ctx.lineTo(pts[k][0], pts[k][1]);
      }
      ctx.closePath();

      if (v > 0) {
        alive++;
        ctx.fillStyle = palette[v] || palette[1];
        ctx.fill();
      }
      ctx.stroke();
    }

    ctx.restore();
    setAliveCount(alive);
  }, [resolvedTheme, spec]);

  useEffect(() => {
    drawGrid();
  }, [drawGrid, spec, mode, topology]);

  const advance = useCallback(() => {
    gridRef.current = stepTopology(gridRef.current, spec, topology, mode);
    setGeneration((n) => n + 1);
    drawGrid();
  }, [spec, topology, mode, drawGrid]);

  // Off-screen pause via IntersectionObserver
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
      if (inViewRef.current) advance();
    }, Math.round(1000 / fps));
    return () => window.clearInterval(id);
  }, [running, fps, advance]);

  const hitTestCell = (px: number, py: number): number => {
    if (topology === 'square') {
      const cell = 14;
      const padX = (CANVAS_W - spec.cols * cell) / 2;
      const padY = (CANVAS_H - spec.rows * cell) / 2;
      const c = Math.floor((px - padX) / cell);
      const r = Math.floor((py - padY) / cell);
      if (c >= 0 && c < spec.cols && r >= 0 && r < spec.rows) {
        return r * spec.cols + c;
      }
      return -1;
    }

    if (topology === 'hex') {
      let best = -1;
      let bestDist = 13 * 13;
      for (let i = 0; i < spec.centers.length; i++) {
        const [cx, cy] = spec.centers[i];
        const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
        if (d2 < bestDist) {
          bestDist = d2;
          best = i;
        }
      }
      return best;
    }

    for (let i = 0; i < spec.polygons.length; i++) {
      const [cx, cy] = spec.centers[i];
      if (Math.abs(px - cx) > 20 || Math.abs(py - cy) > 20) continue;
      const pts = spec.polygons[i];
      if (pointInTri(px, py, pts[0], pts[1], pts[2])) {
        return i;
      }
    }
    return -1;
  };

  const paintStroke = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) * CANVAS_W) / rect.width;
    const y = ((clientY - rect.top) * CANVAS_H) / rect.height;

    const maxColors = mode === 'standard' ? 1 : mode === 'immigration' ? 2 : 4;
    const prev = drawingRef.current.lastPt;
    const dist = prev ? Math.hypot(x - prev[0], y - prev[1]) : 0;
    const steps = prev ? Math.max(1, Math.ceil(dist / 6)) : 1;

    for (let s = 0; s <= steps; s++) {
      const ix = prev ? prev[0] + ((x - prev[0]) * s) / steps : x;
      const iy = prev ? prev[1] + ((y - prev[1]) * s) / steps : y;
      const idx = hitTestCell(ix, iy);
      if (idx >= 0) {
        gridRef.current[idx] = 1 + (idx % maxColors);
      }
    }
    drawingRef.current.lastPt = [x, y];
    drawGrid();
  };

  const resetBoard = (randomFill: boolean) => {
    gridRef.current = seedGrid(spec, topology, mode, randomFill);
    setGeneration(0);
    drawGrid();
  };

  const clearBoard = () => {
    setRunning(false);
    gridRef.current = new Uint8Array(spec.cols * spec.rows);
    setGeneration(0);
    drawGrid();
  };

  return (
    <div className="gol-shell">
      <div className="gol-toolbar">
        <div
          className="segmented"
          role="group"
          aria-label={locale === 'en' ? 'Grid topology' : 'Topologia siatki'}
        >
          <button
            type="button"
            aria-pressed={topology === 'square'}
            onClick={() => setTopology('square')}
          >
            {locale === 'en' ? 'Square' : 'Kwadrat'}
          </button>
          <button
            type="button"
            aria-pressed={topology === 'hex'}
            onClick={() => setTopology('hex')}
          >
            Hex
          </button>
          <button
            type="button"
            aria-pressed={topology === 'triangle'}
            onClick={() => setTopology('triangle')}
          >
            {locale === 'en' ? 'Triangle' : 'Trójkąt'}
          </button>
        </div>

        <div className="gol-group">
          <button
            type="button"
            className="btn btn-compact btn-primary"
            onClick={() => setRunning((r) => !r)}
          >
            {running ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
            <span>{running ? (locale === 'en' ? 'Pause' : 'Pauza') : (locale === 'en' ? 'Play' : 'Start')}</span>
          </button>

          <button type="button" className="btn btn-compact" onClick={advance}>
            <StepIcon size={14} />
            <span>{locale === 'en' ? 'Step' : 'Krok'}</span>
          </button>

          <button type="button" className="btn btn-compact" onClick={() => resetBoard(true)}>
            <ResetIcon size={14} />
            <span>{locale === 'en' ? 'Random' : 'Losuj'}</span>
          </button>

          <button type="button" className="btn btn-compact" onClick={clearBoard}>
            <span>{locale === 'en' ? 'Clear' : 'Wyczyść'}</span>
          </button>
        </div>

        <div className="gol-group">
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

          <label
            className="mono"
            style={{ fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <input
              type="range"
              min={3}
              max={20}
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              aria-label={locale === 'en' ? 'Simulation speed' : 'Prędkość symulacji'}
              style={{ width: '68px' }}
            />
            <span className="tabular">{fps} Hz</span>
          </label>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="gol-canvas"
        onPointerDown={(e) => {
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
            ? 'Interactive multi-topology cellular automaton grid; drag pointer to paint live cells'
            : 'Interaktywny wielotopologiczny automat komórkowy; przeciągnij kursorem, aby rysować żywe komórki'
        }
      />

      <div className="gol-stats tabular">
        <span>
          {locale === 'en' ? 'Topology:' : 'Topologia:'} {topology.toUpperCase()} ({spec.ruleLabel})
        </span>
        <span>
          {locale === 'en' ? 'Generation:' : 'Generacja:'} {generation}
        </span>
        <span>
          {locale === 'en' ? 'Alive:' : 'Żywe:'} {aliveCount}
        </span>
        <span className="gol-stats-hint">
          {locale === 'en'
            ? 'Drag to draw cells'
            : 'Przeciągnij, aby rysować'}
        </span>
      </div>
    </div>
  );
}
