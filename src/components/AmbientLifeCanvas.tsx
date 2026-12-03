import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  buildTopologySpec,
  hitTestTopologyCell,
  seedGrid,
  seedLocalCluster,
  stepTopology,
  type TopologySpec,
} from '../engine/lifeTopology';
import type { ResolvedTheme } from '../hooks/useTheme';

interface AmbientLifeCanvasProps {
  active: boolean;
  resolvedTheme: ResolvedTheme;
}

/**
 * Shared atmospheric hexagonal cellular substrate running softly beneath
 * the landing constellation and VAT exhibit, unifying the spatial canvas
 * with the full interactive Game of Life engine.
 */
export function AmbientLifeCanvas({ active, resolvedTheme }: AmbientLifeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const specRef = useRef<TopologySpec | null>(null);
  const gridRef = useRef<Uint8Array | null>(null);
  const intensitiesRef = useRef<Float32Array | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const themeRef = useRef<ResolvedTheme>(resolvedTheme);
  const activeRef = useRef<boolean>(active);
  const drawFnRef = useRef<(() => void) | null>(null);

  themeRef.current = resolvedTheme;
  activeRef.current = active;

  const prefersReduced = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rebuild = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const w = rect.width;
      const h = rect.height;
      if (
        specRef.current &&
        Math.abs(w - sizeRef.current.w) < 24 &&
        Math.abs(h - sizeRef.current.h) < 24
      ) {
        return;
      }

      sizeRef.current = { w, h };
      const targetSize = w < 640 ? 22 : 28;
      const spec = buildTopologySpec('hex', w, h, targetSize, 1300);
      const seeded = seedGrid(spec, 'hex', 'standard', false, true);
      const intensities = new Float32Array(seeded.length);
      for (let i = 0; i < seeded.length; i++) {
        intensities[i] = seeded[i] > 0 ? 0.72 : 0;
      }
      specRef.current = spec;
      gridRef.current = seeded;
      intensitiesRef.current = intensities;
    };

    const draw = () => {
      const spec = specRef.current;
      const intensities = intensitiesRef.current;
      if (!spec || !intensities) return;

      const { w, h } = sizeRef.current;
      if (w <= 0 || h <= 0) return;

      const dpr = window.devicePixelRatio || 1;
      const tw = Math.round(w * dpr);
      const th = Math.round(h * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }

      const isDark = themeRef.current === 'dark';

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = isDark ? '#090d12' : '#f1f4f8';
      ctx.fillRect(0, 0, w, h);

      // Single batched path for subtle hex lattice geometry
      ctx.beginPath();
      for (let i = 0; i < spec.polygons.length; i++) {
        const pts = spec.polygons[i];
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k][0], pts[k][1]);
        }
        ctx.closePath();
      }
      ctx.strokeStyle = isDark
        ? 'rgba(148, 163, 184, 0.048)'
        : 'rgba(15, 23, 42, 0.045)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // Active hexagonal cells rendered quietly behind foreground nodes
      for (let i = 0; i < spec.polygons.length; i++) {
        const val = intensities[i];
        if (val < 0.03) continue;
        const pts = spec.polygons[i];
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k][0], pts[k][1]);
        }
        ctx.closePath();
        ctx.fillStyle = isDark
          ? `rgba(45, 212, 191, ${(val * 0.12).toFixed(3)})`
          : `rgba(13, 116, 102, ${(val * 0.095).toFixed(3)})`;
        ctx.fill();
        if (val > 0.28) {
          ctx.strokeStyle = isDark
            ? `rgba(94, 234, 212, ${(val * 0.22).toFixed(3)})`
            : `rgba(13, 116, 102, ${(val * 0.18).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      ctx.restore();
    };

    drawFnRef.current = draw;
    rebuild();
    draw();

    const ro = new ResizeObserver(() => {
      rebuild();
      draw();
    });
    ro.observe(canvas);

    if (prefersReduced) {
      return () => ro.disconnect();
    }

    let lastSeedTs = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (!activeRef.current || e.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastSeedTs < 150) return;
      lastSeedTs = now;
      const spec = specRef.current;
      const grid = gridRef.current;
      if (!spec || !grid) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (px < 0 || py < 0 || px > rect.width || py > rect.height) return;
      const hit = hitTestTopologyCell(spec, 'hex', px, py);
      if (hit >= 0) {
        seedLocalCluster(grid, spec, 'standard', hit);
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let lastTs = performance.now();
    let stepAccum = 0;

    const tick = (now: number) => {
      const dtMs = Math.min(now - lastTs, 64);
      lastTs = now;

      if (activeRef.current && document.visibilityState === 'visible') {
        const spec = specRef.current;
        const grid = gridRef.current;
        const intensities = intensitiesRef.current;
        if (spec && grid && intensities) {
          stepAccum += dtMs;
          if (stepAccum >= 260) {
            stepAccum = 0;
            let next = stepTopology(grid, spec, 'hex', 'standard');
            let alive = 0;
            for (let i = 0; i < next.length; i++) {
              if (next[i] > 0) alive++;
            }
            // Gently re-seed sparse eddies so the living field never stalls empty
            if (alive < Math.max(12, Math.floor(next.length * 0.025))) {
              const randCell = Math.floor(Math.random() * next.length);
              seedLocalCluster(next, spec, 'standard', randCell);
            }
            gridRef.current = next;
          }

          const ease = 1 - Math.exp(-0.08 * (dtMs / 16.67));
          const activeGrid = gridRef.current!;
          for (let i = 0; i < activeGrid.length; i++) {
            const target = activeGrid[i] > 0 ? 1 : 0;
            intensities[i] += (target - intensities[i]) * ease;
          }

          draw();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      cancelAnimationFrame(rafId);
    };
  }, [prefersReduced]);

  // Immediate synchronous theme redraw before View Transitions snapshot the new state
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setAttribute('data-theme', resolvedTheme);
    drawFnRef.current?.();
  }, [resolvedTheme]);

  return (
    <canvas
      ref={canvasRef}
      className="ambient-life-canvas"
      aria-hidden="true"
    />
  );
}
