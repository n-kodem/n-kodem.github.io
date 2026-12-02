export type GridTopology = 'square' | 'hex' | 'triangle';
export type InheritanceMode = 'standard' | 'immigration' | 'quadlife';

export interface TopologySpec {
  cols: number;
  rows: number;
  width: number;
  height: number;
  neighbors: number[][];
  polygons: Array<Array<[number, number]>>;
  centers: Array<[number, number]>;
  ruleLabel: string;
  cellScale: number;
}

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

/**
 * Builds a periodic (toroidal for square/hex, bounded 12-neighbor for triangle)
 * cellular lattice sized dynamically to cover the target canvas dimensions.
 */
export function buildTopologySpec(
  topology: GridTopology,
  width: number,
  height: number,
  targetSize = 20,
  maxCells = 1800
): TopologySpec {
  const safeW = Math.max(200, width);
  const safeH = Math.max(180, height);
  const area = safeW * safeH;
  const minUnitForCap = Math.sqrt(area / maxCells);

  if (topology === 'square') {
    const cell = Math.max(targetSize, minUnitForCap);
    const cols = Math.max(12, Math.floor(safeW / cell));
    const rows = Math.max(10, Math.floor(safeH / cell));
    const padX = (safeW - cols * cell) / 2;
    const padY = (safeH - rows * cell) / 2;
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
    return {
      cols,
      rows,
      width: safeW,
      height: safeH,
      neighbors,
      polygons,
      centers,
      ruleLabel: 'B3/S23',
      cellScale: cell,
    };
  }

  if (topology === 'hex') {
    // Hex area = 1.5 * sqrt(3) * R^2 ~= 2.598 * R^2
    const minRForCap = Math.sqrt(area / (maxCells * 2.598));
    const R = Math.max(targetSize * 0.62, minRForCap);
    const dx = Math.sqrt(3) * R;
    const dy = 1.5 * R;
    const cols = Math.max(10, Math.floor(safeW / dx) + 1);
    const rows = Math.max(8, Math.floor(safeH / dy) + 1);
    const totalW = (cols - 0.5) * dx;
    const totalH = (rows - 1) * dy;
    const padX = (safeW - totalW) / 2;
    const padY = (safeH - totalH) / 2;
    const n = cols * rows;
    const neighbors: number[][] = Array.from({ length: n }, () => []);
    const polygons: Array<Array<[number, number]>> = [];
    const centers: Array<[number, number]> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = padX + (c + (r & 1 ? 0.5 : 0)) * dx;
        const cy = padY + r * dy;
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
    return {
      cols,
      rows,
      width: safeW,
      height: safeH,
      neighbors,
      polygons,
      centers,
      ruleLabel: 'B2/S34',
      cellScale: R,
    };
  }

  // Triangle 12-neighbor vertex-sharing tessellation
  const minHalfBase = Math.sqrt(area / (maxCells * 1.55));
  const halfBase = Math.max(targetSize * 0.72, minHalfBase);
  const triH = halfBase * 1.58;
  const cols = Math.max(14, Math.floor(safeW / halfBase) + 1);
  const rows = Math.max(8, Math.floor(safeH / triH) + 1);
  const totalW = (cols + 1) * halfBase;
  const totalH = rows * triH;
  const padX = (safeW - totalW) / 2;
  const padY = (safeH - totalH) / 2;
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
          const nr = (r + dr + rows) % rows;
          const nc = c + dc;
          if (nc < 0 || nc >= cols) continue;
          const other = gridVerts(nc, r + dr);
          if (other.some(([vx, vy]) => ownKeys.has(`${vx},${vy}`))) {
            neighbors[idx].push(nr * cols + nc);
          }
        }
      }
    }
  }

  return {
    cols,
    rows,
    width: safeW,
    height: safeH,
    neighbors,
    polygons,
    centers,
    ruleLabel: 'B4/S345',
    cellScale: halfBase,
  };
}

export function seedGrid(
  spec: TopologySpec,
  topology: GridTopology,
  mode: InheritanceMode,
  randomFill: boolean,
  ambient = false
): Uint8Array {
  const g = new Uint8Array(spec.cols * spec.rows);
  const maxColors = mode === 'standard' ? 1 : mode === 'immigration' ? 2 : 4;

  if (randomFill) {
    const density = ambient
      ? 0.085
      : topology === 'hex'
        ? 0.21
        : topology === 'triangle'
          ? 0.27
          : 0.22;
    for (let i = 0; i < g.length; i++) {
      if (Math.random() < density) {
        g[i] = 1 + Math.floor(Math.random() * maxColors);
      }
    }
    return g;
  }

  const stamp = (c: number, r: number, color: number) => {
    const wc = ((c % spec.cols) + spec.cols) % spec.cols;
    const wr = ((r % spec.rows) + spec.rows) % spec.rows;
    g[wr * spec.cols + wc] = 1 + ((color - 1) % maxColors);
  };

  if (topology === 'square') {
    const mc = Math.floor(spec.cols / 2);
    const mr = Math.floor(spec.rows / 2);
    // Two colliding gliders + R-pentomino + lightweight block/blinker clusters
    [
      [mc - 1, mr - 1],
      [mc, mr - 1],
      [mc - 2, mr],
      [mc - 1, mr],
      [mc - 1, mr + 1],
    ].forEach(([c, r]) => stamp(c, r, 1));

    const g1c = Math.max(3, Math.floor(spec.cols * 0.22));
    const g1r = Math.max(3, Math.floor(spec.rows * 0.25));
    [
      [g1c + 1, g1r],
      [g1c + 2, g1r + 1],
      [g1c, g1r + 2],
      [g1c + 1, g1r + 2],
      [g1c + 2, g1r + 2],
    ].forEach(([c, r]) => stamp(c, r, 2));

    const g2c = Math.floor(spec.cols * 0.76);
    const g2r = Math.floor(spec.rows * 0.68);
    [
      [g2c, g2r],
      [g2c - 1, g2r + 1],
      [g2c + 1, g2r + 2],
      [g2c, g2r + 2],
      [g2c - 1, g2r + 2],
    ].forEach(([c, r]) => stamp(c, r, 3));

    const g3c = Math.floor(spec.cols * 0.3);
    const g3r = Math.floor(spec.rows * 0.74);
    [
      [g3c, g3r],
      [g3c + 1, g3r],
      [g3c + 2, g3r],
      [g3c + 2, g3r - 1],
      [g3c + 1, g3r - 2],
    ].forEach(([c, r]) => stamp(c, r, 4));
    return g;
  }

  let seed = ambient ? 1931 : topology === 'hex' ? 4217 : 7919;
  const threshold = ambient ? 11 : topology === 'hex' ? 21 : 28;
  const marginR = Math.max(1, Math.floor(spec.rows * 0.1));
  const marginC = Math.max(2, Math.floor(spec.cols * 0.08));
  for (let r = marginR; r < spec.rows - marginR; r++) {
    for (let c = marginC; c < spec.cols - marginC; c++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      if (seed % 100 < threshold) {
        stamp(c, r, 1 + ((seed >>> 16) % maxColors));
      }
    }
  }
  return g;
}

/**
 * Stamps a localized organic cluster at cellIdx (used for interactive seeding & keyboard presets).
 */
export function seedLocalCluster(
  grid: Uint8Array,
  spec: TopologySpec,
  mode: InheritanceMode,
  cellIdx: number
): void {
  if (cellIdx < 0 || cellIdx >= grid.length) return;
  const maxColors = mode === 'standard' ? 1 : mode === 'immigration' ? 2 : 4;
  const color = 1 + (Math.floor(Math.random() * maxColors) % maxColors);
  grid[cellIdx] = color;
  const nbrs = spec.neighbors[cellIdx] ?? [];
  for (let i = 0; i < nbrs.length; i++) {
    if (i % 2 === 0 || Math.random() < 0.45) {
      grid[nbrs[i]] = 1 + ((cellIdx + i) % maxColors);
    }
  }
}

export function stepTopology(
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
    let c1 = 0;
    let c2 = 0;
    let c3 = 0;
    let c4 = 0;

    for (let k = 0; k < nbrs.length; k++) {
      const v = prev[nbrs[k]];
      if (v === 1) {
        liveCount++;
        c1++;
      } else if (v === 2) {
        liveCount++;
        c2++;
      } else if (v === 3) {
        liveCount++;
        c3++;
      } else if (v === 4) {
        liveCount++;
        c4++;
      }
    }

    if (self > 0) {
      next[i] = survive.includes(liveCount) ? self : 0;
    } else if (birth.includes(liveCount)) {
      if (mode === 'standard') {
        next[i] = 1;
      } else if (mode === 'immigration') {
        next[i] = c1 >= c2 ? 1 : 2;
      } else {
        const counts = [0, c1, c2, c3, c4];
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

export function hitTestTopologyCell(
  spec: TopologySpec,
  topology: GridTopology,
  px: number,
  py: number
): number {
  if (topology === 'square') {
    const cell = spec.cellScale;
    const padX = (spec.width - spec.cols * cell) / 2;
    const padY = (spec.height - spec.rows * cell) / 2;
    const c = Math.floor((px - padX) / cell);
    const r = Math.floor((py - padY) / cell);
    if (c >= 0 && c < spec.cols && r >= 0 && r < spec.rows) {
      return r * spec.cols + c;
    }
    return -1;
  }

  if (topology === 'hex') {
    const maxDistSq = (spec.cellScale * 1.08) ** 2;
    let best = -1;
    let bestDist = maxDistSq;
    for (let i = 0; i < spec.centers.length; i++) {
      const [cx, cy] = spec.centers[i];
      const dx = px - cx;
      const dy = py - cy;
      if (Math.abs(dx) > spec.cellScale * 1.1 || Math.abs(dy) > spec.cellScale * 1.1) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) {
        bestDist = d2;
        best = i;
      }
    }
    return best;
  }

  const bound = spec.cellScale * 1.65;
  for (let i = 0; i < spec.polygons.length; i++) {
    const [cx, cy] = spec.centers[i];
    if (Math.abs(px - cx) > bound || Math.abs(py - cy) > bound) continue;
    const pts = spec.polygons[i];
    if (pointInTri(px, py, pts[0], pts[1], pts[2])) {
      return i;
    }
  }
  return -1;
}
