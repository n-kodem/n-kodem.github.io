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

interface CaseGraphCanvasProps {
  locale: Locale;
  resolvedTheme: ResolvedTheme;
  copy: WorkbenchCopy;
  visibleIds: Set<string>;
  selectedId: string;
  onSelectEntity: (id: string) => void;
}

function getSimSize(w: number, h: number) {
  return w < 520 ? { simW: 800, simH: 520 } : { simW: w, simH: h };
}

function getNodeGeometry(simW: number, category: EntityCategory) {
  const isCompact = simW < 520;
  if (isCompact) {
    return category === 'subject'
      ? { hw: 46, hh: 18, mono: '500 7.5px "JetBrains Mono", monospace', title: '700 9px "Golos Text", sans-serif', pad: 6 }
      : { hw: 36, hh: 15, mono: '500 7px "JetBrains Mono", monospace', title: '600 8px "Golos Text", sans-serif', pad: 6 };
  }
  return category === 'subject'
    ? { hw: 72, hh: 26, mono: '500 9.5px "JetBrains Mono", monospace', title: '700 12px "Bricolage Grotesque", sans-serif', pad: 12 }
    : { hw: 58, hh: 22, mono: '500 8.5px "JetBrains Mono", monospace', title: '600 10.5px "Golos Text", sans-serif', pad: 12 };
}

function measureNodeBox(
  ctx: CanvasRenderingContext2D | null,
  simW: number,
  node: GraphEntity,
  locale: Locale,
  cache: Map<string, number>
) {
  const geom = getNodeGeometry(simW, node.category);
  const key = `${simW < 520 ? 'c' : 'd'}:${locale}:${node.id}`;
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

export function CaseGraphCanvas({
  locale,
  resolvedTheme,
  copy,
  visibleIds,
  selectedId,
  onSelectEntity,
}: CaseGraphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 780, h: 640 });
  const cameraRef = useRef<{ zoom: number; panX: number; panY: number }>({
    zoom: 1,
    panX: 0,
    panY: 0,
  });
  const [zoomPct, setZoomPct] = useState(100);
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
    lastScreenX: 0,
    lastScreenY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
  });

  const inViewRef = useRef(true);
  const visibleRef = useRef(visibleIds);
  const selectedRef = useRef(selectedId);
  const hoveredRef = useRef(hoveredId);
  const themeRef = useRef(resolvedTheme);
  const localeRef = useRef(locale);
  const pulseRef = useRef(0);
  const boxCacheRef = useRef<Map<string, number>>(new Map());

  visibleRef.current = visibleIds;
  selectedRef.current = selectedId;
  hoveredRef.current = hoveredId;
  themeRef.current = resolvedTheme;
  localeRef.current = locale;

  const prefersReduced = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const screenToWorld = (sx: number, sy: number) => {
    const { w, h } = sizeRef.current;
    const { simW, simH } = getSimSize(w, h);
    const { zoom, panX, panY } = cameraRef.current;
    return {
      x: simW / 2 + (sx - w / 2 - panX) / zoom,
      y: simH / 2 + (sy - h / 2 - panY) / zoom,
    };
  };

  const stepPhysics = useCallback((dt: number) => {
    const { w, h } = sizeRef.current;
    const { simW, simH } = getSimSize(w, h);
    const nodes = nodesRef.current;
    const dragged = dragStateRef.current.nodeId;
    const ctx = canvasRef.current?.getContext('2d') ?? null;
    const activeLoc = localeRef.current;
    const gapX = 14;
    const gapY = 12;

    // 1. Box-aware AABB separation prevents label overlap at all densities
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const gA = measureNodeBox(ctx, simW, a, activeLoc, boxCacheRef.current);
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const gB = measureNodeBox(ctx, simW, b, activeLoc, boxCacheRef.current);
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
      const geom = measureNodeBox(ctx, simW, node, activeLoc, boxCacheRef.current);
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
    const isCompactViewport = w < 520;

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

    // Concentric polar layout rings centered on Profile (simW/2, simH/2)
    const cx = simW * 0.5;
    const cy = simH * 0.5;
    const minSide = Math.min(simW, simH);
    ctx.strokeStyle = cGridMajor;
    ctx.setLineDash([4, 6]);
    for (const factor of [0.22, 0.37, 0.52]) {
      ctx.beginPath();
      ctx.arc(cx, cy, minSide * factor, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const visible = visibleRef.current;
    const selected = selectedRef.current;
    const hovered = hoveredRef.current;
    const activeLoc = localeRef.current;
    const nodes = nodesRef.current;
    const focusId = hovered ?? selected;
    const pendingRelationLabels: Array<{
      mx: number;
      my: number;
      txt: string;
      tw: number;
      stroke: string;
      ink: string;
    }> = [];

    // 3. Semantic edges + traveling pulses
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

      const gFrom = measureNodeBox(ctx, simW, from, activeLoc, boxCacheRef.current);
      const gTo = measureNodeBox(ctx, simW, to, activeLoc, boxCacheRef.current);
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

      // Moving data pulse along focused or active primary edges
      if (!prefersReduced && bothActive && (isFocusedEdge || from.id === 'subject')) {
        const speed = isFocusedEdge ? 0.5 : 0.25;
        const tp = (pulseRef.current * speed + i * 0.23) % 1;
        const px = x1 + (x2 - x1) * tp;
        const py = y1 + (y2 - y1) * tp;
        ctx.fillStyle = targetPalette.stroke;
        ctx.beginPath();
        ctx.arc(px, py, isFocusedEdge ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Collect non-cramped relation badges to paint cleanly above nodes if segment has space
      if (bothActive && isFocusedEdge && !isCompactViewport) {
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        const txt = edge.relation[activeLoc];
        ctx.font = '500 8.5px "JetBrains Mono", monospace';
        const tw = ctx.measureText(txt).width + 10;
        if (segLen >= tw + 14) {
          pendingRelationLabels.push({
            mx: (x1 + x2) / 2,
            my: (y1 + y2) / 2,
            txt,
            tw,
            stroke: targetPalette.stroke,
            ink: targetPalette.ink,
          });
        }
      }

      ctx.restore();
    }

    // 4. Draw entity plates (non-selected first, selected last so halo & text stay crisp)
    const ordered = [...nodes].sort((a, b) =>
      a.id === selected ? 1 : b.id === selected ? -1 : 0
    );

    for (const node of ordered) {
      const active = visible.has(node.id);
      const isSelected = node.id === selected;
      const isHovered = node.id === hovered;
      const geom = measureNodeBox(ctx, simW, node, activeLoc, boxCacheRef.current);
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

    // 5. Render non-overlapping focused edge relation pills in open space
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

  // Keep canvas DPR & responsive equilibrium synchronized
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const oldW = sizeRef.current.w;
      const oldH = sizeRef.current.h;
      const { simW: oldSimW, simH: oldSimH } = getSimSize(oldW, oldH);
      const { simW: nextSimW, simH: nextSimH } = getSimSize(rect.width, rect.height);
      const crossedCompact = (oldW >= 520 && rect.width < 520) || (oldW < 520 && rect.width >= 520);
      sizeRef.current = { w: rect.width, h: rect.height };
      for (const n of nodesRef.current) {
        n.x = (n.x / oldSimW) * nextSimW;
        n.y = (n.y / oldSimH) * nextSimH;
      }
      if (crossedCompact || (rect.width < 520 && cameraRef.current.zoom === 1)) {
        const nextZoom = rect.width < 520 ? 0.43 : 1;
        cameraRef.current = {
          zoom: nextZoom,
          panX: 0,
          panY: 0,
        };
        setZoomPct(Math.round(nextZoom * 100));
        for (let i = 0; i < 35; i++) stepPhysics(1);
      }
      drawCanvas();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawCanvas]);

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
        pulseRef.current += dtMs / 1000;
        stepPhysics(dtMs / 16.67);
        drawCanvas();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      io.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [prefersReduced, stepPhysics, drawCanvas]);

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
    const compact = sizeRef.current.w < 520;
    const nextZoom = compact ? 0.43 : 1;
    cameraRef.current = { zoom: nextZoom, panX: 0, panY: 0 };
    setZoomPct(Math.round(nextZoom * 100));
    drawCanvas();
  };

  const adjustZoom = (delta: number) => {
    const next = Math.max(0.38, Math.min(1.65, Number((cameraRef.current.zoom + delta).toFixed(2))));
    cameraRef.current.zoom = next;
    setZoomPct(Math.round(next * 100));
    drawCanvas();
  };

  const hitTestWorld = (wx: number, wy: number) => {
    const { w, h } = sizeRef.current;
    const { simW } = getSimSize(w, h);
    const ctx = canvasRef.current?.getContext('2d') ?? null;
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const g = measureNodeBox(ctx, simW, n, localeRef.current, boxCacheRef.current);
      if (wx >= n.x - g.hw && wx <= n.x + g.hw && wy >= n.y - g.hh && wy <= n.y + g.hh) {
        return n;
      }
    }
    return null;
  };

  const getLocalPoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { sx: 0, sy: 0 };
    return { sx: clientX - rect.left, sy: clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy } = getLocalPoint(e.clientX, e.clientY);
    const { x: wx, y: wy } = screenToWorld(sx, sy);
    const hit = hitTestWorld(wx, wy);

    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();

    if (hit) {
      onSelectEntity(hit.id);
      setDraggingId(hit.id);
      dragStateRef.current = {
        mode: 'node',
        nodeId: hit.id,
        offsetX: wx - hit.x,
        offsetY: wy - hit.y,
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
        lastScreenX: sx,
        lastScreenY: sy,
        lastTime: now,
        vx: 0,
        vy: 0,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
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
      cameraRef.current.panX += sx - d.lastScreenX;
      cameraRef.current.panY += sy - d.lastScreenY;
      d.lastScreenX = sx;
      d.lastScreenY = sy;
      d.lastTime = now;
      drawCanvas();
      return;
    }

    if (d.mode === 'node' && d.nodeId) {
      const node = nodesRef.current.find((n) => n.id === d.nodeId);
      if (!node) return;
      const { w, h } = sizeRef.current;
      const { simW, simH } = getSimSize(w, h);
      const ctx = canvasRef.current?.getContext('2d') ?? null;
      const geom = measureNodeBox(ctx, simW, node, localeRef.current, boxCacheRef.current);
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

  const handlePointerUp = () => {
    const d = dragStateRef.current;
    if (d.mode === 'node' && d.nodeId) {
      const node = nodesRef.current.find((n) => n.id === d.nodeId);
      if (node) {
        node.vx = Math.max(-24, Math.min(24, d.vx * 1.15));
        node.vy = Math.max(-24, Math.min(24, d.vy * 1.15));
      }
    }
    dragStateRef.current.mode = 'none';
    dragStateRef.current.nodeId = null;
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
      <div className="graph-legend-bar" aria-hidden="true">
        <span className="legend-chip">
          <i className="legend-dot dot-subject" />
          {copy.graphHud.legendSubject}
        </span>
        <span className="legend-chip">
          <i className="legend-dot dot-commercial" />
          {copy.graphHud.legendCommercial}
        </span>
        <span className="legend-chip">
          <i className="legend-dot dot-project" />
          {copy.graphHud.legendProject}
        </span>
        <span className="legend-chip">
          <i className="legend-dot dot-education" />
          {copy.graphHud.legendEducation}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        className={canvasClass}
        aria-label={copy.graphHud.canvasAria}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (dragStateRef.current.mode === 'none') setHoveredId(null);
        }}
        onWheel={(e) => {
          if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
            e.preventDefault();
            adjustZoom(e.deltaY > 0 ? -0.08 : 0.08);
          }
        }}
      />

      <div className="graph-hud-controls">
        <button type="button" className="btn btn-compact" onClick={scatterNodes}>
          <ScatterIcon size={13} />
          <span>{copy.graphHud.scatter}</span>
        </button>
        <button type="button" className="btn btn-compact" onClick={resetCamera}>
          <CrosshairIcon size={13} />
          <span>{copy.graphHud.fit}</span>
        </button>
        <div className="hud-zoom-group">
          <button
            type="button"
            className="btn btn-compact hud-icon-btn"
            aria-label={copy.graphHud.zoomOutAria}
            onClick={() => adjustZoom(-0.15)}
          >
            <MinusIcon size={13} />
          </button>
          <span className="mono tabular hud-zoom-pct">{zoomPct}%</span>
          <button
            type="button"
            className="btn btn-compact hud-icon-btn"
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
