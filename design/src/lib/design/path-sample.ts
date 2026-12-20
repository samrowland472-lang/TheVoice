import { hasHandle } from "./path-curve";
import type { PathNode, PathPoint } from "./types";

export type Sample = { x: number; y: number; angle: number };

function cubic(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function cubicDeriv(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return 3 * u * u * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * t * t * (p3 - p2);
}

/** Approximate length of one cubic segment by sampling. */
function segmentLength(
  ax: number, ay: number,
  c1x: number, c1y: number,
  c2x: number, c2y: number,
  bx: number, by: number,
  steps = 16,
): number {
  let len = 0;
  let px = ax, py = ay;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = cubic(ax, c1x, c2x, bx, t);
    const y = cubic(ay, c1y, c2y, by, t);
    len += Math.hypot(x - px, y - py);
    px = x; py = y;
  }
  return len;
}

type Seg = {
  ax: number; ay: number;
  c1x: number; c1y: number;
  c2x: number; c2y: number;
  bx: number; by: number;
  len: number;
};

function buildSegments(path: PathNode): Seg[] {
  const pts = path.points;
  if (pts.length < 2) return [];
  const segs: Seg[] = [];
  const n = pts.length;
  const last = path.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    const out = a.out;
    const inn = b.in;
    const has = hasHandle(out) || hasHandle(inn);
    const c1x = has ? a.x + (out?.x ?? 0) : a.x;
    const c1y = has ? a.y + (out?.y ?? 0) : a.y;
    const c2x = has ? b.x + (inn?.x ?? 0) : b.x;
    const c2y = has ? b.y + (inn?.y ?? 0) : b.y;
    const len = segmentLength(a.x, a.y, c1x, c1y, c2x, c2y, b.x, b.y);
    segs.push({ ax: a.x, ay: a.y, c1x, c1y, c2x, c2y, bx: b.x, by: b.y, len });
  }
  return segs;
}

/** Sample position and tangent angle at distance `d` along the path (local coords). */
export function samplePath(path: PathNode, d: number): Sample | null {
  const segs = buildSegments(path);
  if (!segs.length) return null;
  let total = segs.reduce((s, g) => s + g.len, 0);
  if (total < 0.5) return null;
  // Wrap if closed
  if (path.closed && total > 0) {
    d = ((d % total) + total) % total;
  } else {
    d = Math.max(0, Math.min(d, total - 0.01));
  }
  let acc = 0;
  for (const g of segs) {
    if (acc + g.len >= d || g === segs[segs.length - 1]) {
      const local = Math.max(0, Math.min(1, (d - acc) / Math.max(g.len, 0.001)));
      // Binary-ish sample for better accuracy
      let t = local;
      const x = cubic(g.ax, g.c1x, g.c2x, g.bx, t);
      const y = cubic(g.ay, g.c1y, g.c2y, g.by, t);
      const dx = cubicDeriv(g.ax, g.c1x, g.c2x, g.bx, t);
      const dy = cubicDeriv(g.ay, g.c1y, g.c2y, g.by, t);
      const angle = Math.atan2(dy, dx);
      return { x: path.x + x, y: path.y + y, angle };
    }
    acc += g.len;
  }
  return null;
}

/** Approximate total length of the path. */
export function pathLength(path: PathNode): number {
  return buildSegments(path).reduce((s, g) => s + g.len, 0);
}

/** Cumulative distances along the path to each anchor point (including close if closed). */
export function pathPointDistances(path: PathNode): number[] {
  const segs = buildSegments(path);
  if (!segs.length) return [0];
  const dists: number[] = [0];
  let acc = 0;
  for (const g of segs) {
    acc += g.len;
    dists.push(acc);
  }
  // For closed paths the last point is the first; avoid duplicate zero
  if (path.closed && dists.length > 1 && Math.abs(dists[dists.length - 1] - dists[0]) < 0.5) {
    dists.pop();
  }
  return dists;
}
