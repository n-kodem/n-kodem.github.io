import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GRAPH_EDGES,
  GRAPH_ENTITIES,
  type EntityCategory,
  type GraphEntity,
  type Locale,
  type WorkbenchCopy,
} from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import { CrosshairIcon, MinusIcon, PlusIcon, ScatterIcon } from './Icons';

interface SimNode extends GraphEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

type ViewportClass = 'compact' | 'medium' | 'desktop';

interface CaseGraphCanvasProps {
  locale: Locale;
  resolvedTheme: ResolvedTheme;
  copy: WorkbenchCopy;
  visibleIds: Set<string>;
  selectedId: string;
  onSelectEntity: (id: string) => void;
}

const COMPACT_BP = 640;
const MIN_WORLD_W = 680;
const MIN_WORLD_H = 450;
const MAX_ZOOM = 2.6;

function getSimSize(w: number, h: number) {
  return { simW: Math.max(w, MIN_WORLD_W), simH: Math.max(h, MIN_WORLD_H) };
}

function getViewportClass(w: number, h: number): ViewportClass {
  if (w < COMPACT_BP) return 'compact';
  if (h < MIN_WORLD_H || w < MIN_WORLD_W) return 'medium';
  return 'desktop';
}

function getNodeGeometry(category: EntityCategory) {
  return category === 'subject'
    ? {
        hw: 72,
        hh: 26,
        mono: '500 9.5px "JetBrains Mono", monospace',
        title: '700 12.5px "Bricolage Grotesque", sans-serif',
        pad: 12,
      }
    : {
        hw: 58,
        hh: 22,
        mono: '500 9px "JetBrains Mono", monospace',
        title: '600 11px "Golos Text", sans-serif',
        pad: 12,
      };
}

function measureNodeBox(
  ctx: CanvasRenderingContext2D | null,
  node: GraphEntity,
  locale: Locale,
  cache: Map<string, number>
) {
  const geom = getNodeGeometry(node.category);
  const key = `${locale}:${node.id}`;
  let hw = cache.get(key);
  if (hw === undefined) {
    const label = node.shortLabel[locale];
    let textW = label.length * 6.5;
    if (ctx) {
      ctx.save();
      ctx.font = geom.title;
      textW = ctx.measureText(label).width;
      ctx.restore();
    }
    hw = Math.max(geom.hw, Math.ceil(textW / 2) + 10);
    if (ctx) cache.set(key, hw);
  }
  return { ...geom, hw };
}

function rectsIntersect(
  ax1: number,
  ay1: number,
  ax2: number,
  ay2: number,
  bx1: number,
  by1: number,
  bx2: number,
  by2: number
) {
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

export function CaseGraphCanvas({
  locale,
  resolvedTheme,
  copy,
  visibleIds,
  selectedId,
  onSelectEntity,
}: CaseGraphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 780, h: 640 });
  const prevRectRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const cameraRef = useRef<CameraState>({
    zoom: 1,
    panX: 0,
    panY: 0,
  });
  const cameraTargetRef = useRef<CameraState | null>(null);
  const panVelocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const zoomPctRef = useRef(-1);
  const initializedRef = useRef(false);
  const userInteractedRef = useRef(false);
  const viewportClassRef = useRef<ViewportClass | null>(null);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);

  const nodesRef = useRef<SimNode[]>(
    GRAPH_ENTITIES.map((e) => ({
      ...e,
      x: e.homeX * 780,
      y: e.homeY * 640,
      vx: 0,
      vy: 0,
    }))
  );

  const dragStateRef = useRef<{
    mode: 'none' | 'node' | 'pan';
    nodeId: string | null;
    offsetX: number;
    offsetY: number;
    startScreenX: number;
    startScreenY: number;
    moved: boolean;
    lastScreenX: number;
    lastScreenY: number;
    lastTime: number;
    vx: number;
    vy: number;
  }>({
    mode: 'none',
    nodeId: null,
    offsetX: 0,
    offsetY: 0,
    startScreenX: 0,
    startScreenY: 0,
    moved: false,
    lastScreenX: 0,
    lastScreenY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
  });

  const touchStateRef = useRef<{
    mode: 'none' | 'node' | 'pan' | 'pinch';
    nodeId: string | null;
    offsetX: number;
    offsetY: number;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    moved: boolean;
    becamePinch: boolean;
    pinchDist: number;
    pinchMx: number;
    pinchMy: number;
  }>({
    mode: 'none',
    nodeId: null,
    offsetX: 0,
    offsetY: 0,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
    moved: false,
    becamePinch: false,
    pinchDist: 0,
    pinchMx: 0,
    pinchMy: 0,
  });

  const lastTapRef = useRef<{ time: number; sx: number; sy: number } | null>(null);

  const inViewRef = useRef(true);
  const visibleRef = useRef(visibleIds);
  const selectedRef = useRef(selectedId);
  const prevSelectedIdRef = useRef(selectedId);
  const hoveredRef = useRef(hoveredId);
  const themeRef = useRef(resolvedTheme);
  const localeRef = useRef(locale);
  const onSelectEntityRef = useRef(onSelectEntity);
  const pulseRef = useRef(0);
  const boxCacheRef = useRef<Map<string, number>>(new Map());

  visibleRef.current = visibleIds;
  selectedRef.current = selectedId;
  hoveredRef.current = hoveredId;
  themeRef.current = resolvedTheme;
  localeRef.current = locale;
  onSelectEntityRef.current = onSelectEntity;

  const prefersReduced = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const syncZoomPct = useCallback((zoom: number) => {
    const pct = Math.round(zoom * 100);
    if (pct !== zoomPctRef.current) {
      zoomPctRef.current = pct;
      if (zoomReadoutRef.current) {
        zoomReadoutRef.current.textContent = `${pct}%`;
      }
      canvasRef.current?.setAttribute('data-zoom', String(pct));
    }
  }, []);

  const getNodesBounds = useCallback((nodesList: SimNode[]) => {
    const ctx = canvasRef.current?.getContext('2d') ?? null;
    const activeLoc = localeRef.current;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of nodesList) {
      const g = measureNodeBox(ctx, n, activeLoc, boxCacheRef.current);
      if (n.x - g.hw < minX) minX = n.x - g.hw;
      if (n.x + g.hw > maxX) maxX = n.x + g.hw;
      if (n.y - g.hh < minY) minY = n.y - g.hh;
      if (n.y + g.hh > maxY) maxY = n.y + g.hh;
    }
    if (!Number.isFinite(minX)) {
      const { simW, simH } = getSimSize(sizeRef.current.w, sizeRef.current.h);
      return { minX: 0, maxX: simW, minY: 0, maxY: simH };
    }
    return { minX, maxX, minY, maxY };
  }, []);

  const clampCamera = useCallback(
    (cam: CameraState): CameraState => {
      const { w, h } = sizeRef.current;
      if (w <= 0 || h <= 0) return cam;
      const { simW, simH } = getSimSize(w, h);
      const bounds = getNodesBounds(nodesRef.current);
      const marginX = Math.min(64, w / 3);
      const marginY = Math.min(48, h / 3);

      const minPanX = marginX - w / 2 - (bounds.maxX - simW / 2) * cam.zoom;
      const maxPanX = w / 2 - marginX - (bounds.minX - simW / 2) * cam.zoom;
      const minPanY = marginY - h / 2 - (bounds.maxY - simH / 2) * cam.zoom;
      const maxPanY = h / 2 - marginY - (bounds.minY - simH / 2) * cam.zoom;

      const panX =
        minPanX > maxPanX
          ? (minPanX + maxPanX) / 2
          : Math.max(minPanX, Math.min(maxPanX, cam.panX));
      const panY =
        minPanY > maxPanY
          ? (minPanY + maxPanY) / 2
          : Math.max(minPanY, Math.min(maxPanY, cam.panY));

      return { zoom: cam.zoom, panX, panY };
    },
    [getNodesBounds]
  );

  const computeFitCamera = useCallback(
    (preferVisible = false): CameraState => {
      const { w, h } = sizeRef.current;
      const { simW, simH } = getSimSize(w, h);
      if (!preferVisible && w >= MIN_WORLD_W && h >= MIN_WORLD_H) {
        return { zoom: 1, panX: 0, panY: 0 };
      }
      const allNodes = nodesRef.current;
      const visible = visibleRef.current;
      const targetNodes =
        preferVisible && visible.size > 0 && visible.size < allNodes.length
          ? allNodes.filter((n) => visible.has(n.id))
          : allNodes;
      const bounds = getNodesBounds(targetNodes);
      const boxW = Math.max(120, bounds.maxX - bounds.minX);
      const boxH = Math.max(80, bounds.maxY - bounds.minY);
      const pad = w < 540 ? 14 : 24;
      const fitZoom = Math.max(
        0.42,
        Math.min(1, (w - pad * 2) / boxW, (h - pad * 2) / boxH)
      );
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      return clampCamera({
        zoom: fitZoom,
        panX: (simW / 2 - cx) * fitZoom,
        panY: (simH / 2 - cy) * fitZoom,
      });
    },
    [clampCamera, getNodesBounds]
  );

  const getDefaultFocusZoom = useCallback(
    () => (sizeRef.current.w < 380 ? 0.76 : 0.82),
    []
  );

  const computeFocusCamera = useCallback(
    (entityId: string, overrideZoom?: number): CameraState => {
      const { w, h } = sizeRef.current;
      const { simW, simH } = getSimSize(w, h);
      const node = nodesRef.current.find((n) => n.id === entityId) ?? nodesRef.current[0];
      const focusZoom = overrideZoom ?? (w < 380 ? 0.76 : 0.82);
      if (!node) return clampCamera({ zoom: focusZoom, panX: 0, panY: 0 });
      return clampCamera({
        zoom: focusZoom,
        panX: (simW / 2 - node.x) * focusZoom,
        panY: (simH / 2 - node.y) * focusZoom,
      });
    },
    [clampCamera]
  );

  const getMinZoom = useCallback(
    () => Math.min(0.45, computeFitCamera(false).zoom * 0.85),
    [computeFitCamera]
  );

  const zoomAnchoredAt = useCallback(
    (nextZoom: number, anchorSx: number, anchorSy: number): CameraState => {
      const { w, h } = sizeRef.current;
      const { simW, simH } = getSimSize(w, h);
      const cur = cameraRef.current;
      if (w <= 0 || h <= 0) return { ...cur, zoom: nextZoom };
      const wx = simW / 2 + (anchorSx - w / 2 - cur.panX) / cur.zoom;
      const wy = simH / 2 + (anchorSy - h / 2 - cur.panY) / cur.zoom;
      return clampCamera({
        zoom: nextZoom,
        panX: anchorSx - w / 2 - (wx - simW / 2) * nextZoom,
        panY: anchorSy - h / 2 - (wy - simH / 2) * nextZoom,
      });
    },
    [clampCamera]
  );

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { w, h } = sizeRef.current;
    const { simW, simH } = getSimSize(w, h);
    const { zoom, panX, panY } = cameraRef.current;
    return {
      x: simW / 2 + (sx - w / 2 - panX) / zoom,
      y: simH / 2 + (sy - h / 2 - panY) / zoom,
    };
  }, []);

  const stepPhysics = useCallback((dt: number) => {
    const { w, h } = sizeRef.current;
    const { simW, simH } = getSimSize(w, h);
    const nodes = nodesRef.current;
    const dragged =
      (dragStateRef.current.mode === 'node' && dragStateRef.current.moved
        ? dragStateRef.current.nodeId
        : null) ??
      (touchStateRef.current.mode === 'node' && touchStateRef.current.moved
        ? touchStateRef.current.nodeId
        : null);
    const ctx = canvasRef.current?.getContext('2d') ?? null;
    const activeLoc = localeRef.current;
    const gapX = 14;
    const gapY = 12;

    // 1. Box-aware AABB separation prevents label overlap at all densities
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const gA = measureNodeBox(ctx, a, activeLoc, boxCacheRef.current);
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const gB = measureNodeBox(ctx, b, activeLoc, boxCacheRef.current);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = gA.hw + gB.hw + gapX - Math.abs(dx);
        const overlapY = gA.hh + gB.hh + gapY - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          const sx = dx === 0 ? 1 : Math.sign(dx);
          const sy = dy === 0 ? 1 : Math.sign(dy);
          let fx = 0;
          let fy = 0;
          if (overlapX < overlapY * 1.35) {
            fx = sx * Math.min(overlapX * 0.16, 2.2);
          } else {
            fy = sy * Math.min(overlapY * 0.18, 2.2);
          }
          if (a.id !== dragged && a.id !== 'subject') {
            a.vx -= fx * dt;
            a.vy -= fy * dt;
          }
          if (b.id !== dragged && b.id !== 'subject') {
            b.vx += fx * dt;
            b.vy += fy * dt;
          }
        }
      }
    }

    // 2. Semantic edge spring pull
    const targetLen = Math.min(simW, simH) * 0.27;
    for (const edge of GRAPH_EDGES) {
      const a = nodes.find((n) => n.id === edge.from);
      const b = nodes.find((n) => n.id === edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stretch = dist - targetLen;
      const fx = (dx / dist) * stretch * 0.008 * dt;
      const fy = (dy / dist) * stretch * 0.008 * dt;
      if (a.id !== dragged && a.id !== 'subject') {
        a.vx += fx;
        a.vy += fy;
      }
      if (b.id !== dragged && b.id !== 'subject') {
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    // 3. Soft home orbital anchor + damping + boundary clamp
    for (const node of nodes) {
      if (node.id === dragged) continue;
      const geom = measureNodeBox(ctx, node, activeLoc, boxCacheRef.current);
      const hx = node.homeX * simW;
      const hy = node.homeY * simH;
      const anchorK = node.id === 'subject' ? 0.08 : 0.032;
      node.vx += (hx - node.x) * anchorK * dt;
      node.vy += (hy - node.y) * anchorK * dt;
      node.vx *= Math.pow(0.86, dt);
      node.vy *= Math.pow(0.86, dt);
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      const padX = geom.hw + geom.pad;
      const padY = geom.hh + geom.pad;
      if (node.x < padX) {
        node.x = padX;
        node.vx = Math.abs(node.vx) * 0.55;
      } else if (node.x > simW - padX) {
        node.x = simW - padX;
        node.vx = -Math.abs(node.vx) * 0.55;
      }
      if (node.y < padY) {
        node.y = padY;
        node.vy = Math.abs(node.vy) * 0.55;
      } else if (node.y > simH - padY) {
        node.y = simH - padY;
        node.vy = -Math.abs(node.vy) * 0.55;
      }
    }
  }, []);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return;
    const { simW, simH } = getSimSize(w, h);

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const isDark = themeRef.current === 'dark';
    const cCanvas = isDark ? '#0f1419' : '#f2efe8';
    const cPlate = isDark ? '#151c23' : '#faf8f4';
    const cBand = isDark ? '#1b242d' : '#e8e3d8';
    const cInk = isDark ? '#ece8df' : '#10151a';
    const cInkSec = isDark ? '#cbd2d9' : '#2b343d';
    const cInkMuted = isDark ? '#98a4b0' : '#495460';
    const cGrid = isDark ? '#1b242e' : '#e2ddd1';
    const cGridMajor = isDark ? '#25313e' : '#d2cab9';
    const cMutedBorder = isDark ? '#556270' : '#8b949e';

    const paletteByCategory: Record<
      EntityCategory,
      { stroke: string; ink: string; fillTint: string }
    > = {
      subject: {
        stroke: isDark ? '#34c6ad' : '#0f6b5c',
        ink: isDark ? '#5eead4' : '#0b5347',
        fillTint: isDark ? '#142624' : '#eaf4f1',
      },
      commercial: {
        stroke: isDark ? '#ff694d' : '#c83e26',
        ink: isDark ? '#ff8e78' : '#9f2612',
        fillTint: isDark ? '#261817' : '#fbefec',
      },
      project: {
        stroke: isDark ? '#7fa6e8' : '#234f8c',
        ink: isDark ? '#a3c2f5' : '#1c4073',
        fillTint: isDark ? '#162030' : '#edf2fa',
      },
      education: {
        stroke: isDark ? '#34c6ad' : '#0f6b5c',
        ink: isDark ? '#5eead4' : '#0b5347',
        fillTint: isDark ? '#142624' : '#eaf4f1',
      },
      dispatch: {
        stroke: isDark ? '#e5b84b' : '#9a6500',
        ink: isDark ? '#f0cc6e' : '#754c00',
        fillTint: isDark ? '#262013' : '#f9f3e6',
      },
    };

    ctx.save();
    ctx.scale(dpr, dpr);

    // Drafting surface ground
    ctx.fillStyle = cCanvas;
    ctx.fillRect(0, 0, w, h);

    const { zoom, panX, panY } = cameraRef.current;
    ctx.save();
    ctx.translate(w / 2 + panX, h / 2 + panY);
    ctx.scale(zoom, zoom);
    ctx.translate(-simW / 2, -simH / 2);

    // 1. Calibrated coordinate grid (drafting blueprint)
    const minorStep = 36;
    ctx.strokeStyle = cGrid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -simW * 0.5; x <= simW * 1.5; x += minorStep) {
      ctx.moveTo(x, -simH * 0.5);
      ctx.lineTo(x, simH * 1.5);
    }
    for (let y = -simH * 0.5; y <= simH * 1.5; y += minorStep) {
      ctx.moveTo(-simW * 0.5, y);
      ctx.lineTo(simW * 1.5, y);
    }
    ctx.stroke();

    const visible = visibleRef.current;
    const selected = selectedRef.current;
    const hovered = hoveredRef.current;
    const activeLoc = localeRef.current;
    const nodes = nodesRef.current;
    const focusId = hovered ?? selected;

    const measuredBoxes = nodes.map((n) => ({
      node: n,
      geom: measureNodeBox(ctx, n, activeLoc, boxCacheRef.current),
    }));

    const pendingRelationLabels: Array<{
      mx: number;
      my: number;
      txt: string;
      tw: number;
      stroke: string;
      ink: string;
    }> = [];

    // 2. Semantic edges + traveling pulses
    for (let i = 0; i < GRAPH_EDGES.length; i++) {
      const edge = GRAPH_EDGES[i];
      const from = nodes.find((n) => n.id === edge.from);
      const to = nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;

      const bothActive = visible.has(from.id) && visible.has(to.id);
      const isFocusedEdge = edge.from === focusId || edge.to === focusId;

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 16) continue;

      const gFrom = measureNodeBox(ctx, from, activeLoc, boxCacheRef.current);
      const gTo = measureNodeBox(ctx, to, activeLoc, boxCacheRef.current);
      const tStart = Math.min(
        dx !== 0 ? (gFrom.hw + 3) / Math.abs(dx) : Infinity,
        dy !== 0 ? (gFrom.hh + 3) / Math.abs(dy) : Infinity
      );
      const tEnd = Math.min(
        dx !== 0 ? (gTo.hw + 8) / Math.abs(dx) : Infinity,
        dy !== 0 ? (gTo.hh + 8) / Math.abs(dy) : Infinity
      );
      if (tStart + tEnd >= 0.96) continue;

      const x1 = from.x + dx * tStart;
      const y1 = from.y + dy * tStart;
      const x2 = to.x - dx * tEnd;
      const y2 = to.y - dy * tEnd;

      const targetPalette = paletteByCategory[to.category];
      const strokeColor = !bothActive
        ? cMutedBorder
        : isFocusedEdge
          ? targetPalette.stroke
          : cGridMajor;

      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isFocusedEdge && bothActive ? 2.1 : bothActive ? 1.35 : 1;
      if (!bothActive) {
        ctx.setLineDash([4, 4]);
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Clean arrowhead on active edges
      if (bothActive) {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const head = isFocusedEdge ? 8 : 6;
        ctx.fillStyle = strokeColor;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - head * Math.cos(angle - Math.PI / 7),
          y2 - head * Math.sin(angle - Math.PI / 7)
        );
        ctx.lineTo(
          x2 - head * Math.cos(angle + Math.PI / 7),
          y2 - head * Math.sin(angle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      }

      // Moving data pulse along focused edges only
      if (!prefersReduced && bothActive && isFocusedEdge) {
        const speed = 0.5;
        const tp = (pulseRef.current * speed + i * 0.23) % 1;
        const px = x1 + (x2 - x1) * tp;
        const py = y1 + (y2 - y1) * tp;
        ctx.fillStyle = targetPalette.stroke;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Collision-free focused edge relation pills at legible zoom
      if (bothActive && isFocusedEdge && zoom >= 0.72) {
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        const txt = edge.relation[activeLoc];
        ctx.font = '500 8.5px "JetBrains Mono", monospace';
        const tw = ctx.measureText(txt).width + 10;
        if (segLen >= tw + 14) {
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const px1 = mx - tw / 2 - 5;
          const px2 = mx + tw / 2 + 5;
          const py1 = my - 11;
          const py2 = my + 11;

          const overlapsNode = measuredBoxes.some(({ node: n, geom: g }) =>
            rectsIntersect(px1, py1, px2, py2, n.x - g.hw, n.y - g.hh, n.x + g.hw, n.y + g.hh)
          );
          const overlapsPill = pendingRelationLabels.some((p) =>
            rectsIntersect(
              px1,
              py1,
              px2,
              py2,
              p.mx - p.tw / 2 - 5,
              p.my - 11,
              p.mx + p.tw / 2 + 5,
              p.my + 11
            )
          );

          if (!overlapsNode && !overlapsPill) {
            pendingRelationLabels.push({
              mx,
              my,
              txt,
              tw,
              stroke: targetPalette.stroke,
              ink: targetPalette.ink,
            });
          }
        }
      }

      ctx.restore();
    }

    // 3. Draw entity plates (non-selected first, selected last so halo & text stay crisp)
    const ordered = [...nodes].sort((a, b) =>
      a.id === selected ? 1 : b.id === selected ? -1 : 0
    );

    for (const node of ordered) {
      const active = visible.has(node.id);
      const isSelected = node.id === selected;
      const isHovered = node.id === hovered;
      const geom = measureNodeBox(ctx, node, activeLoc, boxCacheRef.current);
      const pal = paletteByCategory[node.category];

      const label = node.shortLabel[activeLoc];
      const measuredHW = geom.hw;

      const x0 = node.x - measuredHW;
      const y0 = node.y - geom.hh;
      const bw = measuredHW * 2;
      const bh = geom.hh * 2;

      ctx.save();
      ctx.fillStyle = !active
        ? cBand
        : isSelected || node.category === 'subject'
          ? pal.fillTint
          : cPlate;
      ctx.strokeStyle = !active ? cMutedBorder : pal.stroke;
      ctx.lineWidth = isSelected ? 2.4 : node.category === 'subject' ? 2.2 : 1.5;

      ctx.beginPath();
      ctx.roundRect(x0, y0, bw, bh, 5);
      ctx.fill();
      ctx.stroke();

      // Target corner reticles on selected or hovered node
      if (isSelected || isHovered) {
        const tick = 5;
        const padR = 4;
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        // top-left
        ctx.moveTo(x0 - padR, y0 - padR + tick);
        ctx.lineTo(x0 - padR, y0 - padR);
        ctx.lineTo(x0 - padR + tick, y0 - padR);
        // top-right
        ctx.moveTo(x0 + bw + padR - tick, y0 - padR);
        ctx.lineTo(x0 + bw + padR, y0 - padR);
        ctx.lineTo(x0 + bw + padR, y0 - padR + tick);
        // bottom-left
        ctx.moveTo(x0 - padR, y0 + bh + padR - tick);
        ctx.lineTo(x0 - padR, y0 + bh + padR);
        ctx.lineTo(x0 - padR + tick, y0 + bh + padR);
        // bottom-right
        ctx.moveTo(x0 + bw + padR - tick, y0 + bh + padR);
        ctx.lineTo(x0 + bw + padR, y0 + bh + padR);
        ctx.lineTo(x0 + bw + padR, y0 + bh + padR - tick);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = geom.mono;
      ctx.fillStyle = !active ? cInkMuted : pal.ink;
      ctx.fillText(node.code[activeLoc], node.x, node.y - 7.5);

      ctx.font = geom.title;
      ctx.fillStyle = !active ? cInkSec : cInk;
      ctx.fillText(label, node.x, node.y + 8);

      ctx.restore();
    }

    // 4. Render non-overlapping focused edge relation pills in open space
    for (const pill of pendingRelationLabels) {
      ctx.save();
      ctx.font = '500 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = cPlate;
      ctx.strokeStyle = pill.stroke;
      ctx.lineWidth = 1;
      ctx.fillRect(pill.mx - pill.tw / 2, pill.my - 7.5, pill.tw, 15);
      ctx.strokeRect(pill.mx - pill.tw / 2, pill.my - 7.5, pill.tw, 15);
      ctx.fillStyle = pill.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pill.txt, pill.mx, pill.my + 0.5);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }, [prefersReduced]);

  const animateCameraTo = useCallback(
    (target: CameraState) => {
      const clamped = clampCamera(target);
      if (prefersReduced) {
        cameraTargetRef.current = null;
        cameraRef.current = clamped;
        syncZoomPct(clamped.zoom);
        drawCanvas();
      } else {
        cameraTargetRef.current = clamped;
      }
    },
    [clampCamera, drawCanvas, prefersReduced, syncZoomPct]
  );

  // Keep canvas DPR & responsive equilibrium synchronized without wiping mobile pinch zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const prevRect = prevRectRef.current;
      if (
        initializedRef.current &&
        Math.abs(rect.width - prevRect.w) < 2 &&
        Math.abs(rect.height - prevRect.h) < 2
      ) {
        return;
      }

      const widthChangedSignificantly = Math.abs(rect.width - prevRect.w) >= 16;
      prevRectRef.current = { w: rect.width, h: rect.height };

      const oldW = sizeRef.current.w;
      const oldH = sizeRef.current.h;
      const { simW: oldSimW, simH: oldSimH } = getSimSize(oldW, oldH);
      const { simW: nextSimW, simH: nextSimH } = getSimSize(rect.width, rect.height);
      const nextClass = getViewportClass(rect.width, rect.height);
      const prevClass = viewportClassRef.current;

      sizeRef.current = { w: rect.width, h: rect.height };

      if (!initializedRef.current) {
        for (const n of nodesRef.current) {
          n.x = n.homeX * nextSimW;
          n.y = n.homeY * nextSimH;
          n.vx = 0;
          n.vy = 0;
        }
        for (let i = 0; i < 45; i++) stepPhysics(1);

        const initialCam =
          nextClass === 'compact'
            ? computeFocusCamera(selectedRef.current)
            : nextClass === 'medium'
              ? computeFitCamera(false)
              : { zoom: 1, panX: 0, panY: 0 };

        cameraTargetRef.current = null;
        panVelocityRef.current = { vx: 0, vy: 0 };
        userInteractedRef.current = false;
        cameraRef.current = initialCam;
        syncZoomPct(initialCam.zoom);
        initializedRef.current = true;
        viewportClassRef.current = nextClass;
      } else {
        for (const n of nodesRef.current) {
          n.x = (n.x / oldSimW) * nextSimW;
          n.y = (n.y / oldSimH) * nextSimH;
        }
        for (let i = 0; i < 20; i++) stepPhysics(1);

        const shouldResetCamera =
          prevClass !== nextClass ||
          (!userInteractedRef.current &&
            widthChangedSignificantly &&
            (nextClass === 'compact' || nextClass === 'medium'));

        if (shouldResetCamera) {
          const nextCam =
            nextClass === 'compact'
              ? computeFocusCamera(selectedRef.current)
              : nextClass === 'medium'
                ? computeFitCamera(false)
                : { zoom: 1, panX: 0, panY: 0 };
          cameraTargetRef.current = null;
          panVelocityRef.current = { vx: 0, vy: 0 };
          userInteractedRef.current = false;
          cameraRef.current = nextCam;
          syncZoomPct(nextCam.zoom);
          viewportClassRef.current = nextClass;
        } else {
          cameraRef.current = clampCamera(cameraRef.current);
          syncZoomPct(cameraRef.current.zoom);
        }
      }

      drawCanvas();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [
    clampCamera,
    computeFitCamera,
    computeFocusCamera,
    drawCanvas,
    stepPhysics,
    syncZoomPct,
  ]);

  // Clear text measurement cache once webfonts load so pills & boxes never misalign
  useEffect(() => {
    let cancelled = false;
    const refreshAfterFonts = () => {
      if (cancelled) return;
      boxCacheRef.current.clear();
      for (let i = 0; i < 12; i++) stepPhysics(1);
      if (initializedRef.current) {
        const cls = getViewportClass(sizeRef.current.w, sizeRef.current.h);
        if (
          cls === 'medium' &&
          !userInteractedRef.current &&
          dragStateRef.current.mode === 'none' &&
          touchStateRef.current.mode === 'none'
        ) {
          cameraRef.current = computeFitCamera(false);
          syncZoomPct(cameraRef.current.zoom);
        } else {
          cameraRef.current = clampCamera(cameraRef.current);
        }
      }
      drawCanvas();
    };

    document.fonts?.ready.then(refreshAfterFonts);
    document.fonts?.addEventListener?.('loadingdone', refreshAfterFonts);
    return () => {
      cancelled = true;
      document.fonts?.removeEventListener?.('loadingdone', refreshAfterFonts);
    };
  }, [clampCamera, computeFitCamera, drawCanvas, stepPhysics, syncZoomPct]);

  // Auto-center selected node smoothly on compact viewports while preserving manual zoom >= focusZoom
  useEffect(() => {
    if (prevSelectedIdRef.current === selectedId) return;
    prevSelectedIdRef.current = selectedId;
    if (
      sizeRef.current.w < COMPACT_BP &&
      dragStateRef.current.mode === 'none' &&
      touchStateRef.current.mode === 'none'
    ) {
      const targetZoom = Math.min(
        MAX_ZOOM,
        Math.max(cameraRef.current.zoom, getDefaultFocusZoom())
      );
      animateCameraTo(computeFocusCamera(selectedId, targetZoom));
    }
  }, [animateCameraTo, computeFocusCamera, getDefaultFocusZoom, selectedId]);

  // Immediate redraw on data/theme/selection updates
  useEffect(() => {
    drawCanvas();
  }, [resolvedTheme, locale, visibleIds, selectedId, hoveredId, drawCanvas]);

  // 60 FPS loop paused automatically offscreen and under reduced motion
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (prefersReduced) {
      for (let i = 0; i < 65; i++) stepPhysics(1);
      drawCanvas();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(now - lastTs, 40);
      lastTs = now;
      if (inViewRef.current && document.visibilityState === 'visible') {
        const dtNorm = dtMs / 16.67;
        pulseRef.current += dtMs / 1000;
        stepPhysics(dtNorm);

        const target = cameraTargetRef.current;
        if (target) {
          const cur = cameraRef.current;
          const alpha = 1 - Math.exp(-0.22 * dtNorm);
          const nextZoom = cur.zoom + (target.zoom - cur.zoom) * alpha;
          const nextPanX = cur.panX + (target.panX - cur.panX) * alpha;
          const nextPanY = cur.panY + (target.panY - cur.panY) * alpha;

          if (
            Math.abs(target.zoom - nextZoom) < 0.002 &&
            Math.abs(target.panX - nextPanX) < 0.5 &&
            Math.abs(target.panY - nextPanY) < 0.5
          ) {
            cameraRef.current = { ...target };
            cameraTargetRef.current = null;
          } else {
            cameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
          }
          syncZoomPct(cameraRef.current.zoom);
        } else {
          const pv = panVelocityRef.current;
          if (Math.hypot(pv.vx, pv.vy) > 0.15) {
            cameraRef.current = clampCamera({
              zoom: cameraRef.current.zoom,
              panX: cameraRef.current.panX + pv.vx * dtNorm,
              panY: cameraRef.current.panY + pv.vy * dtNorm,
            });
            const damp = Math.pow(0.88, dtNorm);
            pv.vx *= damp;
            pv.vy *= damp;
          } else {
            pv.vx = 0;
            pv.vy = 0;
          }
        }

        drawCanvas();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      io.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [prefersReduced, stepPhysics, drawCanvas, syncZoomPct, clampCamera]);

  const hitTestWorld = useCallback((wx: number, wy: number, touchSlop = 0) => {
    const ctx = canvasRef.current?.getContext('2d') ?? null;
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const g = measureNodeBox(ctx, n, localeRef.current, boxCacheRef.current);
      if (wx >= n.x - g.hw && wx <= n.x + g.hw && wy >= n.y - g.hh && wy <= n.y + g.hh) {
        return n;
      }
    }
    if (touchSlop > 0) {
      let best: SimNode | null = null;
      let bestDistSq = Infinity;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const g = measureNodeBox(ctx, n, localeRef.current, boxCacheRef.current);
        if (
          wx >= n.x - g.hw - touchSlop &&
          wx <= n.x + g.hw + touchSlop &&
          wy >= n.y - g.hh - touchSlop &&
          wy <= n.y + g.hh + touchSlop
        ) {
          const d2 = (wx - n.x) * (wx - n.x) + (wy - n.y) * (wy - n.y);
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            best = n;
          }
        }
      }
      return best;
    }
    return null;
  }, []);

  const getLocalPoint = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { sx: 0, sy: 0 };
    return { sx: clientX - rect.left, sy: clientY - rect.top };
  }, []);

  const adjustZoom = useCallback(
    (delta: number, anchorScreen?: { sx: number; sy: number }) => {
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      userInteractedRef.current = true;
      const minZoom = getMinZoom();
      const cur = cameraRef.current;
      const nextZoom = Math.max(minZoom, Math.min(MAX_ZOOM, Number((cur.zoom + delta).toFixed(2))));

      let nextCam: CameraState;
      if (anchorScreen) {
        nextCam = zoomAnchoredAt(nextZoom, anchorScreen.sx, anchorScreen.sy);
      } else {
        const ratio = nextZoom / cur.zoom;
        nextCam = clampCamera({
          zoom: nextZoom,
          panX: cur.panX * ratio,
          panY: cur.panY * ratio,
        });
      }

      cameraRef.current = nextCam;
      syncZoomPct(nextZoom);
      drawCanvas();
    },
    [clampCamera, drawCanvas, getMinZoom, syncZoomPct, zoomAnchoredAt]
  );

  // Native non-passive touch, Safari gesture & wheel listeners for true 1:1 Google-Maps pinch-zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const triggerDoubleTapZoom = (sx: number, sy: number) => {
      lastTapRef.current = null;
      userInteractedRef.current = true;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const cur = cameraRef.current;
      if (cur.zoom >= 1.45) {
        userInteractedRef.current = false;
        const resetCam =
          sizeRef.current.w < COMPACT_BP
            ? computeFocusCamera(selectedRef.current, getDefaultFocusZoom())
            : computeFitCamera(false);
        animateCameraTo(resetCam);
      } else {
        const targetZoom = Math.min(2.2, Math.max(1.5, cur.zoom * 1.6));
        animateCameraTo(zoomAnchoredAt(targetZoom, sx, sy));
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const ts = touchStateRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
        const p0 = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
        const p1 = getLocalPoint(e.touches[1].clientX, e.touches[1].clientY);
        const dist = Math.max(8, Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy));
        const mx = (p0.sx + p1.sx) / 2;
        const my = (p0.sy + p1.sy) / 2;
        ts.mode = 'pinch';
        ts.nodeId = null;
        ts.moved = true;
        ts.becamePinch = true;
        ts.pinchDist = dist;
        ts.pinchMx = mx;
        ts.pinchMy = my;
        ts.vx = 0;
        ts.vy = 0;
        userInteractedRef.current = true;
        return;
      }

      if (e.touches.length === 1) {
        const { sx, sy } = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
        const touchSlop = 12 / cameraRef.current.zoom;
        const { x: wx, y: wy } = screenToWorld(sx, sy);
        const hit = hitTestWorld(wx, wy, touchSlop);

        ts.startX = sx;
        ts.startY = sy;
        ts.startTime = now;
        ts.lastX = sx;
        ts.lastY = sy;
        ts.lastTime = now;
        ts.moved = false;
        ts.becamePinch = false;
        ts.vx = 0;
        ts.vy = 0;

        if (hit) {
          ts.mode = 'node';
          ts.nodeId = hit.id;
          ts.offsetX = wx - hit.x;
          ts.offsetY = wy - hit.y;
        } else {
          ts.mode = 'pan';
          ts.nodeId = null;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const ts = touchStateRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
        const p0 = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
        const p1 = getLocalPoint(e.touches[1].clientX, e.touches[1].clientY);
        const dist = Math.max(8, Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy));
        const mx = (p0.sx + p1.sx) / 2;
        const my = (p0.sy + p1.sy) / 2;

        if (ts.mode !== 'pinch') {
          ts.mode = 'pinch';
          ts.nodeId = null;
          ts.moved = true;
          ts.becamePinch = true;
          ts.pinchDist = dist;
          ts.pinchMx = mx;
          ts.pinchMy = my;
          return;
        }

        const { w, h } = sizeRef.current;
        const { simW, simH } = getSimSize(w, h);
        const minZ = getMinZoom();
        const cur = cameraRef.current;
        const rawZoom = cur.zoom * (dist / ts.pinchDist);

        let nextZoom = rawZoom;
        if (rawZoom > MAX_ZOOM) {
          nextZoom = Math.min(MAX_ZOOM * 1.15, MAX_ZOOM + (rawZoom - MAX_ZOOM) * 0.25);
        } else if (rawZoom < minZ) {
          nextZoom = Math.max(minZ * 0.85, minZ - (minZ - rawZoom) * 0.25);
        }

        const wx = simW / 2 + (ts.pinchMx - w / 2 - cur.panX) / cur.zoom;
        const wy = simH / 2 + (ts.pinchMy - h / 2 - cur.panY) / cur.zoom;

        cameraRef.current = clampCamera({
          zoom: nextZoom,
          panX: mx - w / 2 - (wx - simW / 2) * nextZoom,
          panY: my - h / 2 - (wy - simH / 2) * nextZoom,
        });
        syncZoomPct(nextZoom);
        userInteractedRef.current = true;
        ts.pinchDist = dist;
        ts.pinchMx = mx;
        ts.pinchMy = my;
        drawCanvas();
        return;
      }

      if (e.touches.length === 1) {
        const { sx, sy } = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
        const dt = Math.max(4, now - ts.lastTime);

        if (ts.mode === 'pan') {
          if (!ts.moved && Math.hypot(sx - ts.startX, sy - ts.startY) < 6) {
            return;
          }
          ts.moved = true;
          userInteractedRef.current = true;
          const dx = sx - ts.lastX;
          const dy = sy - ts.lastY;
          cameraRef.current = clampCamera({
            zoom: cameraRef.current.zoom,
            panX: cameraRef.current.panX + dx,
            panY: cameraRef.current.panY + dy,
          });
          const instVx = (dx / dt) * 16.67;
          const instVy = (dy / dt) * 16.67;
          ts.vx = ts.vx * 0.6 + instVx * 0.4;
          ts.vy = ts.vy * 0.6 + instVy * 0.4;
          ts.lastX = sx;
          ts.lastY = sy;
          ts.lastTime = now;
          drawCanvas();
          return;
        }

        if (ts.mode === 'node' && ts.nodeId) {
          if (!ts.moved) {
            if (Math.hypot(sx - ts.startX, sy - ts.startY) < 8) {
              return;
            }
            ts.moved = true;
            prevSelectedIdRef.current = ts.nodeId;
            onSelectEntityRef.current(ts.nodeId);
          }

          const node = nodesRef.current.find((n) => n.id === ts.nodeId);
          if (!node) return;
          const { w, h } = sizeRef.current;
          const { simW, simH } = getSimSize(w, h);
          const ctx = canvasRef.current?.getContext('2d') ?? null;
          const geom = measureNodeBox(ctx, node, localeRef.current, boxCacheRef.current);
          const { x: wx, y: wy } = screenToWorld(sx, sy);

          ts.vx = (((sx - ts.lastX) / cameraRef.current.zoom) / dt) * 16.67;
          ts.vy = (((sy - ts.lastY) / cameraRef.current.zoom) / dt) * 16.67;
          ts.lastX = sx;
          ts.lastY = sy;
          ts.lastTime = now;

          node.x = Math.max(geom.hw + 8, Math.min(simW - geom.hw - 8, wx - ts.offsetX));
          node.y = Math.max(geom.hh + 8, Math.min(simH - geom.hh - 8, wy - ts.offsetY));
          node.vx = 0;
          node.vy = 0;
          drawCanvas();
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const ts = touchStateRef.current;
      const now = performance.now();

      if (ts.mode === 'pinch') {
        if (e.touches.length >= 2) {
          const p0 = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
          const p1 = getLocalPoint(e.touches[1].clientX, e.touches[1].clientY);
          ts.pinchDist = Math.max(8, Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy));
          ts.pinchMx = (p0.sx + p1.sx) / 2;
          ts.pinchMy = (p0.sy + p1.sy) / 2;
          return;
        }
        if (e.touches.length === 1) {
          // Seamless 2->1 finger pan handoff
          const { sx, sy } = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
          ts.mode = 'pan';
          ts.nodeId = null;
          ts.startX = sx;
          ts.startY = sy;
          ts.lastX = sx;
          ts.lastY = sy;
          ts.lastTime = now;
          ts.moved = true;
          ts.vx = 0;
          ts.vy = 0;
          return;
        }

        // All fingers lifted after pinch
        ts.mode = 'none';
        ts.nodeId = null;
        const minZ = getMinZoom();
        const curZ = cameraRef.current.zoom;
        if (curZ > MAX_ZOOM || curZ < minZ) {
          const clampedZ = Math.max(minZ, Math.min(MAX_ZOOM, curZ));
          animateCameraTo(zoomAnchoredAt(clampedZ, ts.pinchMx, ts.pinchMy));
        }
        if (prefersReduced) drawCanvas();
        return;
      }

      if (e.touches.length === 0) {
        const minZ = getMinZoom();
        const curZ = cameraRef.current.zoom;

        if (ts.mode === 'node' && ts.nodeId) {
          const node = nodesRef.current.find((n) => n.id === ts.nodeId);
          if (ts.moved && node) {
            node.vx = Math.max(-24, Math.min(24, ts.vx * 1.15));
            node.vy = Math.max(-24, Math.min(24, ts.vy * 1.15));
          } else if (!ts.becamePinch) {
            const prevTap = lastTapRef.current;
            if (
              prevTap &&
              now - prevTap.time < 300 &&
              Math.hypot(ts.startX - prevTap.sx, ts.startY - prevTap.sy) < 32
            ) {
              triggerDoubleTapZoom(ts.startX, ts.startY);
            } else {
              lastTapRef.current = { time: now, sx: ts.startX, sy: ts.startY };
              prevSelectedIdRef.current = ts.nodeId;
              onSelectEntityRef.current(ts.nodeId);
              if (sizeRef.current.w < COMPACT_BP) {
                const targetZoom = Math.min(
                  MAX_ZOOM,
                  Math.max(cameraRef.current.zoom, getDefaultFocusZoom())
                );
                animateCameraTo(computeFocusCamera(ts.nodeId, targetZoom));
              }
            }
          }
        } else if (ts.mode === 'pan') {
          if (!ts.moved && !ts.becamePinch) {
            const prevTap = lastTapRef.current;
            if (
              prevTap &&
              now - prevTap.time < 300 &&
              Math.hypot(ts.startX - prevTap.sx, ts.startY - prevTap.sy) < 32
            ) {
              triggerDoubleTapZoom(ts.startX, ts.startY);
            } else {
              lastTapRef.current = { time: now, sx: ts.startX, sy: ts.startY };
            }
          } else if (ts.moved && !prefersReduced && Math.hypot(ts.vx, ts.vy) > 3.5) {
            panVelocityRef.current = {
              vx: Math.max(-28, Math.min(28, ts.vx)),
              vy: Math.max(-28, Math.min(28, ts.vy)),
            };
          }
        }

        if (curZ > MAX_ZOOM || curZ < minZ) {
          const clampedZ = Math.max(minZ, Math.min(MAX_ZOOM, curZ));
          animateCameraTo(zoomAnchoredAt(clampedZ, ts.lastX, ts.lastY));
        }

        ts.mode = 'none';
        ts.nodeId = null;
        if (prefersReduced) drawCanvas();
      }
    };

    const onGestureBlock = (e: Event) => {
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const pt = getLocalPoint(e.clientX, e.clientY);
      if (e.ctrlKey) {
        const minZ = getMinZoom();
        const curZ = cameraRef.current.zoom;
        const delta = Math.max(minZ, Math.min(MAX_ZOOM, curZ * Math.exp(-e.deltaY * 0.01))) - curZ;
        adjustZoom(delta, pt);
      } else if (Math.abs(e.deltaY) > 0) {
        adjustZoom(e.deltaY > 0 ? -0.1 : 0.1, pt);
      }
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
    canvas.addEventListener('gesturestart', onGestureBlock, { passive: false });
    canvas.addEventListener('gesturechange', onGestureBlock, { passive: false });
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
      canvas.removeEventListener('gesturestart', onGestureBlock);
      canvas.removeEventListener('gesturechange', onGestureBlock);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [
    adjustZoom,
    animateCameraTo,
    clampCamera,
    computeFitCamera,
    computeFocusCamera,
    drawCanvas,
    getDefaultFocusZoom,
    getLocalPoint,
    getMinZoom,
    hitTestWorld,
    prefersReduced,
    screenToWorld,
    syncZoomPct,
    zoomAnchoredAt,
  ]);

  const scatterNodes = () => {
    const { w, h } = sizeRef.current;
    const { simW, simH } = getSimSize(w, h);
    for (const node of nodesRef.current) {
      if (node.id === 'subject') continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 8 + Math.random() * 8;
      node.vx = Math.cos(angle) * speed;
      node.vy = Math.sin(angle) * speed;
      node.x = Math.max(70, Math.min(simW - 70, node.x + node.vx * 3));
      node.y = Math.max(40, Math.min(simH - 40, node.y + node.vy * 3));
    }
    if (prefersReduced) {
      for (let i = 0; i < 45; i++) stepPhysics(1);
    }
    drawCanvas();
  };

  const resetCamera = () => {
    panVelocityRef.current = { vx: 0, vy: 0 };
    userInteractedRef.current = false;
    const fitCam = computeFitCamera(true);
    if (
      sizeRef.current.w < COMPACT_BP &&
      Math.abs(cameraRef.current.zoom - fitCam.zoom) < 0.04
    ) {
      animateCameraTo(computeFocusCamera(selectedRef.current, getDefaultFocusZoom()));
      return;
    }
    animateCameraTo(fitCam);
  };

  // Non-touch PointerEvents (mouse/pen) keep desktop drag, hover & pan unchanged
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    cameraTargetRef.current = null;
    panVelocityRef.current = { vx: 0, vy: 0 };
    const { sx, sy } = getLocalPoint(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);

    const { x: wx, y: wy } = screenToWorld(sx, sy);
    const hit = hitTestWorld(wx, wy, 2 / cameraRef.current.zoom);
    const now = performance.now();

    if (hit) {
      prevSelectedIdRef.current = hit.id;
      onSelectEntity(hit.id);
      setDraggingId(hit.id);
      dragStateRef.current = {
        mode: 'node',
        nodeId: hit.id,
        offsetX: wx - hit.x,
        offsetY: wy - hit.y,
        startScreenX: sx,
        startScreenY: sy,
        moved: false,
        lastScreenX: sx,
        lastScreenY: sy,
        lastTime: now,
        vx: 0,
        vy: 0,
      };
    } else {
      setPanning(true);
      dragStateRef.current = {
        mode: 'pan',
        nodeId: null,
        offsetX: 0,
        offsetY: 0,
        startScreenX: sx,
        startScreenY: sy,
        moved: false,
        lastScreenX: sx,
        lastScreenY: sy,
        lastTime: now,
        vx: 0,
        vy: 0,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const { sx, sy } = getLocalPoint(e.clientX, e.clientY);
    const d = dragStateRef.current;

    if (d.mode === 'none') {
      const { x: wx, y: wy } = screenToWorld(sx, sy);
      const hit = hitTestWorld(wx, wy);
      setHoveredId(hit ? hit.id : null);
      return;
    }

    const now = performance.now();
    const dt = Math.max(4, now - d.lastTime);

    if (d.mode === 'pan') {
      userInteractedRef.current = true;
      cameraRef.current = clampCamera({
        zoom: cameraRef.current.zoom,
        panX: cameraRef.current.panX + (sx - d.lastScreenX),
        panY: cameraRef.current.panY + (sy - d.lastScreenY),
      });
      d.moved = true;
      d.lastScreenX = sx;
      d.lastScreenY = sy;
      d.lastTime = now;
      drawCanvas();
      return;
    }

    if (d.mode === 'node' && d.nodeId) {
      if (!d.moved && Math.hypot(sx - d.startScreenX, sy - d.startScreenY) < 2) {
        return;
      }
      d.moved = true;

      const node = nodesRef.current.find((n) => n.id === d.nodeId);
      if (!node) return;
      const { w, h } = sizeRef.current;
      const { simW, simH } = getSimSize(w, h);
      const ctx = canvasRef.current?.getContext('2d') ?? null;
      const geom = measureNodeBox(ctx, node, localeRef.current, boxCacheRef.current);
      const { x: wx, y: wy } = screenToWorld(sx, sy);

      d.vx = (((sx - d.lastScreenX) / cameraRef.current.zoom) / dt) * 16.67;
      d.vy = (((sy - d.lastScreenY) / cameraRef.current.zoom) / dt) * 16.67;
      d.lastScreenX = sx;
      d.lastScreenY = sy;
      d.lastTime = now;

      node.x = Math.max(geom.hw + 8, Math.min(simW - geom.hw - 8, wx - d.offsetX));
      node.y = Math.max(geom.hh + 8, Math.min(simH - geom.hh - 8, wy - d.offsetY));
      node.vx = 0;
      node.vy = 0;
      drawCanvas();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const d = dragStateRef.current;

    if (d.mode === 'node' && d.nodeId) {
      const node = nodesRef.current.find((n) => n.id === d.nodeId);
      if (d.moved && node) {
        node.vx = Math.max(-24, Math.min(24, d.vx * 1.15));
        node.vy = Math.max(-24, Math.min(24, d.vy * 1.15));
      } else if (!d.moved && sizeRef.current.w < COMPACT_BP) {
        const targetZoom = Math.min(
          MAX_ZOOM,
          Math.max(cameraRef.current.zoom, getDefaultFocusZoom())
        );
        animateCameraTo(computeFocusCamera(d.nodeId, targetZoom));
      }
    }

    d.mode = 'none';
    d.nodeId = null;
    setDraggingId(null);
    setPanning(false);
    if (prefersReduced) drawCanvas();
  };

  const canvasClass = draggingId || panning
    ? 'case-canvas is-grabbing'
    : hoveredId
      ? 'case-canvas is-hovering'
      : 'case-canvas';

  return (
    <div className="case-stage-wrap">
      <canvas
        ref={canvasRef}
        className={canvasClass}
        aria-label={copy.graphHud.canvasAria}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
        onPointerLeave={() => {
          if (dragStateRef.current.mode === 'none') setHoveredId(null);
        }}
      />

      <div className="graph-hud-controls">
        <button type="button" className="hud-btn" onClick={scatterNodes}>
          <ScatterIcon size={13} />
          <span>{copy.graphHud.scatter}</span>
        </button>
        <button type="button" className="hud-btn" onClick={resetCamera}>
          <CrosshairIcon size={13} />
          <span>{copy.graphHud.fit}</span>
        </button>
        <div className="hud-zoom-group">
          <button
            type="button"
            className="hud-btn hud-icon-btn"
            aria-label={copy.graphHud.zoomOutAria}
            onClick={() => adjustZoom(-0.15)}
          >
            <MinusIcon size={13} />
          </button>
          <span ref={zoomReadoutRef} className="mono tabular hud-zoom-pct">
            100%
          </span>
          <button
            type="button"
            className="hud-btn hud-icon-btn"
            aria-label={copy.graphHud.zoomInAria}
            onClick={() => adjustZoom(0.15)}
          >
            <PlusIcon size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
