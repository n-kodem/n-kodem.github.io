import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Locale } from '../data/graphModel';
import type { ResolvedTheme } from '../hooks/useTheme';
import { ScatterIcon } from './Icons';

type LabTab = 'graph' | 'ledger' | 'schema';

interface EntityDef {
  id: string;
  code: string;
  name: string;
  role: Record<Locale, string>;
  turnoverPln: string;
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
  vatPln: string;
  flaggedCycle: boolean;
}

interface SimNode extends EntityDef {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const ENTITIES: EntityDef[] = [
  {
    id: 'A',
    code: 'Baltic',
    name: 'Baltic Supply Sp. z o.o.',
    role: { en: 'Origin Supplier', pl: 'Dostawca pierwotny' },
    turnoverPln: '420k PLN',
    inCycle: true,
    homeX: 0.25,
    homeY: 0.28,
  },
  {
    id: 'B',
    code: 'Vistula',
    name: 'Vistula Broker S.A.',
    role: { en: 'Missing Trader / Broker', pl: 'Pośrednik karuzelowy' },
    turnoverPln: '418.5k PLN',
    inCycle: true,
    homeX: 0.72,
    homeY: 0.27,
  },
  {
    id: 'C',
    code: 'Pomorze',
    name: 'Pomorze Buffer Sp. k.',
    role: { en: 'Circular Buffer', pl: 'Bufor zwrotny' },
    turnoverPln: '416.9k PLN',
    inCycle: true,
    homeX: 0.48,
    homeY: 0.72,
  },
  {
    id: 'D',
    code: 'Gdynia',
    name: 'Gdynia Cargo Depot',
    role: { en: 'Logistics', pl: 'Logistyka' },
    turnoverPln: '84.2k PLN',
    inCycle: false,
    homeX: 0.85,
    homeY: 0.73,
  },
  {
    id: 'E',
    code: 'Sopot',
    name: 'Sopot Retail Group',
    role: { en: 'End Merchant', pl: 'Odbiorca końcowy' },
    turnoverPln: '79.4k PLN',
    inCycle: false,
    homeX: 0.14,
    homeY: 0.75,
  },
  {
    id: 'F',
    code: 'Nordic',
    name: 'Nordic Forwarding',
    role: { en: 'Secondary Hub', pl: 'Węzeł pośredni' },
    turnoverPln: '112.0k PLN',
    inCycle: false,
    homeX: 0.49,
    homeY: 0.16,
  },
];

const EDGES: FlowEdge[] = [
  {
    id: 'e1',
    from: 'A',
    to: 'B',
    invoiceRef: 'FV/2025/091',
    amountPln: '420,000',
    vatPln: '96,600',
    flaggedCycle: true,
  },
  {
    id: 'e2',
    from: 'B',
    to: 'C',
    invoiceRef: 'FV/2025/094',
    amountPln: '418,500',
    vatPln: '96,255',
    flaggedCycle: true,
  },
  {
    id: 'e3',
    from: 'C',
    to: 'A',
    invoiceRef: 'FV/2025/098',
    amountPln: '416,900',
    vatPln: '95,887',
    flaggedCycle: true,
  },
  {
    id: 'e4',
    from: 'B',
    to: 'D',
    invoiceRef: 'FV/2025/102',
    amountPln: '84,200',
    vatPln: '19,366',
    flaggedCycle: false,
  },
  {
    id: 'e5',
    from: 'A',
    to: 'E',
    invoiceRef: 'FV/2025/105',
    amountPln: '79,400',
    vatPln: '18,262',
    flaggedCycle: false,
  },
  {
    id: 'e6',
    from: 'F',
    to: 'B',
    invoiceRef: 'FV/2025/109',
    amountPln: '112,000',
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

function getNodeMetrics(w: number) {
  if (w < 460) {
    return {
      hw: 40,
      hh: 17,
      minDist: 88,
      pad: 6,
      monoFont: '500 8px "JetBrains Mono", monospace',
      valFont: '600 9px "Golos Text", sans-serif',
      tagFont: '500 8px "JetBrains Mono", monospace',
      dyTop: 6,
      dyBot: 6,
    };
  }
  return {
    hw: 54,
    hh: 21,
    minDist: 138,
    pad: 10,
    monoFont: '500 9.5px "JetBrains Mono", monospace',
    valFont: '600 10.5px "Golos Text", sans-serif',
    tagFont: '500 9.5px "JetBrains Mono", monospace',
    dyTop: 7,
    dyBot: 8,
  };
}

interface ForceGraphLabProps {
  locale: Locale;
  resolvedTheme: ResolvedTheme;
}

export function ForceGraphLab({ locale, resolvedTheme }: ForceGraphLabProps) {
  const [tab, setTab] = useState<LabTab>('graph');
  const [selectedId, setSelectedId] = useState<string>('B');
  const [isolateLoop, setIsolateLoop] = useState<boolean>(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 640, h: 310 });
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
      x: e.homeX * 640,
      y: e.homeY * 310,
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
    const m = getNodeMetrics(w);
    const nodes = nodesRef.current;
    const dragged =
      (dragRef.current.moved ? dragRef.current.id : null) ??
      (touchRef.current.mode === 'node' && touchRef.current.moved ? touchRef.current.nodeId : null);

    // 1. Repulsion between nodes
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 64;
        const dist = Math.sqrt(distSq);
        if (dist < m.minDist) {
          const force = ((m.minDist - dist) / m.minDist) * 1.65;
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

    // 2. Hooke springs along directed edges
    const restLen = Math.min(w, h) * 0.46;
    for (const edge of EDGES) {
      const a = nodes.find((n) => n.id === edge.from);
      const b = nodes.find((n) => n.id === edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stretch = dist - restLen;
      const k = 0.014;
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

    // 3. Soft home anchor + damping + wall bounce
    const padX = m.hw + m.pad;
    const padY = m.hh + m.pad;
    for (const node of nodes) {
      if (node.id === dragged) continue;
      const hx = node.homeX * w;
      const hy = node.homeY * h;
      node.vx += (hx - node.x) * 0.022 * dt;
      node.vy += (hy - node.y) * 0.022 * dt;
      node.vx *= Math.pow(0.87, dt);
      node.vy *= Math.pow(0.87, dt);
      node.x += node.vx * dt;
      node.y += node.vy * dt;

      if (node.x < padX) {
        node.x = padX;
        node.vx = Math.abs(node.vx) * 0.6;
      } else if (node.x > w - padX) {
        node.x = w - padX;
        node.vx = -Math.abs(node.vx) * 0.6;
      }
      if (node.y < padY) {
        node.y = padY;
        node.vy = Math.abs(node.vy) * 0.6;
      } else if (node.y > h - padY) {
        node.y = h - padY;
        node.vy = -Math.abs(node.vy) * 0.6;
      }
    }
  }, []);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = sizeRef.current;
    const m = getNodeMetrics(w);
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const isDark = themeRef.current === 'dark';
    const bgPlate = isDark ? '#151c23' : '#faf8f4';
    const bgBand = isDark ? '#1b242d' : '#e8e3d8';
    const ink = isDark ? '#ece8df' : '#10151a';
    const inkSec = isDark ? '#cbd2d9' : '#2b343d';
    const inkMuted = isDark ? '#98a4b0' : '#495460';
    const ruleStrong = isDark ? '#d8d3c8' : '#10151a';
    const ruleSoft = isDark ? '#2b3744' : '#c6bfb0';
    const mutedBorder = isDark ? '#556270' : '#8b949e';
    const verdigris = isDark ? '#34c6ad' : '#0f6b5c';
    const verdigrisInk = isDark ? '#5eead4' : '#0b5347';
    const signalRed = isDark ? '#ff694d' : '#c83e26';
    const signalRedInk = isDark ? '#ff8e78' : '#9f2612';

    ctx.fillStyle = bgPlate;
    ctx.fillRect(0, 0, w, h);

    const { zoom, panX, panY } = cameraRef.current;
    ctx.save();
    ctx.translate(w / 2 + panX, h / 2 + panY);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);

    // Calibrated dot grid across visible world coords
    const viewMinX = w / 2 + (0 - w / 2 - panX) / zoom;
    const viewMaxX = w / 2 + (w - w / 2 - panX) / zoom;
    const viewMinY = h / 2 + (0 - h / 2 - panY) / zoom;
    const viewMaxY = h / 2 + (h - h / 2 - panY) / zoom;
    const startGx = Math.floor((viewMinX - 16) / 22) * 22 + 16;
    const startGy = Math.floor((viewMinY - 16) / 22) * 22 + 16;
    ctx.fillStyle = ruleSoft;
    for (let gx = startGx; gx <= viewMaxX; gx += 22) {
      for (let gy = startGy; gy <= viewMaxY; gy += 22) {
        ctx.fillRect(gx, gy, 1.2, 1.2);
      }
    }

    const nodes = nodesRef.current;
    const isolated = isolateRef.current;
    const selected = selectedRef.current;

    // Draw edges + ray-box clipped arrowheads + moving pulse
    for (let ei = 0; ei < EDGES.length; ei++) {
      const edge = EDGES[ei];
      const from = nodes.find((n) => n.id === edge.from);
      const to = nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 10) continue;

      const tStart = Math.min(
        dx !== 0 ? (m.hw + 3) / Math.abs(dx) : Infinity,
        dy !== 0 ? (m.hh + 3) / Math.abs(dy) : Infinity
      );
      const tEnd = Math.min(
        dx !== 0 ? (m.hw + 8) / Math.abs(dx) : Infinity,
        dy !== 0 ? (m.hh + 8) / Math.abs(dy) : Infinity
      );
      if (tStart + tEnd >= 0.95) continue;

      const x1 = from.x + dx * tStart;
      const y1 = from.y + dy * tStart;
      const x2 = to.x - dx * tEnd;
      const y2 = to.y - dy * tEnd;

      const isDimmed = isolated && !edge.flaggedCycle;
      const stroke = edge.flaggedCycle ? signalRed : isDimmed ? mutedBorder : verdigris;

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = edge.flaggedCycle ? 2.2 : 1.4;
      if (edge.flaggedCycle) {
        ctx.setLineDash([6, 4]);
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Arrowhead
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = 8;
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 7), y2 - headLen * Math.sin(angle - Math.PI / 7));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 7), y2 - headLen * Math.sin(angle + Math.PI / 7));
      ctx.closePath();
      ctx.fill();

      // Traveling flow pulse dot
      if (!prefersReduced && (!isDimmed || !isolated)) {
        const speed = edge.flaggedCycle ? 0.55 : 0.3;
        const tPulse = (pulsePhaseRef.current * speed + ei * 0.27) % 1;
        const px = x1 + (x2 - x1) * tPulse;
        const py = y1 + (y2 - y1) * tPulse;
        ctx.fillStyle = edge.flaggedCycle ? signalRed : verdigris;
        ctx.beginPath();
        ctx.arc(px, py, edge.flaggedCycle ? 3.5 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Amount tag
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.font = m.tagFont;
      const labelW = ctx.measureText(edge.amountPln).width + 10;
      ctx.fillStyle = bgPlate;
      ctx.strokeStyle = edge.flaggedCycle ? signalRed : mutedBorder;
      ctx.lineWidth = 1;
      ctx.fillRect(mx - labelW / 2, my - 8, labelW, 16);
      ctx.strokeRect(mx - labelW / 2, my - 8, labelW, 16);
      ctx.fillStyle = edge.flaggedCycle ? signalRedInk : inkSec;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(edge.amountPln, mx, my + 0.5);
      ctx.restore();
    }

    // Draw nodes
    for (const node of nodes) {
      const isSelected = node.id === selected;
      const isDimmed = isolated && !node.inCycle;
      const border = node.inCycle
        ? signalRed
        : isSelected
          ? verdigris
          : isDimmed
            ? mutedBorder
            : ruleStrong;

      ctx.save();
      // Keep cycle node ground bgPlate for >7:1 light-mode contrast with signalRedInk
      ctx.fillStyle = node.inCycle ? bgPlate : isSelected ? bgBand : bgPlate;
      ctx.strokeStyle = border;
      ctx.lineWidth = isSelected ? 2.6 : 1.5;

      const x0 = node.x - m.hw;
      const y0 = node.y - m.hh;
      const r = 4;
      ctx.beginPath();
      ctx.roundRect(x0, y0, m.hw * 2, m.hh * 2, r);
      ctx.fill();
      ctx.stroke();

      if (isSelected) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x0 - 3, y0 - 3, m.hw * 2 + 6, m.hh * 2 + 6, r + 2);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = m.monoFont;
      ctx.fillStyle = node.inCycle ? signalRedInk : isDimmed ? inkMuted : verdigrisInk;
      ctx.fillText(`${node.id} · ${node.code}`, node.x, node.y - m.dyTop);

      ctx.font = m.valFont;
      ctx.fillStyle = isDimmed ? inkSec : ink;
      ctx.fillText(node.turnoverPln, node.x, node.y + m.dyBot);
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

  // Redraw when theme/locale/selection/isolate changes
  useEffect(() => {
    drawCanvas();
  }, [resolvedTheme, locale, selectedId, isolateLoop, drawCanvas]);

  // IntersectionObserver + 60fps animation loop (pauses off-screen and on reduced motion)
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
      if (inViewRef.current) {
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
    const m = getNodeMetrics(w);
    for (const node of nodesRef.current) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 7 + Math.random() * 6;
      node.vx = Math.cos(angle) * speed;
      node.vy = Math.sin(angle) * speed;
      node.x = Math.max(m.hw + m.pad + 4, Math.min(w - m.hw - m.pad - 4, node.x + node.vx * 3));
      node.y = Math.max(m.hh + m.pad + 4, Math.min(h - m.hh - m.pad - 4, node.y + node.vy * 3));
    }
    if (prefersReduced) {
      for (let i = 0; i < 45; i++) stepPhysics(1);
    }
    drawCanvas();
  };

  const getCanvasPoint = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const hitTestNode = useCallback((px: number, py: number, slop = 0) => {
    const m = getNodeMetrics(sizeRef.current.w);
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (
        px >= n.x - m.hw &&
        px <= n.x + m.hw &&
        py >= n.y - m.hh &&
        py <= n.y + m.hh
      ) {
        return n;
      }
    }
    if (slop > 0) {
      let best: SimNode | null = null;
      let bestDistSq = Infinity;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (
          px >= n.x - m.hw - slop &&
          px <= n.x + m.hw + slop &&
          py >= n.y - m.hh - slop &&
          py <= n.y + m.hh + slop
        ) {
          const d2 = (px - n.x) * (px - n.x) + (py - n.y) * (py - n.y);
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

  // Native non-passive multi-touch pinch-zoom, 2->1 pan handoff & wheel zoom on VAT canvas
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
        } else {
          ts.mode = 'pan';
          ts.nodeId = null;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const ts = touchRef.current;
      const now = performance.now();

      if (e.touches.length >= 2) {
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
          ts.moved = true;
          if (cameraRef.current.zoom <= 1.02) {
            ts.lastX = pt.x;
            ts.lastY = pt.y;
            ts.lastTime = now;
            return;
          }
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
          const m = getNodeMetrics(w);

          ts.vx = (((pt.x - ts.lastX) / cameraRef.current.zoom) / dt) * 16.67;
          ts.vy = (((pt.y - ts.lastY) / cameraRef.current.zoom) / dt) * 16.67;
          ts.lastX = pt.x;
          ts.lastY = pt.y;
          ts.lastTime = now;

          node.x = Math.max(m.hw + m.pad, Math.min(w - m.hw - m.pad, wpt.x - ts.offsetX));
          node.y = Math.max(m.hh + m.pad, Math.min(h - m.hh - m.pad, wpt.y - ts.offsetY));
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
    const hit = hitTestNode(wpt.x, wpt.y, 0);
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
    const m = getNodeMetrics(w);
    node.x = Math.max(m.hw + m.pad, Math.min(w - m.hw - m.pad, wpt.x - drag.offsetX));
    node.y = Math.max(m.hh + m.pad, Math.min(h - m.hh - m.pad, wpt.y - drag.offsetY));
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
      // Throw velocity clamped to avoid clipping artifacts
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

  const switchTab = (nextTab: LabTab) => {
    if (nextTab === tab) return;
    cameraTargetRef.current = null;
    panVelocityRef.current = { vx: 0, vy: 0 };
    cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    zoomPctRef.current = -1;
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
    const idx = tabOrder.indexOf(tab);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabOrder.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabOrder.length) % tabOrder.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabOrder.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const targetTab = tabOrder[nextIdx];
      setTab(targetTab);
      requestAnimationFrame(() => tabButtonRefs.current[nextIdx]?.focus());
    }
  };

  const selectedEntity = ENTITIES.find((e) => e.id === selectedId) ?? ENTITIES[0];

  return (
    <div className="specimen-shell">
      <div className="specimen-toolbar">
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
            {locale === 'en' ? 'Force Graph' : 'Graf fizyczny'}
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

        <div className="physics-actions">
          <span className="specimen-sample-note mono">
            {locale === 'en' ? 'Sample data' : 'Przykładowe dane'}
          </span>
          {tab === 'graph' && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={scatterNodes}
            >
              <ScatterIcon size={14} />
              <span>{locale === 'en' ? 'Scatter' : 'Rozrzuć'}</span>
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
        </div>
      </div>

      <div
        id="vat-stage-panel"
        ref={stageRef}
        className="vat-stage"
        role="tabpanel"
        aria-labelledby={`vat-tab-${tab}`}
        tabIndex={-1}
      >
        {tab === 'graph' && (
          <div className="force-canvas-wrap">
            <canvas
              ref={canvasRef}
              className={draggingId ? 'force-canvas dragging' : 'force-canvas'}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onLostPointerCapture={handlePointerUp}
              aria-label={
                locale === 'en'
                  ? 'Interactive physics financial turnover graph; drag nodes or use selector buttons below'
                  : 'Interaktywny fizyczny graf przepływów finansowych; przeciągaj węzły lub wybierz je poniżej'
              }
            />

            <div className="entity-strip">
              {ENTITIES.map((ent) => (
                <button
                  key={ent.id}
                  type="button"
                  className={ent.inCycle ? 'entity-chip cycle' : 'entity-chip'}
                  aria-pressed={ent.id === selectedId}
                  onClick={() => setSelectedId(ent.id)}
                >
                  {ent.id} · {ent.code}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'ledger' && (
          <div className="ledger-table-wrap">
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
        )}

        {tab === 'schema' && (
          <div className="schema-wrap">
            <pre className="schema-pre">
              <code>{PYDANTIC_SNIPPET}</code>
            </pre>
          </div>
        )}
      </div>

      <div className="specimen-bottom">
        <div>
          <div className="specimen-inspector-title">
            {selectedEntity.id}: {selectedEntity.name}
          </div>
          <div className="specimen-inspector-meta tabular">
            {selectedEntity.role[locale]} · {selectedEntity.turnoverPln}
          </div>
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
  );
}
