import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Locale, WorkbenchCopy } from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import { ScatterIcon } from './Icons';

type LabTab = 'graph' | 'ledger' | 'schema';

interface EntityDef {
  id: string;
  code: string;
  name: string;
  role: Record<Locale, string>;
  turnoverPln: string;
  shortAmt: string;
  inCycle: boolean;
  homeX: number;
  homeY: number;
}

interface FlowEdge {
  id: string;
  from: string;
  to: string;
  invoiceRef: string;
  amountPln: string;
  shortPln: string;
  vatPln: string;
  flaggedCycle: boolean;
}

interface SimNode extends EntityDef {
  x: number;
  y: number;
  vx: number;
  vy: number;
  restX: number;
  restY: number;
}

const ENTITIES: EntityDef[] = [
  {
    id: 'A',
    code: 'Baltic',
    name: 'Baltic Supply Sp. z o.o.',
    role: { en: 'Origin Supplier', pl: 'Dostawca pierwotny' },
    turnoverPln: '420k PLN',
    shortAmt: '420k',
    inCycle: true,
    homeX: 0.3,
    homeY: 0.31,
  },
  {
    id: 'B',
    code: 'Vistula',
    name: 'Vistula Broker S.A.',
    role: { en: 'Missing Trader / Broker', pl: 'Pośrednik karuzelowy' },
    turnoverPln: '418.5k PLN',
    shortAmt: '418.5k',
    inCycle: true,
    homeX: 0.69,
    homeY: 0.3,
  },
  {
    id: 'C',
    code: 'Pomorze',
    name: 'Pomorze Buffer Sp. k.',
    role: { en: 'Circular Buffer', pl: 'Bufor zwrotny' },
    turnoverPln: '416.9k PLN',
    shortAmt: '416.9k',
    inCycle: true,
    homeX: 0.5,
    homeY: 0.7,
  },
  {
    id: 'D',
    code: 'Gdynia',
    name: 'Gdynia Cargo Depot',
    role: { en: 'Logistics', pl: 'Logistyka' },
    turnoverPln: '84.2k PLN',
    shortAmt: '84.2k',
    inCycle: false,
    homeX: 0.84,
    homeY: 0.66,
  },
  {
    id: 'E',
    code: 'Sopot',
    name: 'Sopot Retail Group',
    role: { en: 'End Merchant', pl: 'Odbiorca końcowy' },
    turnoverPln: '79.4k PLN',
    shortAmt: '79.4k',
    inCycle: false,
    homeX: 0.16,
    homeY: 0.67,
  },
  {
    id: 'F',
    code: 'Nordic',
    name: 'Nordic Forwarding',
    role: { en: 'Secondary Hub', pl: 'Węzeł pośredni' },
    turnoverPln: '112.0k PLN',
    shortAmt: '112k',
    inCycle: false,
    homeX: 0.5,
    homeY: 0.17,
  },
];

const EDGES: FlowEdge[] = [
  {
    id: 'e1',
    from: 'A',
    to: 'B',
    invoiceRef: 'FV/2025/091',
    amountPln: '420,000',
    shortPln: '420k',
    vatPln: '96,600',
    flaggedCycle: true,
  },
  {
    id: 'e2',
    from: 'B',
    to: 'C',
    invoiceRef: 'FV/2025/094',
    amountPln: '418,500',
    shortPln: '418.5k',
    vatPln: '96,255',
    flaggedCycle: true,
  },
  {
    id: 'e3',
    from: 'C',
    to: 'A',
    invoiceRef: 'FV/2025/098',
    amountPln: '416,900',
    shortPln: '416.9k',
    vatPln: '95,887',
    flaggedCycle: true,
  },
  {
    id: 'e4',
    from: 'B',
    to: 'D',
    invoiceRef: 'FV/2025/102',
    amountPln: '84,200',
    shortPln: '84.2k',
    vatPln: '19,366',
    flaggedCycle: false,
  },
  {
    id: 'e5',
    from: 'A',
    to: 'E',
    invoiceRef: 'FV/2025/105',
    amountPln: '79,400',
    shortPln: '79.4k',
    vatPln: '18,262',
    flaggedCycle: false,
  },
  {
    id: 'e6',
    from: 'F',
    to: 'B',
    invoiceRef: 'FV/2025/109',
    amountPln: '112,000',
    shortPln: '112k',
    vatPln: '25,760',
    flaggedCycle: false,
  },
];

const PYDANTIC_SNIPPET = `from pydantic import BaseModel, Field
from fastapi import APIRouter

class TurnoverEdge(BaseModel):
    source_id: str
    target_id: str
    amount_pln: float = Field(gt=0)
    vat_pln: float = Field(ge=0)
    cycle_score: float = Field(ge=0.0, le=1.0)

class CycleAlertResponse(BaseModel):
    cycle_path: list[str]  # ["A", "B", "C", "A"]
    total_loop_pln: float
    edges: list[TurnoverEdge]

@router.get("/api/v1/turnover/{entity_id}/cycles", response_model=list[CycleAlertResponse])
async def detect_vat_cycles(entity_id: str, min_hops: int = 3): ...`;

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.4;

function getHubMetrics(w: number) {
  const isCompact = w < 520;
  return {
    rCycle: isCompact ? 26 : 34,
    rNormal: isCompact ? 18 : 23,
    minDist: isCompact ? 86 : 138,
    pad: isCompact ? 22 : 34,
    codeFont: isCompact
      ? '700 10px "JetBrains Mono", monospace'
      : '700 11.5px "JetBrains Mono", monospace',
    valFont: isCompact
      ? '600 9.5px "Golos Text", sans-serif'
      : '600 11px "Golos Text", sans-serif',
    tagFont: isCompact
      ? '500 9px "JetBrains Mono", monospace'
      : '500 10px "JetBrains Mono", monospace',
  };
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

interface ForceGraphLabProps {
  locale: Locale;
  resolvedTheme: ResolvedTheme;
  copy: WorkbenchCopy;
  onOpenContext?: () => void;
}

export function ForceGraphLab({
  locale,
  resolvedTheme,
  copy,
  onOpenContext,
}: ForceGraphLabProps) {
  const [tab, setTab] = useState<LabTab>('graph');
  const [selectedId, setSelectedId] = useState<string>('B');
  const [isolateLoop, setIsolateLoop] = useState<boolean>(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const entityChipRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 620 });
  const cameraRef = useRef<{ zoom: number; panX: number; panY: number }>({
    zoom: 1,
    panX: 0,
    panY: 0,
  });
  const cameraTargetRef = useRef<{ zoom: number; panX: number; panY: number } | null>(null);
  const panVelocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const zoomPctRef = useRef<number>(-1);

  const nodesRef = useRef<SimNode[]>(
    ENTITIES.map((e) => ({
      ...e,
      x: e.homeX * 960,
      y: e.homeY * 620,
      restX: e.homeX * 960,
      restY: e.homeY * 620,
      vx: 0,
      vy: 0,
    }))
  );

  const dragRef = useRef<{
    id: string | null;
    offsetX: number;
    offsetY: number;
    startX: number;
    startY: number;
    moved: boolean;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
  }>({
    id: null,
    offsetX: 0,
    offsetY: 0,
    startX: 0,
    startY: 0,
    moved: false,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
  });

  const touchRef = useRef<{
    mode: 'none' | 'node' | 'pan' | 'pinch';
    nodeId: string | null;
    offsetX: number;
    offsetY: number;
    startX: number;
    startY: number;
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

  const inViewRef = useRef<boolean>(true);
  const selectedRef = useRef<string>(selectedId);
  const isolateRef = useRef<boolean>(isolateLoop);
  const themeRef = useRef<ResolvedTheme>(resolvedTheme);
  const pulsePhaseRef = useRef<number>(0);

  selectedRef.current = selectedId;
  isolateRef.current = isolateLoop;
  themeRef.current = resolvedTheme;

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const syncDataZoom = useCallback((zoom: number) => {
    const pct = Math.round(zoom * 100);
    if (pct !== zoomPctRef.current) {
      zoomPctRef.current = pct;
      canvasRef.current?.setAttribute('data-zoom', String(pct));
    }
  }, []);

  const clampCamera = useCallback((cam: { zoom: number; panX: number; panY: number }) => {
    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return cam;
    const marginX = Math.min(48, w / 3);
    const marginY = Math.min(48, h / 3);

    const minPanX = marginX - w / 2 - (w - w / 2) * cam.zoom;
    const maxPanX = w / 2 - marginX - (0 - w / 2) * cam.zoom;
    const minPanY = marginY - h / 2 - (h - h / 2) * cam.zoom;
    const maxPanY = h / 2 - marginY - (0 - h / 2) * cam.zoom;

    const panX =
      minPanX > maxPanX ? (minPanX + maxPanX) / 2 : Math.max(minPanX, Math.min(maxPanX, cam.panX));
    const panY =
      minPanY > maxPanY ? (minPanY + maxPanY) / 2 : Math.max(minPanY, Math.min(maxPanY, cam.panY));

    return { zoom: cam.zoom, panX, panY };
  }, []);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { w, h } = sizeRef.current;
    const { zoom, panX, panY } = cameraRef.current;
    return {
      x: w / 2 + (sx - w / 2 - panX) / zoom,
      y: h / 2 + (sy - h / 2 - panY) / zoom,
    };
  }, []);

  const zoomAnchoredAt = useCallback(
    (nextZoom: number, anchorSx: number, anchorSy: number) => {
      const { w, h } = sizeRef.current;
      const cur = cameraRef.current;
      if (w <= 0 || h <= 0) return { ...cur, zoom: nextZoom };
      const wx = w / 2 + (anchorSx - w / 2 - cur.panX) / cur.zoom;
      const wy = h / 2 + (anchorSy - h / 2 - cur.panY) / cur.zoom;
      return clampCamera({
        zoom: nextZoom,
        panX: anchorSx - w / 2 - (wx - w / 2) * nextZoom,
        panY: anchorSy - h / 2 - (wy - h / 2) * nextZoom,
      });
    },
    [clampCamera]
  );

  const stepPhysics = useCallback((dt: number) => {
    const { w, h } = sizeRef.current;
    const m = getHubMetrics(w);
    const nodes = nodesRef.current;
    const dragged =
      (dragRef.current.moved ? dragRef.current.id : null) ??
      (touchRef.current.mode === 'node' && touchRef.current.moved ? touchRef.current.nodeId : null);

    // 1. Repulsion between weighted hubs
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 64;
        const dist = Math.sqrt(distSq);
        if (dist < m.minDist) {
          const force = ((m.minDist - dist) / m.minDist) * 1.5;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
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

    // 2. Hooke springs along directed transaction arcs
    const restLen = Math.min(w, h) * 0.42;
    for (const edge of EDGES) {
      const a = nodes.find((n) => n.id === edge.from);
      const b = nodes.find((n) => n.id === edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stretch = dist - restLen;
      const k = 0.011;
      const fx = (dx / dist) * stretch * k * dt;
      const fy = (dy / dist) * stretch * k * dt;
      if (a.id !== dragged) {
        a.vx += fx;
        a.vy += fy;
      }
      if (b.id !== dragged) {
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    // 3. Soft settling around user-draggable rest point + clean boundary keepout
    const topSafe = 24;
    const botSafe = w <= 640 ? 28 : 98;
    for (const node of nodes) {
      if (node.id === dragged) continue;
      const r = node.inCycle ? m.rCycle : m.rNormal;
      const padX = r + m.pad;
      node.vx += (node.restX - node.x) * 0.016 * dt;
      node.vy += (node.restY - node.y) * 0.016 * dt;
      node.vx *= Math.pow(0.87, dt);
      node.vy *= Math.pow(0.87, dt);
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      if (node.x < padX) {
        node.x = padX;
        node.vx = Math.abs(node.vx) * 0.55;
      } else if (node.x > w - padX) {
        node.x = w - padX;
        node.vx = -Math.abs(node.vx) * 0.55;
      }
      if (node.y < r + topSafe) {
        node.y = r + topSafe;
        node.vy = Math.abs(node.vy) * 0.55;
      } else if (node.y > h - r - botSafe) {
        node.y = h - r - botSafe;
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
    const m = getHubMetrics(w);
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const isDark = themeRef.current === 'dark';
    const cHaloBg = isDark ? 'rgba(9, 13, 18, 0.90)' : 'rgba(241, 244, 248, 0.92)';
    const cHubFill = isDark ? '#10161f' : '#ffffff';
    const cInk = isDark ? '#f0f4f8' : '#0d1520';
    const cInkSec = isDark ? '#bcc7d4' : '#314052';
    const cInkMuted = isDark ? '#919fb2' : '#4b5b6e';
    const cAccent = isDark ? '#2dd4bf' : '#0d7466';
    const cAccentInk = isDark ? '#5eead4' : '#08574c';
    const cSignalRed = isDark ? '#f97056' : '#c23b22';
    const cSignalRedInk = isDark ? '#ff9580' : '#992612';
    const cRedGlow = isDark ? 'rgba(249, 112, 86, 0.14)' : 'rgba(194, 59, 34, 0.11)';

    const { zoom, panX, panY } = cameraRef.current;
    ctx.save();
    ctx.translate(w / 2 + panX, h / 2 + panY);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);

    const nodes = nodesRef.current;
    const isolated = isolateRef.current;
    const selected = selectedRef.current;

    // 1. Subtle radial loop highlight behind carousel triangle A-B-C
    const cycleNodes = nodes.filter((n) => n.inCycle);
    if (cycleNodes.length === 3) {
      const cx = (cycleNodes[0].x + cycleNodes[1].x + cycleNodes[2].x) / 3;
      const cy = (cycleNodes[0].y + cycleNodes[1].y + cycleNodes[2].y) / 3;
      const rad =
        Math.max(
          Math.hypot(cycleNodes[0].x - cx, cycleNodes[0].y - cy),
          Math.hypot(cycleNodes[1].x - cx, cycleNodes[1].y - cy),
          Math.hypot(cycleNodes[2].x - cx, cycleNodes[2].y - cy)
        ) + 28;
      ctx.save();
      ctx.strokeStyle = cRedGlow;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Curved directional Quadratic Bezier transaction arcs + animated volume traces
    for (let ei = 0; ei < EDGES.length; ei++) {
      const edge = EDGES[ei];
      const from = nodes.find((n) => n.id === edge.from);
      const to = nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 24) continue;

      const rFrom = (from.inCycle ? m.rCycle : m.rNormal) + 5;
      const rTo = (to.inCycle ? m.rCycle : m.rNormal) + 7;
      if (rFrom + rTo >= dist - 6) continue;

      const nx = -dy / dist;
      const ny = dx / dist;
      const bend = edge.flaggedCycle ? Math.min(42, dist * 0.18) : (ei % 2 === 0 ? 1 : -1) * Math.min(26, dist * 0.14);
      const cpx = (from.x + to.x) / 2 + nx * bend;
      const cpy = (from.y + to.y) / 2 + ny * bend;

      const aStart = Math.atan2(cpy - from.y, cpx - from.x);
      const aEnd = Math.atan2(cpy - to.y, cpx - to.x);
      const x1 = from.x + Math.cos(aStart) * rFrom;
      const y1 = from.y + Math.sin(aStart) * rFrom;
      const x2 = to.x + Math.cos(aEnd) * rTo;
      const y2 = to.y + Math.sin(aEnd) * rTo;

      const isDimmed = isolated && !edge.flaggedCycle;
      const stroke = edge.flaggedCycle
        ? cSignalRed
        : isDimmed
          ? isDark
            ? 'rgba(148,163,184,0.22)'
            : 'rgba(15,23,42,0.16)'
          : cAccent;

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = edge.flaggedCycle ? 2.8 : isDimmed ? 1.1 : 1.5;
      if (edge.flaggedCycle) {
        ctx.setLineDash([7, 5]);
        if (!prefersReduced) {
          ctx.lineDashOffset = -(pulsePhaseRef.current * 24);
        }
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tangent arrowhead at end of Bezier curve
      const tanAngle = Math.atan2(y2 - cpy, x2 - cpx);
      const headLen = edge.flaggedCycle ? 9.5 : 7;
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(tanAngle - Math.PI / 7),
        y2 - headLen * Math.sin(tanAngle - Math.PI / 7)
      );
      ctx.lineTo(
        x2 - headLen * Math.cos(tanAngle + Math.PI / 7),
        y2 - headLen * Math.sin(tanAngle + Math.PI / 7)
      );
      ctx.closePath();
      ctx.fill();

      // Animated tracer particle on curved edge
      if (!prefersReduced && (!isDimmed || !isolated)) {
        const speed = edge.flaggedCycle ? 0.56 : 0.3;
        const tPulse = (pulsePhaseRef.current * speed + ei * 0.25) % 1;
        const [px, py] = quadBezierPoint(x1, y1, cpx, cpy, x2, y2, tPulse);
        ctx.fillStyle = edge.flaggedCycle ? cSignalRed : cAccent;
        ctx.beginPath();
        ctx.arc(px, py, edge.flaggedCycle ? 3.8 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clean text-haloed PLN amount at curve midpoint (no boxed tag rectangle)
      if (!isDimmed || edge.flaggedCycle) {
        const [mx, my] = quadBezierPoint(x1, y1, cpx, cpy, x2, y2, 0.5);
        ctx.font = m.tagFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4.2;
        ctx.strokeStyle = cHaloBg;
        ctx.strokeText(edge.shortPln, mx, my);
        ctx.fillStyle = edge.flaggedCycle ? cSignalRedInk : cInkSec;
        ctx.fillText(edge.shortPln, mx, my);
      }
      ctx.restore();
    }

    // 3. Weighted Circular Financial Hubs (visually distinct from career graph shapes)
    for (const node of nodes) {
      const isSelected = node.id === selected;
      const isDimmed = isolated && !node.inCycle && !isSelected;
      const r = node.inCycle ? m.rCycle : m.rNormal;
      const border = node.inCycle
        ? cSignalRed
        : isSelected
          ? cAccent
          : isDimmed
            ? isDark
              ? 'rgba(148,163,184,0.34)'
              : 'rgba(15,23,42,0.28)'
            : cAccent;

      ctx.save();
      if (isDimmed) ctx.globalAlpha = 0.58;

      if (isSelected) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 6.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = node.inCycle
          ? isDark
            ? 'rgba(249,112,86,0.16)'
            : 'rgba(194,59,34,0.12)'
          : isDark
            ? 'rgba(45,212,191,0.15)'
            : 'rgba(13,116,102,0.12)';
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = cHubFill;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = border;
      ctx.lineWidth = node.inCycle ? 2.4 : isSelected ? 2 : 1.5;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Inner segmented arc ring for carousel suspects
      if (node.inCycle) {
        ctx.strokeStyle = isDark ? 'rgba(255,149,128,0.45)' : 'rgba(194,59,34,0.36)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r - 4.5, 0.2, Math.PI - 0.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(node.x, node.y, r - 4.5, Math.PI + 0.2, Math.PI * 2 - 0.2);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = m.codeFont;
      ctx.fillStyle = node.inCycle ? cSignalRedInk : isDimmed ? cInkMuted : cAccentInk;
      ctx.fillText(node.id, node.x, node.y - 5);

      ctx.font = m.valFont;
      ctx.fillStyle = isDimmed ? cInkSec : cInk;
      ctx.fillText(node.shortAmt, node.x, node.y + 7);

      // Clean floating company tag beneath circular hub
      ctx.font = '600 10.5px "Golos Text", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = cHaloBg;
      ctx.strokeText(node.code, node.x, node.y + r + 11);
      ctx.fillStyle = isSelected ? cInk : cInkSec;
      ctx.fillText(node.code, node.x, node.y + r + 11);

      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }, [prefersReduced]);

  const animateCameraTo = useCallback(
    (target: { zoom: number; panX: number; panY: number }) => {
      const clamped = clampCamera(target);
      if (prefersReduced) {
        cameraTargetRef.current = null;
        cameraRef.current = clamped;
        syncDataZoom(clamped.zoom);
        drawCanvas();
      } else {
        cameraTargetRef.current = clamped;
      }
    },
    [clampCamera, drawCanvas, prefersReduced, syncDataZoom]
  );

  // ResizeObserver for crisp DPR sizing + responsive home coordinates
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const oldW = sizeRef.current.w;
      const oldH = sizeRef.current.h;
      sizeRef.current = { w: rect.width, h: rect.height };
      for (const n of nodesRef.current) {
        n.x = (n.x / oldW) * rect.width;
        n.y = (n.y / oldH) * rect.height;
        n.restX = (n.restX / oldW) * rect.width;
        n.restY = (n.restY / oldH) * rect.height;
      }
      cameraRef.current = clampCamera(cameraRef.current);
      syncDataZoom(cameraRef.current.zoom);
      drawCanvas();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [clampCamera, drawCanvas, syncDataZoom, tab]);

  useLayoutEffect(() => {
    drawCanvas();
  }, [resolvedTheme, locale, selectedId, isolateLoop, drawCanvas]);

  // 60fps animation loop (pauses off-screen and on reduced motion)
  useEffect(() => {
    if (tab !== 'graph') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (prefersReduced) {
      for (let i = 0; i < 60; i++) stepPhysics(1);
      syncDataZoom(cameraRef.current.zoom);
      drawCanvas();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(now - lastTs, 40);
      lastTs = now;
      if (inViewRef.current && document.visibilityState === 'visible') {
        const dtNorm = dtMs / 16.67;
        pulsePhaseRef.current += dtMs / 1000;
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
          syncDataZoom(cameraRef.current.zoom);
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
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [tab, prefersReduced, stepPhysics, drawCanvas, clampCamera, syncDataZoom]);

  const scatterNodes = () => {
    panVelocityRef.current = { vx: 0, vy: 0 };
    animateCameraTo({ zoom: 1, panX: 0, panY: 0 });
    const { w, h } = sizeRef.current;
    const m = getHubMetrics(w);
    for (const node of nodesRef.current) {
      node.restX = 72 + Math.random() * Math.max(80, w - 144);
      node.restY = 92 + Math.random() * Math.max(80, h - 190);
      const angle = Math.random() * Math.PI * 2;
      const speed = 7 + Math.random() * 6;
      node.vx = Math.cos(angle) * speed;
      node.vy = Math.sin(angle) * speed;
      const r = node.inCycle ? m.rCycle : m.rNormal;
      node.x = Math.max(r + m.pad, Math.min(w - r - m.pad, node.x + node.vx * 2));
      node.y = Math.max(r + 68, Math.min(h - r - 84, node.y + node.vy * 2));
    }
    if (prefersReduced) {
      for (const n of nodesRef.current) {
        n.x = n.restX;
        n.y = n.restY;
      }
      for (let i = 0; i < 45; i++) stepPhysics(1);
    }
    drawCanvas();
  };

  const adjustVatZoom = useCallback(
    (delta: number) => {
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const { w, h } = sizeRef.current;
      const cur = cameraRef.current;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((cur.zoom + delta).toFixed(2))));
      const nextCam =
        nextZoom <= 1.01
          ? { zoom: nextZoom, panX: 0, panY: 0 }
          : zoomAnchoredAt(nextZoom, w / 2, h / 2);
      cameraRef.current = nextCam;
      syncDataZoom(nextZoom);
      drawCanvas();
    },
    [drawCanvas, syncDataZoom, zoomAnchoredAt]
  );

  const resetVatCamera = useCallback(() => {
    panVelocityRef.current = { vx: 0, vy: 0 };
    animateCameraTo({ zoom: 1, panX: 0, panY: 0 });
  }, [animateCameraTo]);

  const getCanvasPoint = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const hitTestNode = useCallback((px: number, py: number, slop = 0) => {
    const m = getHubMetrics(sizeRef.current.w);
    const nodes = nodesRef.current;
    let best: SimNode | null = null;
    let bestDistSq = Infinity;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = (n.inCycle ? m.rCycle : m.rNormal) + 6 + slop;
      const d2 = (px - n.x) * (px - n.x) + (py - n.y) * (py - n.y);
      if (d2 <= r * r && d2 < bestDistSq) {
        bestDistSq = d2;
        best = n;
      }
    }
    return best;
  }, []);

  // Native non-passive multi-touch pinch-zoom, 2->1 pan handoff & wheel zoom
  useEffect(() => {
    if (tab !== 'graph') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    zoomPctRef.current = -1;
    syncDataZoom(cameraRef.current.zoom);

    const triggerDoubleTap = (sx: number, sy: number) => {
      lastTapRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const cur = cameraRef.current;
      if (cur.zoom >= 1.45) {
        animateCameraTo({ zoom: 1, panX: 0, panY: 0 });
      } else {
        const nextZoom = Math.min(2.1, Math.max(1.5, cur.zoom * 1.7));
        animateCameraTo(zoomAnchoredAt(nextZoom, sx, sy));
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const ts = touchRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
        canvas.dataset.swipeAllow = '0';
        const p0 = getCanvasPoint(e.touches[0].clientX, e.touches[0].clientY);
        const p1 = getCanvasPoint(e.touches[1].clientX, e.touches[1].clientY);
        ts.mode = 'pinch';
        ts.nodeId = null;
        ts.moved = true;
        ts.becamePinch = true;
        ts.pinchDist = Math.max(8, Math.hypot(p1.x - p0.x, p1.y - p0.y));
        ts.pinchMx = (p0.x + p1.x) / 2;
        ts.pinchMy = (p0.y + p1.y) / 2;
        ts.vx = 0;
        ts.vy = 0;
        return;
      }

      if (e.touches.length === 1) {
        const pt = getCanvasPoint(e.touches[0].clientX, e.touches[0].clientY);
        const wpt = screenToWorld(pt.x, pt.y);
        const slop = 10 / cameraRef.current.zoom;
        const hit = hitTestNode(wpt.x, wpt.y, slop);

        ts.startX = pt.x;
        ts.startY = pt.y;
        ts.lastX = pt.x;
        ts.lastY = pt.y;
        ts.lastTime = now;
        ts.moved = false;
        ts.becamePinch = false;
        ts.vx = 0;
        ts.vy = 0;

        if (hit) {
          ts.mode = 'node';
          ts.nodeId = hit.id;
          ts.offsetX = wpt.x - hit.x;
          ts.offsetY = wpt.y - hit.y;
          canvas.dataset.swipeAllow = '0';
        } else {
          ts.mode = 'pan';
          ts.nodeId = null;
          const isMobile = window.innerWidth <= 900;
          const clientX = e.touches[0].clientX;
          const isEdge = clientX <= 36 || clientX >= window.innerWidth - 36;
          const atRestZoom = cameraRef.current.zoom <= 1.02;
          canvas.dataset.swipeAllow = isMobile && (isEdge || atRestZoom) ? '1' : '0';
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const ts = touchRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
        canvas.dataset.swipeAllow = '0';
        const p0 = getCanvasPoint(e.touches[0].clientX, e.touches[0].clientY);
        const p1 = getCanvasPoint(e.touches[1].clientX, e.touches[1].clientY);
        const dist = Math.max(8, Math.hypot(p1.x - p0.x, p1.y - p0.y));
        const mx = (p0.x + p1.x) / 2;
        const my = (p0.y + p1.y) / 2;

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
        const cur = cameraRef.current;
        const rawZoom = cur.zoom * (dist / ts.pinchDist);
        let nextZoom = rawZoom;
        if (rawZoom > MAX_ZOOM) {
          nextZoom = Math.min(MAX_ZOOM * 1.15, MAX_ZOOM + (rawZoom - MAX_ZOOM) * 0.25);
        } else if (rawZoom < MIN_ZOOM) {
          nextZoom = Math.max(MIN_ZOOM * 0.85, MIN_ZOOM - (MIN_ZOOM - rawZoom) * 0.25);
        }

        const wx = w / 2 + (ts.pinchMx - w / 2 - cur.panX) / cur.zoom;
        const wy = h / 2 + (ts.pinchMy - h / 2 - cur.panY) / cur.zoom;
        cameraRef.current = clampCamera({
          zoom: nextZoom,
          panX: mx - w / 2 - (wx - w / 2) * nextZoom,
          panY: my - h / 2 - (wy - h / 2) * nextZoom,
        });
        syncDataZoom(nextZoom);
        ts.pinchDist = dist;
        ts.pinchMx = mx;
        ts.pinchMy = my;
        drawCanvas();
        return;
      }

      if (e.touches.length === 1) {
        const pt = getCanvasPoint(e.touches[0].clientX, e.touches[0].clientY);
        const dt = Math.max(4, now - ts.lastTime);

        if (ts.mode === 'pan') {
          if (!ts.moved && Math.hypot(pt.x - ts.startX, pt.y - ts.startY) < 6) {
            return;
          }
          if (
            canvas.dataset.swipeAllow === '1' &&
            cameraRef.current.zoom > 1.02 &&
            Math.abs(pt.x - ts.startX) > Math.abs(pt.y - ts.startY) * 1.15
          ) {
            ts.lastX = pt.x;
            ts.lastY = pt.y;
            ts.lastTime = now;
            return;
          }
          ts.moved = true;
          if (cameraRef.current.zoom <= 1.02) {
            ts.lastX = pt.x;
            ts.lastY = pt.y;
            ts.lastTime = now;
            return;
          }
          canvas.dataset.swipeAllow = '0';
          const dx = pt.x - ts.lastX;
          const dy = pt.y - ts.lastY;
          cameraRef.current = clampCamera({
            zoom: cameraRef.current.zoom,
            panX: cameraRef.current.panX + dx,
            panY: cameraRef.current.panY + dy,
          });
          const instVx = (dx / dt) * 16.67;
          const instVy = (dy / dt) * 16.67;
          ts.vx = ts.vx * 0.6 + instVx * 0.4;
          ts.vy = ts.vy * 0.6 + instVy * 0.4;
          ts.lastX = pt.x;
          ts.lastY = pt.y;
          ts.lastTime = now;
          drawCanvas();
          return;
        }

        if (ts.mode === 'node' && ts.nodeId) {
          if (!ts.moved) {
            if (Math.hypot(pt.x - ts.startX, pt.y - ts.startY) < 8) {
              return;
            }
            ts.moved = true;
            setSelectedId(ts.nodeId);
          }
          const node = nodesRef.current.find((n) => n.id === ts.nodeId);
          if (!node) return;
          const { w, h } = sizeRef.current;
          const wpt = screenToWorld(pt.x, pt.y);
          const m = getHubMetrics(w);
          const r = node.inCycle ? m.rCycle : m.rNormal;

          ts.vx = (((pt.x - ts.lastX) / cameraRef.current.zoom) / dt) * 16.67;
          ts.vy = (((pt.y - ts.lastY) / cameraRef.current.zoom) / dt) * 16.67;
          ts.lastX = pt.x;
          ts.lastY = pt.y;
          ts.lastTime = now;

          node.x = Math.max(r + m.pad, Math.min(w - r - m.pad, wpt.x - ts.offsetX));
          node.y = Math.max(r + 24, Math.min(h - r - (w <= 640 ? 28 : 98), wpt.y - ts.offsetY));
          node.restX = node.x;
          node.restY = node.y;
          node.vx = 0;
          node.vy = 0;
          drawCanvas();
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const ts = touchRef.current;
      const now = performance.now();

      if (ts.mode === 'pinch') {
        if (e.touches.length >= 2) {
          const p0 = getCanvasPoint(e.touches[0].clientX, e.touches[0].clientY);
          const p1 = getCanvasPoint(e.touches[1].clientX, e.touches[1].clientY);
          ts.pinchDist = Math.max(8, Math.hypot(p1.x - p0.x, p1.y - p0.y));
          ts.pinchMx = (p0.x + p1.x) / 2;
          ts.pinchMy = (p0.y + p1.y) / 2;
          return;
        }
        if (e.touches.length === 1) {
          const pt = getCanvasPoint(e.touches[0].clientX, e.touches[0].clientY);
          ts.mode = 'pan';
          ts.nodeId = null;
          ts.startX = pt.x;
          ts.startY = pt.y;
          ts.lastX = pt.x;
          ts.lastY = pt.y;
          ts.lastTime = now;
          ts.moved = true;
          ts.vx = 0;
          ts.vy = 0;
          return;
        }

        ts.mode = 'none';
        ts.nodeId = null;
        const curZ = cameraRef.current.zoom;
        if (curZ > MAX_ZOOM || curZ < MIN_ZOOM) {
          const clampedZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, curZ));
          const target = zoomAnchoredAt(clampedZ, ts.pinchMx, ts.pinchMy);
          animateCameraTo(clampedZ <= 1.01 ? { zoom: clampedZ, panX: 0, panY: 0 } : target);
        } else if (curZ <= 1.01) {
          animateCameraTo({ zoom: curZ, panX: 0, panY: 0 });
        }
        if (prefersReduced) drawCanvas();
        return;
      }

      if (e.touches.length === 0) {
        if (ts.mode === 'node' && ts.nodeId) {
          const node = nodesRef.current.find((n) => n.id === ts.nodeId);
          if (ts.moved && node) {
            node.restX = node.x;
            node.restY = node.y;
            node.vx = Math.max(-22, Math.min(22, ts.vx * 1.15));
            node.vy = Math.max(-22, Math.min(22, ts.vy * 1.15));
          } else if (!ts.becamePinch) {
            const prevTap = lastTapRef.current;
            if (
              prevTap &&
              now - prevTap.time < 300 &&
              Math.hypot(ts.startX - prevTap.sx, ts.startY - prevTap.sy) < 32
            ) {
              triggerDoubleTap(ts.startX, ts.startY);
            } else {
              lastTapRef.current = { time: now, sx: ts.startX, sy: ts.startY };
              setSelectedId(ts.nodeId);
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
              triggerDoubleTap(ts.startX, ts.startY);
            } else {
              lastTapRef.current = { time: now, sx: ts.startX, sy: ts.startY };
            }
          } else if (ts.moved && !prefersReduced && Math.hypot(ts.vx, ts.vy) > 3.5) {
            panVelocityRef.current = {
              vx: Math.max(-24, Math.min(24, ts.vx)),
              vy: Math.max(-24, Math.min(24, ts.vy)),
            };
          }
        }

        const curZ = cameraRef.current.zoom;
        if (curZ > MAX_ZOOM || curZ < MIN_ZOOM) {
          const clampedZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, curZ));
          animateCameraTo(zoomAnchoredAt(clampedZ, ts.lastX, ts.lastY));
        } else if (curZ <= 1.01 && (cameraRef.current.panX !== 0 || cameraRef.current.panY !== 0)) {
          animateCameraTo({ zoom: curZ, panX: 0, panY: 0 });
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
      cameraTargetRef.current = null;
      panVelocityRef.current = { vx: 0, vy: 0 };
      const pt = getCanvasPoint(e.clientX, e.clientY);
      const cur = cameraRef.current;
      const nextZoom = e.ctrlKey
        ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cur.zoom * Math.exp(-e.deltaY * 0.01)))
        : Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((cur.zoom + (e.deltaY > 0 ? -0.1 : 0.1)).toFixed(2))));
      const nextCam =
        nextZoom <= 1.01
          ? { zoom: nextZoom, panX: 0, panY: 0 }
          : zoomAnchoredAt(nextZoom, pt.x, pt.y);
      cameraRef.current = nextCam;
      syncDataZoom(nextZoom);
      drawCanvas();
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
    tab,
    animateCameraTo,
    clampCamera,
    drawCanvas,
    getCanvasPoint,
    hitTestNode,
    prefersReduced,
    screenToWorld,
    syncDataZoom,
    zoomAnchoredAt,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    cameraTargetRef.current = null;
    panVelocityRef.current = { vx: 0, vy: 0 };
    const pt = getCanvasPoint(e.clientX, e.clientY);
    const wpt = screenToWorld(pt.x, pt.y);
    const hit = hitTestNode(wpt.x, wpt.y, 4);
    if (!hit) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedId(hit.id);
    setDraggingId(hit.id);
    const now = performance.now();
    dragRef.current = {
      id: hit.id,
      offsetX: wpt.x - hit.x,
      offsetY: wpt.y - hit.y,
      startX: pt.x,
      startY: pt.y,
      moved: false,
      lastX: pt.x,
      lastY: pt.y,
      lastTime: now,
      vx: 0,
      vy: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const drag = dragRef.current;
    if (!drag.id) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (!drag.moved && Math.hypot(pt.x - drag.startX, pt.y - drag.startY) < 2) {
      return;
    }
    drag.moved = true;

    const node = nodesRef.current.find((n) => n.id === drag.id);
    if (!node) return;

    const { w, h } = sizeRef.current;
    const now = performance.now();
    const dt = Math.max(4, now - drag.lastTime);

    drag.vx = (((pt.x - drag.lastX) / cameraRef.current.zoom) / dt) * 16.67;
    drag.vy = (((pt.y - drag.lastY) / cameraRef.current.zoom) / dt) * 16.67;
    drag.lastX = pt.x;
    drag.lastY = pt.y;
    drag.lastTime = now;

    const wpt = screenToWorld(pt.x, pt.y);
    const m = getHubMetrics(w);
    const r = node.inCycle ? m.rCycle : m.rNormal;
    node.x = Math.max(r + m.pad, Math.min(w - r - m.pad, wpt.x - drag.offsetX));
    node.y = Math.max(r + 24, Math.min(h - r - (w <= 640 ? 28 : 98), wpt.y - drag.offsetY));
    node.restX = node.x;
    node.restY = node.y;
    node.vx = 0;
    node.vy = 0;
    drawCanvas();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const drag = dragRef.current;
    if (!drag.id) return;
    const node = nodesRef.current.find((n) => n.id === drag.id);
    if (drag.moved && node) {
      node.restX = node.x;
      node.restY = node.y;
      node.vx = Math.max(-22, Math.min(22, drag.vx * 1.15));
      node.vy = Math.max(-22, Math.min(22, drag.vy * 1.15));
    }
    dragRef.current.id = null;
    dragRef.current.moved = false;
    setDraggingId(null);
    if (prefersReduced) {
      drawCanvas();
    }
  };

  const resetTabCameraState = () => {
    cameraTargetRef.current = null;
    panVelocityRef.current = { vx: 0, vy: 0 };
    cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    zoomPctRef.current = -1;
  };

  const switchTab = (nextTab: LabTab) => {
    if (nextTab === tab) return;
    resetTabCameraState();
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    if (!doc.startViewTransition || prefersReduced) {
      setTab(nextTab);
      requestAnimationFrame(() => stageRef.current?.focus({ preventScroll: true }));
      return;
    }
    const vt = doc.startViewTransition(() => {
      flushSync(() => setTab(nextTab));
    });
    vt.finished.finally(() => {
      stageRef.current?.focus({ preventScroll: true });
    });
  };

  const tabOrder: LabTab[] = ['graph', 'ledger', 'schema'];
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const idx = tabOrder.indexOf(tab);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabOrder.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabOrder.length) % tabOrder.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabOrder.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const targetTab = tabOrder[nextIdx];
      resetTabCameraState();
      setTab(targetTab);
      requestAnimationFrame(() => tabButtonRefs.current[nextIdx]?.focus());
    }
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const curIdx = Math.max(
      0,
      ENTITIES.findIndex((item) => item.id === selectedId)
    );
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (curIdx + 1) % ENTITIES.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (curIdx - 1 + ENTITIES.length) % ENTITIES.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = ENTITIES.length - 1;
    } else if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'l') {
      e.preventDefault();
      setIsolateLoop((v) => !v);
      return;
    } else if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      scatterNodes();
      return;
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      adjustVatZoom(0.2);
      return;
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      adjustVatZoom(-0.2);
      return;
    } else if (e.key === '0') {
      e.preventDefault();
      resetVatCamera();
      return;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      setSelectedId(ENTITIES[nextIdx].id);
    }
  };

  const handleEntityStripKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const activeEl = document.activeElement;
    const curIdx = ENTITIES.findIndex((ent) => entityChipRefs.current[ent.id] === activeEl);
    if (curIdx < 0) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (curIdx + 1) % ENTITIES.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (curIdx - 1 + ENTITIES.length) % ENTITIES.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = ENTITIES.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      entityChipRefs.current[ENTITIES[nextIdx].id]?.focus();
    }
  };

  const selectedEntity = ENTITIES.find((e) => e.id === selectedId) ?? ENTITIES[0];

  return (
    <div className="vat-exhibit">
      <div className="exhibit-top-dock">
        <div className="exhibit-left-cluster">
          <div
            className="tab-group"
            role="tablist"
            aria-label={locale === 'en' ? 'Inspector view' : 'Widok inspektora'}
            onKeyDown={handleTabKeyDown}
          >
            <button
              id="vat-tab-graph"
              ref={(el) => {
                tabButtonRefs.current[0] = el;
              }}
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={tab === 'graph'}
              aria-controls="vat-stage-panel"
              tabIndex={tab === 'graph' ? 0 : -1}
              onClick={() => switchTab('graph')}
            >
              <span className="tab-label-full">{locale === 'en' ? 'Flow Graph' : 'Graf przepływów'}</span>
              <span className="tab-label-compact">{locale === 'en' ? 'Graph' : 'Graf'}</span>
            </button>
            <button
              id="vat-tab-ledger"
              ref={(el) => {
                tabButtonRefs.current[1] = el;
              }}
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={tab === 'ledger'}
              aria-controls="vat-stage-panel"
              tabIndex={tab === 'ledger' ? 0 : -1}
              onClick={() => switchTab('ledger')}
            >
              {locale === 'en' ? 'Ledger' : 'Tabela'}
            </button>
            <button
              id="vat-tab-schema"
              ref={(el) => {
                tabButtonRefs.current[2] = el;
              }}
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={tab === 'schema'}
              aria-controls="vat-stage-panel"
              tabIndex={tab === 'schema' ? 0 : -1}
              onClick={() => switchTab('schema')}
            >
              FastAPI
            </button>
          </div>

          <span className="synthetic-badge mono">
            {locale === 'en' ? 'Synthetic demo data' : 'Dane przykładowe'}
          </span>
        </div>

        <div className="physics-actions">
          {tab === 'graph' && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={scatterNodes}
            >
              <ScatterIcon size={14} />
              <span>{copy.graphHud.scatter}</span>
            </button>
          )}
          <button
            type="button"
            className="toggle-loop-btn"
            aria-pressed={isolateLoop}
            onClick={() => setIsolateLoop((v) => !v)}
          >
            {isolateLoop
              ? locale === 'en'
                ? 'Loop: A→B→C→A'
                : 'Cykl: A→B→C→A'
              : locale === 'en'
                ? 'All Flows'
                : 'Wszystkie'}
          </button>
          {onOpenContext && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={onOpenContext}
            >
              {copy.inspector.labContextBtn}
            </button>
          )}
        </div>
      </div>

      <div
        id="vat-stage-panel"
        ref={stageRef}
        className={tab === 'graph' ? 'vat-stage is-canvas' : 'vat-stage is-editorial'}
        role="tabpanel"
        aria-labelledby={`vat-tab-${tab}`}
        tabIndex={-1}
      >
        {tab === 'graph' && (
          <div className="force-canvas-wrap">
            <canvas
              ref={canvasRef}
              className={draggingId ? 'force-canvas dragging' : 'force-canvas'}
              tabIndex={0}
              onKeyDown={handleCanvasKeyDown}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onLostPointerCapture={handlePointerUp}
              aria-label={
                locale === 'en'
                  ? 'Interactive financial turnover graph; drag nodes, or use arrow keys to cycle entities, Space to toggle loop, +/- to zoom, and 0 to reset'
                  : 'Interaktywny graf przepływów finansowych; przeciągaj węzły lub użyj strzałek do wyboru podmiotu, Spacji do przełączenia pętli, +/- do zoomu i 0 do resetu'
              }
            />

            <div className="vat-bottom-dock">
              <div
                className="entity-strip"
                role="group"
                aria-label={locale === 'en' ? 'Entities' : 'Podmioty'}
                onKeyDown={handleEntityStripKeyDown}
              >
                {ENTITIES.map((ent) => (
                  <button
                    key={ent.id}
                    ref={(el) => {
                      entityChipRefs.current[ent.id] = el;
                    }}
                    type="button"
                    className={ent.inCycle ? 'entity-chip cycle' : 'entity-chip'}
                    aria-pressed={ent.id === selectedId}
                    onClick={() => setSelectedId(ent.id)}
                  >
                    <span className="entity-chip-dot" aria-hidden="true" />
                    <span className="entity-chip-id">{ent.id}</span>
                    <span className="entity-chip-sep" aria-hidden="true"> · </span>
                    <span className="entity-chip-code">{ent.code}</span>
                  </button>
                ))}
              </div>

              <div className="specimen-readout">
                <div className="specimen-readout-main">
                  <span className="specimen-inspector-title">
                    {selectedEntity.id}: {selectedEntity.name}
                  </span>
                  <span className="specimen-inspector-meta tabular">
                    <span className="specimen-meta-sep" aria-hidden="true"> · </span>
                    {selectedEntity.role[locale]} · {selectedEntity.turnoverPln}
                  </span>
                </div>
                <span
                  className={
                    selectedEntity.inCycle ? 'specimen-status is-loop mono' : 'specimen-status mono'
                  }
                >
                  {selectedEntity.inCycle
                    ? locale === 'en'
                      ? 'Loop A→B→C→A'
                      : 'Pętla A→B→C→A'
                    : locale === 'en'
                      ? 'No loop'
                      : 'Bez pętli'}
                </span>
              </div>
            </div>
          </div>
        )}

        {tab === 'ledger' && (
          <div className="vat-editorial-scroll">
            <div className="vat-editorial-card">
              <div
                className="ledger-table-wrap"
                role="region"
                tabIndex={0}
                aria-label={
                  locale === 'en'
                    ? 'Sample invoice flows modeling a VAT carousel loop'
                    : 'Przykładowe przepływy faktur modelujące pętlę VAT'
                }
              >
                <table className="ledger-table">
                  <caption className="sr-only">
                    {locale === 'en'
                      ? 'Sample invoice flows modeling a VAT carousel loop'
                      : 'Przykładowe przepływy faktur modelujące pętlę VAT'}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{locale === 'en' ? 'Invoice' : 'Faktura'}</th>
                      <th scope="col">{locale === 'en' ? 'Flow' : 'Przepływ'}</th>
                      <th scope="col">{locale === 'en' ? 'Net (PLN)' : 'Netto (PLN)'}</th>
                      <th scope="col">VAT 23%</th>
                      <th scope="col">{locale === 'en' ? 'Status' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {EDGES.map((edge) => {
                      const active = edge.from === selectedId || edge.to === selectedId;
                      return (
                        <tr
                          key={edge.id}
                          className={edge.flaggedCycle && isolateLoop ? 'ledger-row-cycle' : undefined}
                          onClick={() => setSelectedId(edge.from)}
                          style={{ fontWeight: active ? 700 : 400 }}
                        >
                          <td className="mono tabular">{edge.invoiceRef}</td>
                          <td className="mono">
                            <button
                              type="button"
                              className="table-entity-trigger ledger-row-trigger"
                              aria-pressed={active}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(edge.from);
                              }}
                            >
                              {edge.from} → {edge.to}
                            </button>
                          </td>
                          <td className="mono tabular">{edge.amountPln}</td>
                          <td className="mono tabular">{edge.vatPln}</td>
                          <td className="mono">
                            {edge.flaggedCycle
                              ? locale === 'en'
                                ? 'Loop A-B-C'
                                : 'Pętla A-B-C'
                              : 'OK'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'schema' && (
          <div className="vat-editorial-scroll">
            <div className="vat-editorial-card">
              <div
                className="schema-wrap"
                role="region"
                tabIndex={0}
                aria-label={
                  locale === 'en'
                    ? 'FastAPI and Pydantic cycle response schema'
                    : 'Schemat FastAPI i Pydantic dla wykrywania cykli'
                }
              >
                <pre className="schema-pre">
                  <code>{PYDANTIC_SNIPPET}</code>
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
