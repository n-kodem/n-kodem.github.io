import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  GRAPH_EDGES,
  GRAPH_ENTITIES,
  countCategoryRecords,
  type CategoryLens,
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
  restX: number;
  restY: number;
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
  category: CategoryLens;
  onChangeCategory: (cat: CategoryLens) => void;
  selectedId: string;
  inspectorOpen: boolean;
  onSelectEntity: (id: string) => void;
  onDismissInspector: () => void;
  onInteract: () => void;
}

const DESKTOP_BP = 900;
const COMPACT_BP = 640;
const MIN_WORLD_W = 580;
const MIN_WORLD_H = 440;
const MAX_ZOOM = 2.6;
const CAREER_CHAIN_EDGES = new Set(['e-sanders-intern', 'e-intern-dev', 'e-dev-24']);

// Asymmetric desktop rest coordinates keep the top-left hero zone completely open
// and lay out the career path left-to-right: Sanders (2021) -> Ambii KWP (02.2023) -> OSINT (07.2023) -> VAT & APIs (2024-25)
const DESKTOP_HOME: Record<string, [number, number]> = {
  subject: [0.63, 0.48],
  'sanders-2021': [0.46, 0.25],
  'ambii-2023-intern': [0.6, 0.17],
  'ambii-2023-dev': [0.77, 0.2],
  'ambii-2024': [0.87, 0.38],
  'edu-ug': [0.88, 0.57],
  'edu-wsb': [0.76, 0.67],
  'cert-training': [0.85, 0.78],
  'contact-node': [0.72, 0.84],
  'edu-tech': [0.59, 0.72],
  'proj-school-suite': [0.47, 0.84],
  'proj-ure': [0.32, 0.79],
  'proj-melodia': [0.21, 0.68],
  'proj-edziennik': [0.15, 0.53],
  'proj-gol': [0.43, 0.5],
};

// Centered balanced coordinates for narrow tablets & mobile so fitCamera shows all 15 unclipped
const COMPACT_HOME: Record<string, [number, number]> = {
  subject: [0.5, 0.48],
  'contact-node': [0.13, 0.14],
  'sanders-2021': [0.31, 0.22],
  'ambii-2023-intern': [0.49, 0.12],
  'ambii-2023-dev': [0.71, 0.17],
  'ambii-2024': [0.84, 0.35],
  'edu-ug': [0.85, 0.56],
  'cert-training': [0.8, 0.76],
  'edu-wsb': [0.65, 0.64],
  'edu-tech': [0.55, 0.82],
  'proj-school-suite': [0.35, 0.86],
  'proj-ure': [0.16, 0.76],
  'proj-melodia': [0.14, 0.6],
  'proj-gol': [0.27, 0.47],
  'proj-edziennik': [0.14, 0.34],
};

function getHomeCoords(id: string, simW: number): [number, number] {
  const map = simW >= DESKTOP_BP ? DESKTOP_HOME : COMPACT_HOME;
  return map[id] ?? [0.5, 0.5];
}

function getSimSize(w: number, h: number) {
  return { simW: Math.max(w, MIN_WORLD_W), simH: Math.max(h, MIN_WORLD_H) };
}

function getViewportClass(w: number, h: number): ViewportClass {
  if (w < COMPACT_BP) return 'compact';
  if (w < DESKTOP_BP || h < MIN_WORLD_H) return 'medium';
  return 'desktop';
}

function getNodeRadius(entity: GraphEntity): number {
  if (entity.category === 'subject') return 25;
  if (entity.id === 'sanders-2021') return 11;
  if (entity.id === 'ambii-2023-intern') return 13.5;
  if (entity.id === 'ambii-2023-dev') return 16.5;
  if (entity.id === 'ambii-2024') return 21;
  if (entity.weight === 3) return 21;
  if (entity.weight === 2) return 15;
  return 11;
}

function measureNodeExtent(
  ctx: CanvasRenderingContext2D | null,
  node: GraphEntity,
  locale: Locale,
  cache: Map<string, { r: number; labelHW: number; totalTop: number; totalBottom: number }>
) {
  const key = `${locale}:${node.id}`;
  let cached = cache.get(key);
  if (!cached) {
    const r = getNodeRadius(node);
    const isTier3 = node.weight === 3;
    const font = isTier3
      ? '700 12.5px "Bricolage Grotesque", sans-serif'
      : '600 11px "Golos Text", sans-serif';
    const label = node.shortLabel[locale];
    let textW = label.length * 6.5;
    if (ctx) {
      ctx.save();
      ctx.font = font;
      textW = ctx.measureText(label).width;
      ctx.restore();
    }
    const labelHW = Math.max(r + 6, Math.ceil(textW / 2) + 8);
    cached = {
      r,
      labelHW,
      totalTop: r + 8,
      totalBottom: r + 26,
    };
    if (ctx) cache.set(key, cached);
  }
  return cached;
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

function quadBezierPoint(
  x1: number,
  y1: number,
  cpx: number,
  cpy: number,
  x2: number,
  y2: number,
  t: number
): [number, number] {
  const inv = 1 - t;
  return [
    inv * inv * x1 + 2 * inv * t * cpx + t * t * x2,
    inv * inv * y1 + 2 * inv * t * cpy + t * t * y2,
  ];
}

export function CaseGraphCanvas({
  locale,
  resolvedTheme,
  copy,
  visibleIds,
  category,
  onChangeCategory,
  selectedId,
  inspectorOpen,
  onSelectEntity,
  onDismissInspector,
  onInteract,
}: CaseGraphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const lensBtnRefs = useRef<Partial<Record<CategoryLens, HTMLButtonElement | null>>>({});

  const sizeRef = useRef<{ w: number; h: number }>({ w: 1200, h: 780 });
  const prevRectRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const cameraTargetRef = useRef<CameraState | null>(null);
  const panVelocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const zoomPctRef = useRef(-1);
  const initializedRef = useRef(false);
  const userInteractedRef = useRef(false);
  const viewportClassRef = useRef<ViewportClass | null>(null);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [keyboardFocusId, setKeyboardFocusId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);

  const nodesRef = useRef<SimNode[]>(
    GRAPH_ENTITIES.map((e) => {
      const [hx, hy] = getHomeCoords(e.id, 1200);
      return {
        ...e,
        x: hx * 1200,
        y: hy * 780,
        vx: 0,
        vy: 0,
        restX: hx * 1200,
        restY: hy * 780,
      };
    })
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
    mode: 'none' | 'node' | 'pan' | 'pinch' | 'pan-or-swipe' | 'yield';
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
  const inspectorOpenRef = useRef(inspectorOpen);
  const hoveredRef = useRef(hoveredId);
  const keyboardFocusRef = useRef(keyboardFocusId);
  const themeRef = useRef(resolvedTheme);
  const localeRef = useRef(locale);
  const onSelectEntityRef = useRef(onSelectEntity);
  const onDismissInspectorRef = useRef(onDismissInspector);
  const onInteractRef = useRef(onInteract);
  const phaseRef = useRef(0);
  const extentCacheRef = useRef<
    Map<string, { r: number; labelHW: number; totalTop: number; totalBottom: number }>
  >(new Map());

  visibleRef.current = visibleIds;
  selectedRef.current = selectedId;
  inspectorOpenRef.current = inspectorOpen;
  hoveredRef.current = hoveredId;
  keyboardFocusRef.current = keyboardFocusId;
  themeRef.current = resolvedTheme;
  localeRef.current = locale;
  onSelectEntityRef.current = onSelectEntity;
  onDismissInspectorRef.current = onDismissInspector;
  onInteractRef.current = onInteract;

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
      const ext = measureNodeExtent(ctx, n, activeLoc, extentCacheRef.current);
      if (n.x - ext.labelHW < minX) minX = n.x - ext.labelHW;
      if (n.x + ext.labelHW > maxX) maxX = n.x + ext.labelHW;
      if (n.y - ext.totalTop < minY) minY = n.y - ext.totalTop;
      if (n.y + ext.totalBottom > maxY) maxY = n.y + ext.totalBottom;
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
      if (!preferVisible && w >= DESKTOP_BP && h >= MIN_WORLD_H) {
        return { zoom: 1, panX: 0, panY: 0 };
      }
      const allNodes = nodesRef.current;
      const visible = visibleRef.current;
      const targetNodes =
        preferVisible && visible.size > 0 && visible.size < allNodes.length
          ? allNodes.filter((n) => visible.has(n.id))
          : allNodes;
      const bounds = getNodesBounds(targetNodes);
      const boxW = Math.max(140, bounds.maxX - bounds.minX);
      const boxH = Math.max(100, bounds.maxY - bounds.minY);
      const padX = w < 540 ? 14 : 28;
      const padTop = w < 540 ? 12 : 24;
      const padBot = w >= DESKTOP_BP ? 62 : 16;
      const fitZoom = Math.max(
        0.42,
        Math.min(1, (w - padX * 2) / boxW, (h - padTop - padBot) / boxH)
      );
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      const desiredScreenCy = padTop + (h - padTop - padBot) / 2;
      return clampCamera({
        zoom: fitZoom,
        panX: (simW / 2 - cx) * fitZoom,
        panY: desiredScreenCy - h / 2 + (simH / 2 - cy) * fitZoom,
      });
    },
    [clampCamera, getNodesBounds]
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

    // 1. Soft label & shape clearance prevents collisions across languages
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const extA = measureNodeExtent(ctx, a, activeLoc, extentCacheRef.current);
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const extB = measureNodeExtent(ctx, b, activeLoc, extentCacheRef.current);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reqX = extA.labelHW + extB.labelHW + 6;
        const reqY = extA.totalBottom + extB.totalTop + 6;
        const overlapX = reqX - Math.abs(dx);
        const overlapY = reqY - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          const sx = dx === 0 ? 1 : Math.sign(dx);
          const sy = dy === 0 ? 1 : Math.sign(dy);
          let fx = 0;
          let fy = 0;
          if (overlapX < overlapY * 1.25) {
            fx = sx * Math.min(overlapX * 0.14, 1.8);
          } else {
            fy = sy * Math.min(overlapY * 0.16, 1.8);
          }
          if (a.id !== dragged) {
            a.vx -= fx * dt;
            a.vy -= fy * dt;
          }
          if (b.id !== dragged) {
            b.vx += fx * dt;
            b.vy += fy * dt;
          }
        }
      }
    }

    // 2. Subtle semantic edge coupling
    const targetLen = Math.min(simW, simH) * 0.25;
    for (const edge of GRAPH_EDGES) {
      const a = nodes.find((n) => n.id === edge.from);
      const b = nodes.find((n) => n.id === edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stretch = dist - targetLen;
      const fx = (dx / dist) * stretch * 0.004 * dt;
      const fy = (dy / dist) * stretch * 0.004 * dt;
      if (a.id !== dragged && a.id !== 'subject') {
        a.vx += fx;
        a.vy += fy;
      }
      if (b.id !== dragged && b.id !== 'subject') {
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    // 3. Soft settling around user-repositionable restX/restY + smooth wall bounce
    const safeBotMargin = simW >= DESKTOP_BP ? 74 : 32;
    for (const node of nodes) {
      if (node.id === dragged) continue;
      const ext = measureNodeExtent(ctx, node, activeLoc, extentCacheRef.current);
      node.vx += (node.restX - node.x) * 0.014 * dt;
      node.vy += (node.restY - node.y) * 0.014 * dt;
      node.vx *= Math.pow(0.87, dt);
      node.vy *= Math.pow(0.87, dt);
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      const padX = ext.labelHW + 8;
      const padTop = simW >= DESKTOP_BP ? Math.max(ext.totalTop + 8, 76) : ext.totalTop + 8;
      const padBot = safeBotMargin;
      if (node.x < padX) {
        node.x = padX;
        node.vx = Math.abs(node.vx) * 0.5;
      } else if (node.x > simW - padX) {
        node.x = simW - padX;
        node.vx = -Math.abs(node.vx) * 0.5;
      }
      if (node.y < padTop) {
        node.y = padTop;
        node.vy = Math.abs(node.vy) * 0.5;
      } else if (node.y > simH - padBot) {
        node.y = simH - padBot;
        node.vy = -Math.abs(node.vy) * 0.5;
      }
      node.restX = Math.max(padX, Math.min(simW - padX, node.restX));
      node.restY = Math.max(padTop, Math.min(simH - padBot, node.restY));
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
    const cHaloBg = isDark ? 'rgba(9, 13, 18, 0.90)' : 'rgba(241, 244, 248, 0.92)';
    const cInk = isDark ? '#f0f4f8' : '#0d1520';
    const cInkSec = isDark ? '#bcc7d4' : '#314052';
    const cInkMuted = isDark ? '#919fb2' : '#4b5b6e';
    const cAccent = isDark ? '#2dd4bf' : '#0d7466';
    const cAccentInk = isDark ? '#5eead4' : '#08574c';
    const cAccentSoft = isDark ? 'rgba(45, 212, 191, 0.16)' : 'rgba(13, 116, 102, 0.13)';
    const cOrbit = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.07)';
    const cEdgeDim = isDark ? 'rgba(148, 163, 184, 0.20)' : 'rgba(15, 23, 42, 0.15)';
    const cFillSolid = isDark ? '#10161f' : '#ffffff';

    ctx.save();
    ctx.scale(dpr, dpr);
    // Clear transparent so AmbientLifeCanvas breathes cleanly beneath
    ctx.clearRect(0, 0, w, h);

    const { zoom, panX, panY } = cameraRef.current;
    ctx.save();
    ctx.translate(w / 2 + panX, h / 2 + panY);
    ctx.scale(zoom, zoom);
    ctx.translate(-simW / 2, -simH / 2);

    const visible = visibleRef.current;
    const selected = selectedRef.current;
    const open = inspectorOpenRef.current;
    const hovered = hoveredRef.current;
    const kFocus = keyboardFocusRef.current;
    const activeLoc = localeRef.current;
    const nodes = nodesRef.current;
    const subjectNode = nodes.find((n) => n.id === 'subject');
    const activeFocusId = kFocus ?? hovered ?? (open ? selected : null);

    // 1. Subtle harmonic orbital field centered on subject nucleus
    if (subjectNode) {
      const baseR = Math.min(simW, simH) * 0.23;
      ctx.save();
      ctx.strokeStyle = cOrbit;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      for (const mult of [1, 1.72]) {
        ctx.beginPath();
        ctx.arc(subjectNode.x, subjectNode.y, baseR * mult, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    const measured = nodes.map((n) => ({
      node: n,
      ext: measureNodeExtent(ctx, n, activeLoc, extentCacheRef.current),
    }));

    const pendingAnnotations: Array<{ x: number; y: number; txt: string; tw: number }> = [];

    // 2. Curved Quadratic Bezier Edges + Traveling Signal Pulses
    for (let i = 0; i < GRAPH_EDGES.length; i++) {
      const edge = GRAPH_EDGES[i];
      const from = nodes.find((n) => n.id === edge.from);
      const to = nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;

      const bothActive = visible.has(from.id) && visible.has(to.id);
      const isFocusedEdge = Boolean(
        activeFocusId && (edge.from === activeFocusId || edge.to === activeFocusId)
      );

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 28) continue;

      const rFrom = getNodeRadius(from) + 5;
      const rTo = getNodeRadius(to) + 5;
      if (rFrom + rTo >= dist - 6) continue;

      const nx = -dy / dist;
      const ny = dx / dist;
      const bend = (i % 2 === 0 ? 1 : -1) * Math.min(34, dist * 0.15);
      const cpx = (from.x + to.x) / 2 + nx * bend;
      const cpy = (from.y + to.y) / 2 + ny * bend;

      const aStart = Math.atan2(cpy - from.y, cpx - from.x);
      const aEnd = Math.atan2(cpy - to.y, cpx - to.x);
      const x1 = from.x + Math.cos(aStart) * rFrom;
      const y1 = from.y + Math.sin(aStart) * rFrom;
      const x2 = to.x + Math.cos(aEnd) * rTo;
      const y2 = to.y + Math.sin(aEnd) * rTo;

      const isCareerEdge = CAREER_CHAIN_EDGES.has(edge.id);
      const careerStroke = isDark ? 'rgba(45, 212, 191, 0.42)' : 'rgba(13, 116, 102, 0.38)';
      const edgeStroke =
        isFocusedEdge && bothActive
          ? cAccent
          : isCareerEdge && bothActive
            ? careerStroke
            : cEdgeDim;

      ctx.save();
      if (!bothActive) {
        ctx.globalAlpha = 0.25;
      }
      ctx.strokeStyle = edgeStroke;
      ctx.lineWidth = isFocusedEdge && bothActive ? 1.85 : isCareerEdge && bothActive ? 1.35 : 1.05;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
      ctx.stroke();

      // Chronological progression arrowheads along the career chain (Sanders -> Ambii)
      if (isCareerEdge && bothActive) {
        const tanAng = Math.atan2(y2 - cpy, x2 - cpx);
        const headLen = isFocusedEdge ? 7.5 : 6.5;
        ctx.fillStyle = edgeStroke;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(tanAng - Math.PI / 7),
          y2 - headLen * Math.sin(tanAng - Math.PI / 7)
        );
        ctx.lineTo(
          x2 - headLen * Math.cos(tanAng + Math.PI / 7),
          y2 - headLen * Math.sin(tanAng + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      }

      // Traveling directional particle along active focused arcs
      if (!prefersReduced && bothActive && isFocusedEdge) {
        const tp = (phaseRef.current * 0.48 + i * 0.21) % 1;
        const [px, py] = quadBezierPoint(x1, y1, cpx, cpy, x2, y2, tp);
        ctx.fillStyle = cAccent;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Frameless edge annotation ONLY when actively hovering/inspecting a specific node
      if (
        bothActive &&
        isFocusedEdge &&
        activeFocusId &&
        activeFocusId !== 'subject' &&
        zoom >= 0.68 &&
        dist > 110
      ) {
        const txt = edge.relation[activeLoc];
        ctx.font = '500 9px "JetBrains Mono", monospace';
        const tw = ctx.measureText(txt).width + 8;
        const [mx, my] = quadBezierPoint(x1, y1, cpx, cpy, x2, y2, 0.5);
        const ax1 = mx - tw / 2;
        const ax2 = mx + tw / 2;
        const ay1 = my - 8;
        const ay2 = my + 8;

        const hitsNode = measured.some(({ node: n, ext }) =>
          rectsIntersect(
            ax1,
            ay1,
            ax2,
            ay2,
            n.x - ext.labelHW,
            n.y - ext.totalTop,
            n.x + ext.labelHW,
            n.y + ext.totalBottom
          )
        );
        const hitsAnn = pendingAnnotations.some((p) =>
          rectsIntersect(ax1, ay1, ax2, ay2, p.x - p.tw / 2, p.y - 8, p.x + p.tw / 2, p.y + 8)
        );

        if (!hitsNode && !hitsAnn) {
          pendingAnnotations.push({ x: mx, y: my, txt, tw });
        }
      }

      ctx.restore();
    }

    // 3. Draw Mass- & Geometry-Differentiated Abstract Nodes + Frameless Labels
    const ordered = [...nodes].sort((a, b) => {
      const aHot = a.id === hovered || a.id === kFocus || (open && a.id === selected) ? 1 : 0;
      const bHot = b.id === hovered || b.id === kFocus || (open && b.id === selected) ? 1 : 0;
      return aHot - bHot;
    });

    const rot = prefersReduced ? 0 : phaseRef.current * 0.14;

    for (const node of ordered) {
      const isVisible = visible.has(node.id);
      const isSelected = open && node.id === selected;
      const isHovered = node.id === hovered;
      const isKFocus = node.id === kFocus;
      const isHot = isSelected || isHovered || isKFocus;
      const r = getNodeRadius(node);
      const label = node.shortLabel[activeLoc];
      const cat: EntityCategory = node.category;
      const isTier3 = node.weight === 3;

      ctx.save();
      if (!isVisible) {
        ctx.globalAlpha = node.id === 'subject' ? 0.65 : 0.24;
      }

      // Soft outer resonance ring on hovered/selected node
      if (isHot) {
        ctx.strokeStyle = cAccent;
        ctx.lineWidth = isKFocus ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 6.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = cAccentSoft;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distinct abstract geometry per semantic role (zero box cards!)
      if (cat === 'subject') {
        // Gravitational central nucleus: outer harmonic ring + 4 ticks + solid verdigris core
        ctx.strokeStyle = cAccent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.55)' : 'rgba(13, 116, 102, 0.45)';
        ctx.lineWidth = 1.25;
        for (let k = 0; k < 4; k++) {
          const ang = rot + (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(node.x + Math.cos(ang) * (r - 5), node.y + Math.sin(ang) * (r - 5));
          ctx.lineTo(node.x + Math.cos(ang) * (r + 3), node.y + Math.sin(ang) * (r + 3));
          ctx.stroke();
        }

        ctx.fillStyle = cFillSolid;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r - 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = cAccent;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 8.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (cat === 'commercial') {
        // Weighted solid verdigris orb + orbital ring
        ctx.fillStyle = cFillSolid;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = cAccent;
        ctx.lineWidth = node.weight === 3 ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = isSelected ? cAccentInk : cAccent;
        ctx.beginPath();
        ctx.arc(node.x, node.y, Math.max(4.5, r * 0.42), 0, Math.PI * 2);
        ctx.fill();

        // Ambii 2024 Flagship: inner 3-arc carousel motif linking visually to VAT Sim
        if (node.id === 'ambii-2024') {
          ctx.strokeStyle = isDark ? '#5eead4' : '#08574c';
          ctx.lineWidth = 1.4;
          for (let k = 0; k < 3; k++) {
            const a0 = rot * 1.5 + (k * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r - 5, a0, a0 + Math.PI * 0.42);
            ctx.stroke();
          }
        }
      } else if (cat === 'project') {
        // Precision hexagon (smaller dashed outline for 2021 archive)
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = -Math.PI / 2 + (k * Math.PI) / 3;
          const vx = node.x + Math.cos(ang) * r;
          const vy = node.y + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();

        ctx.fillStyle = cFillSolid;
        ctx.fill();
        ctx.strokeStyle = isHot ? cAccent : cInkSec;
        ctx.lineWidth = node.weight === 3 ? 2.1 : 1.45;
        if (node.id === 'proj-edziennik') {
          ctx.setLineDash([3, 3]);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (node.id === 'proj-gol') {
          // Miniature 7-hex Game of Life glyph inside live node
          const mr = 3.2;
          const offsets: Array<[number, number]> = [
            [0, 0],
            [7.2, 0],
            [-7.2, 0],
            [3.6, -6.2],
            [-3.6, -6.2],
            [3.6, 6.2],
            [-3.6, 6.2],
          ];
          offsets.forEach(([ox, oy], idx) => {
            ctx.fillStyle = idx % 2 === 0 ? cAccent : cInkSec;
            ctx.beginPath();
            ctx.arc(node.x + ox, node.y + oy, mr, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (node.id === 'proj-melodia') {
          // Radial audio wave glyph
          ctx.strokeStyle = cInkSec;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(node.x, node.y, 8.5, -0.7, 0.7);
          ctx.stroke();
        } else {
          ctx.fillStyle = isHot ? cAccent : cInkMuted;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (cat === 'education') {
        // Hollow double-contour architectural diamond
        ctx.beginPath();
        ctx.moveTo(node.x, node.y - r);
        ctx.lineTo(node.x + r, node.y);
        ctx.lineTo(node.x, node.y + r);
        ctx.lineTo(node.x - r, node.y);
        ctx.closePath();

        ctx.fillStyle = cFillSolid;
        ctx.fill();
        ctx.strokeStyle = isHot ? cAccent : cInkMuted;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const ir = r * 0.46;
        ctx.beginPath();
        ctx.moveTo(node.x, node.y - ir);
        ctx.lineTo(node.x + ir, node.y);
        ctx.lineTo(node.x, node.y + ir);
        ctx.lineTo(node.x - ir, node.y);
        ctx.closePath();
        ctx.fillStyle = isHot ? cAccent : cInkSec;
        ctx.fill();
      } else {
        // Dispatch / Contact beacon: center point + dual signal arcs
        ctx.fillStyle = cFillSolid;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isHot ? cAccent : cInkMuted;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, -0.65, 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, Math.PI - 0.65, Math.PI + 0.65);
        ctx.stroke();

        ctx.fillStyle = isHot ? cAccent : cInkSec;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Frameless floating label below shape with crisp halo stroke
      ctx.font = isTier3
        ? '700 12.5px "Bricolage Grotesque", sans-serif'
        : '600 11px "Golos Text", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = cHaloBg;
      const labelY = node.y + r + 5;
      ctx.strokeText(label, node.x, labelY);
      ctx.fillStyle = isHot ? cAccentInk : node.weight === 1 && !isVisible ? cInkMuted : cInk;
      ctx.fillText(label, node.x, labelY);

      // Show period subtitle inline ONLY on focused/hovered/selected node
      if (isHot && zoom >= 0.65) {
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = cHaloBg;
        ctx.strokeText(node.period[activeLoc], node.x, labelY + 15);
        ctx.fillStyle = cInkMuted;
        ctx.fillText(node.period[activeLoc], node.x, labelY + 15);
      }

      ctx.restore();
    }

    // 4. Frameless active edge annotations in open space
    for (const ann of pendingAnnotations) {
      ctx.save();
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = cHaloBg;
      ctx.strokeText(ann.txt, ann.x, ann.y);
      ctx.fillStyle = cAccentInk;
      ctx.fillText(ann.txt, ann.x, ann.y);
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

  // ResizeObserver keeps DPR sharp and transitions cleanly between desktop and compact layouts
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

      const crossedDesktopThreshold =
        prevClass !== null &&
        ((prevClass === 'desktop' && nextClass !== 'desktop') ||
          (prevClass !== 'desktop' && nextClass === 'desktop'));

      if (!initializedRef.current || crossedDesktopThreshold) {
        for (const n of nodesRef.current) {
          const [hx, hy] = getHomeCoords(n.id, nextSimW);
          n.x = hx * nextSimW;
          n.y = hy * nextSimH;
          n.restX = n.x;
          n.restY = n.y;
          n.vx = 0;
          n.vy = 0;
        }
        for (let i = 0; i < 45; i++) stepPhysics(1);

        const initialCam = computeFitCamera(false);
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
          n.restX = (n.restX / oldSimW) * nextSimW;
          n.restY = (n.restY / oldSimH) * nextSimH;
        }
        for (let i = 0; i < 20; i++) stepPhysics(1);

        const shouldResetCamera =
          prevClass !== nextClass ||
          (!userInteractedRef.current &&
            widthChangedSignificantly &&
            (nextClass === 'compact' || nextClass === 'medium'));

        if (shouldResetCamera) {
          const nextCam = computeFitCamera(false);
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
  }, [clampCamera, computeFitCamera, drawCanvas, stepPhysics, syncZoomPct]);

  // Clear extent measurement cache once fonts load
  useEffect(() => {
    let cancelled = false;
    const refreshAfterFonts = () => {
      if (cancelled) return;
      extentCacheRef.current.clear();
      for (let i = 0; i < 12; i++) stepPhysics(1);
      if (initializedRef.current) {
        const cls = getViewportClass(sizeRef.current.w, sizeRef.current.h);
        if (
          cls !== 'desktop' &&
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

  // Redraw synchronously on theme/locale/filter/selection/focus updates
  useLayoutEffect(() => {
    extentCacheRef.current.clear();
    drawCanvas();
  }, [resolvedTheme, locale, visibleIds, selectedId, inspectorOpen, hoveredId, keyboardFocusId, drawCanvas]);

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
        phaseRef.current += dtMs / 1000;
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
    let best: SimNode | null = null;
    let bestDistSq = Infinity;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const ext = measureNodeExtent(ctx, n, localeRef.current, extentCacheRef.current);
      const hitR = ext.r + 8 + touchSlop;
      const inShape = Math.hypot(wx - n.x, wy - n.y) <= hitR;
      const inLabel =
        wx >= n.x - ext.labelHW - touchSlop * 0.5 &&
        wx <= n.x + ext.labelHW + touchSlop * 0.5 &&
        wy >= n.y &&
        wy <= n.y + ext.totalBottom + touchSlop * 0.5;
      if (inShape || inLabel) {
        const d2 = (wx - n.x) * (wx - n.x) + (wy - n.y) * (wy - n.y);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          best = n;
        }
      }
    }
    return best;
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
      onInteractRef.current();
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

  // Native non-passive touch, Safari gesture & Ctrl/scroll-wheel listeners for Google-Maps pinch-zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const triggerDoubleTapZoom = (sx: number, sy: number) => {
      lastTapRef.current = null;
      userInteractedRef.current = true;
      onInteractRef.current();
      panVelocityRef.current = { vx: 0, vy: 0 };
      const cur = cameraRef.current;
      if (cur.zoom >= 1.45) {
        userInteractedRef.current = false;
        animateCameraTo(computeFitCamera(false));
      } else {
        const targetZoom = Math.min(2.2, Math.max(1.5, cur.zoom * 1.6));
        animateCameraTo(zoomAnchoredAt(targetZoom, sx, sy));
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      onInteractRef.current();
      const ts = touchStateRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
        canvas.dataset.swipeAllow = '0';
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
          canvas.dataset.swipeAllow = '0';
        } else {
          const isMobile = window.innerWidth <= 900;
          const clientX = e.touches[0].clientX;
          const isEdge = clientX <= 36 || clientX >= window.innerWidth - 36;
          const atFitZoom = cameraRef.current.zoom <= computeFitCamera(false).zoom + 0.045;
          if (isMobile && (isEdge || atFitZoom)) {
            ts.mode = 'pan-or-swipe';
            canvas.dataset.swipeAllow = '1';
          } else {
            ts.mode = 'pan';
            canvas.dataset.swipeAllow = '0';
          }
          ts.nodeId = null;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const ts = touchStateRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
        canvas.dataset.swipeAllow = '0';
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

        if (ts.mode === 'yield') {
          return;
        }

        if (ts.mode === 'pan-or-swipe') {
          const dxTotal = sx - ts.startX;
          const dyTotal = sy - ts.startY;
          if (Math.hypot(dxTotal, dyTotal) < 8) {
            return;
          }
          if (Math.abs(dxTotal) > Math.abs(dyTotal) * 1.15) {
            ts.mode = 'yield';
            ts.moved = true;
            return;
          }
          ts.mode = 'pan';
          canvas.dataset.swipeAllow = '0';
        }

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
          }

          const node = nodesRef.current.find((n) => n.id === ts.nodeId);
          if (!node) return;
          const { w, h } = sizeRef.current;
          const { simW, simH } = getSimSize(w, h);
          const ctx = canvasRef.current?.getContext('2d') ?? null;
          const ext = measureNodeExtent(ctx, node, localeRef.current, extentCacheRef.current);
          const { x: wx, y: wy } = screenToWorld(sx, sy);

          ts.vx = (((sx - ts.lastX) / cameraRef.current.zoom) / dt) * 16.67;
          ts.vy = (((sy - ts.lastY) / cameraRef.current.zoom) / dt) * 16.67;
          ts.lastX = sx;
          ts.lastY = sy;
          ts.lastTime = now;

          node.x = Math.max(ext.labelHW + 8, Math.min(simW - ext.labelHW - 8, wx - ts.offsetX));
          node.y = Math.max(ext.totalTop + 8, Math.min(simH - 34, wy - ts.offsetY));
          node.restX = node.x;
          node.restY = node.y;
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
            node.restX = node.x;
            node.restY = node.y;
            node.vx = Math.max(-20, Math.min(20, ts.vx));
            node.vy = Math.max(-20, Math.min(20, ts.vy));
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
              onSelectEntityRef.current(ts.nodeId);
            }
          }
        } else if (ts.mode === 'yield') {
          // App handles horizontal tab swipe across mobile viewports
        } else if (ts.mode === 'pan' || ts.mode === 'pan-or-swipe') {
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
              if (inspectorOpenRef.current) onDismissInspectorRef.current();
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
    drawCanvas,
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
    onInteract();
    const minX = simW >= DESKTOP_BP ? simW * 0.34 : 60;
    const maxX = simW - 64;
    const minY = 56;
    const maxY = simH - 56;

    for (const node of nodesRef.current) {
      if (node.id === 'subject') continue;
      node.restX = minX + Math.random() * (maxX - minX);
      node.restY = minY + Math.random() * (maxY - minY);
      const angle = Math.random() * Math.PI * 2;
      const speed = 7 + Math.random() * 6;
      node.vx = Math.cos(angle) * speed;
      node.vy = Math.sin(angle) * speed;
    }
    if (prefersReduced) {
      for (const node of nodesRef.current) {
        node.x = node.restX;
        node.y = node.restY;
      }
      for (let i = 0; i < 45; i++) stepPhysics(1);
    }
    drawCanvas();
  };

  const resetCamera = () => {
    panVelocityRef.current = { vx: 0, vy: 0 };
    userInteractedRef.current = false;
    const { w, h } = sizeRef.current;
    const { simW, simH } = getSimSize(w, h);
    for (const n of nodesRef.current) {
      const [hx, hy] = getHomeCoords(n.id, simW);
      n.restX = hx * simW;
      n.restY = hy * simH;
      if (prefersReduced) {
        n.x = n.restX;
        n.y = n.restY;
      }
    }
    if (prefersReduced) {
      for (let i = 0; i < 40; i++) stepPhysics(1);
    }
    animateCameraTo(computeFitCamera(false));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    cameraTargetRef.current = null;
    panVelocityRef.current = { vx: 0, vy: 0 };
    onInteract();
    const { sx, sy } = getLocalPoint(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);

    const { x: wx, y: wy } = screenToWorld(sx, sy);
    const hit = hitTestWorld(wx, wy, 4 / cameraRef.current.zoom);
    const now = performance.now();

    if (hit) {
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
      if (!d.moved && Math.hypot(sx - d.startScreenX, sy - d.startScreenY) < 4) {
        return;
      }
      d.moved = true;
      userInteractedRef.current = true;
      cameraRef.current = clampCamera({
        zoom: cameraRef.current.zoom,
        panX: cameraRef.current.panX + (sx - d.lastScreenX),
        panY: cameraRef.current.panY + (sy - d.lastScreenY),
      });
      d.lastScreenX = sx;
      d.lastScreenY = sy;
      d.lastTime = now;
      drawCanvas();
      return;
    }

    if (d.mode === 'node' && d.nodeId) {
      if (!d.moved && Math.hypot(sx - d.startScreenX, sy - d.startScreenY) < 4) {
        return;
      }
      d.moved = true;

      const node = nodesRef.current.find((n) => n.id === d.nodeId);
      if (!node) return;
      const { w, h } = sizeRef.current;
      const { simW, simH } = getSimSize(w, h);
      const ctx = canvasRef.current?.getContext('2d') ?? null;
      const ext = measureNodeExtent(ctx, node, localeRef.current, extentCacheRef.current);
      const { x: wx, y: wy } = screenToWorld(sx, sy);

      d.vx = (((sx - d.lastScreenX) / cameraRef.current.zoom) / dt) * 16.67;
      d.vy = (((sy - d.lastScreenY) / cameraRef.current.zoom) / dt) * 16.67;
      d.lastScreenX = sx;
      d.lastScreenY = sy;
      d.lastTime = now;

      node.x = Math.max(ext.labelHW + 8, Math.min(simW - ext.labelHW - 8, wx - d.offsetX));
      node.y = Math.max(ext.totalTop + 8, Math.min(simH - 34, wy - d.offsetY));
      node.restX = node.x;
      node.restY = node.y;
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
        node.restX = node.x;
        node.restY = node.y;
        node.vx = Math.max(-20, Math.min(20, d.vx));
        node.vy = Math.max(-20, Math.min(20, d.vy));
      } else if (!d.moved) {
        onSelectEntity(d.nodeId);
      }
    } else if (d.mode === 'pan' && !d.moved && inspectorOpenRef.current) {
      onDismissInspector();
    }

    d.mode = 'none';
    d.nodeId = null;
    setDraggingId(null);
    setPanning(false);
    if (prefersReduced) drawCanvas();
  };

  const accessibleNodes = useMemo(
    () => GRAPH_ENTITIES.filter((e) => visibleIds.has(e.id)),
    [visibleIds]
  );

  const panNodeIntoView = useCallback(
    (nodeId: string) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node) return;
      const { w, h } = sizeRef.current;
      if (w <= 0 || h <= 0) return;
      const { simW, simH } = getSimSize(w, h);
      const { zoom, panX, panY } = cameraRef.current;
      const sx = w / 2 + (node.x - simW / 2) * zoom + panX;
      const sy = h / 2 + (node.y - simH / 2) * zoom + panY;
      if (sx < 36 || sx > w - 36 || sy < 56 || sy > h - 56) {
        animateCameraTo({
          zoom,
          panX: (simW / 2 - node.x) * zoom,
          panY: (simH / 2 - node.y) * zoom,
        });
      }
    },
    [animateCameraTo]
  );

  const handleListboxFocus = () => {
    if (accessibleNodes.length === 0) return;
    const currentVisible = accessibleNodes.find((e) => e.id === selectedId);
    setKeyboardFocusId(currentVisible ? currentVisible.id : accessibleNodes[0].id);
  };

  const handleListboxKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (accessibleNodes.length === 0) return;

    if (e.shiftKey && e.key.startsWith('Arrow')) {
      e.preventDefault();
      onInteract();
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const step = 64;
      const dx = e.key === 'ArrowRight' ? -step : e.key === 'ArrowLeft' ? step : 0;
      const dy = e.key === 'ArrowDown' ? -step : e.key === 'ArrowUp' ? step : 0;
      cameraRef.current = clampCamera({
        zoom: cameraRef.current.zoom,
        panX: cameraRef.current.panX + dx,
        panY: cameraRef.current.panY + dy,
      });
      userInteractedRef.current = true;
      drawCanvas();
      return;
    }

    const curId = keyboardFocusId ?? accessibleNodes[0].id;
    const curIdx = Math.max(
      0,
      accessibleNodes.findIndex((item) => item.id === curId)
    );
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (curIdx + 1) % accessibleNodes.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (curIdx - 1 + accessibleNodes.length) % accessibleNodes.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = accessibleNodes.length - 1;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectEntity(curId);
      return;
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      adjustZoom(0.15);
      return;
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      adjustZoom(-0.15);
      return;
    } else if (e.key === '0') {
      e.preventDefault();
      resetCamera();
      return;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = accessibleNodes[nextIdx];
      if (target) {
        setKeyboardFocusId(target.id);
        panNodeIntoView(target.id);
      }
    }
  };

  const canvasClass = draggingId || panning
    ? 'case-canvas is-grabbing'
    : hoveredId
      ? 'case-canvas is-hovering'
      : 'case-canvas';

  const lensOrder: CategoryLens[] = ['all', 'commercial', 'project', 'education'];
  const visibleRecordCount = useMemo(
    () =>
      GRAPH_ENTITIES.filter(
        (e) => e.id !== 'subject' && e.id !== 'contact-node' && visibleIds.has(e.id)
      ).length,
    [visibleIds]
  );

  const handleLensGroupKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const activeEl = document.activeElement;
    const curIdx = lensOrder.findIndex((k) => lensBtnRefs.current[k] === activeEl);
    if (curIdx < 0) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (curIdx + 1) % lensOrder.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (curIdx - 1 + lensOrder.length) % lensOrder.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = lensOrder.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      lensBtnRefs.current[lensOrder[nextIdx]]?.focus();
    }
  };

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

      {/* Composite ARIA listbox gives single-Tab entry + Arrow traversal + canvas ring */}
      <div
        className="graph-k11y-listbox"
        role="listbox"
        tabIndex={0}
        aria-label={copy.graphHud.keyboardHint}
        aria-activedescendant={keyboardFocusId ? `k11y-opt-${keyboardFocusId}` : undefined}
        onFocus={handleListboxFocus}
        onBlur={() => setKeyboardFocusId(null)}
        onKeyDown={handleListboxKeyDown}
      >
        {accessibleNodes.map((ent) => (
          <div
            key={ent.id}
            id={`k11y-opt-${ent.id}`}
            role="option"
            aria-selected={ent.id === (keyboardFocusId ?? selectedId)}
            className="sr-only"
          >
            {ent.shortLabel[locale]} ({ent.code[locale]}, {ent.period[locale]})
          </div>
        ))}
      </div>

      {/* Compact Floating Bottom-Left Lens Bar + Geometric Legend */}
      <div className="graph-lens-dock">
        <div
          className="lens-pills"
          role="group"
          aria-label={copy.lenses.ariaLabel}
          onKeyDown={handleLensGroupKeyDown}
        >
          {lensOrder.map((lensKey) => {
            const active = category === lensKey;
            const count = countCategoryRecords(lensKey);
            return (
              <button
                key={lensKey}
                ref={(el) => {
                  lensBtnRefs.current[lensKey] = el;
                }}
                type="button"
                className="lens-pill"
                aria-pressed={active}
                onClick={() => {
                  onInteract();
                  onChangeCategory(lensKey);
                }}
              >
                <span className={`lens-shape lens-shape-${lensKey}`} aria-hidden="true" />
                <span>{copy.lenses.categories[lensKey]}</span>
                <span className="lens-count mono tabular">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="sr-only" role="status" aria-live="polite">
          {copy.lenses.announcedPrefix} {visibleRecordCount}
        </div>
      </div>

      {/* Compact Floating Bottom-Right Viewport HUD */}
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
