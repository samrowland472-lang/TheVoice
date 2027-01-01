import { dropHole, setHoleFillRule as stampHoleFillRule, pathFillRule, type PathFillRule } from "./fill-rule";
import { applyPathEdit, clonePathPoint, type PathEditHit } from "./path-edit";
import { autoSmoothPoint, closePathWithCubic, hasHandle } from "./path-curve";
import { joinOpenPathNodes, nearestOpenPathEnd, PEN_SNAP_PX, type PathEnd } from "./path-join";
import { pathNode } from "./node-factory";
import { applyKnifePointToPath, applyKnifeStrokeToPath } from "./knife-apply";
import { asEditablePath } from "./shape-to-path";
import { useDesign } from "./store";
import { setStudioStatus } from "./studio-status";
import type { PathNode, PathPoint } from "./types";
import { isPath } from "./types";
import { formatDistributeGap } from "./distribute-preview";
import { pathPointDistances, samplePath } from "./path-sample";

export function cornerLastPenPoint(): boolean {
  const s = useDesign.getState();
  const doc = s.doc;
  if (!doc || s.tool !== "pen") return false;
  const sel = s.selection[0] ? doc.nodes.find((x) => x.id === s.selection[0]) : null;
  if (!sel || !isPath(sel) || sel.closed || !sel.points.length) return false;
  const last = sel.points[sel.points.length - 1]!;
  if (!hasHandle(last.out) && last.smooth === false) return false;
  const nextPt: PathPoint = { ...last, out: null, smooth: false };
  const points = sel.points.map((p, i) => (i === sel.points.length - 1 ? nextPt : p));
  s.commit();
  s.replaceNode(sel.id, { ...sel, points }, false);
  setPathEditHit({ index: points.length - 1, arm: "anchor" });
  return true;
}

export function appendPenPoint(wx: number, wy: number): string | null {
  const s = useDesign.getState();
  const doc = s.doc;
  if (!doc) return null;
  const sel = s.selection[0] ? doc.nodes.find((x) => x.id === s.selection[0]) : null;
  if (sel && isPath(sel) && !sel.closed) {
    const pt = { x: wx - sel.x, y: wy - sel.y, in: null, out: null, smooth: true };
    s.commit();
    s.replaceNode(sel.id, { ...sel, points: [...sel.points, pt] }, false);
    return sel.id;
  }
  const node = pathNode({
    x: 0,
    y: 0,
    w: doc.artboard.width,
    h: doc.artboard.height,
    points: [{ x: wx, y: wy, in: null, out: null, smooth: true }],
    closed: false,
    stroke: s.color || "#3fc6ff",
    strokeWidth: 3,
    fill: "transparent",
  });
  s.addNode(node, true);
  return node.id;
}

export function setPathEditHit(hit: PathEditHit | null) {
  useDesign.setState({ pathEditHit: hit });
}

export function togglePathPointSelection(index: number, hole?: number) {
  const s = useDesign.getState();
  const key = (p: { index: number; hole?: number }) => `${p.hole ?? ""}:${p.index}`;
  const targetKey = `${hole ?? ""}:${index}`;
  const cur = s.pathPointSelection ?? [];
  const exists = cur.some((p) => key(p) === targetKey);
  const next = exists ? cur.filter((p) => key(p) !== targetKey) : [...cur, { index, hole }];
  useDesign.setState({ pathPointSelection: next, pathEditHit: { index, arm: "anchor", hole } });
}

export function setPathPointSelection(points: { index: number; hole?: number }[]) {
  useDesign.setState({ pathPointSelection: points });
}

/** Keyboard nudge / extend of path point selection along the primary ring. */
export function nudgePathPointSelection(delta: number, extend: boolean) {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return;
  const doc = s.doc;
  if (!doc) return;
  const n = doc.nodes.find((x) => x.id === s.selection[0]);
  if (!n || !isPath(n)) return;
  const points = s.pathPointSelection ?? [];
  if (points.length === 0) return;
  const primary = points[points.length - 1];
  const ring = primary.hole == null ? n.points : (n.holes?.[primary.hole] ?? []);
  if (!ring.length) return;
  const len = ring.length;
  const closed = primary.hole != null || n.closed;
  let nextIdx = primary.index + delta;
  if (closed) {
    nextIdx = ((nextIdx % len) + len) % len;
  } else {
    nextIdx = Math.max(0, Math.min(len - 1, nextIdx));
    if (nextIdx === primary.index) return;
  }
  const nextPoint = { index: nextIdx, hole: primary.hole };
  const key = (p: { index: number; hole?: number }) => `${p.hole ?? ""}:${p.index}`;
  if (!extend) {
    useDesign.setState({
      pathPointSelection: [nextPoint],
      pathEditHit: { index: nextIdx, arm: "anchor", hole: primary.hole },
    });
  } else {
    const has = points.some((p) => key(p) === key(nextPoint));
    let nextSel: { index: number; hole?: number }[];
    if (!has) {
      nextSel = [...points, nextPoint];
    } else {
      nextSel = points.filter((p) => key(p) !== key(primary));
      if (nextSel.length === 0) nextSel = [nextPoint];
    }
    useDesign.setState({
      pathPointSelection: nextSel,
      pathEditHit: { index: nextIdx, arm: "anchor", hole: primary.hole },
    });
  }
  const count = useDesign.getState().pathPointSelection.length;
  // status set by caller
}

export function editPathHit(
  id: string,
  hit: PathEditHit,
  localX: number,
  localY: number,
  keepSmooth: boolean,
  commit = false,
) {
  const s = useDesign.getState();
  const doc = s.doc;
  if (!doc) return;
  const n = doc.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return;
  if (commit) s.commit();
  const next = applyPathEdit(n, hit, localX, localY, keepSmooth);
  s.replaceNode(id, next, false);
  setPathEditHit(hit);
}

function livePath(id: string): PathNode | null {
  const n = useDesign.getState().doc?.nodes.find((x) => x.id === id);
  return n && isPath(n) ? n : null;
}

export function selectPathPoint(index: number, hole?: number) {
  setPathEditHit({ index, arm: "anchor", hole });
}

export function selectPathHole(hole: number) {
  setPathEditHit({ index: 0, arm: "anchor", hole });
}

/** Walk the selected compound path's holes. Returns true when the hit moved. */
export function stepPathHole(delta: number): boolean {
  if (!delta) return false;
  const s = useDesign.getState();
  const hit = s.pathEditHit;
  if (hit?.hole == null) return false;
  const id = s.selection[0];
  if (!id) return false;
  const n = livePath(id);
  const count = n?.holes?.length ?? 0;
  if (count < 1) return false;
  const next = Math.max(0, Math.min(count - 1, hit.hole + delta));
  if (next === hit.hole) return false;
  selectPathHole(next);
  return true;
}

/** Jump to the first (end=false) or last hole. Returns true when the hit moved. */
export function jumpPathHole(end: boolean): boolean {
  const s = useDesign.getState();
  const hit = s.pathEditHit;
  if (hit?.hole == null) return false;
  const id = s.selection[0];
  if (!id) return false;
  const n = livePath(id);
  const count = n?.holes?.length ?? 0;
  if (count < 1) return false;
  const next = end ? count - 1 : 0;
  if (next === hit.hole) return false;
  selectPathHole(next);
  return true;
}

/** Walk points on the picked hole ring. Left/Right. Returns true when handled. */
export function stepPathHolePoint(delta: number): boolean {
  if (!delta) return false;
  const s = useDesign.getState();
  const hit = s.pathEditHit;
  if (hit?.hole == null) return false;
  const id = s.selection[0];
  if (!id) return false;
  const n = livePath(id);
  const ring = n?.holes?.[hit.hole];
  const count = ring?.length ?? 0;
  if (count < 1) return false;
  const cur = ((hit.index % count) + count) % count;
  const next = ((cur + delta) % count + count) % count;
  selectPathPoint(next, hit.hole);
  return true;
}

/** Jump to the first (end=false) or last point on the picked hole ring. */
export function jumpPathHolePoint(end: boolean): boolean {
  const s = useDesign.getState();
  const hit = s.pathEditHit;
  if (hit?.hole == null) return false;
  const id = s.selection[0];
  if (!id) return false;
  const n = livePath(id);
  const ring = n?.holes?.[hit.hole];
  const count = ring?.length ?? 0;
  if (count < 1) return false;
  const next = end ? count - 1 : 0;
  const cur = ((hit.index % count) + count) % count;
  if (cur === next) return false;
  selectPathPoint(next, hit.hole);
  return true;
}

export function setHoleFillRule(id: string, hole: number, rule: PathFillRule) {
  const n = livePath(id);
  if (!n) return;
  const s = useDesign.getState();
  s.commit();
  s.replaceNode(id, stampHoleFillRule(n, hole, rule), false);
  if (s.pathEditHit?.hole !== hole) selectPathHole(hole);
}

export function deletePathHole(id: string, hole: number) {
  const n = livePath(id);
  if (!n) return;
  if (hole < 0 || hole >= (n.holes?.length ?? 0)) return;
  const s = useDesign.getState();
  s.commit();
  const next = dropHole(n, hole);
  s.replaceNode(id, next, false);
  const remaining = next.holes?.length ?? 0;
  if (remaining === 0) {
    setPathEditHit(null);
    return;
  }
  selectPathHole(Math.min(hole, remaining - 1));
}

export function setPathClosed(id: string, closed: boolean) {
  const n = livePath(id);
  if (!n) return;
  if (closed && n.points.length < 3) return;
  const s = useDesign.getState();
  s.commit();
  s.replaceNode(id, closed ? closePathWithCubic(n) : { ...n, closed: false }, false);
}

export function setPathPointPosition(id: string, index: number, x: number, y: number, hole?: number) {
  const n = livePath(id);
  if (!n) return;
  const hit: PathEditHit = { index, arm: "anchor", hole };
  const s = useDesign.getState();
  s.commit("Move point");
  s.replaceNode(id, applyPathEdit(n, hit, x, y, true), false);
  setPathEditHit(hit);
}

export function setPathPointSmooth(id: string, index: number, smooth: boolean, hole?: number) {
  const n = livePath(id);
  if (!n) return;
  const ring = hole == null ? n.points : (n.holes?.[hole] ?? []);
  const pt = ring[index];
  if (!pt) return;
  let nextPt: PathPoint;
  if (smooth) {
    nextPt = autoSmoothPoint(ring, index, hole == null ? n.closed : true);
  } else {
    nextPt = { ...pt, smooth: false };
  }
  const nextRing = ring.map((p, i) => (i === index ? nextPt : p));
  const next: PathNode =
    hole == null ? { ...n, points: nextRing } : { ...n, holes: (n.holes ?? []).map((h, i) => (i === hole ? nextRing : h)) };
  const s = useDesign.getState();
  s.commit();
  s.replaceNode(id, next, false);
  setPathEditHit({ index, arm: "anchor", hole });
}

/** Update in/out handle offsets (relative to the anchor). Pass null to clear a handle. */
export function setPathPointHandles(
  id: string,
  index: number,
  next: { in?: { x: number; y: number } | null; out?: { x: number; y: number } | null },
  hole?: number,
) {
  const n = livePath(id);
  if (!n) return;
  const ring = hole == null ? n.points : (n.holes?.[hole] ?? []);
  const pt = ring[index];
  if (!pt) return;
  const nextPt: PathPoint = {
    ...pt,
    in: next.in !== undefined ? next.in : pt.in,
    out: next.out !== undefined ? next.out : pt.out,
  };
  // If both handles are cleared, force corner.
  if (!nextPt.in && !nextPt.out) nextPt.smooth = false;
  const nextRing = ring.map((p, i) => (i === index ? nextPt : p));
  const nextNode: PathNode =
    hole == null ? { ...n, points: nextRing } : { ...n, holes: (n.holes ?? []).map((h, i) => (i === hole ? nextRing : h)) };
  const s = useDesign.getState();
  s.commit("Edit handles");
  s.replaceNode(id, nextNode, false);
  setPathEditHit({ index, arm: "anchor", hole });
}

export function joinSelectedPathToNearest(wx: number, wy: number, zoom: number): boolean {
  const s = useDesign.getState();
  const doc = s.doc;
  if (!doc) return false;
  const thresh = PEN_SNAP_PX / zoom;
  const open = doc.nodes.filter(isPath).filter((n) => !n.closed);
  const sel = s.selection[0] ? open.find((n) => n.id === s.selection[0]) : null;
  const from = sel
    ? nearestOpenPathEnd([sel], wx, wy, thresh) ?? nearestOpenPathEnd(open, wx, wy, thresh)
    : nearestOpenPathEnd(open, wx, wy, thresh);
  if (!from) return false;
  const to = nearestOpenPathEnd(open, wx, wy, thresh, { id: from.node.id, end: from.end });
  if (!to) return false;
  if (from.node.id === to.node.id) {
    if (from.node.points.length < 3) return false;
    s.commit();
    s.replaceNode(from.node.id, closePathWithCubic(from.node), false);
    setPathEditHit({ index: 0, arm: "anchor" });
    return true;
  }
  const keep = from.node;
  const other = to.node;
  const keepEnd: PathEnd = from.end;
  const merged = joinOpenPathNodes(keep, keepEnd, other, to.end);
  s.commit();
  s.replaceNode(keep.id, merged, false);
  const leftover = useDesign.getState().doc;
  if (leftover) {
    useDesign.setState({
      doc: { ...leftover, nodes: leftover.nodes.filter((n) => n.id !== other.id) },
      selection: [keep.id],
      dirty: true,
    });
  }
  setPathEditHit({
    index: keepEnd === "end" ? Math.max(0, keep.points.length - 1) : 0,
    arm: "anchor",
  });
  return true;
}

function knifePaths(): PathNode[] {
  const s = useDesign.getState();
  const doc = s.doc;
  if (!doc) return [];
  const paths: PathNode[] = [];
  for (const n of doc.nodes) {
    if (!n.visible || n.locked) continue;
    const p = asEditablePath(n);
    if (!p || p.points.length < 2) continue;
    paths.push(p);
  }
  const preferred = s.selection[0] ? paths.find((n) => n.id === s.selection[0]) : undefined;
  return preferred ? [preferred, ...paths.filter((n) => n.id !== preferred.id)] : paths;
}

export function knifeCutAt(wx: number, wy: number, zoom: number): boolean {
  const s = useDesign.getState();
  for (const n of knifePaths()) {
    const applied = applyKnifePointToPath(n, wx, wy, zoom);
    if (!applied) continue;
    s.commit();
    s.replaceNode(n.id, applied.keep, false);
    const ids = [n.id];
    for (const extra of applied.extras) {
      s.addNode(extra, false);
      ids.push(extra.id);
    }
    s.select(ids);
    setPathEditHit({ index: 0, arm: "anchor" });
    return true;
  }
  return false;
}

export function knifeCutStroke(ax: number, ay: number, bx: number, by: number, zoom: number): boolean {
  const dist = Math.hypot(bx - ax, by - ay);
  if (dist < 4 / zoom) return knifeCutAt(bx, by, zoom);
  const s = useDesign.getState();
  let any = false;
  let firstKeep: string | null = null;
  const extraIds: string[] = [];
  for (const n of knifePaths()) {
    const applied = applyKnifeStrokeToPath(n, ax, ay, bx, by);
    if (!applied) continue;
    if (!any) s.commit();
    any = true;
    s.replaceNode(n.id, applied.keep, false);
    if (!firstKeep) firstKeep = n.id;
    for (const extra of applied.extras) {
      s.addNode(extra, false);
      extraIds.push(extra.id);
    }
  }
  if (!any) return knifeCutAt(bx, by, zoom);
  s.select([firstKeep!, ...extraIds].filter(Boolean));
  setPathEditHit({ index: 0, arm: "anchor" });
  return true;
}

export function deletePathPoint(id: string, index: number, hole?: number) {
  const n = livePath(id);
  if (!n) return;
  const s = useDesign.getState();
  if (hole == null) {
    if (n.points.length <= 1) {
      s.select([id]);
      s.removeSelected();
      setPathEditHit(null);
      return;
    }
    const points = n.points.filter((_, i) => i !== index);
    s.commit();
    s.replaceNode(id, { ...n, points, closed: points.length >= 3 ? n.closed : false }, false);
    const nextIndex = Math.min(index, points.length - 1);
    setPathEditHit({ index: nextIndex, arm: "anchor" });
    return;
  }
  const holeRing = n.holes?.[hole];
  if (!holeRing) return;
  s.commit();
  if (holeRing.length <= 2) {
    s.replaceNode(id, dropHole(n, hole), false);
    setPathEditHit(null);
    return;
  }
  const nextHole = holeRing.filter((_, i) => i !== index);
  s.replaceNode(id, { ...n, holes: (n.holes ?? []).map((h, i) => (i === hole ? nextHole : h)) }, false);
  setPathEditHit({ index: Math.min(index, nextHole.length - 1), arm: "anchor", hole });
}

/** Reverse path direction: flip point order and swap in/out handles so curves stay continuous. */
export function reverseSelectedPath(): boolean {
  const s = useDesign.getState();
  const id = s.selection[0];
  if (!id) return false;
  const n = livePath(id);
  if (!n || n.points.length < 2) return false;
  const reverseRing = (pts: PathPoint[]): PathPoint[] =>
    pts.slice().reverse().map((p) => ({
      ...p,
      in: p.out ?? null,
      out: p.in ?? null,
    }));
  s.commit();
  s.replaceNode(
    id,
    {
      ...n,
      points: reverseRing(n.points),
      holes: n.holes?.map(reverseRing),
    },
    false,
  );
  setPathPointSelection([]);
  setPathEditHit(null);
  return true;
}

/** Reverse relative order of multi-selected points (same slots, points reordered among themselves).
 * Swaps in/out handles so local curves reverse with the order. Selection indices stay valid.
 * Mirror flags follow the points. */
export function reverseRelativeSelectedPoints(
  node: PathNode,
  selected: { index: number; hole?: number }[],
): boolean {
  if (selected.length < 2) return false;
  const s = useDesign.getState();
  const byHole = new Map<number | null, number[]>();
  for (const p of selected) {
    const h = p.hole ?? null;
    if (!byHole.has(h)) byHole.set(h, []);
    const arr = byHole.get(h)!;
    if (!arr.includes(p.index)) arr.push(p.index);
  }
  let changed = false;
  let nextPoints = node.points.slice();
  let nextHoles = node.holes ? node.holes.map((h) => h.slice()) : undefined;
  const mirrorMoves: { from: string; to: string; value: boolean }[] = [];
  const mirrorPoints = s.mirrorPoints || {};

  for (const [h, rawIdx] of byHole) {
    const indices = rawIdx.slice().sort((a, b) => a - b);
    if (indices.length < 2) continue;
    const ring = h == null ? nextPoints : nextHoles?.[h];
    if (!ring) continue;
    const picked = indices.map((i) => ring[i]).filter(Boolean);
    if (picked.length !== indices.length) continue;
    const reversed = picked.slice().reverse().map((p) => ({
      ...p,
      in: p.out ?? null,
      out: p.in ?? null,
    }));
    for (let k = 0; k < indices.length; k++) {
      ring[indices[k]!] = reversed[k]!;
    }
    // mirror flags follow the points
    for (let k = 0; k < indices.length; k++) {
      const fromIdx = indices[k]!;
      const toIdx = indices[indices.length - 1 - k]!;
      if (fromIdx === toIdx) continue;
      const fromKey = `${node.id}:${h ?? ""}:${fromIdx}`;
      const toKey = `${node.id}:${h ?? ""}:${toIdx}`;
      const value = !!mirrorPoints[fromKey];
      mirrorMoves.push({ from: fromKey, to: toKey, value });
    }
    changed = true;
  }
  if (!changed) return false;
  s.commit();
  s.replaceNode(
    node.id,
    {
      ...node,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  // apply mirror moves (two-pass to avoid overwrite)
  if (mirrorMoves.length) {
    const temp: Record<string, boolean> = {};
    for (const m of mirrorMoves) temp[m.to] = m.value;
    const setMirrorPoint = s.setMirrorPoint;
    for (const m of mirrorMoves) {
      if (temp[m.to] !== undefined) {
        setMirrorPoint(m.to, temp[m.to]!);
      }
    }
  }
  return true;
}

/** Reverse relative order within each consecutive run of multi-selected points.
 * Non-consecutive selected points form separate runs; each run of length >= 2 is reversed independently.
 * Unselected points and isolated selected points stay put. Handles and Mirror flags follow as in reverseRelativeSelectedPoints. */
export function reverseConsecutiveRunsSelectedPoints(
  node: PathNode,
  selected: { index: number; hole?: number }[],
): boolean {
  if (selected.length < 2) return false;
  const s = useDesign.getState();
  const byHole = new Map<number | null, number[]>();
  for (const p of selected) {
    const h = p.hole ?? null;
    if (!byHole.has(h)) byHole.set(h, []);
    const arr = byHole.get(h)!;
    if (!arr.includes(p.index)) arr.push(p.index);
  }
  let changed = false;
  let nextPoints = node.points.slice();
  let nextHoles = node.holes ? node.holes.map((h) => h.slice()) : undefined;
  const mirrorMoves: { from: string; to: string; value: boolean }[] = [];
  const mirrorPoints = s.mirrorPoints || {};

  for (const [h, rawIdx] of byHole) {
    const indices = rawIdx.slice().sort((a, b) => a - b);
    if (indices.length < 2) continue;
    const ring = h == null ? nextPoints : nextHoles?.[h];
    if (!ring) continue;

    // group into consecutive runs
    const runs: number[][] = [];
    let current: number[] = [indices[0]!];
    for (let i = 1; i < indices.length; i++) {
      if (indices[i]! === indices[i - 1]! + 1) {
        current.push(indices[i]!);
      } else {
        if (current.length >= 2) runs.push(current);
        current = [indices[i]!];
      }
    }
    if (current.length >= 2) runs.push(current);

    for (const run of runs) {
      const picked = run.map((i) => ring[i]).filter(Boolean);
      if (picked.length !== run.length) continue;
      const reversed = picked.slice().reverse().map((p) => ({
        ...p,
        in: p.out ?? null,
        out: p.in ?? null,
      }));
      for (let k = 0; k < run.length; k++) {
        ring[run[k]!] = reversed[k]!;
      }
      // mirror flags follow the points
      for (let k = 0; k < run.length; k++) {
        const fromIdx = run[k]!;
        const toIdx = run[run.length - 1 - k]!;
        if (fromIdx === toIdx) continue;
        const fromKey = `${node.id}:${h ?? ""}:${fromIdx}`;
        const toKey = `${node.id}:${h ?? ""}:${toIdx}`;
        const value = !!mirrorPoints[fromKey];
        mirrorMoves.push({ from: fromKey, to: toKey, value });
      }
      changed = true;
    }
  }
  if (!changed) return false;
  s.commit();
  s.replaceNode(
    node.id,
    {
      ...node,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  // apply mirror moves (two-pass to avoid overwrite)
  if (mirrorMoves.length) {
    const temp: Record<string, boolean> = {};
    for (const m of mirrorMoves) temp[m.to] = m.value;
    const setMirrorPoint = s.setMirrorPoint;
    for (const m of mirrorMoves) {
      if (temp[m.to] !== undefined) {
        setMirrorPoint(m.to, temp[m.to]!);
      }
    }
  }
  return true;
}

/** Compute a rotated relative order preview without committing. Direction +1 cycles points to next higher selected slot. */
export function computeRotatedRelativePoints(
  node: PathNode,
  selected: { index: number; hole?: number }[],
  direction: 1 | -1,
): PathNode | null {
  if (selected.length < 2) return null;
  const byHole = new Map<number | null, number[]>();
  for (const p of selected) {
    const h = p.hole ?? null;
    if (!byHole.has(h)) byHole.set(h, []);
    const arr = byHole.get(h)!;
    if (!arr.includes(p.index)) arr.push(p.index);
  }
  let changed = false;
  const nextPoints = node.points.slice();
  const nextHoles = node.holes ? node.holes.map((h) => h.slice()) : undefined;

  for (const [h, rawIdx] of byHole) {
    const indices = rawIdx.slice().sort((a, b) => a - b);
    if (indices.length < 2) continue;
    const ring = h == null ? nextPoints : nextHoles?.[h];
    if (!ring) continue;
    const picked = indices.map((i) => ring[i]).filter(Boolean);
    if (picked.length !== indices.length) continue;
    const rotated = direction === 1
      ? [...picked.slice(1), picked[0]]
      : [picked[picked.length - 1], ...picked.slice(0, -1)];
    for (let k = 0; k < indices.length; k++) {
      ring[indices[k]!] = rotated[k]!;
    }
    changed = true;
  }
  if (!changed) return null;
  return {
    ...node,
    points: nextPoints,
    holes: nextHoles && nextHoles.length ? nextHoles : undefined,
  };
}

/** Rotate relative order of multi-selected points by one step among their slots.
 * Direction +1 moves each point to the next higher selected index (cycling); -1 the opposite.
 * Handles stay with the points. Mirror flags follow the points. Selection indices remain valid.
 * Non-selected points stay put. */
export function rotateRelativeSelectedPoints(
  node: PathNode,
  selected: { index: number; hole?: number }[],
  direction: 1 | -1,
): boolean {
  if (selected.length < 2) return false;
  const s = useDesign.getState();
  const byHole = new Map<number | null, number[]>();
  for (const p of selected) {
    const h = p.hole ?? null;
    if (!byHole.has(h)) byHole.set(h, []);
    const arr = byHole.get(h)!;
    if (!arr.includes(p.index)) arr.push(p.index);
  }
  let changed = false;
  let nextPoints = node.points.slice();
  let nextHoles = node.holes ? node.holes.map((h) => h.slice()) : undefined;
  const mirrorMoves: { from: string; to: string; value: boolean }[] = [];
  const mirrorPoints = s.mirrorPoints || {};

  for (const [h, rawIdx] of byHole) {
    const indices = rawIdx.slice().sort((a, b) => a - b);
    if (indices.length < 2) continue;
    const ring = h == null ? nextPoints : nextHoles?.[h];
    if (!ring) continue;
    const picked = indices.map((i) => ring[i]).filter(Boolean);
    if (picked.length !== indices.length) continue;
    const rotated = direction === 1
      ? [...picked.slice(1), picked[0]]
      : [picked[picked.length - 1], ...picked.slice(0, -1)];
    for (let k = 0; k < indices.length; k++) {
      ring[indices[k]!] = rotated[k]!;
    }
    // mirror flags follow the points
    for (let k = 0; k < indices.length; k++) {
      // original index of the point that moves to this slot
      const srcK = direction === 1 ? (k + 1) % indices.length : (k - 1 + indices.length) % indices.length;
      const fromIdx = indices[srcK]!;
      const toIdx = indices[k]!;
      if (fromIdx === toIdx) continue;
      const fromKey = `${node.id}:${h ?? ""}:${fromIdx}`;
      const toKey = `${node.id}:${h ?? ""}:${toIdx}`;
      const value = !!mirrorPoints[fromKey];
      mirrorMoves.push({ from: fromKey, to: toKey, value });
    }
    changed = true;
  }
  if (!changed) return false;
  s.commit();
  s.replaceNode(
    node.id,
    {
      ...node,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  // apply mirror moves (two-pass to avoid overwrite)
  if (mirrorMoves.length) {
    const temp: Record<string, boolean> = {};
    for (const m of mirrorMoves) temp[m.to] = m.value;
    const setMirrorPoint = s.setMirrorPoint;
    for (const m of mirrorMoves) {
      if (temp[m.to] !== undefined) {
        setMirrorPoint(m.to, temp[m.to]!);
      }
    }
  }
  return true;
}

/** Rotate multi-selected path points (and their handles) around the selection center by angleDeg.
 * If basePoints/baseHoles are provided, rotate from those (for live drag from original).
 * Returns true if applied.
 */
export function rotateSelectedPathPoints(
  angleDeg: number,
  basePoints?: PathPoint[],
  baseHoles?: PathPoint[][],
): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(angleDeg) < 0.01) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const points = basePoints ?? n.points;
  const holes = baseHoles ?? n.holes;

  // Build a temporary node for coord lookup
  const tempN: PathNode = { ...n, points, holes };
  const coords = selectedPointCoords(tempN, selected);
  if (coords.length < 2) return false;

  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const nextPoints = points.map(clonePathPoint);
  const nextHoles = holes?.map((ring) => ring.map(clonePathPoint));

  for (const { sel } of coords) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const nx = cx + dx * cos - dy * sin;
    const ny = cy + dx * sin + dy * cos;
    const rotH = (h: { x: number; y: number } | null | undefined) => {
      if (!h) return h ?? null;
      return { x: h.x * cos - h.y * sin, y: h.x * sin + h.y * cos };
    };
    ring[sel.index] = { ...p, x: nx, y: ny, in: rotH(p.in), out: rotH(p.out) };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Rotated ${coords.length} points · ${Math.round(angleDeg)}°`);
  return true;
}

type ScaleHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export let lastPathScale = { sx: 1, sy: 1 };

/** Scale multi-selected path points (and their Bézier handles) from the original bbox.
 * Fixed edge/corner is the opposite of the dragged handle. Drag past the fixed point to flip (negative scale). Shift locks aspect (signs follow the cursor half-planes). Alt scales from center.
 * basePoints/baseHoles for live drag from original. Returns true if applied.
 */
export function scaleSelectedPathPoints(
  handle: ScaleHandle,
  mouseLocalX: number,
  mouseLocalY: number,
  shiftKey: boolean,
  altKey: boolean,
  basePoints?: PathPoint[],
  baseHoles?: PathPoint[][],
): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const points = basePoints ?? n.points;
  const holes = baseHoles ?? n.holes;

  const tempN: PathNode = { ...n, points, holes };
  const coords = selectedPointCoords(tempN, selected);
  if (coords.length < 2) return false;

  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const origW = Math.max(1e-6, maxX - minX);
  const origH = Math.max(1e-6, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  // Fixed point (opposite)
  let fixedX = cx;
  let fixedY = cy;
  if (!altKey) {
    if (handle.includes("w")) fixedX = maxX;
    else if (handle.includes("e")) fixedX = minX;
    if (handle.includes("n")) fixedY = maxY;
    else if (handle.includes("s")) fixedY = minY;
  }

  // Compute signed scale from mouse position relative to fixed (negative = flip)
  let sx = 1;
  let sy = 1;
  const involvesX = handle === "e" || handle === "w" || handle === "ne" || handle === "nw" || handle === "se" || handle === "sw";
  const involvesY = handle === "n" || handle === "s" || handle === "ne" || handle === "nw" || handle === "se" || handle === "sw";

  if (involvesX) {
    const handleOrigX = handle.includes("w") ? minX : maxX;
    const origDelta = handleOrigX - fixedX;
    const newDelta = mouseLocalX - fixedX;
    sx = Math.abs(origDelta) > 1e-6 ? newDelta / origDelta : 1;
  }
  if (involvesY) {
    const handleOrigY = handle.includes("n") ? minY : maxY;
    const origDelta = handleOrigY - fixedY;
    const newDelta = mouseLocalY - fixedY;
    sy = Math.abs(origDelta) > 1e-6 ? newDelta / origDelta : 1;
  }

  if (shiftKey) {
    if (involvesX && involvesY) {
      // Aspect lock: uniform magnitude from diagonal, signs from which side of the fixed point the cursor is on
      const origDiag = Math.hypot(origW, origH);
      const mouseDx = mouseLocalX - fixedX;
      const mouseDy = mouseLocalY - fixedY;
      const mouseDiag = Math.hypot(mouseDx, mouseDy);
      const mag = origDiag > 1e-6 ? mouseDiag / origDiag : 1;
      const signX = Math.sign(sx) || 1;
      const signY = Math.sign(sy) || 1;
      sx = mag * signX;
      sy = mag * signY;
    } else if (involvesX) {
      sy = sx;
    } else if (involvesY) {
      sx = sy;
    }
  }

  // Clamp magnitude, preserve sign (allows flip)
  const clamp = (v: number) => {
    const s = Math.sign(v) || 1;
    return s * Math.max(0.01, Math.abs(v));
  };
  sx = clamp(sx);
  sy = clamp(sy);

  lastPathScale = { sx, sy };

  const nextPoints = points.map(clonePathPoint);
  const nextHoles = holes?.map((ring) => ring.map(clonePathPoint));

  for (const { sel } of coords) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const dx = p.x - fixedX;
    const dy = p.y - fixedY;
    const nx = fixedX + dx * sx;
    const ny = fixedY + dy * sy;
    const scaleH = (h: { x: number; y: number } | null | undefined) => {
      if (!h) return h ?? null;
      return { x: h.x * sx, y: h.y * sy };
    };
    ring[sel.index] = { ...p, x: nx, y: ny, in: scaleH(p.in), out: scaleH(p.out) };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const pct = Math.round(((Math.abs(sx) + Math.abs(sy)) / 2) * 100);
  const lock = shiftKey ? " · aspect" : "";
  let flip = "";
  if (sx < 0 && sy < 0) flip = " · flip XY";
  else if (sx < 0) flip = " · flip X";
  else if (sy < 0) flip = " · flip Y";
  setStudioStatus(`Scaled ${coords.length} points · ${pct}%${lock}${flip}`);
  return true;
}

export function nudgeSelectedPathPoints(dx: number, dy: number): boolean {
  const s = useDesign.getState();
  const doc = s.doc;
  if (!doc || (dx === 0 && dy === 0)) return false;
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = doc.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;

  const pointsToMove = (s.pathPointSelection?.length
    ? s.pathPointSelection
    : s.pathEditHit
      ? [{ index: s.pathEditHit.index, hole: s.pathEditHit.hole }]
      : []) as { index: number; hole?: number }[];
  if (!pointsToMove.length) return false;

  // World delta → local (undo rotation)
  let ldx = dx;
  let ldy = dy;
  if (n.rotation) {
    const rad = (-n.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    ldx = dx * cos - dy * sin;
    ldy = dx * sin + dy * cos;
  }

  s.commit(pointsToMove.length > 1 ? "Nudge points" : "Nudge point");
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const pt of pointsToMove) {
    const ring = pt.hole == null ? nextPoints : nextHoles?.[pt.hole];
    if (!ring || pt.index < 0 || pt.index >= ring.length) continue;
    const p = ring[pt.index]!;
    ring[pt.index] = { ...p, x: p.x + ldx, y: p.y + ldy };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const count = pointsToMove.length;
  setStudioStatus(`Nudged ${count} point${count > 1 ? "s" : ""}`);
  return true;
}

export type AlignEdge = "left" | "center" | "right" | "top" | "middle" | "bottom";
type DistAxis = "h" | "v";

function selectedPointCoords(
  n: PathNode,
  selected: { index: number; hole?: number }[],
): { sel: { index: number; hole?: number }; x: number; y: number }[] {
  const out: { sel: { index: number; hole?: number }; x: number; y: number }[] = [];
  for (const sel of selected) {
    const ring = sel.hole == null ? n.points : n.holes?.[sel.hole];
    const p = ring?.[sel.index];
    if (p) out.push({ sel, x: p.x, y: p.y });
  }
  return out;
}

/** Align multi-selected path points to the selection bounds (local space). */
export function alignSelectedPathPoints(edge: AlignEdge): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) return false;

  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  let targetX: number | null = null;
  let targetY: number | null = null;
  if (edge === "left") targetX = minX;
  else if (edge === "center") targetX = midX;
  else if (edge === "right") targetX = maxX;
  else if (edge === "top") targetY = minY;
  else if (edge === "middle") targetY = midY;
  else if (edge === "bottom") targetY = maxY;

  const edgeLabel = edge.charAt(0).toUpperCase() + edge.slice(1);
  s.commit(`Align points ${edgeLabel}`);
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const { sel } of coords) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const next = { ...p };
    if (targetX != null) next.x = targetX;
    if (targetY != null) next.y = targetY;
    ring[sel.index] = next;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Aligned ${coords.length} points · ${edge}`);
  return true;
}

/** Compute align positions for live preview (does not commit). */
export function previewAlignSelectedPathPoints(edge: AlignEdge): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  let targetX: number | null = null;
  let targetY: number | null = null;
  if (edge === "left") targetX = minX;
  else if (edge === "center") targetX = midX;
  else if (edge === "right") targetX = maxX;
  else if (edge === "top") targetY = minY;
  else if (edge === "middle") targetY = midY;
  else if (edge === "bottom") targetY = maxY;
  const points = coords.map((c) => ({
    index: c.sel.index,
    hole: c.sel.hole,
    fromX: c.x,
    fromY: c.y,
    toX: targetX != null ? targetX : c.x,
    toY: targetY != null ? targetY : c.y,
  }));
  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge,
    points,
  });
  setStudioStatus(`Preview · Align ${edge} · ${points.length} points`);
  return true;
}

export function clearPathPointAlignPreview() {
  const s = useDesign.getState();
  s.setPathPointAlignPreview?.(null);
  // status will be overwritten by normal hover or leave
}


/** Distribute multi-selected path points evenly between extremes (local space). Needs 3+. */
export function distributeSelectedPathPoints(axis: DistAxis): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) return false;

  const sorted = coords.slice().sort((a, b) => (axis === "h" ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const start = axis === "h" ? first.x : first.y;
  const end = axis === "h" ? last.x : last.y;
  const step = (end - start) / (sorted.length - 1);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  sorted.forEach((item, i) => {
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    const next = { ...p };
    if (axis === "h") next.x = start + step * i;
    else next.y = start + step * i;
    ring[item.sel.index] = next;
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Distributed ${coords.length} points · ${axis === "h" ? "horizontal" : "vertical"}`);
  return true;
}

/** Compute distribute positions for live preview (does not commit). */
export function previewDistributeSelectedPathPoints(axis: DistAxis): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const sorted = coords.slice().sort((a, b) => (axis === "h" ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const start = axis === "h" ? first.x : first.y;
  const end = axis === "h" ? last.x : last.y;
  const step = (end - start) / (sorted.length - 1);
  const points = sorted.map((item, i) => ({
    index: item.sel.index,
    hole: item.sel.hole,
    fromX: item.x,
    fromY: item.y,
    toX: axis === "h" ? start + step * i : item.x,
    toY: axis === "v" ? start + step * i : item.y,
  }));
  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: axis === "h" ? "dist-h" : "dist-v",
    points,
  });
  setStudioStatus(`Preview · Dist ${axis === "h" ? "H" : "V"} · ${points.length} points`);
  return true;
}

/** Preview distribute with a specific gap, centered on current extremes. */
export function previewDistributeWithGap(axis: DistAxis, gap: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const sorted = coords.slice().sort((a, b) => (axis === "h" ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const start0 = axis === "h" ? first.x : first.y;
  const end0 = axis === "h" ? last.x : last.y;
  const center = (start0 + end0) / 2;
  const count = sorted.length;
  const span = Math.max(0, gap) * (count - 1);
  const start = center - span / 2;
  const points = sorted.map((item, i) => ({
    index: item.sel.index,
    hole: item.sel.hole,
    fromX: item.x,
    fromY: item.y,
    toX: axis === "h" ? start + gap * i : item.x,
    toY: axis === "v" ? start + gap * i : item.y,
  }));
  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: axis === "h" ? "dist-h" : "dist-v",
    points,
  });
  setStudioStatus(`Gap ${formatDistributeGap(gap)} · ${axis === "h" ? "H" : "V"}`);
  return true;
}

/** Apply distribute with a specific gap, centered on current extremes. */
export function applyDistributeWithGap(axis: DistAxis, gap: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) return false;

  const sorted = coords.slice().sort((a, b) => (axis === "h" ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const start0 = axis === "h" ? first.x : first.y;
  const end0 = axis === "h" ? last.x : last.y;
  const center = (start0 + end0) / 2;
  const count = sorted.length;
  const span = Math.max(0, gap) * (count - 1);
  const start = center - span / 2;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  sorted.forEach((item, i) => {
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    const next = { ...p };
    if (axis === "h") next.x = start + gap * i;
    else next.y = start + gap * i;
    ring[item.sel.index] = next;
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Distributed · gap ${formatDistributeGap(gap)} · ${axis === "h" ? "horizontal" : "vertical"}`);
  return true;
}

/** Live numeric preview for a single path point while editing X/Y in the inspector. */
export function setPathPointNumericPreview(
  nodeId: string,
  index: number,
  hole: number | undefined,
  toX: number,
  toY: number,
  axis: "x" | "y",
): boolean {
  const s = useDesign.getState();
  const n = s.doc?.nodes.find((x) => x.id === nodeId);
  if (!n || !isPath(n)) {
    s.setPathPointNumericPreview?.(null);
    return false;
  }
  const pts = hole == null ? n.points : (n.holes?.[hole] ?? null);
  if (!pts || !pts[index]) {
    s.setPathPointNumericPreview?.(null);
    return false;
  }
  const cur = pts[index]!;
  s.setPathPointNumericPreview?.({
    nodeId,
    index,
    hole,
    fromX: cur.x,
    fromY: cur.y,
    toX,
    toY,
    axis,
  });
  const delta = axis === "x" ? toX - cur.x : toY - cur.y;
  const sign = delta >= 0 ? "+" : "";
  setStudioStatus(`Preview · Point ${index + 1} ${axis.toUpperCase()} ${Math.round(axis === "x" ? toX : toY)} (${sign}${Math.round(delta)})`);
  return true;
}

export function clearPathPointNumericPreview() {
  const s = useDesign.getState();
  s.setPathPointNumericPreview?.(null);
}

/** Live numeric preview for a path-point handle (in/out) while editing X/Y or length in the inspector. */
export function setPathPointHandleNumericPreview(
  nodeId: string,
  index: number,
  hole: number | undefined,
  arm: "in" | "out",
  toX: number,
  toY: number,
  axis: "x" | "y" | "len",
): boolean {
  const s = useDesign.getState();
  const n = s.doc?.nodes.find((x) => x.id === nodeId);
  if (!n || !isPath(n)) {
    s.setPathPointHandleNumericPreview?.(null);
    return false;
  }
  const pts = hole == null ? n.points : (n.holes?.[hole] ?? null);
  if (!pts || !pts[index]) {
    s.setPathPointHandleNumericPreview?.(null);
    return false;
  }
  const pt = pts[index]!;
  const cur = arm === "in" ? (pt.in ?? { x: 0, y: 0 }) : (pt.out ?? { x: 0, y: 0 });
  s.setPathPointHandleNumericPreview?.({
    nodeId,
    index,
    hole,
    arm,
    fromX: cur.x,
    fromY: cur.y,
    toX,
    toY,
    axis,
  });
  const delta = axis === "x" ? toX - cur.x : axis === "y" ? toY - cur.y : Math.hypot(toX, toY) - Math.hypot(cur.x, cur.y);
  const sign = delta >= 0 ? "+" : "";
  const label = axis === "len" ? "len" : axis.toUpperCase();
  const shown = axis === "len" ? Math.round(Math.hypot(toX, toY)) : Math.round(axis === "x" ? toX : toY);
  setStudioStatus(`Preview · Handle ${arm} ${label} ${shown} (${sign}${Math.round(delta)})`);
  return true;
}

export function clearPathPointHandleNumericPreview() {
  const s = useDesign.getState();
  s.setPathPointHandleNumericPreview?.(null);
}

type FlipAxis = "x" | "y" | "xy";

/** Flip multi-selected path points (and their Bézier handles) around the selection center.
 * axis "x" mirrors horizontally (sx=-1), "y" vertically, "xy" both.
 * Returns true if applied.
 */
export function flipSelectedPathPoints(axis: FlipAxis): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) return false;

  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

  const sx = axis === "y" ? 1 : -1;
  const sy = axis === "x" ? 1 : -1;

  const axisLabel = axis === "xy" ? "XY" : axis.toUpperCase();
  s.commit(`Flip points ${axisLabel}`);
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const { sel } of coords) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const nx = cx + dx * sx;
    const ny = cy + dy * sy;
    const scaleH = (h: { x: number; y: number } | null | undefined) => {
      if (!h) return h ?? null;
      return { x: h.x * sx, y: h.y * sy };
    };
    ring[sel.index] = { ...p, x: nx, y: ny, in: scaleH(p.in), out: scaleH(p.out) };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const label = axis === "xy" ? "XY" : axis.toUpperCase();
  setStudioStatus(`Flipped ${coords.length} points · ${label}`);
  return true;
}

/** Compute flip positions for live preview (does not commit). */
export function previewFlipSelectedPathPoints(axis: FlipAxis): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const sx = axis === "y" ? 1 : -1;
  const sy = axis === "x" ? 1 : -1;
  const points = coords.map((item) => ({
    index: item.sel.index,
    hole: item.sel.hole,
    fromX: item.x,
    fromY: item.y,
    toX: cx + (item.x - cx) * sx,
    toY: cy + (item.y - cy) * sy,
  }));
  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `flip-${axis}`,
    points,
  });
  setStudioStatus(`Preview · Flip ${axis === "xy" ? "XY" : axis.toUpperCase()} · ${points.length} points`);
  return true;
}

/** Equalize Bézier handle lengths of multi-selected points to the average of existing handles.
 * Preserves direction of each handle. Works per contour. Returns true if changed. */
export function equalizeSelectedHandleLengths(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  const byHole = new Map<number | null, number[]>();
  for (const p of selected) {
    const h = p.hole ?? null;
    if (!byHole.has(h)) byHole.set(h, []);
    const arr = byHole.get(h)!;
    if (!arr.includes(p.index)) arr.push(p.index);
  }

  let changed = false;
  let nextPoints = n.points.slice();
  let nextHoles = n.holes ? n.holes.map((h) => h.slice()) : undefined;

  for (const [h, indices] of byHole) {
    const ring = h == null ? nextPoints : nextHoles?.[h];
    if (!ring) continue;
    const lens: number[] = [];
    for (const idx of indices) {
      const pt = ring[idx];
      if (!pt) continue;
      if (pt.in) lens.push(Math.hypot(pt.in.x, pt.in.y));
      if (pt.out) lens.push(Math.hypot(pt.out.x, pt.out.y));
    }
    if (lens.length === 0) continue;
    const target = lens.reduce((a, b) => a + b, 0) / lens.length;
    if (target < 0.5) continue;
    for (const idx of indices) {
      const pt = ring[idx];
      if (!pt) continue;
      const scaleVec = (v: { x: number; y: number } | null | undefined) => {
        if (!v) return v;
        const len = Math.hypot(v.x, v.y);
        if (len < 0.5) return v;
        const sc = target / len;
        return { x: v.x * sc, y: v.y * sc };
      };
      const nextIn = scaleVec(pt.in);
      const nextOut = scaleVec(pt.out);
      if (nextIn !== pt.in || nextOut !== pt.out) {
        ring[idx] = { ...pt, in: nextIn ?? null, out: nextOut ?? null };
        changed = true;
      }
    }
  }
  if (!changed) return false;
  s.commit();
  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles,
    },
    false,
  );
  setStudioStatus(`Equalized handle lengths · ${selected.length} points`);
  return true;
}

/** Preview a rotation of multi-selected path points around their bbox center (does not commit). */
export function previewRotateSelectedPathPoints(angleDeg: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(angleDeg) < 0.01) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + dx * cos - dy * sin,
      toY: cy + dx * sin + dy * cos,
    };
  });
  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `rot-${Math.round(angleDeg)}`,
    points,
  });
  setStudioStatus(`Preview · Rotate ${Math.round(angleDeg)}° · ${points.length} points`);
  return true;
}

/** Preview a uniform scale of multi-selected path points from their bbox center (does not commit). */
export function previewScaleSelectedPathPoints(factor: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(factor - 1) < 0.001) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const points = coords.map((item) => ({
    index: item.sel.index,
    hole: item.sel.hole,
    fromX: item.x,
    fromY: item.y,
    toX: cx + (item.x - cx) * factor,
    toY: cy + (item.y - cy) * factor,
  }));
  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `scale-${Math.round(factor * 100)}`,
    points,
  });
  setStudioStatus(`Preview · Scale ${Math.round(factor * 100)}% · ${points.length} points`);
  return true;
}

/** Scale multi-selected path points uniformly from their bbox center. Commits history. */
export function scaleSelectedPathPointsBy(factor: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(factor - 1) < 0.001) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;
  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) return false;

  const xs = coords.map((c) => c.x);
  const ys = coords.map((c) => c.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const { sel } of coords) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const nx = cx + dx * factor;
    const ny = cy + dy * factor;
    const scaleH = (h: { x: number; y: number } | null | undefined) => {
      if (!h) return h ?? null;
      return { x: h.x * factor, y: h.y * factor };
    };
    ring[sel.index] = { ...p, x: nx, y: ny, in: scaleH(p.in), out: scaleH(p.out) };
  }

  const pct = Math.round(factor * 100);
  s.commit(`Scale points ${pct}%`);
  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Scaled ${coords.length} points · ${pct}%`);
  return true;
}

/** Rotate multi-selected path points around their bbox center by angleDeg. Commits history. */
export function rotateSelectedPathPointsBy(angleDeg: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(angleDeg) < 0.01) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;
  const deg = Math.round(angleDeg);
  s.commit(`Rotate points ${deg}°`);
  return rotateSelectedPathPoints(angleDeg);
}


/** Delete all multi-selected path points (outer contour and holes).
 * Filters each ring independently. Drops a hole if fewer than 3 points remain.
 * Opens the path if the outer contour falls below 3 points.
 * Removes the node entirely if the outer contour is emptied.
 * Clears the point selection and reports the count. */
export function deleteSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  const byHole = new Map<number | null, Set<number>>();
  for (const p of selected) {
    const h = p.hole ?? null;
    if (!byHole.has(h)) byHole.set(h, new Set());
    byHole.get(h)!.add(p.index);
  }

  let removed = 0;

  // Outer contour
  const outerDel = byHole.get(null) ?? new Set<number>();
  const nextPoints = n.points.filter((_, i) => !outerDel.has(i));
  removed += n.points.length - nextPoints.length;

  // Holes — rebuild surviving rings and matching fill rules
  const origHoles = n.holes ?? [];
  const origRules = n.holeFillRules ?? [];
  const nextHoles: PathPoint[][] = [];
  const nextRules: PathFillRule[] = [];

  for (let h = 0; h < origHoles.length; h++) {
    const del = byHole.get(h) ?? new Set<number>();
    const filtered = origHoles[h]!.filter((_, i) => !del.has(i));
    removed += origHoles[h]!.length - filtered.length;
    if (filtered.length >= 3) {
      nextHoles.push(filtered);
      nextRules.push(origRules[h] ?? pathFillRule(n));
    }
  }

  if (removed === 0) return false;

  const closed = nextPoints.length >= 3 ? n.closed : false;

  s.commit(`Delete ${removed} point${removed === 1 ? "" : "s"}`);

  if (nextPoints.length === 0) {
    s.removeSelected();
    setStudioStatus(`Deleted path · ${removed} points`);
  } else {
    s.replaceNode(
      id,
      {
        ...n,
        points: nextPoints,
        holes: nextHoles.length ? nextHoles : undefined,
        holeFillRules: nextRules.length ? nextRules : undefined,
        closed,
      },
      false,
    );
    setStudioStatus(`Deleted ${removed} point${removed === 1 ? "" : "s"}`);
  }

  useDesign.setState({ pathPointSelection: [], pathEditHit: null });
  return true;
}

/** Collapse multi-selected path points to their average (centroid) position.
 * Moves anchors; relative handles travel with them. Works on outer contour and holes. */
export function collapseSelectedPathPointsToAverage(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 2) return false;

  const sumX = coords.reduce((a, c) => a + c.x, 0);
  const sumY = coords.reduce((a, c) => a + c.y, 0);
  const avgX = sumX / coords.length;
  const avgY = sumY / coords.length;

  s.commit(`Collapse ${coords.length} points to average`);
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const { sel } of coords) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;
    ring[sel.index] = { ...p, x: avgX, y: avgY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Collapsed ${coords.length} point${coords.length === 1 ? "" : "s"} to average`);
  return true;
}

/** Space selected path points evenly along the line of their two farthest points. */
export function spaceSelectedPathPointsEvenlyOnLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) return false;

  // Farthest pair defines the line
  let maxDist = 0;
  let a = coords[0]!;
  let b = coords[0]!;
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const d = Math.hypot(coords[i]!.x - coords[j]!.x, coords[i]!.y - coords[j]!.y);
      if (d > maxDist) {
        maxDist = d;
        a = coords[i]!;
        b = coords[j]!;
      }
    }
  }
  if (maxDist < 1) return false;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;

  const projected = coords
    .map((c) => {
      const t = (c.x - a.x) * ux + (c.y - a.y) * uy;
      return { ...c, t };
    })
    .sort((p, q) => p.t - q.t);

  const startT = projected[0]!.t;
  const endT = projected[projected.length - 1]!.t;
  const step = (endT - startT) / (projected.length - 1);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  projected.forEach((item, i) => {
    const t = startT + step * i;
    const newX = a.x + t * ux;
    const newY = a.y + t * uy;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${coords.length} points evenly on line`);
  return true;
}

/** Preview space selected path points evenly along the line of their two farthest points. */
export function previewSpaceSelectedPathPointsEvenlyOnLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let maxDist = 0;
  let a = coords[0]!;
  let b = coords[0]!;
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const d = Math.hypot(coords[i]!.x - coords[j]!.x, coords[i]!.y - coords[j]!.y);
      if (d > maxDist) {
        maxDist = d;
        a = coords[i]!;
        b = coords[j]!;
      }
    }
  }
  if (maxDist < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;

  const projected = coords
    .map((c) => {
      const t = (c.x - a.x) * ux + (c.y - a.y) * uy;
      return { ...c, t };
    })
    .sort((p, q) => p.t - q.t);

  const startT = projected[0]!.t;
  const endT = projected[projected.length - 1]!.t;
  const step = (endT - startT) / (projected.length - 1);

  const points = projected.map((item, i) => {
    const t = startT + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: a.x + t * ux,
      toY: a.y + t * uy,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "line",
    points,
  });
  setStudioStatus(`Preview · Space on line · ${points.length} points`);
  return true;
}

/** Space selected path points evenly along the current path arc (same ring, 3+). */
export function spaceSelectedPathPointsAlongPath(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const tempPath: PathNode = {
    ...n,
    points: ringPoints,
    holes: undefined,
    closed: hole != null || n.closed,
    x: 0,
    y: 0,
  };
  const dists = pathPointDistances(tempPath);
  const withDist = selected
    .map((sel) => ({
      sel,
      dist: dists[sel.index] ?? 0,
      x: ringPoints[sel.index]!.x,
      y: ringPoints[sel.index]!.y,
    }))
    .sort((a, b) => a.dist - b.dist);

  const startD = withDist[0]!.dist;
  const endD = withDist[withDist.length - 1]!.dist;
  if (endD - startD < 1) return false;
  const step = (endD - startD) / (withDist.length - 1);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withDist.forEach((item, i) => {
    const targetD = startD + step * i;
    const sample = samplePath(tempPath, targetD);
    if (!sample) return;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: sample.x, y: sample.y };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${withDist.length} points along path`);
  return true;
}

/** Preview space selected path points evenly along the current path arc. */
export function previewSpaceSelectedPathPointsAlongPath(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const tempPath: PathNode = {
    ...n,
    points: ringPoints,
    holes: undefined,
    closed: hole != null || n.closed,
    x: 0,
    y: 0,
  };
  const dists = pathPointDistances(tempPath);
  const withDist = selected
    .map((sel) => ({
      sel,
      dist: dists[sel.index] ?? 0,
      x: ringPoints[sel.index]!.x,
      y: ringPoints[sel.index]!.y,
    }))
    .sort((a, b) => a.dist - b.dist);

  const startD = withDist[0]!.dist;
  const endD = withDist[withDist.length - 1]!.dist;
  if (endD - startD < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const step = (endD - startD) / (withDist.length - 1);

  const points = withDist.map((item, i) => {
    const targetD = startD + step * i;
    const sample = samplePath(tempPath, targetD);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: sample ? sample.x : item.x,
      toY: sample ? sample.y : item.y,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "path",
    points,
  });
  setStudioStatus(`Preview · Space on path · ${points.length} points`);
  return true;
}

/** Space selected path points evenly by angle on the circle of their centroid + average radius (same ring, 3+). */
export function spaceSelectedPathPointsOnCircle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  // Centroid as center
  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  // Average radius
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const r = radii.reduce((sum, rad) => sum + rad, 0) / radii.length;
  if (r < 1) return false;

  // Sort by current angle
  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Even angle step (full circle)
  const step = (Math.PI * 2) / withAngle.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    const newX = cx + Math.cos(angle) * r;
    const newY = cy + Math.sin(angle) * r;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${withAngle.length} points on circle`);
  return true;
}

/** Preview space selected path points evenly by angle on their circle. */
export function previewSpaceSelectedPathPointsOnCircle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const r = radii.reduce((sum, rad) => sum + rad, 0) / radii.length;
  if (r < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withAngle.length;

  const points = withAngle.map((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + Math.cos(angle) * r,
      toY: cy + Math.sin(angle) * r,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "circle",
    points,
  });
  setStudioStatus(`Preview · Space on circle · ${points.length} points`);
  return true;
}

/** Move selected path points to equal radius around their centroid (keep angles, same ring, 2+). */
export function equalizeSelectedPathPointsRadius(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const r = radii.reduce((sum, rad) => sum + rad, 0) / radii.length;
  if (r < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const newX = cx + (dx / dist) * r;
    const newY = cy + (dy / dist) * r;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized radius for ${coords.length} points`);
  return true;
}

/** Preview equalize selected path points to average radius around centroid. */
export function previewEqualizeSelectedPathPointsRadius(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const r = radii.reduce((sum, rad) => sum + rad, 0) / radii.length;
  if (r < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (dx / dist) * r,
      toY: cy + (dy / dist) * r,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "radius",
    points,
  });
  setStudioStatus(`Preview · Equal radius · ${points.length} points`);
  return true;
}

/** Scale selected path points' polar radii around their centroid by a factor (preserve angles, same ring, 2+). */
export function scaleSelectedPathPointsRadiusByFactor(factor: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(factor - 1) < 0.001) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const newX = cx + (dx / dist) * dist * factor;
    const newY = cy + (dy / dist) * dist * factor;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Scaled polar radius ×${factor.toFixed(2)} for ${coords.length} points`);
  return true;
}

/** Preview scale selected path points' polar radii around centroid by factor. */
export function previewScaleSelectedPathPointsRadiusByFactor(factor: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(factor - 1) < 0.001) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (dx / dist) * dist * factor,
      toY: cy + (dy / dist) * dist * factor,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-radius-${Math.round(factor * 100)}`,
    points,
  });
  setStudioStatus(`Preview · Polar radius ×${factor.toFixed(2)} · ${points.length} points`);
  return true;
}

/** Set selected path points' polar radii around their centroid to an absolute radius (preserve angles, same ring, 2+). Relative handles travel with anchors. */
export function setSelectedPathPointsRadiusTo(radius: number): boolean {
  const R = Math.max(1, Math.min(800, Number(radius) || 80));
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const newX = cx + (dx / dist) * R;
    const newY = cy + (dy / dist) * R;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Set polar radius to ${R.toFixed(1)}px for ${coords.length} points`);
  return true;
}

/** Preview set selected path points' polar radii around centroid to absolute radius. */
export function previewSetSelectedPathPointsRadiusTo(radius: number): boolean {
  const R = Math.max(1, Math.min(800, Number(radius) || 80));
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (dx / dist) * R,
      toY: cy + (dy / dist) * R,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-radius-abs-${R.toFixed(0)}`,
    points,
  });
  setStudioStatus(`Preview · Polar radius ${R.toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Offset polar angles of selected path points around their centroid by degrees (preserve radii, same ring, 2+). Relative handles travel with anchors. */
export function offsetSelectedPathPointsPolarAngleBy(degrees: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(degrees) < 0.1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const newX = cx + dx * cos - dy * sin;
    const newY = cy + dx * sin + dy * cos;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Offset polar angle by ${degrees.toFixed(1)}° for ${coords.length} points`);
  return true;
}

/** Preview offset polar angles of selected path points around centroid by degrees. */
export function previewOffsetSelectedPathPointsPolarAngleBy(degrees: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(degrees) < 0.1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + dx * cos - dy * sin,
      toY: cy + dx * sin + dy * cos,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-angle-off-${Math.round(degrees)}`,
    points,
  });
  setStudioStatus(`Preview · Polar angle ${degrees > 0 ? "+" : ""}${degrees.toFixed(1)}° · ${points.length} points`);
  return true;
}


/** Offset polar radii of selected path points around their centroid by a delta px (preserve angles, same ring, 2+). Relative handles travel with anchors. */
export function offsetSelectedPathPointsPolarRadiusBy(delta: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(delta) < 0.1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const newR = Math.max(0.5, r + delta);
    const scale = r > 0.1 ? newR / r : 1;
    const newX = cx + dx * scale;
    const newY = cy + dy * scale;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Offset polar radius by ${delta > 0 ? "+" : ""}${delta.toFixed(1)}px for ${coords.length} points`);
  return true;
}

/** Preview offset polar radii of selected path points around centroid by delta px. */
export function previewOffsetSelectedPathPointsPolarRadiusBy(delta: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(delta) < 0.1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const newR = Math.max(0.5, r + delta);
    const scale = r > 0.1 ? newR / r : 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + dx * scale,
      toY: cy + dy * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-radius-off-${Math.round(delta)}`,
    points,
  });
  setStudioStatus(`Preview · Polar radius ${delta > 0 ? "+" : ""}${delta.toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Scale polar angles of selected path points around their centroid by a factor (preserve radii, same ring, 2+). Angles are scaled relative to the circular mean angle. Relative handles travel with anchors. */
export function scaleSelectedPathPointsPolarAngleByFactor(factor: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(factor - 1) < 0.001) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const angs = coords.map((c) => Math.atan2(c.y - cy, c.x - cx));
  const sumCos = angs.reduce((s, a) => s + Math.cos(a), 0);
  const sumSin = angs.reduce((s, a) => s + Math.sin(a), 0);
  const meanAng = Math.atan2(sumSin, sumCos);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.1) return;
    let ang = Math.atan2(dy, dx);
    let delta = ang - meanAng;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const newAng = meanAng + delta * factor;
    const newX = cx + r * Math.cos(newAng);
    const newY = cy + r * Math.sin(newAng);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Scaled polar angle ×${factor.toFixed(2)} for ${coords.length} points`);
  return true;
}

/** Preview scale polar angles of selected path points around centroid by factor. */
export function previewScaleSelectedPathPointsPolarAngleByFactor(factor: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1 || Math.abs(factor - 1) < 0.001) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const angs = coords.map((c) => Math.atan2(c.y - cy, c.x - cx));
  const sumCos = angs.reduce((s, a) => s + Math.cos(a), 0);
  const sumSin = angs.reduce((s, a) => s + Math.sin(a), 0);
  const meanAng = Math.atan2(sumSin, sumCos);

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.1) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    let ang = Math.atan2(dy, dx);
    let delta = ang - meanAng;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const newAng = meanAng + delta * factor;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + r * Math.cos(newAng),
      toY: cy + r * Math.sin(newAng),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-angle-scale-${Math.round(factor * 100)}`,
    points,
  });
  setStudioStatus(`Preview · Polar angle ×${factor.toFixed(2)} · ${points.length} points`);
  return true;
}

/** Mirror polar angles of selected path points around their centroid across the circular mean angle (radii preserved, same ring). Relative handles travel with anchors. */
export function mirrorSelectedPathPointsPolarAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const angs = coords.map((c) => Math.atan2(c.y - cy, c.x - cx));
  const sumCos = angs.reduce((s, a) => s + Math.cos(a), 0);
  const sumSin = angs.reduce((s, a) => s + Math.sin(a), 0);
  const meanAng = Math.atan2(sumSin, sumCos);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.1) return;
    let ang = Math.atan2(dy, dx);
    let delta = ang - meanAng;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const newAng = meanAng - delta;
    const newX = cx + r * Math.cos(newAng);
    const newY = cy + r * Math.sin(newAng);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Mirrored polar angles for ${coords.length} points`);
  return true;
}

/** Preview mirror polar angles of selected path points around centroid across mean angle. */
export function previewMirrorSelectedPathPointsPolarAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const angs = coords.map((c) => Math.atan2(c.y - cy, c.x - cx));
  const sumCos = angs.reduce((s, a) => s + Math.cos(a), 0);
  const sumSin = angs.reduce((s, a) => s + Math.sin(a), 0);
  const meanAng = Math.atan2(sumSin, sumCos);

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.1) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    let ang = Math.atan2(dy, dx);
    let delta = ang - meanAng;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const newAng = meanAng - delta;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + r * Math.cos(newAng),
      toY: cy + r * Math.sin(newAng),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polar-angle-mirror",
    points,
  });
  setStudioStatus(`Preview · Mirror polar angles · ${points.length} points`);
  return true;
}

/** Mirror polar radii of selected path points around their centroid across the mean radius (angles preserved, same ring). Relative handles travel with anchors. */
export function mirrorSelectedPathPointsPolarRadii(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.1) return;
    let newR = 2 * meanR - r;
    if (newR < 0.1) newR = 0.1;
    const scale = newR / r;
    const newX = cx + dx * scale;
    const newY = cy + dy * scale;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Mirrored polar radii for ${coords.length} points`);
  return true;
}

/** Preview mirror polar radii of selected path points around centroid across mean radius. */
export function previewMirrorSelectedPathPointsPolarRadii(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.1) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    let newR = 2 * meanR - r;
    if (newR < 0.1) newR = 0.1;
    const scale = newR / r;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + dx * scale,
      toY: cy + dy * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polar-radius-mirror",
    points,
  });
  setStudioStatus(`Preview · Mirror polar radii · ${points.length} points`);
  return true;
}

/** Equalize polar radii of selected path points around their centroid to the mean radius (angles preserved, same ring, 2+). Relative handles travel with anchors. */
export function equalizeSelectedPathPointsPolarRadii(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;
  if (meanR < 0.5) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy) || 1;
    const scale = meanR / r;
    const newX = cx + dx * scale;
    const newY = cy + dy * scale;
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized polar radii to ${meanR.toFixed(1)}px for ${coords.length} points`);
  return true;
}

/** Preview equalize polar radii of selected path points around centroid to mean radius. */
export function previewEqualizeSelectedPathPointsPolarRadii(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;
  if (meanR < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy) || 1;
    const scale = meanR / r;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + dx * scale,
      toY: cy + dy * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarradii",
    points,
  });
  setStudioStatus(`Preview · Equal polar radii to ${meanR.toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Snap polar radii of selected path points around their centroid to the nearest step (angles preserved, same ring, 2+). Relative handles travel with anchors. */
export function snapSelectedPathPointsPolarRadiiTo(step: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;
  if (!(step > 0)) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let moved = 0;
  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const snapped = Math.max(0.5, Math.round(r / step) * step);
    if (Math.abs(snapped - r) < 0.05) return;
    const scale = snapped / (r || 1);
    const newX = cx + dx * scale;
    const newY = cy + dy * scale;
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  });

  if (moved === 0) {
    s.undo(); // no-op, revert commit
    setStudioStatus(`Polar radii already on ${step}px grid`);
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Snapped polar radii to ${step}px for ${moved} points`);
  return true;
}

/** Preview snap polar radii of selected path points around centroid to nearest step. */
export function previewSnapSelectedPathPointsPolarRadiiTo(step: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;
  if (!(step > 0)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const snapped = Math.max(0.5, Math.round(r / step) * step);
    const scale = snapped / (r || 1);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + dx * scale,
      toY: cy + dy * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarradii",
    points,
  });
  setStudioStatus(`Preview · Snap polar radii to ${step}px · ${points.length} points`);
  return true;
}

/** Distribute polar radii of selected path points around their centroid from min to max (angles preserved, sorted by angle, same ring, 2+). Relative handles travel with anchors. */
export function distributeSelectedPathPointsPolarRadii(reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  if (Math.abs(maxR - minR) < 0.5) {
    setStudioStatus("Polar radii already nearly equal");
    return false;
  }

  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const t = nPts <= 1 ? 0 : i / (nPts - 1);
    const newR = reverse ? maxR - (maxR - minR) * t : minR + (maxR - minR) * t;
    if (Math.abs(newR - item.r) < 0.05) return;
    const scale = newR / (item.r || 1);
    const newX = cx + (item.x - cx) * scale;
    const newY = cy + (item.y - cy) * scale;
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Polar radii already distributed");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Distributed polar radii ${reverse ? "max→min" : "min→max"} by angle · ${minR.toFixed(1)}–${maxR.toFixed(1)}px · ${moved} points`);
  return true;
}

/** Preview distribute polar radii of selected path points around centroid from min to max. */
export function previewDistributeSelectedPathPointsPolarRadii(reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  if (Math.abs(maxR - minR) < 0.5) {
    s.setPathPointAlignPreview?.(null);
    setStudioStatus("Preview · Polar radii already nearly equal");
    return false;
  }

  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;

  const points = sorted.map((item, i) => {
    const t = nPts <= 1 ? 0 : i / (nPts - 1);
    const newR = reverse ? maxR - (maxR - minR) * t : minR + (maxR - minR) * t;
    const scale = newR / (item.r || 1);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (item.x - cx) * scale,
      toY: cy + (item.y - cy) * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarradii",
    points,
  });
  setStudioStatus(`Preview · Distribute polar radii ${reverse ? "max→min" : "min→max"} by angle · ${minR.toFixed(1)}–${maxR.toFixed(1)}px · ${points.length} points`);
  return true;
}


/** Distribute polar angles of selected path points around their centroid from min to max (radii preserved, sorted by radius, same ring, 2+). Relative handles travel with anchors. */
export function distributeSelectedPathPointsPolarAngles(reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  if (Math.abs(maxA - minA) < 0.05) {
    setStudioStatus("Polar angles already nearly equal");
    return false;
  }

  const sorted = [...withPolar].sort((a, b) => a.r - b.r);
  const nPts = sorted.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const t = nPts <= 1 ? 0 : i / (nPts - 1);
    const newA = reverse ? maxA - (maxA - minA) * t : minA + (maxA - minA) * t;
    if (Math.abs(newA - item.angle) < 0.01) return;
    const newX = cx + item.r * Math.cos(newA);
    const newY = cy + item.r * Math.sin(newA);
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Polar angles already distributed");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Distributed polar angles ${reverse ? "max→min" : "min→max"} by radius · ${((minA*180)/Math.PI).toFixed(1)}–${((maxA*180)/Math.PI).toFixed(1)}° · ${moved} points`);
  return true;
}

/** Preview distribute polar angles of selected path points around centroid from min to max. */
export function previewDistributeSelectedPathPointsPolarAngles(reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  if (Math.abs(maxA - minA) < 0.05) {
    s.setPathPointAlignPreview?.(null);
    setStudioStatus("Preview · Polar angles already nearly equal");
    return false;
  }

  const sorted = [...withPolar].sort((a, b) => a.r - b.r);
  const nPts = sorted.length;

  const points = sorted.map((item, i) => {
    const t = nPts <= 1 ? 0 : i / (nPts - 1);
    const newA = reverse ? maxA - (maxA - minA) * t : minA + (maxA - minA) * t;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + item.r * Math.cos(newA),
      toY: cy + item.r * Math.sin(newA),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarangles",
    points,
  });
  setStudioStatus(`Preview · Distribute polar angles ${reverse ? "max→min" : "min→max"} by radius · ${((minA*180)/Math.PI).toFixed(1)}–${((maxA*180)/Math.PI).toFixed(1)}° · ${points.length} points`);
  return true;
}

/** Set polar angles of selected path points around their centroid to an absolute degrees value (preserve radii, same ring, 2+). Relative handles travel with anchors. */
export function setSelectedPathPointsPolarAngleTo(degrees: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const targetRad = (degrees * Math.PI) / 180;
  const cos = Math.cos(targetRad);
  const sin = Math.sin(targetRad);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  coords.forEach((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const newX = cx + r * cos;
    const newY = cy + r * sin;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Set polar angle to ${degrees > 0 ? "+" : ""}${degrees.toFixed(1)}° for ${coords.length} points`);
  return true;
}

/** Preview set polar angles of selected path points around centroid to absolute degrees. */
export function previewSetSelectedPathPointsPolarAngleTo(degrees: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const targetRad = (degrees * Math.PI) / 180;
  const cos = Math.cos(targetRad);
  const sin = Math.sin(targetRad);

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + r * cos,
      toY: cy + r * sin,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-angle-abs-${Math.round(degrees)}`,
    points,
  });
  setStudioStatus(`Preview · Polar angle ${degrees > 0 ? "+" : ""}${degrees.toFixed(1)}° · ${points.length} points`);
  return true;
}

/** Move selected path points so consecutive chord lengths are equal (same ring, 3+, sorted by index). */
export function equalizeSelectedPathPointsChords(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  // Sort by index to form the chain
  coords.sort((a, b) => a.index - b.index);

  // Compute cumulative distances along the polyline
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    total += d;
    cum.push(total);
  }
  if (total < 2) return false;

  const step = total / (coords.length - 1);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  // Place points at equal chord steps along the original polyline
  let seg = 0;
  for (let i = 0; i < coords.length; i++) {
    const target = i * step;
    while (seg < cum.length - 1 && cum[seg + 1]! < target - 1e-6) {
      seg++;
    }
    const prev = coords[seg]!;
    const next = coords[Math.min(seg + 1, coords.length - 1)]!;
    const segStart = cum[seg]!;
    const segLen = cum[seg + 1]! - segStart || 1;
    const t = Math.max(0, Math.min(1, (target - segStart) / segLen));
    const newX = prev.x + (next.x - prev.x) * t;
    const newY = prev.y + (next.y - prev.y) * t;

    const item = coords[i]!;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized chords for ${coords.length} points`);
  return true;
}

/** Preview equalize selected path points to equal chord lengths. */
export function previewEqualizeSelectedPathPointsChords(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    total += d;
    cum.push(total);
  }
  if (total < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const step = total / (coords.length - 1);

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];
  let seg = 0;
  for (let i = 0; i < coords.length; i++) {
    const target = i * step;
    while (seg < cum.length - 1 && cum[seg + 1]! < target - 1e-6) {
      seg++;
    }
    const prev = coords[seg]!;
    const next = coords[Math.min(seg + 1, coords.length - 1)]!;
    const segStart = cum[seg]!;
    const segLen = cum[seg + 1]! - segStart || 1;
    const t = Math.max(0, Math.min(1, (target - segStart) / segLen));
    const newX = prev.x + (next.x - prev.x) * t;
    const newY = prev.y + (next.y - prev.y) * t;
    const item = coords[i]!;
    points.push({
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    });
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "chord",
    points,
  });
  setStudioStatus(`Preview · Equal chords · ${points.length} points`);
  return true;
}

/** Project selected path points onto the line defined by their two farthest points, preserving relative order and projected positions (so they become collinear). */
export function projectSelectedPathPointsToLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) return false;

  // Farthest pair defines the line
  let maxDist = 0;
  let a = coords[0]!;
  let b = coords[0]!;
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const d = Math.hypot(coords[i]!.x - coords[j]!.x, coords[i]!.y - coords[j]!.y);
      if (d > maxDist) {
        maxDist = d;
        a = coords[i]!;
        b = coords[j]!;
      }
    }
  }
  if (maxDist < 1) return false;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const t = (item.x - a.x) * ux + (item.y - a.y) * uy;
    const newX = a.x + t * ux;
    const newY = a.y + t * uy;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Projected ${coords.length} points to line`);
  return true;
}

/** Preview project selected path points onto the line of their two farthest points. */
export function previewProjectSelectedPathPointsToLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selectedPointCoords(n, selected);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let maxDist = 0;
  let a = coords[0]!;
  let b = coords[0]!;
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const d = Math.hypot(coords[i]!.x - coords[j]!.x, coords[i]!.y - coords[j]!.y);
      if (d > maxDist) {
        maxDist = d;
        a = coords[i]!;
        b = coords[j]!;
      }
    }
  }
  if (maxDist < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;

  const points = coords.map((item) => {
    const t = (item.x - a.x) * ux + (item.y - a.y) * uy;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: a.x + t * ux,
      toY: a.y + t * uy,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "project",
    points,
  });
  setStudioStatus(`Preview · Project to line · ${points.length} points`);
  return true;
}

/** Equalize angular spacing of selected path points around their centroid while preserving each point’s radius. Same ring required. */
export function equalizeSelectedPathPointsAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  // Centroid as center
  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((c) => {
    const dx = c.x - cx;
    const dy = c.y - cy;
    return {
      ...c,
      radius: Math.hypot(dx, dy),
      angle: Math.atan2(dy, dx),
    };
  });

  // Sort by current angle
  withPolar.sort((a, b) => a.angle - b.angle);

  // Even angle step (full circle)
  const step = (Math.PI * 2) / withPolar.length;
  const baseAngle = withPolar[0]!.angle;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withPolar.forEach((item, i) => {
    const angle = baseAngle + step * i;
    const newX = cx + Math.cos(angle) * item.radius;
    const newY = cy + Math.sin(angle) * item.radius;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized angles for ${withPolar.length} points`);
  return true;
}

/** Preview equalize angular spacing of selected path points around centroid, preserving radii. */
export function previewEqualizeSelectedPathPointsAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((c) => {
    const dx = c.x - cx;
    const dy = c.y - cy;
    return {
      ...c,
      radius: Math.hypot(dx, dy),
      angle: Math.atan2(dy, dx),
    };
  });

  withPolar.sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withPolar.length;
  const baseAngle = withPolar[0]!.angle;

  const points = withPolar.map((item, i) => {
    const angle = baseAngle + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + Math.cos(angle) * item.radius,
      toY: cy + Math.sin(angle) * item.radius,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "angles",
    points,
  });
  setStudioStatus(`Preview · Equal angles · ${points.length} points`);
  return true;
}

/** Straighten selected path points onto the line between the index-min and index-max selected points (same ring, 3+). Preserves relative projected spacing. Relative handles travel with anchors. */
export function straightenSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  // Sort by index to get sequential extremes
  coords.sort((a, b) => a.index - b.index);
  const a = coords[0]!;
  const b = coords[coords.length - 1]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return false;
  const ux = dx / len;
  const uy = dy / len;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const t = (item.x - a.x) * ux + (item.y - a.y) * uy;
    const newX = a.x + t * ux;
    const newY = a.y + t * uy;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Straightened ${coords.length} points`);
  return true;
}

/** Preview straighten selected path points onto the line between index extremes (same ring). */
export function previewStraightenSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);
  const a = coords[0]!;
  const b = coords[coords.length - 1]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const ux = dx / len;
  const uy = dy / len;

  const points = coords.map((item) => {
    const t = (item.x - a.x) * ux + (item.y - a.y) * uy;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: a.x + t * ux,
      toY: a.y + t * uy,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "straighten",
    points,
  });
  setStudioStatus(`Preview · Straighten · ${points.length} points`);
  return true;
}

/** Fit selected path points to the least-squares best-fit line through their centroid (same ring, 3+). Preserves relative projected spacing. Relative handles travel with anchors. */
export function fitSelectedPathPointsToLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  // Centroid
  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  // Covariance
  let sxx = 0, syy = 0, sxy = 0;
  for (const c of coords) {
    const dx = c.x - cx;
    const dy = c.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  // Principal direction
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const t = (item.x - cx) * ux + (item.y - cy) * uy;
    const newX = cx + t * ux;
    const newY = cy + t * uy;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to line`);
  return true;
}

/** Preview fit selected path points to best-fit line through centroid (same ring). */
export function previewFitSelectedPathPointsToLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sxx = 0, syy = 0, sxy = 0;
  for (const c of coords) {
    const dx = c.x - cx;
    const dy = c.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);

  const points = coords.map((item) => {
    const t = (item.x - cx) * ux + (item.y - cy) * uy;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + t * ux,
      toY: cy + t * uy,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fit",
    points,
  });
  setStudioStatus(`Preview · Fit to line · ${points.length} points`);
  return true;
}

/** Fit selected path points to the circle of their centroid + average radius (same ring, 3+). Radial projection, relative handles travel. */
export function fitSelectedPathPointsToCircle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumR = 0;
  for (const c of coords) {
    sumR += Math.hypot(c.x - cx, c.y - cy);
  }
  const R = sumR / coords.length;
  if (R < 0.5) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const newX = cx + (dx / dist) * R;
    const newY = cy + (dy / dist) * R;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to circle`);
  return true;
}

/** Preview fit selected path points to circle (centroid + avg radius). */
export function previewFitSelectedPathPointsToCircle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumR = 0;
  for (const c of coords) {
    sumR += Math.hypot(c.x - cx, c.y - cy);
  }
  const R = sumR / coords.length;
  if (R < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (dx / dist) * R,
      toY: cy + (dy / dist) * R,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fitcircle",
    points,
  });
  setStudioStatus(`Preview · Fit to circle · ${points.length} points`);
  return true;
}

/** Fit selected path points to the ellipse of their centroid and average |dx|,|dy| (same ring, angle-preserving). */
export function fitSelectedPathPointsToEllipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const ang = Math.atan2(dy, dx);
    const newX = cx + rx * Math.cos(ang);
    const newY = cy + ry * Math.sin(ang);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to ellipse`);
  return true;
}

/** Preview fit selected path points to ellipse (centroid + avg |dx| |dy|). */
export function previewFitSelectedPathPointsToEllipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const ang = Math.atan2(dy, dx);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + rx * Math.cos(ang),
      toY: cy + ry * Math.sin(ang),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fitellipse",
    points,
  });
  setStudioStatus(`Preview · Fit to ellipse · ${points.length} points`);
  return true;
}

/** Space selected path points evenly by angle on the ellipse of their centroid and average |dx|,|dy| (same ring). */
export function spaceSelectedPathPointsOnEllipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) return false;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withAngle.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    const newX = cx + rx * Math.cos(angle);
    const newY = cy + ry * Math.sin(angle);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${withAngle.length} points on ellipse`);
  return true;
}

/** Preview space selected path points evenly by angle on their ellipse. */
export function previewSpaceSelectedPathPointsOnEllipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withAngle.length;

  const points = withAngle.map((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + rx * Math.cos(angle),
      toY: cy + ry * Math.sin(angle),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "spaceellipse",
    points,
  });
  setStudioStatus(`Preview · Space on ellipse · ${points.length} points`);
  return true;
}

/** Approximate cumulative arc length along ellipse from angle0 to angle1 (radians). */
function ellipseArcLength(rx: number, ry: number, angle0: number, angle1: number, samples = 180): number {
  const dTheta = (angle1 - angle0) / samples;
  let length = 0;
  for (let i = 0; i < samples; i++) {
    const theta = angle0 + dTheta * (i + 0.5);
    const dx = -rx * Math.sin(theta);
    const dy = ry * Math.cos(theta);
    length += Math.hypot(dx, dy) * dTheta;
  }
  return Math.abs(length);
}

/** Find angle that has given cumulative arc length from startAngle on the ellipse. */
function angleAtArcLength(rx: number, ry: number, startAngle: number, targetArc: number, totalArc: number): number {
  if (targetArc <= 0) return startAngle;
  if (targetArc >= totalArc) return startAngle + Math.PI * 2;
  // Binary search on angle
  let lo = startAngle;
  let hi = startAngle + Math.PI * 2;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2;
    const arc = ellipseArcLength(rx, ry, startAngle, mid);
    if (arc < targetArc) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Space selected path points by equal arc length on the ellipse of their centroid and average |dx|,|dy| (same ring). */
export function equalArcSelectedPathPointsOnEllipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) return false;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const totalArc = ellipseArcLength(rx, ry, 0, Math.PI * 2);
  const stepArc = totalArc / withAngle.length;
  const startAngle = withAngle[0]!.angle;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const targetArc = stepArc * i;
    const angle = angleAtArcLength(rx, ry, startAngle, targetArc, totalArc);
    const newX = cx + rx * Math.cos(angle);
    const newY = cy + ry * Math.sin(angle);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equal-arc spaced ${withAngle.length} points on ellipse`);
  return true;
}

/** Preview equal arc-length spacing of selected path points on their ellipse. */
export function previewEqualArcSelectedPathPointsOnEllipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const totalArc = ellipseArcLength(rx, ry, 0, Math.PI * 2);
  const stepArc = totalArc / withAngle.length;
  const startAngle = withAngle[0]!.angle;

  const points = withAngle.map((item, i) => {
    const targetArc = stepArc * i;
    const angle = angleAtArcLength(rx, ry, startAngle, targetArc, totalArc);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + rx * Math.cos(angle),
      toY: cy + ry * Math.sin(angle),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "arcellipse",
    points,
  });
  setStudioStatus(`Preview · Equal arc on ellipse · ${points.length} points`);
  return true;
}

/** Map a perimeter distance (starting top-left, clockwise) to a point on the axis-aligned rectangle. */
function positionOnRectangle(perim: number, minX: number, maxX: number, minY: number, maxY: number): { x: number; y: number } {
  const w = maxX - minX;
  const h = maxY - minY;
  const peri = 2 * (w + h);
  if (peri < 1e-3) return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  let d = ((perim % peri) + peri) % peri;
  if (d <= w) return { x: minX + d, y: minY };
  d -= w;
  if (d <= h) return { x: maxX, y: minY + d };
  d -= h;
  if (d <= w) return { x: maxX - d, y: maxY };
  d -= w;
  return { x: minX, y: maxY - d };
}

/** Space selected path points evenly by perimeter on the axis-aligned bounding box of the selected points (same ring). Relative handles travel with anchors. */
export function spaceSelectedPathPointsOnRectangle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const peri = 2 * (w + h);
  if (peri < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const withAngle = coords
    .map((c) => ({ ...c, angle: Math.atan2(c.y - cy, c.x - cx) }))
    .sort((a, b) => a.angle - b.angle);

  // Offset so the first point stays near its current perimeter location
  const first = withAngle[0]!;
  // Approximate starting perimeter by projecting first point onto rect (simple: use its relative position)
  let startPerim = 0;
  // For robustness, compute the perimeter parameter of the first point by walking the sides
  const proj = (px: number, py: number) => {
    // Find closest side parameter roughly
    const distTop = Math.abs(py - minY);
    const distBottom = Math.abs(py - maxY);
    const distLeft = Math.abs(px - minX);
    const distRight = Math.abs(px - maxX);
    const minDist = Math.min(distTop, distBottom, distLeft, distRight);
    if (minDist === distTop) return px - minX;
    if (minDist === distRight) return w + (py - minY);
    if (minDist === distBottom) return w + h + (maxX - px);
    return w + h + w + (maxY - py);
  };
  startPerim = proj(first.x, first.y);

  const step = peri / withAngle.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const target = startPerim + step * i;
    const pos = positionOnRectangle(target, minX, maxX, minY, maxY);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: pos.x, y: pos.y };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${withAngle.length} points on rectangle`);
  return true;
}

/** Preview space selected path points evenly by perimeter on their bounding rectangle. */
export function previewSpaceSelectedPathPointsOnRectangle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const peri = 2 * (w + h);
  if (peri < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const withAngle = coords
    .map((c) => ({ ...c, angle: Math.atan2(c.y - cy, c.x - cx) }))
    .sort((a, b) => a.angle - b.angle);

  const first = withAngle[0]!;
  const proj = (px: number, py: number) => {
    const distTop = Math.abs(py - minY);
    const distBottom = Math.abs(py - maxY);
    const distLeft = Math.abs(px - minX);
    const distRight = Math.abs(px - maxX);
    const minDist = Math.min(distTop, distBottom, distLeft, distRight);
    if (minDist === distTop) return px - minX;
    if (minDist === distRight) return w + (py - minY);
    if (minDist === distBottom) return w + h + (maxX - px);
    return w + h + w + (maxY - py);
  };
  const startPerim = proj(first.x, first.y);
  const step = peri / withAngle.length;

  const points = withAngle.map((item, i) => {
    const target = startPerim + step * i;
    const pos = positionOnRectangle(target, minX, maxX, minY, maxY);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: pos.x,
      toY: pos.y,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "spacerect",
    points,
  });
  setStudioStatus(`Preview · Space on rectangle · ${points.length} points`);
  return true;
}

/** Fit selected path points to the diamond of their centroid and average |dx| |dy| (same ring, angle-preserving). */
export function fitSelectedPathPointsToDiamond(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const ang = Math.atan2(dy, dx);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const denom = Math.abs(c) / Math.max(rx, 0.01) + Math.abs(sn) / Math.max(ry, 0.01);
    const r = denom > 1e-6 ? 1 / denom : 0;
    const newX = cx + r * c;
    const newY = cy + r * sn;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to diamond`);
  return true;
}

/** Preview fit selected path points to diamond (centroid + avg |dx| |dy|). */
export function previewFitSelectedPathPointsToDiamond(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const ang = Math.atan2(dy, dx);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const denom = Math.abs(c) / Math.max(rx, 0.01) + Math.abs(sn) / Math.max(ry, 0.01);
    const r = denom > 1e-6 ? 1 / denom : 0;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + r * c,
      toY: cy + r * sn,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fitdiamond",
    points,
  });
  setStudioStatus(`Preview · Fit to diamond · ${points.length} points`);
  return true;
}

/** Map a perimeter distance (starting at right vertex, counterclockwise) to a point on the diamond (centroid + rx/ry). */
function positionOnDiamond(perim: number, cx: number, cy: number, rx: number, ry: number): { x: number; y: number } {
  const sideLen = Math.hypot(rx, ry);
  const peri = 4 * sideLen;
  if (peri < 1e-3) return { x: cx, y: cy };
  let d = ((perim % peri) + peri) % peri;
  const t = (dd: number) => dd / sideLen;
  if (d <= sideLen) {
    // right -> top
    const u = t(d);
    return { x: cx + rx * (1 - u), y: cy + ry * u };
  }
  d -= sideLen;
  if (d <= sideLen) {
    // top -> left
    const u = t(d);
    return { x: cx - rx * u, y: cy + ry * (1 - u) };
  }
  d -= sideLen;
  if (d <= sideLen) {
    // left -> bottom
    const u = t(d);
    return { x: cx - rx * (1 - u), y: cy - ry * u };
  }
  d -= sideLen;
  // bottom -> right
  const u = t(d);
  return { x: cx + rx * u, y: cy - ry * (1 - u) };
}

/** Perim parameter (from right vertex, ccw) of the ray at given angle on the diamond. */
function perimAtAngleOnDiamond(ang: number, sideLen: number): number {
  // Normalize ang to [-π, π]
  let a = ang;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  const halfPi = Math.PI / 2;
  if (a >= 0 && a <= halfPi) return (a / halfPi) * sideLen;
  if (a > halfPi && a <= Math.PI) return sideLen + ((a - halfPi) / halfPi) * sideLen;
  if (a < 0 && a >= -halfPi) return 3 * sideLen + ((a + halfPi) / halfPi) * sideLen;
  // a in (-π, -halfPi)
  return 2 * sideLen + ((a + Math.PI) / halfPi) * sideLen;
}

/** Space selected path points evenly by perimeter on the diamond of their centroid and average |dx| |dy| (same ring). Relative handles travel with anchors. */
export function spaceSelectedPathPointsOnDiamond(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) return false;
  const sideLen = Math.hypot(rx, ry);
  if (sideLen < 0.5) return false;

  const withAngle = coords
    .map((c) => ({ ...c, angle: Math.atan2(c.y - cy, c.x - cx) }))
    .sort((a, b) => a.angle - b.angle);

  const first = withAngle[0]!;
  const startPerim = perimAtAngleOnDiamond(first.angle, sideLen);
  const peri = 4 * sideLen;
  const step = peri / withAngle.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const target = startPerim + step * i;
    const pos = positionOnDiamond(target, cx, cy, rx, ry);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: pos.x, y: pos.y };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${withAngle.length} points on diamond`);
  return true;
}

/** Preview space selected path points evenly by perimeter on their centroid+avg-|dx|/|dy| diamond. */
export function previewSpaceSelectedPathPointsOnDiamond(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  let sumAbsX = 0, sumAbsY = 0;
  for (const c of coords) {
    sumAbsX += Math.abs(c.x - cx);
    sumAbsY += Math.abs(c.y - cy);
  }
  const rx = sumAbsX / coords.length;
  const ry = sumAbsY / coords.length;
  if (rx < 0.5 && ry < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const sideLen = Math.hypot(rx, ry);
  if (sideLen < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const withAngle = coords
    .map((c) => ({ ...c, angle: Math.atan2(c.y - cy, c.x - cx) }))
    .sort((a, b) => a.angle - b.angle);

  const first = withAngle[0]!;
  const startPerim = perimAtAngleOnDiamond(first.angle, sideLen);
  const peri = 4 * sideLen;
  const step = peri / withAngle.length;

  const points = withAngle.map((item, i) => {
    const target = startPerim + step * i;
    const pos = positionOnDiamond(target, cx, cy, rx, ry);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: pos.x,
      toY: pos.y,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "spacediamond",
    points,
  });
  setStudioStatus(`Preview · Space on diamond · ${points.length} points`);
  return true;
}

/** Equalize consecutive side lengths of selected points on the same ring (sorted by index). First point fixed; each subsequent placed at average distance in original direction. */
export function equalizeSelectedPathPointsSides(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  coords.sort((a, b) => a.index - b.index);

  let total = 0;
  const dirs: { ux: number; uy: number }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const d = Math.hypot(dx, dy);
    total += d;
    dirs.push({ ux: d > 0.5 ? dx / d : 1, uy: d > 0.5 ? dy / d : 0 });
  }
  if (total < 2) return false;
  const avg = total / (coords.length - 1);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  // Place sequentially from first, equal sides in original directions
  let cx = coords[0]!.x;
  let cy = coords[0]!.y;
  for (let i = 1; i < coords.length; i++) {
    const dir = dirs[i - 1]!;
    cx += dir.ux * avg;
    cy += dir.uy * avg;
    const item = coords[i]!;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: cx, y: cy };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized sides for ${coords.length} points`);
  return true;
}

/** Preview equalize consecutive side lengths for selected points. */
export function previewEqualizeSelectedPathPointsSides(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  let total = 0;
  const dirs: { ux: number; uy: number }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const d = Math.hypot(dx, dy);
    total += d;
    dirs.push({ ux: d > 0.5 ? dx / d : 1, uy: d > 0.5 ? dy / d : 0 });
  }
  if (total < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const avg = total / (coords.length - 1);

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];
  // First stays put
  points.push({
    index: coords[0]!.sel.index,
    hole: coords[0]!.sel.hole,
    fromX: coords[0]!.x,
    fromY: coords[0]!.y,
    toX: coords[0]!.x,
    toY: coords[0]!.y,
  });
  let cx = coords[0]!.x;
  let cy = coords[0]!.y;
  for (let i = 1; i < coords.length; i++) {
    const dir = dirs[i - 1]!;
    cx += dir.ux * avg;
    cy += dir.uy * avg;
    const item = coords[i]!;
    points.push({
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx,
      toY: cy,
    });
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "sides",
    points,
  });
  setStudioStatus(`Preview · Equal sides · ${points.length} points`);
  return true;
}

/** Make selected path points into a regular polygon (equal radius + equal angles around centroid, same ring, 3+). */
export function makeSelectedPathPointsRegularPolygon(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  // Centroid as center
  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  // Average radius
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const r = radii.reduce((sum, rad) => sum + rad, 0) / radii.length;
  if (r < 1) return false;

  // Sort by current angle
  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Even angle step (full circle)
  const step = (Math.PI * 2) / withAngle.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    const newX = cx + Math.cos(angle) * r;
    const newY = cy + Math.sin(angle) * r;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Made regular ${withAngle.length}-gon · ${withAngle.length} points`);
  return true;
}

/** Preview make selected path points into a regular polygon. */
export function previewMakeSelectedPathPointsRegularPolygon(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const r = radii.reduce((sum, rad) => sum + rad, 0) / radii.length;
  if (r < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withAngle.length;

  const points = withAngle.map((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + Math.cos(angle) * r,
      toY: cy + Math.sin(angle) * r,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polygon",
    points,
  });
  setStudioStatus(`Preview · Regular polygon · ${points.length} points`);
  return true;
}

/** Smooth selected path points toward the average of their previous and next neighbors on the same ring (original positions). Relative handles travel with anchors. */
export function smoothSelectedPathPointsToNeighbors(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  // Require all selected points on the same ring
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const closed = hole == null ? !!n.closed : true; // holes are typically closed
  const len = ringPoints.length;

  const targets: { sel: (typeof selected)[0]; toX: number; toY: number }[] = [];
  for (const sel of selected) {
    const p = ringPoints[sel.index];
    if (!p) continue;
    let prevIdx = sel.index - 1;
    let nextIdx = sel.index + 1;
    if (closed) {
      prevIdx = (sel.index - 1 + len) % len;
      nextIdx = (sel.index + 1) % len;
    } else {
      if (prevIdx < 0 || nextIdx >= len) continue; // endpoints stay
    }
    const prev = ringPoints[prevIdx];
    const next = ringPoints[nextIdx];
    if (!prev || !next) continue;
    targets.push({
      sel,
      toX: (prev.x + next.x) / 2,
      toY: (prev.y + next.y) / 2,
    });
  }
  if (targets.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const t of targets) {
    const ring = t.sel.hole == null ? nextPoints : nextHoles?.[t.sel.hole];
    if (!ring) continue;
    const p = ring[t.sel.index];
    if (!p) continue;
    ring[t.sel.index] = { ...p, x: t.toX, y: t.toY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Smoothed ${targets.length} point${targets.length === 1 ? "" : "s"}`);
  return true;
}

/** Preview smooth selected path points toward neighbor averages. */
export function previewSmoothSelectedPathPointsToNeighbors(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const closed = hole == null ? !!n.closed : true;
  const len = ringPoints.length;

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];
  for (const sel of selected) {
    const p = ringPoints[sel.index];
    if (!p) continue;
    let prevIdx = sel.index - 1;
    let nextIdx = sel.index + 1;
    if (closed) {
      prevIdx = (sel.index - 1 + len) % len;
      nextIdx = (sel.index + 1) % len;
    } else {
      if (prevIdx < 0 || nextIdx >= len) continue;
    }
    const prev = ringPoints[prevIdx];
    const next = ringPoints[nextIdx];
    if (!prev || !next) continue;
    points.push({
      index: sel.index,
      hole: sel.hole,
      fromX: p.x,
      fromY: p.y,
      toX: (prev.x + next.x) / 2,
      toY: (prev.y + next.y) / 2,
    });
  }
  if (points.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "smooth",
    points,
  });
  setStudioStatus(`Preview · Smooth · ${points.length} points`);
  return true;
}

/** Fit selected path points to their axis-aligned bounding rectangle (same ring, angle-preserving from centroid). Relative handles travel with anchors. */
export function fitSelectedPathPointsToRectangle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) return false;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = (maxX - minX) / 2;
  const halfH = (maxY - minY) / 2;
  if (halfW < 0.25 && halfH < 0.25) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) continue;
    const ang = Math.atan2(dy, dx);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    // Intersect ray from center with AABB
    let t = Infinity;
    if (Math.abs(c) > 1e-6) {
      const tx = c > 0 ? halfW / c : -halfW / c;
      if (tx > 0) t = Math.min(t, tx);
    }
    if (Math.abs(sn) > 1e-6) {
      const ty = sn > 0 ? halfH / sn : -halfH / sn;
      if (ty > 0) t = Math.min(t, ty);
    }
    if (!isFinite(t) || t <= 0) continue;
    const newX = cx + t * c;
    const newY = cy + t * sn;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to rectangle`);
  return true;
}

/** Preview fit selected path points to their AABB (angle-preserving from centroid). */
export function previewFitSelectedPathPointsToRectangle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = (maxX - minX) / 2;
  const halfH = (maxY - minY) / 2;
  if (halfW < 0.25 && halfH < 0.25) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    const ang = Math.atan2(dy, dx);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    let t = Infinity;
    if (Math.abs(c) > 1e-6) {
      const tx = c > 0 ? halfW / c : -halfW / c;
      if (tx > 0) t = Math.min(t, tx);
    }
    if (Math.abs(sn) > 1e-6) {
      const ty = sn > 0 ? halfH / sn : -halfH / sn;
      if (ty > 0) t = Math.min(t, ty);
    }
    const newX = isFinite(t) && t > 0 ? cx + t * c : item.x;
    const newY = isFinite(t) && t > 0 ? cy + t * sn : item.y;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fitrect",
    points,
  });
  setStudioStatus(`Preview · Fit to rectangle · ${points.length} points`);
  return true;
}

/** Fit selected path points to a superellipse (squircle, n=4) of their AABB (same ring, angle-preserving from centroid). Relative handles travel with anchors. */
export function fitSelectedPathPointsToSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) return false;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = (maxX - minX) / 2;
  const halfH = (maxY - minY) / 2;
  if (halfW < 0.25 && halfH < 0.25) return false;

  const N = 4; // superellipse exponent (squircle)

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) continue;
    const ang = Math.atan2(dy, dx);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    if (denom < 1e-12) continue;
    const t = Math.pow(denom, -1 / N);
    const newX = cx + t * c;
    const newY = cy + t * sn;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: newX, y: newY };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to superellipse`);
  return true;
}

/** Preview fit selected path points to a superellipse (squircle, n=4) of their AABB. */
export function previewFitSelectedPathPointsToSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = (maxX - minX) / 2;
  const halfH = (maxY - minY) / 2;
  if (halfW < 0.25 && halfH < 0.25) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const N = 4;
  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    const ang = Math.atan2(dy, dx);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const newX = cx + t * c;
    const newY = cy + t * sn;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fitsuper",
    points,
  });
  setStudioStatus(`Preview · Fit to superellipse · ${points.length} points`);
  return true;
}

/** Equalize turning angles of selected path points (same ring, 3+). Fixes the first side and equalizes subsequent interior turning angles to their average while preserving original side lengths. Relative handles travel with anchors. */
export function equalizeSelectedPathPointsTurningAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  coords.sort((a, b) => a.index - b.index);

  const sides: { len: number; ang: number }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    sides.push({ len: Math.max(len, 0.5), ang });
  }
  if (sides.length < 2) return false;

  const turns: number[] = [];
  for (let i = 1; i < sides.length; i++) {
    let diff = sides[i]!.ang - sides[i - 1]!.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    turns.push(diff);
  }
  if (turns.length === 0) return false;
  const avgTurn = turns.reduce((a, b) => a + b, 0) / turns.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  // Place sequentially
  const positions: { x: number; y: number }[] = [{ x: coords[0]!.x, y: coords[0]!.y }];
  let currX = coords[0]!.x;
  let currY = coords[0]!.y;
  let currAng = sides[0]!.ang;
  // First side original
  currX += Math.cos(currAng) * sides[0]!.len;
  currY += Math.sin(currAng) * sides[0]!.len;
  positions.push({ x: currX, y: currY });
  for (let i = 1; i < sides.length; i++) {
    currAng += avgTurn;
    currX += Math.cos(currAng) * sides[i]!.len;
    currY += Math.sin(currAng) * sides[i]!.len;
    positions.push({ x: currX, y: currY });
  }

  for (let i = 0; i < coords.length; i++) {
    const item = coords[i]!;
    const pos = positions[i]!;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = { ...p, x: pos.x, y: pos.y };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized turning angles for ${coords.length} points`);
  return true;
}

/** Preview equalize turning angles of selected path points. */
export function previewEqualizeSelectedPathPointsTurningAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  const sides: { len: number; ang: number }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    sides.push({ len: Math.max(len, 0.5), ang });
  }
  if (sides.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const turns: number[] = [];
  for (let i = 1; i < sides.length; i++) {
    let diff = sides[i]!.ang - sides[i - 1]!.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    turns.push(diff);
  }
  if (turns.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const avgTurn = turns.reduce((a, b) => a + b, 0) / turns.length;

  const positions: { x: number; y: number }[] = [{ x: coords[0]!.x, y: coords[0]!.y }];
  let currX = coords[0]!.x;
  let currY = coords[0]!.y;
  let currAng = sides[0]!.ang;
  currX += Math.cos(currAng) * sides[0]!.len;
  currY += Math.sin(currAng) * sides[0]!.len;
  positions.push({ x: currX, y: currY });
  for (let i = 1; i < sides.length; i++) {
    currAng += avgTurn;
    currX += Math.cos(currAng) * sides[i]!.len;
    currY += Math.sin(currAng) * sides[i]!.len;
    positions.push({ x: currX, y: currY });
  }

  const points = coords.map((item, i) => ({
    index: item.sel.index,
    hole: item.sel.hole,
    fromX: item.x,
    fromY: item.y,
    toX: positions[i]!.x,
    toY: positions[i]!.y,
  }));

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "turns",
    points,
  });
  setStudioStatus(`Preview · Equal turning angles · ${points.length} points`);
  return true;
}

/** Lock relative distances of selected path points (same ring, 3+). Places them on the line from first to last, with consecutive distances proportional to the original ratios. Relative handles travel with anchors. */
export function lockRelativeDistancesSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  coords.sort((a, b) => a.index - b.index);

  const dists: number[] = [];
  let totalOrig = 0;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    dists.push(Math.max(d, 0.5));
    totalOrig += dists[dists.length - 1]!;
  }
  if (totalOrig < 2) return false;

  const start = coords[0]!;
  const end = coords[coords.length - 1]!;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lineLen = Math.hypot(dx, dy);
  if (lineLen < 1) return false;
  const ux = dx / lineLen;
  const uy = dy / lineLen;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let acc = 0;
  for (let i = 0; i < coords.length; i++) {
    const item = coords[i]!;
    const t = i === 0 ? 0 : (acc / totalOrig);
    if (i > 0) acc += dists[i - 1]!;
    const px = start.x + ux * (t * lineLen);
    const py = start.y + uy * (t * lineLen);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    // Preserve relative handle offsets
    const hxIn = p.in ? p.in.x - p.x : 0;
    const hyIn = p.in ? p.in.y - p.y : 0;
    const hxOut = p.out ? p.out.x - p.x : 0;
    const hyOut = p.out ? p.out.y - p.y : 0;
    ring[item.sel.index] = {
      ...p,
      x: px,
      y: py,
      in: p.in ? { x: px + hxIn, y: py + hyIn } : null,
      out: p.out ? { x: px + hxOut, y: py + hyOut } : null,
    };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Locked relative distances for ${coords.length} points`);
  return true;
}

/** Preview lock relative distances of selected path points. */
export function previewLockRelativeDistancesSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  const dists: number[] = [];
  let totalOrig = 0;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    dists.push(Math.max(d, 0.5));
    totalOrig += dists[dists.length - 1]!;
  }
  if (totalOrig < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const start = coords[0]!;
  const end = coords[coords.length - 1]!;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lineLen = Math.hypot(dx, dy);
  if (lineLen < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const ux = dx / lineLen;
  const uy = dy / lineLen;

  let acc = 0;
  const points = coords.map((item, i) => {
    const t = i === 0 ? 0 : (acc / totalOrig);
    if (i > 0) acc += dists[i - 1]!;
    const px = start.x + ux * (t * lineLen);
    const py = start.y + uy * (t * lineLen);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: px,
      toY: py,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "reldist",
    points,
  });
  setStudioStatus(`Preview · Lock relative distances · ${points.length} points`);
  return true;
}

/** Equalize curvature of selected path points (same ring, 3+). Adjusts positions so discrete curvature (turning angle / avg chord) is equalized, preserving first side and chord lengths. Relative handles travel with anchors. */
export function equalizeCurvatureSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  coords.sort((a, b) => a.index - b.index);

  const sides: { len: number; ang: number }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    sides.push({ len: Math.max(len, 0.5), ang });
  }
  if (sides.length < 2) return false;

  const turns: number[] = [];
  const kappas: number[] = [];
  for (let i = 0; i < sides.length - 1; i++) {
    let diff = sides[i + 1]!.ang - sides[i]!.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    turns.push(diff);
    const avgLen = (sides[i]!.len + sides[i + 1]!.len) / 2;
    kappas.push(diff / Math.max(avgLen, 0.5));
  }
  if (kappas.length === 0) return false;
  const avgK = kappas.reduce((a, b) => a + b, 0) / kappas.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  const positions: { x: number; y: number }[] = [{ x: coords[0]!.x, y: coords[0]!.y }];
  let currX = coords[0]!.x;
  let currY = coords[0]!.y;
  let currAng = sides[0]!.ang;
  // First side original
  currX += Math.cos(currAng) * sides[0]!.len;
  currY += Math.sin(currAng) * sides[0]!.len;
  positions.push({ x: currX, y: currY });
  for (let i = 1; i < sides.length; i++) {
    const avgLen = (sides[i - 1]!.len + sides[i]!.len) / 2;
    const turn = avgK * avgLen;
    currAng += turn;
    currX += Math.cos(currAng) * sides[i]!.len;
    currY += Math.sin(currAng) * sides[i]!.len;
    positions.push({ x: currX, y: currY });
  }

  for (let i = 0; i < coords.length; i++) {
    const item = coords[i]!;
    const pos = positions[i]!;
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    // Preserve relative handle offsets
    const hxIn = p.in ? p.in.x - p.x : 0;
    const hyIn = p.in ? p.in.y - p.y : 0;
    const hxOut = p.out ? p.out.x - p.x : 0;
    const hyOut = p.out ? p.out.y - p.y : 0;
    ring[item.sel.index] = {
      ...p,
      x: pos.x,
      y: pos.y,
      in: p.in ? { x: pos.x + hxIn, y: pos.y + hyIn } : null,
      out: p.out ? { x: pos.x + hxOut, y: pos.y + hyOut } : null,
    };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized curvature for ${coords.length} points`);
  return true;
}

/** Preview equalize curvature of selected path points. */
export function previewEqualizeCurvatureSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  const sides: { len: number; ang: number }[] = [];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    sides.push({ len: Math.max(len, 0.5), ang });
  }
  if (sides.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const kappas: number[] = [];
  for (let i = 0; i < sides.length - 1; i++) {
    let diff = sides[i + 1]!.ang - sides[i]!.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const avgLen = (sides[i]!.len + sides[i + 1]!.len) / 2;
    kappas.push(diff / Math.max(avgLen, 0.5));
  }
  if (kappas.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const avgK = kappas.reduce((a, b) => a + b, 0) / kappas.length;

  const positions: { x: number; y: number }[] = [{ x: coords[0]!.x, y: coords[0]!.y }];
  let currX = coords[0]!.x;
  let currY = coords[0]!.y;
  let currAng = sides[0]!.ang;
  currX += Math.cos(currAng) * sides[0]!.len;
  currY += Math.sin(currAng) * sides[0]!.len;
  positions.push({ x: currX, y: currY });
  for (let i = 1; i < sides.length; i++) {
    const avgLen = (sides[i - 1]!.len + sides[i]!.len) / 2;
    const turn = avgK * avgLen;
    currAng += turn;
    currX += Math.cos(currAng) * sides[i]!.len;
    currY += Math.sin(currAng) * sides[i]!.len;
    positions.push({ x: currX, y: currY });
  }

  const points = coords.map((item, i) => ({
    index: item.sel.index,
    hole: item.sel.hole,
    fromX: item.x,
    fromY: item.y,
    toX: positions[i]!.x,
    toY: positions[i]!.y,
  }));

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "curv",
    points,
  });
  setStudioStatus(`Preview · Equalize curvature · ${points.length} points`);
  return true;
}

/** Space selected path points evenly by angle on the superellipse (squircle, n=4) of their AABB (same ring). Relative handles travel with anchors. */
export function spaceSelectedPathPointsOnSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) return false;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = Math.max((maxX - minX) / 2, 0.25);
  const halfH = Math.max((maxY - minY) / 2, 0.25);

  const N = 4;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withAngle.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const newX = cx + t * c;
    const newY = cy + t * sn;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    // Preserve relative handle offsets
    const hxIn = p.in ? p.in.x - p.x : 0;
    const hyIn = p.in ? p.in.y - p.y : 0;
    const hxOut = p.out ? p.out.x - p.x : 0;
    const hyOut = p.out ? p.out.y - p.y : 0;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: newX + hxIn, y: newY + hyIn } : null,
      out: p.out ? { x: newX + hxOut, y: newY + hyOut } : null,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${withAngle.length} points on superellipse`);
  return true;
}

/** Preview space selected path points evenly by angle on the superellipse (squircle, n=4) of their AABB. */
export function previewSpaceSelectedPathPointsOnSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = Math.max((maxX - minX) / 2, 0.25);
  const halfH = Math.max((maxY - minY) / 2, 0.25);

  const N = 4;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  const step = (Math.PI * 2) / withAngle.length;

  const points = withAngle.map((item, i) => {
    const angle = withAngle[0]!.angle + step * i;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + t * c,
      toY: cy + t * sn,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "spacesuper",
    points,
  });
  setStudioStatus(`Preview · Space on superellipse · ${points.length} points`);
  return true;
}

/** Equal arc-length spacing of selected path points on the superellipse (squircle, n=4) of their AABB. Relative handles travel with anchors. */
export function equalArcSelectedPathPointsOnSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) return false;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = Math.max((maxX - minX) / 2, 0.25);
  const halfH = Math.max((maxY - minY) / 2, 0.25);
  const N = 4;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Sample superellipse arc length
  const STEPS = 720;
  const samples: { ang: number; cum: number }[] = [];
  let cum = 0;
  let prevX = 0, prevY = 0;
  for (let i = 0; i <= STEPS; i++) {
    const ang = (i / STEPS) * Math.PI * 2;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const x = cx + t * c;
    const y = cy + t * sn;
    if (i > 0) {
      cum += Math.hypot(x - prevX, y - prevY);
    }
    samples.push({ ang, cum });
    prevX = x;
    prevY = y;
  }
  const totalArc = samples[samples.length - 1]!.cum;
  if (totalArc < 1) return false;

  const stepArc = totalArc / withAngle.length;
  const startAng = withAngle[0]!.angle;
  // Normalize startAng to [0, 2PI)
  let normStart = ((startAng % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  // Find cum at startAng by linear interp
  let startCum = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    if (samples[i]!.ang <= normStart && normStart <= samples[i + 1]!.ang) {
      const frac = (normStart - samples[i]!.ang) / (samples[i + 1]!.ang - samples[i]!.ang || 1);
      startCum = samples[i]!.cum + frac * (samples[i + 1]!.cum - samples[i]!.cum);
      break;
    }
  }

  function angleAtCum(targetCum: number): number {
    let tc = ((targetCum % totalArc) + totalArc) % totalArc;
    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i]!.cum <= tc && tc <= samples[i + 1]!.cum) {
        const frac = (tc - samples[i]!.cum) / (samples[i + 1]!.cum - samples[i]!.cum || 1);
        return samples[i]!.ang + frac * (samples[i + 1]!.ang - samples[i]!.ang);
      }
    }
    return samples[samples.length - 1]!.ang;
  }

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const targetCum = startCum + stepArc * i;
    const angle = angleAtCum(targetCum);
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const newX = cx + t * c;
    const newY = cy + t * sn;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    // Preserve relative handle offsets
    const hxIn = p.in ? p.in.x - p.x : 0;
    const hyIn = p.in ? p.in.y - p.y : 0;
    const hxOut = p.out ? p.out.x - p.x : 0;
    const hyOut = p.out ? p.out.y - p.y : 0;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: newX + hxIn, y: newY + hyIn } : null,
      out: p.out ? { x: newX + hxOut, y: newY + hyOut } : null,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equal-arc spaced ${withAngle.length} points on superellipse`);
  return true;
}

/** Preview equal arc-length spacing of selected path points on their superellipse. */
export function previewEqualArcSelectedPathPointsOnSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = Math.max((maxX - minX) / 2, 0.25);
  const halfH = Math.max((maxY - minY) / 2, 0.25);
  const N = 4;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Sample superellipse arc length
  const STEPS = 720;
  const samples: { ang: number; cum: number }[] = [];
  let cum = 0;
  let prevX = 0, prevY = 0;
  for (let i = 0; i <= STEPS; i++) {
    const ang = (i / STEPS) * Math.PI * 2;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const x = cx + t * c;
    const y = cy + t * sn;
    if (i > 0) {
      cum += Math.hypot(x - prevX, y - prevY);
    }
    samples.push({ ang, cum });
    prevX = x;
    prevY = y;
  }
  const totalArc = samples[samples.length - 1]!.cum;
  if (totalArc < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const stepArc = totalArc / withAngle.length;
  const startAng = withAngle[0]!.angle;
  let normStart = ((startAng % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let startCum = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    if (samples[i]!.ang <= normStart && normStart <= samples[i + 1]!.ang) {
      const frac = (normStart - samples[i]!.ang) / (samples[i + 1]!.ang - samples[i]!.ang || 1);
      startCum = samples[i]!.cum + frac * (samples[i + 1]!.cum - samples[i]!.cum);
      break;
    }
  }

  function angleAtCum(targetCum: number): number {
    let tc = ((targetCum % totalArc) + totalArc) % totalArc;
    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i]!.cum <= tc && tc <= samples[i + 1]!.cum) {
        const frac = (tc - samples[i]!.cum) / (samples[i + 1]!.cum - samples[i]!.cum || 1);
        return samples[i]!.ang + frac * (samples[i + 1]!.ang - samples[i]!.ang);
      }
    }
    return samples[samples.length - 1]!.ang;
  }

  const points = withAngle.map((item, i) => {
    const targetCum = startCum + stepArc * i;
    const angle = angleAtCum(targetCum);
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + t * c,
      toY: cy + t * sn,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "arcsuper",
    points,
  });
  setStudioStatus(`Preview · Equal arc on superellipse · ${points.length} points`);
  return true;
}

/** Equal curvature spacing of selected path points on the superellipse (squircle, n=4) of their AABB. Places by equal arc and sets tangent handles approximating local curvature. Relative handles travel with anchors. */
export function equalCurvSelectedPathPointsOnSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) return false;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = Math.max((maxX - minX) / 2, 0.25);
  const halfH = Math.max((maxY - minY) / 2, 0.25);
  const N = 4;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Sample superellipse arc length
  const STEPS = 720;
  const samples: { ang: number; cum: number }[] = [];
  let cum = 0;
  let prevX = 0, prevY = 0;
  for (let i = 0; i <= STEPS; i++) {
    const ang = (i / STEPS) * Math.PI * 2;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const x = cx + t * c;
    const y = cy + t * sn;
    if (i > 0) {
      cum += Math.hypot(x - prevX, y - prevY);
    }
    samples.push({ ang, cum });
    prevX = x;
    prevY = y;
  }
  const totalArc = samples[samples.length - 1]!.cum;
  if (totalArc < 1) return false;

  const stepArc = totalArc / withAngle.length;
  const startAng = withAngle[0]!.angle;
  let normStart = ((startAng % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let startCum = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    if (samples[i]!.ang <= normStart && normStart <= samples[i + 1]!.ang) {
      const frac = (normStart - samples[i]!.ang) / (samples[i + 1]!.ang - samples[i]!.ang || 1);
      startCum = samples[i]!.cum + frac * (samples[i + 1]!.cum - samples[i]!.cum);
      break;
    }
  }

  function angleAtCum(targetCum: number): number {
    let tc = ((targetCum % totalArc) + totalArc) % totalArc;
    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i]!.cum <= tc && tc <= samples[i + 1]!.cum) {
        const frac = (tc - samples[i]!.cum) / (samples[i + 1]!.cum - samples[i]!.cum || 1);
        return samples[i]!.ang + frac * (samples[i + 1]!.ang - samples[i]!.ang);
      }
    }
    return samples[samples.length - 1]!.ang;
  }

  function pointAtAngle(angle: number) {
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    return { x: cx + t * c, y: cy + t * sn };
  }

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const targetCum = startCum + stepArc * i;
    const angle = angleAtCum(targetCum);
    const pt = pointAtAngle(angle);
    const newX = pt.x;
    const newY = pt.y;

    // Approximate tangent by finite difference
    const dAng = 0.01;
    const p1 = pointAtAngle(angle - dAng);
    const p2 = pointAtAngle(angle + dAng);
    let tx = p2.x - p1.x;
    let ty = p2.y - p1.y;
    const tlen = Math.hypot(tx, ty) || 1;
    tx /= tlen;
    ty /= tlen;
    // Handle length ~ 0.25 of average radius
    const avgR = (halfW + halfH) / 2;
    const hlen = Math.max(avgR * 0.18, 4);
    const hx = tx * hlen;
    const hy = ty * hlen;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: { x: newX - hx, y: newY - hy },
      out: { x: newX + hx, y: newY + hy },
      smooth: true,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equal-curv spaced ${withAngle.length} points on superellipse`);
  return true;
}

/** Preview equal curvature spacing of selected path points on their superellipse. */
export function previewEqualCurvSelectedPathPointsOnSuperellipse(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
  }
  if (maxX - minX < 0.5 && maxY - minY < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = Math.max((maxX - minX) / 2, 0.25);
  const halfH = Math.max((maxY - minY) / 2, 0.25);
  const N = 4;

  const withAngle = coords
    .map((c) => ({
      ...c,
      angle: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Sample superellipse arc length
  const STEPS = 720;
  const samples: { ang: number; cum: number }[] = [];
  let cum = 0;
  let prevX = 0, prevY = 0;
  for (let i = 0; i <= STEPS; i++) {
    const ang = (i / STEPS) * Math.PI * 2;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    const x = cx + t * c;
    const y = cy + t * sn;
    if (i > 0) {
      cum += Math.hypot(x - prevX, y - prevY);
    }
    samples.push({ ang, cum });
    prevX = x;
    prevY = y;
  }
  const totalArc = samples[samples.length - 1]!.cum;
  if (totalArc < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const stepArc = totalArc / withAngle.length;
  const startAng = withAngle[0]!.angle;
  let normStart = ((startAng % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let startCum = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    if (samples[i]!.ang <= normStart && normStart <= samples[i + 1]!.ang) {
      const frac = (normStart - samples[i]!.ang) / (samples[i + 1]!.ang - samples[i]!.ang || 1);
      startCum = samples[i]!.cum + frac * (samples[i + 1]!.cum - samples[i]!.cum);
      break;
    }
  }

  function angleAtCum(targetCum: number): number {
    let tc = ((targetCum % totalArc) + totalArc) % totalArc;
    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i]!.cum <= tc && tc <= samples[i + 1]!.cum) {
        const frac = (tc - samples[i]!.cum) / (samples[i + 1]!.cum - samples[i]!.cum || 1);
        return samples[i]!.ang + frac * (samples[i + 1]!.ang - samples[i]!.ang);
      }
    }
    return samples[samples.length - 1]!.ang;
  }

  const points = withAngle.map((item, i) => {
    const targetCum = startCum + stepArc * i;
    const angle = angleAtCum(targetCum);
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ac = Math.abs(c) / halfW;
    const as = Math.abs(sn) / halfH;
    const denom = Math.pow(ac, N) + Math.pow(as, N);
    const t = denom < 1e-12 ? 0 : Math.pow(denom, -1 / N);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + t * c,
      toY: cy + t * sn,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "curvsuper",
    points,
  });
  setStudioStatus(`Preview · Equal curv on superellipse · ${points.length} points`);
  return true;
}

/** Equalize polar angles of selected path points around their centroid while preserving individual radii (same ring, 3+). Relative handles travel with anchors. */
export function equalizeSelectedPathPointsPolarAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withAngle = coords
    .map((c) => ({
      ...c,
      r: Math.hypot(c.x - cx, c.y - cy),
      ang: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.ang - b.ang);

  if (withAngle.every((w) => w.r < 0.5)) return false;

  const nPts = withAngle.length;
  const step = (2 * Math.PI) / nPts;
  const startAng = withAngle[0]!.ang;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withAngle.forEach((item, i) => {
    const newAng = startAng + step * i;
    const newX = cx + item.r * Math.cos(newAng);
    const newY = cy + item.r * Math.sin(newAng);
    const dx = newX - item.x;
    const dy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + dx, y: p.in.y + dy } : p.in,
      out: p.out ? { x: p.out.x + dx, y: p.out.y + dy } : p.out,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equalized polar angles for ${nPts} points`);
  return true;
}

/** Preview equalize polar angles of selected path points around centroid, preserving radii. */
export function previewEqualizeSelectedPathPointsPolarAngles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withAngle = coords
    .map((c) => ({
      ...c,
      r: Math.hypot(c.x - cx, c.y - cy),
      ang: Math.atan2(c.y - cy, c.x - cx),
    }))
    .sort((a, b) => a.ang - b.ang);

  if (withAngle.every((w) => w.r < 0.5)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const nPts = withAngle.length;
  const step = (2 * Math.PI) / nPts;
  const startAng = withAngle[0]!.ang;

  const points = withAngle.map((item, i) => {
    const newAng = startAng + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + item.r * Math.cos(newAng),
      toY: cy + item.r * Math.sin(newAng),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarangles",
    points,
  });
  setStudioStatus(`Preview · Equal polar angles · ${points.length} points`);
  return true;
}

/** Space selected path points evenly along their line of best fit (same ring, 3+). Relative handles travel with anchors. */
export function spaceSelectedPathPointsOnBestFitLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sxx = 0, syy = 0, sxy = 0;
  for (const c of coords) {
    const dx = c.x - cx;
    const dy = c.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);

  const withT = coords
    .map((c) => ({
      ...c,
      t: (c.x - cx) * ux + (c.y - cy) * uy,
    }))
    .sort((a, b) => a.t - b.t);

  const minT = withT[0]!.t;
  const maxT = withT[withT.length - 1]!.t;
  if (maxT - minT < 0.5) return false;

  const nPts = withT.length;
  const step = (maxT - minT) / (nPts - 1);

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  withT.forEach((item, i) => {
    const newT = minT + step * i;
    const newX = cx + newT * ux;
    const newY = cy + newT * uy;
    const dx = newX - item.x;
    const dy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + dx, y: p.in.y + dy } : p.in,
      out: p.out ? { x: p.out.x + dx, y: p.out.y + dy } : p.out,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Spaced ${nPts} points on best-fit line`);
  return true;
}

/** Preview space selected path points evenly along their line of best fit. */
export function previewSpaceSelectedPathPointsOnBestFitLine(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sxx = 0, syy = 0, sxy = 0;
  for (const c of coords) {
    const dx = c.x - cx;
    const dy = c.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);

  const withT = coords
    .map((c) => ({
      ...c,
      t: (c.x - cx) * ux + (c.y - cy) * uy,
    }))
    .sort((a, b) => a.t - b.t);

  const minT = withT[0]!.t;
  const maxT = withT[withT.length - 1]!.t;
  if (maxT - minT < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const nPts = withT.length;
  const step = (maxT - minT) / (nPts - 1);

  const points = withT.map((item, i) => {
    const newT = minT + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + newT * ux,
      toY: cy + newT * uy,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "bestfit",
    points,
  });
  setStudioStatus(`Preview · Space on best-fit line · ${points.length} points`);
  return true;
}

/** Compute cubic Bezier control points that least-squares fit intermediate points at uniform t. Endpoints fixed. */
function fitCubicBezierControls(coords: { x: number; y: number }[]): { p1x: number; p1y: number; p2x: number; p2y: number } | null {
  const n = coords.length;
  if (n < 4) return null;
  const p0 = coords[0]!;
  const p3 = coords[n - 1]!;
  let a11 = 0, a12 = 0, a22 = 0;
  let bx = 0, b2x = 0, by = 0, b2y = 0;
  for (let i = 1; i < n - 1; i++) {
    const t = i / (n - 1);
    const mt = 1 - t;
    const a1 = 3 * mt * mt * t;
    const a2 = 3 * mt * t * t;
    const a0 = mt * mt * mt;
    const a3 = t * t * t;
    const qx = coords[i]!.x - a0 * p0.x - a3 * p3.x;
    const qy = coords[i]!.y - a0 * p0.y - a3 * p3.y;
    a11 += a1 * a1;
    a12 += a1 * a2;
    a22 += a2 * a2;
    bx += a1 * qx;
    b2x += a2 * qx;
    by += a1 * qy;
    b2y += a2 * qy;
  }
  const det = a11 * a22 - a12 * a12;
  if (Math.abs(det) < 1e-8) return null;
  const p1x = (bx * a22 - b2x * a12) / det;
  const p2x = (a11 * b2x - a12 * bx) / det;
  const p1y = (by * a22 - b2y * a12) / det;
  const p2y = (a11 * b2y - a12 * by) / det;
  return { p1x, p1y, p2x, p2y };
}

function evalCubicBezier(t: number, p0x: number, p0y: number, p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0x + 3 * mt2 * t * p1x + 3 * mt * t2 * p2x + t3 * p3x,
    y: mt3 * p0y + 3 * mt2 * t * p1y + 3 * mt * t2 * p2y + t3 * p3y,
  };
}

/** Fit selected path points to a cubic Bezier (same ring, 4+). Endpoints fixed, control points least-squares fitted to intermediate points at uniform parameter. Points placed at uniform t. Relative handles travel with anchors. */
export function fitSelectedPathPointsToBezier(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 4) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 4) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 4) return false;

  coords.sort((a, b) => a.index - b.index);

  const fit = fitCubicBezierControls(coords);
  if (!fit) return false;

  const p0 = coords[0]!;
  const p3 = coords[coords.length - 1]!;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (let i = 0; i < coords.length; i++) {
    const item = coords[i]!;
    const t = i / (coords.length - 1);
    const pos = evalCubicBezier(t, p0.x, p0.y, fit.p1x, fit.p1y, fit.p2x, fit.p2y, p3.x, p3.y);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    const hxIn = p.in ? p.in.x - p.x : 0;
    const hyIn = p.in ? p.in.y - p.y : 0;
    const hxOut = p.out ? p.out.x - p.x : 0;
    const hyOut = p.out ? p.out.y - p.y : 0;
    ring[item.sel.index] = {
      ...p,
      x: pos.x,
      y: pos.y,
      in: p.in ? { x: pos.x + hxIn, y: pos.y + hyIn } : null,
      out: p.out ? { x: pos.x + hxOut, y: pos.y + hyOut } : null,
    };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to Bezier`);
  return true;
}

/** Preview fit selected path points to cubic Bezier. */
export function previewFitSelectedPathPointsToBezier(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 4) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 4) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 4) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  const fit = fitCubicBezierControls(coords);
  if (!fit) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const p0 = coords[0]!;
  const p3 = coords[coords.length - 1]!;

  const points = coords.map((item, i) => {
    const t = i / (coords.length - 1);
    const pos = evalCubicBezier(t, p0.x, p0.y, fit.p1x, fit.p1y, fit.p2x, fit.p2y, p3.x, p3.y);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: pos.x,
      toY: pos.y,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "bezier",
    points,
  });
  setStudioStatus(`Preview · Fit to Bezier · ${points.length} points`);
  return true;
}

/** Compute quadratic Bezier control point that least-squares fits intermediate points at uniform t. Endpoints fixed. */
function fitQuadraticBezierControl(coords: { x: number; y: number }[]): { p1x: number; p1y: number } | null {
  const n = coords.length;
  if (n < 3) return null;
  const p0 = coords[0]!;
  const p2 = coords[n - 1]!;
  let a11 = 0;
  let bx = 0, by = 0;
  for (let i = 1; i < n - 1; i++) {
    const t = i / (n - 1);
    const mt = 1 - t;
    const a = 2 * mt * t;
    const a0 = mt * mt;
    const a2 = t * t;
    const qx = coords[i]!.x - a0 * p0.x - a2 * p2.x;
    const qy = coords[i]!.y - a0 * p0.y - a2 * p2.y;
    a11 += a * a;
    bx += a * qx;
    by += a * qy;
  }
  if (a11 < 1e-8) return null;
  return { p1x: bx / a11, p1y: by / a11 };
}

function evalQuadraticBezier(t: number, p0x: number, p0y: number, p1x: number, p1y: number, p2x: number, p2y: number) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * p0x + 2 * mt * t * p1x + t2 * p2x,
    y: mt2 * p0y + 2 * mt * t * p1y + t2 * p2y,
  };
}

/** Fit selected path points to a quadratic Bezier (same ring, 3+). Endpoints fixed, control point least-squares fitted to intermediate points at uniform parameter. Points placed at uniform t. Relative handles travel with anchors. */
export function fitSelectedPathPointsToQuadratic(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) return false;

  coords.sort((a, b) => a.index - b.index);

  const fit = fitQuadraticBezierControl(coords);
  if (!fit) return false;

  const p0 = coords[0]!;
  const p2 = coords[coords.length - 1]!;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  for (let i = 0; i < coords.length; i++) {
    const item = coords[i]!;
    const t = i / (coords.length - 1);
    const pos = evalQuadraticBezier(t, p0.x, p0.y, fit.p1x, fit.p1y, p2.x, p2.y);
    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    const hxIn = p.in ? p.in.x - p.x : 0;
    const hyIn = p.in ? p.in.y - p.y : 0;
    const hxOut = p.out ? p.out.x - p.x : 0;
    const hyOut = p.out ? p.out.y - p.y : 0;
    ring[item.sel.index] = {
      ...p,
      x: pos.x,
      y: pos.y,
      in: p.in ? { x: pos.x + hxIn, y: pos.y + hyIn } : null,
      out: p.out ? { x: pos.x + hxOut, y: pos.y + hyOut } : null,
    };
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Fitted ${coords.length} points to Quadratic`);
  return true;
}

/** Preview fit selected path points to quadratic Bezier. */
export function previewFitSelectedPathPointsToQuadratic(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  coords.sort((a, b) => a.index - b.index);

  const fit = fitQuadraticBezierControl(coords);
  if (!fit) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const p0 = coords[0]!;
  const p2 = coords[coords.length - 1]!;

  const points = coords.map((item, i) => {
    const t = i / (coords.length - 1);
    const pos = evalQuadraticBezier(t, p0.x, p0.y, fit.p1x, fit.p1y, p2.x, p2.y);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: pos.x,
      toY: pos.y,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "quadratic",
    points,
  });
  setStudioStatus(`Preview · Fit to Quadratic · ${points.length} points`);
  return true;
}



/** Snap polar angles of selected path points to nearest 15° around their centroid, preserving individual radii (same ring, 2+). Relative handles travel with anchors. */
export function snapSelectedPathPointsPolarAnglesTo15(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const SNAP = (15 * Math.PI) / 180;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.5) continue;
    const ang = Math.atan2(dy, dx);
    const snapped = Math.round(ang / SNAP) * SNAP;
    const newX = cx + r * Math.cos(snapped);
    const newY = cy + r * Math.sin(snapped);
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Snapped polar angles to 15° for ${moved} points`);
  return true;
}

/** Snap polar angles of selected path points to nearest N° around their centroid, preserving individual radii (same ring, 2+). Relative handles travel with anchors. */
export function snapSelectedPathPointsPolarAnglesTo(angleDeg: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const deg = Math.max(1, Math.min(90, Math.round(angleDeg)));
  const SNAP = (deg * Math.PI) / 180;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y, index: sel.index };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number; index: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const item of coords) {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.5) continue;
    const ang = Math.atan2(dy, dx);
    const snapped = Math.round(ang / SNAP) * SNAP;
    const newX = cx + r * Math.cos(snapped);
    const newY = cy + r * Math.sin(snapped);
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) continue;
    const p = ring[item.sel.index];
    if (!p) continue;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Snapped polar angles to ${deg}° for ${moved} points`);
  return true;
}

/** Preview snap polar angles of selected path points to nearest 15° around centroid, preserving radii. */
export function previewSnapSelectedPathPointsPolarAnglesTo15(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const SNAP = (15 * Math.PI) / 180;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.5) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    const ang = Math.atan2(dy, dx);
    const snapped = Math.round(ang / SNAP) * SNAP;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + r * Math.cos(snapped),
      toY: cy + r * Math.sin(snapped),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "snap15",
    points,
  });
  setStudioStatus(`Preview · Snap polar angles to 15° · ${points.length} points`);
  return true;
}

/** Preview snap polar angles of selected path points to nearest N° around centroid, preserving radii. */
export function previewSnapSelectedPathPointsPolarAnglesTo(angleDeg: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const deg = Math.max(1, Math.min(90, Math.round(angleDeg)));
  const SNAP = (deg * Math.PI) / 180;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const points = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    if (r < 0.5) {
      return {
        index: item.sel.index,
        hole: item.sel.hole,
        fromX: item.x,
        fromY: item.y,
        toX: item.x,
        toY: item.y,
      };
    }
    const ang = Math.atan2(dy, dx);
    const snapped = Math.round(ang / SNAP) * SNAP;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + r * Math.cos(snapped),
      toY: cy + r * Math.sin(snapped),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `snapPolar${deg}`,
    points,
  });
  setStudioStatus(`Preview · Snap polar angles to ${deg}° · ${points.length} points`);
  return true;
}

/** Snap angles of in/out handles of selected path points to nearest 15° (absolute direction), preserving lengths. For smooth points, re-mirrors after snap preferring the out arm. */
export function snapSelectedPathPointHandlesTo15(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  const SNAP = (15 * Math.PI) / 180;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const snapVec = (v: { x: number; y: number } | null | undefined): { x: number; y: number } | null => {
      if (!v || (Math.abs(v.x) < 0.1 && Math.abs(v.y) < 0.1)) return null;
      const len = Math.hypot(v.x, v.y);
      if (len < 0.5) return null;
      const ang = Math.atan2(v.y, v.x);
      const snapped = Math.round(ang / SNAP) * SNAP;
      return { x: len * Math.cos(snapped), y: len * Math.sin(snapped) };
    };

    let newIn = snapVec(p.in);
    let newOut = snapVec(p.out);

    // If smooth and both present, re-mirror preferring the snapped out (or in if no out)
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Snapped handle angles to 15° for ${moved} points`);
  return true;
}

/** Preview snap of selected path point handles to nearest 15°. Ghosts show new handle tip positions. */
export function previewSnapSelectedPathPointHandlesTo15(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const SNAP = (15 * Math.PI) / 180;

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;

    const snapTip = (v: { x: number; y: number } | null | undefined): { fromX: number; fromY: number; toX: number; toY: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return null;
      const len = Math.hypot(v.x, v.y);
      const ang = Math.atan2(v.y, v.x);
      const snapped = Math.round(ang / SNAP) * SNAP;
      const newV = { x: len * Math.cos(snapped), y: len * Math.sin(snapped) };
      return {
        fromX: p.x + v.x,
        fromY: p.y + v.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    // Prefer showing out tip, then in (or both if we push both)
    const outTip = snapTip(p.out);
    if (outTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...outTip,
      });
    }
    const inTip = snapTip(p.in);
    if (inTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...inTip,
      });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "snapHandle15",
    points,
  });
  setStudioStatus(`Preview · Snap handle angles to 15° · ${selected.length} points`);
  return true;
}

/** Snap angles of in/out handles of selected path points to nearest 45° (absolute direction), preserving lengths. For smooth points, re-mirrors after snap preferring the out arm. */
export function snapSelectedPathPointHandlesTo45(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  const SNAP = (45 * Math.PI) / 180;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const snapVec = (v: { x: number; y: number } | null | undefined): { x: number; y: number } | null => {
      if (!v || (Math.abs(v.x) < 0.1 && Math.abs(v.y) < 0.1)) return null;
      const len = Math.hypot(v.x, v.y);
      if (len < 0.5) return null;
      const ang = Math.atan2(v.y, v.x);
      const snapped = Math.round(ang / SNAP) * SNAP;
      return { x: len * Math.cos(snapped), y: len * Math.sin(snapped) };
    };

    let newIn = snapVec(p.in);
    let newOut = snapVec(p.out);

    // If smooth and both present, re-mirror preferring the snapped out (or in if no out)
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Snapped handle angles to 45° for ${moved} points`);
  return true;
}

/** Preview snap of selected path point handles to nearest 45°. Ghosts show new handle tip positions. */
export function previewSnapSelectedPathPointHandlesTo45(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const SNAP = (45 * Math.PI) / 180;

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;

    const snapTip = (v: { x: number; y: number } | null | undefined): { fromX: number; fromY: number; toX: number; toY: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return null;
      const len = Math.hypot(v.x, v.y);
      const ang = Math.atan2(v.y, v.x);
      const snapped = Math.round(ang / SNAP) * SNAP;
      const newV = { x: len * Math.cos(snapped), y: len * Math.sin(snapped) };
      return {
        fromX: p.x + v.x,
        fromY: p.y + v.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const outTip = snapTip(p.out);
    if (outTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...outTip,
      });
    }
    const inTip = snapTip(p.in);
    if (inTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...inTip,
      });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "snapHandle45",
    points,
  });
  setStudioStatus(`Preview · Snap handle angles to 45° · ${selected.length} points`);
  return true;
}

/** Snap angles of in/out handles of selected path points to nearest N° (absolute direction), preserving lengths. For smooth points, re-mirrors after snap preferring the out arm. */
export function snapSelectedPathPointHandlesToAngle(angleDeg: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  const deg = Math.max(1, Math.min(90, Math.round(angleDeg)));
  const SNAP = (deg * Math.PI) / 180;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const snapVec = (v: { x: number; y: number } | null | undefined): { x: number; y: number } | null => {
      if (!v || (Math.abs(v.x) < 0.1 && Math.abs(v.y) < 0.1)) return null;
      const len = Math.hypot(v.x, v.y);
      if (len < 0.5) return null;
      const ang = Math.atan2(v.y, v.x);
      const snapped = Math.round(ang / SNAP) * SNAP;
      return { x: len * Math.cos(snapped), y: len * Math.sin(snapped) };
    };

    let newIn = snapVec(p.in);
    let newOut = snapVec(p.out);

    // If smooth and both present, re-mirror preferring the snapped out (or in if no out)
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Snapped handle angles to ${deg}° for ${moved} points`);
  return true;
}

/** Preview snap of selected path point handles to nearest N°. Ghosts show new handle tip positions. */
export function previewSnapSelectedPathPointHandlesToAngle(angleDeg: number): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const deg = Math.max(1, Math.min(90, Math.round(angleDeg)));
  const SNAP = (deg * Math.PI) / 180;

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;

    const snapTip = (v: { x: number; y: number } | null | undefined): { fromX: number; fromY: number; toX: number; toY: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return null;
      const len = Math.hypot(v.x, v.y);
      const ang = Math.atan2(v.y, v.x);
      const snapped = Math.round(ang / SNAP) * SNAP;
      const newV = { x: len * Math.cos(snapped), y: len * Math.sin(snapped) };
      return {
        fromX: p.x + v.x,
        fromY: p.y + v.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const outTip = snapTip(p.out);
    if (outTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...outTip,
      });
    }
    const inTip = snapTip(p.in);
    if (inTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...inTip,
      });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `snapHandle${deg}`,
    points,
  });
  setStudioStatus(`Preview · Snap handle angles to ${deg}° · ${selected.length} points`);
  return true;
}

/** Balance in/out handle lengths of selected path points to their average (preserving directions). For smooth points, re-mirrors preferring the out arm after balancing. */
export function balanceSelectedPathPointHandles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const inLen = p.in ? Math.hypot(p.in.x, p.in.y) : 0;
    const outLen = p.out ? Math.hypot(p.out.x, p.out.y) : 0;
    if (inLen < 0.5 && outLen < 0.5) continue;

    const avg = (inLen + outLen) / ( (inLen > 0.5 ? 1 : 0) + (outLen > 0.5 ? 1 : 0) || 1 );
    if (avg < 0.5) continue;

    const scaleTo = (v: { x: number; y: number } | null | undefined, target: number): { x: number; y: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return v ? { ...v } : null;
      const len = Math.hypot(v.x, v.y);
      if (len < 0.5) return v;
      const sc = target / len;
      return { x: v.x * sc, y: v.y * sc };
    };

    let newIn = scaleTo(p.in, avg);
    let newOut = scaleTo(p.out, avg);

    // If smooth and both present, re-mirror preferring the out arm
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Balanced handle lengths for ${moved} points`);
  return true;
}

/** Preview balance of selected path point handles. Ghosts show new handle tip positions. */
export function previewBalanceSelectedPathPointHandles(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;

    const inLen = p.in ? Math.hypot(p.in.x, p.in.y) : 0;
    const outLen = p.out ? Math.hypot(p.out.x, p.out.y) : 0;
    if (inLen < 0.5 && outLen < 0.5) continue;

    const count = (inLen > 0.5 ? 1 : 0) + (outLen > 0.5 ? 1 : 0);
    const avg = count > 0 ? (inLen + outLen) / count : 0;
    if (avg < 0.5) continue;

    const tip = (v: { x: number; y: number } | null | undefined, target: number): { fromX: number; fromY: number; toX: number; toY: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return null;
      const len = Math.hypot(v.x, v.y);
      const sc = target / len;
      const newV = { x: v.x * sc, y: v.y * sc };
      return {
        fromX: p.x + v.x,
        fromY: p.y + v.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const outTip = tip(p.out, avg);
    if (outTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...outTip,
      });
    }
    const inTip = tip(p.in, avg);
    if (inTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...inTip,
      });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "balanceHandle",
    points,
  });
  setStudioStatus(`Preview · Balance handles · ${selected.length} points`);
  return true;
}

/** Uniform handle lengths: set all in/out handles of selected points to the average length of all existing handles among them (preserving directions). Smooth points re-mirror preferring the out arm. */
export function uniformSelectedPathPointHandleLengths(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  // Collect all handle lengths
  const lengths: number[] = [];
  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;
    if (p.in && Math.hypot(p.in.x, p.in.y) > 0.5) lengths.push(Math.hypot(p.in.x, p.in.y));
    if (p.out && Math.hypot(p.out.x, p.out.y) > 0.5) lengths.push(Math.hypot(p.out.x, p.out.y));
  }
  if (lengths.length === 0) return false;
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  if (avg < 0.5) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  const scaleTo = (v: { x: number; y: number } | null | undefined, target: number): { x: number; y: number } | null => {
    if (!v || Math.hypot(v.x, v.y) < 0.5) return v ? { ...v } : null;
    const len = Math.hypot(v.x, v.y);
    const sc = target / len;
    return { x: v.x * sc, y: v.y * sc };
  };

  for (const sel of selected) {
    const ring = sel.hole == null ? nextPoints : nextHoles?.[sel.hole];
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    let newIn = scaleTo(p.in, avg);
    let newOut = scaleTo(p.out, avg);

    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Uniform handle lengths for ${moved} points`);
  return true;
}

/** Preview uniform handle lengths. Ghosts show new handle tip positions. */
export function previewUniformSelectedPathPointHandleLengths(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const lengths: number[] = [];
  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;
    if (p.in && Math.hypot(p.in.x, p.in.y) > 0.5) lengths.push(Math.hypot(p.in.x, p.in.y));
    if (p.out && Math.hypot(p.out.x, p.out.y) > 0.5) lengths.push(Math.hypot(p.out.x, p.out.y));
  }
  if (lengths.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  if (avg < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const ringPoints = sel.hole == null ? n.points : (n.holes?.[sel.hole] ?? []);
    const p = ringPoints[sel.index];
    if (!p) continue;

    const tip = (v: { x: number; y: number } | null | undefined, target: number) => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return null;
      const len = Math.hypot(v.x, v.y);
      const sc = target / len;
      const newV = { x: v.x * sc, y: v.y * sc };
      return {
        fromX: p.x + v.x,
        fromY: p.y + v.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const outTip = tip(p.out, avg);
    if (outTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...outTip,
      });
    }
    const inTip = tip(p.in, avg);
    if (inTip) {
      points.push({
        index: sel.index,
        hole: sel.hole,
        ...inTip,
      });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "uniformHandle",
    points,
  });
  setStudioStatus(`Preview · Uniform handles · ${selected.length} points`);
  return true;
}

/** Set in/out handles of selected path points to 1/3 the length of the adjacent chord (preserving directions when present). For points without handles, create them in the chord direction. Smooth points re-mirror preferring the out arm. */
export function handlesToThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      // create in given direction
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 3, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 3, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅓ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅓ chord. Ghosts show new handle tip positions. */
export function previewHandlesToThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 3, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 3, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirdChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅓ chord · ${selected.length} points`);
  return true;
}

/** Set in/out handles of selected path points to 1/4 the length of the adjacent chord (preserving directions when present). For points without handles, create them in the chord direction. Smooth points re-mirror preferring the out arm. */
export function handlesToQuarterChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 4, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 4, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ¼ chord for ${moved} points`);
  return true;
}

/** Preview handles to ¼ chord. Ghosts show new handle tip positions. */
export function previewHandlesToQuarterChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 4, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 4, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "quarterChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ¼ chord · ${selected.length} points`);
  return true;
}


export function handlesToFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 5, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 5, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅕ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅕ chord. Ghosts show new handle tip positions. */
export function previewHandlesToFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 5, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 5, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fifthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅕ chord · ${selected.length} points`);
  return true;
}


/** Align in/out handle directions of selected path points to the adjacent chord tangents (preserving lengths when present). Missing handles are created at 1/4 chord length in the tangent direction. Smooth points re-mirror preferring the out arm. */
export function handlesToTangentSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const alignOrCreate = (current: { x: number; y: number } | null | undefined, dirX: number, dirY: number, fallbackLen: number): { x: number; y: number } | null => {
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return current ? { ...current } : null;
      const ux = dirX / dLen;
      const uy = dirY / dLen;
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      return { x: ux * targetLen, y: uy * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = alignOrCreate(p.out, dx, dy, chord / 4);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = alignOrCreate(p.in, dx, dy, chord / 4);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to tangent for ${moved} points`);
  return true;
}

/** Preview handles to tangent. Ghosts show new handle tip positions. */
export function previewHandlesToTangentSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, dirX: number, dirY: number, fallbackLen: number) => {
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      const ux = dirX / dLen;
      const uy = dirY / dLen;
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      const newV = { x: ux * targetLen, y: uy * targetLen };
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, dx, dy, chord / 4);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, dx, dy, chord / 4);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "tangent",
    points,
  });
  setStudioStatus(`Preview · Handles to tangent · ${selected.length} points`);
  return true;
}

/** Compute a 0.25–1 scale from local turning angle (sharper = shorter handles). */
function curvatureLengthScale(
  prevPt: { x: number; y: number } | null,
  p: { x: number; y: number },
  nextPt: { x: number; y: number } | null,
): number {
  if (!prevPt || !nextPt) return 0.55;
  const inX = p.x - prevPt.x;
  const inY = p.y - prevPt.y;
  const outX = nextPt.x - p.x;
  const outY = nextPt.y - p.y;
  const inLen = Math.hypot(inX, inY);
  const outLen = Math.hypot(outX, outY);
  if (inLen < 0.5 || outLen < 0.5) return 0.5;
  const cos = Math.max(-1, Math.min(1, (inX * outX + inY * outY) / (inLen * outLen)));
  const angle = Math.acos(cos); // 0 = collinear straight, π = reverse
  return 0.25 + 0.75 * (1 - angle / Math.PI);
}

/** Set in/out handle lengths of selected points relative to local curvature (sharper turns get shorter handles). Directions preserved when present; otherwise chord directions. Smooth points re-mirror preferring the out arm. factor scales the resulting lengths (default 1). */
export function handlesByCurvatureSelectedPathPoints(factor: number = 1): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scale = curvatureLengthScale(prevPt, p, nextPt);

    const setLen = (current: { x: number; y: number } | null | undefined, dirX: number, dirY: number, baseLen: number): { x: number; y: number } | null => {
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return current ? { ...current } : null;
      let ux: number, uy: number;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const cLen = Math.hypot(current.x, current.y);
        ux = current.x / cLen;
        uy = current.y / cLen;
      } else {
        ux = dirX / dLen;
        uy = dirY / dLen;
      }
      const targetLen = Math.max(1, baseLen * scale * factor);
      return { x: ux * targetLen, y: uy * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = setLen(p.out, dx, dy, chord / 3);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = setLen(p.in, dx, dy, chord / 3);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles by curvature ×${factor.toFixed(2)} for ${moved} points`);
  return true;
}

/** Preview handles by curvature. Ghosts show new handle tip positions. factor scales the resulting lengths (default 1). */
export function previewHandlesByCurvatureSelectedPathPoints(factor: number = 1): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scale = curvatureLengthScale(prevPt, p, nextPt);

    const tipFor = (current: { x: number; y: number } | null | undefined, dirX: number, dirY: number, baseLen: number) => {
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      let ux: number, uy: number;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const cLen = Math.hypot(current.x, current.y);
        ux = current.x / cLen;
        uy = current.y / cLen;
      } else {
        ux = dirX / dLen;
        uy = dirY / dLen;
      }
      const targetLen = Math.max(1, baseLen * scale * factor);
      const newV = { x: ux * targetLen, y: uy * targetLen };
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, dx, dy, chord / 3);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, dx, dy, chord / 3);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "curvLen",
    points,
  });
  setStudioStatus(`Preview · Handles by curvature ×${factor.toFixed(2)} · ${selected.length} points`);
  return true;
}

/** Compute the unit bisector direction for a smooth handle (average of unit reverse-incoming and outgoing chords). Returns null if degenerate. */
function bisectorDirection(
  prevPt: { x: number; y: number } | null,
  p: { x: number; y: number },
  nextPt: { x: number; y: number } | null,
): { x: number; y: number } | null {
  if (!prevPt || !nextPt) return null;
  const inX = p.x - prevPt.x;
  const inY = p.y - prevPt.y;
  const outX = nextPt.x - p.x;
  const outY = nextPt.y - p.y;
  const inLen = Math.hypot(inX, inY);
  const outLen = Math.hypot(outX, outY);
  if (inLen < 0.5 || outLen < 0.5) return null;
  const ux = inX / inLen + outX / outLen;
  const uy = inY / inLen + outY / outLen;
  const uLen = Math.hypot(ux, uy);
  if (uLen < 0.05) return null; // nearly opposite, no clear bisector
  return { x: ux / uLen, y: uy / uLen };
}

/** Align in/out handle directions of selected points to the angle bisector of the adjacent chords (preserving lengths when present; creates short handles at 1/4 average chord if missing). Smooth points re-mirror preferring the out arm. */
export function handlesToBisectorSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const bis = bisectorDirection(prevPt, p, nextPt);
    if (!bis) continue;

    const avgChord = (() => {
      let c = 0;
      let n = 0;
      if (nextPt) { c += Math.hypot(nextPt.x - p.x, nextPt.y - p.y); n++; }
      if (prevPt) { c += Math.hypot(p.x - prevPt.x, p.y - prevPt.y); n++; }
      return n ? c / n : 40;
    })();

    const setDir = (current: { x: number; y: number } | null | undefined, dir: { x: number; y: number }, fallbackLen: number): { x: number; y: number } | null => {
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      return { x: dir.x * targetLen, y: dir.y * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    newOut = setDir(p.out, bis, avgChord / 4);
    newIn = setDir(p.in, { x: -bis.x, y: -bis.y }, avgChord / 4);

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to bisector for ${moved} points`);
  return true;
}

/** Preview handles to bisector. Ghosts show new handle tip positions. */
export function previewHandlesToBisectorSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const bis = bisectorDirection(prevPt, p, nextPt);
    if (!bis) continue;

    const avgChord = (() => {
      let c = 0;
      let n = 0;
      if (nextPt) { c += Math.hypot(nextPt.x - p.x, nextPt.y - p.y); n++; }
      if (prevPt) { c += Math.hypot(p.x - prevPt.x, p.y - prevPt.y); n++; }
      return n ? c / n : 40;
    })();

    const tipFor = (current: { x: number; y: number } | null | undefined, dir: { x: number; y: number }, fallbackLen: number) => {
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      const newV = { x: dir.x * targetLen, y: dir.y * targetLen };
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const tOut = tipFor(p.out, bis, avgChord / 4);
    if (tOut) points.push({ index: sel.index, hole: sel.hole, ...tOut });
    const tIn = tipFor(p.in, { x: -bis.x, y: -bis.y }, avgChord / 4);
    if (tIn) points.push({ index: sel.index, hole: sel.hole, ...tIn });
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "bisector",
    points,
  });
  setStudioStatus(`Preview · Handles to bisector · ${selected.length} points`);
  return true;
}

/** Equalize the angles of in/out handles of selected points relative to the local tangent (average absolute deviation), preserving lengths. Missing handles get short ones at the equalized angle. Smooth points re-mirror preferring the out arm. */
export function equalHandleAnglesToTangentSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tangent = getLocalTangent(prevPt, p, nextPt);
    if (!tangent) continue;

    const avgChord = (() => {
      let c = 0;
      let nn = 0;
      if (nextPt) { c += Math.hypot(nextPt.x - p.x, nextPt.y - p.y); nn++; }
      if (prevPt) { c += Math.hypot(p.x - prevPt.x, p.y - prevPt.y); nn++; }
      return nn ? c / nn : 40;
    })();

    // Compute current relative angles
    const angleOf = (handle: { x: number; y: number } | null | undefined, ref: { x: number; y: number }): number | null => {
      if (!handle || Math.hypot(handle.x, handle.y) < 0.5) return null;
      const hLen = Math.hypot(handle.x, handle.y);
      const ux = handle.x / hLen;
      const uy = handle.y / hLen;
      // signed angle from ref
      const cross = ref.x * uy - ref.y * ux;
      const dot = ref.x * ux + ref.y * uy;
      return Math.atan2(cross, dot);
    };

    const outAngle = angleOf(p.out, tangent);
    const inAngle = angleOf(p.in, { x: -tangent.x, y: -tangent.y });

    let theta = 0;
    let count = 0;
    if (outAngle != null) { theta += Math.abs(outAngle); count++; }
    if (inAngle != null) { theta += Math.abs(inAngle); count++; }
    if (count > 0) theta /= count;
    else theta = 0; // default along tangent

    const setAtAngle = (current: { x: number; y: number } | null | undefined, baseDir: { x: number; y: number }, signedAngle: number, fallbackLen: number) => {
      const cos = Math.cos(signedAngle);
      const sin = Math.sin(signedAngle);
      const dirX = baseDir.x * cos - baseDir.y * sin;
      const dirY = baseDir.x * sin + baseDir.y * cos;
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      return { x: dirX * targetLen, y: dirY * targetLen };
    };

    let newOut = setAtAngle(p.out, tangent, theta, avgChord / 4);
    let newIn = setAtAngle(p.in, { x: -tangent.x, y: -tangent.y }, -theta, avgChord / 4);

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Equal handle angles to tangent for ${moved} points`);
  return true;
}

function getLocalTangent(
  prevPt: { x: number; y: number } | null,
  p: { x: number; y: number },
  nextPt: { x: number; y: number } | null,
): { x: number; y: number } | null {
  if (prevPt && nextPt) {
    const dx = nextPt.x - prevPt.x;
    const dy = nextPt.y - prevPt.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.5) return { x: dx / len, y: dy / len };
  }
  if (nextPt) {
    const dx = nextPt.x - p.x;
    const dy = nextPt.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.5) return { x: dx / len, y: dy / len };
  }
  if (prevPt) {
    const dx = p.x - prevPt.x;
    const dy = p.y - prevPt.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.5) return { x: dx / len, y: dy / len };
  }
  return null;
}

/** Preview equal handle angles to tangent. Ghosts show new handle tip positions. */
export function previewEqualHandleAnglesToTangentSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tangent = getLocalTangent(prevPt, p, nextPt);
    if (!tangent) continue;

    const avgChord = (() => {
      let c = 0;
      let nn = 0;
      if (nextPt) { c += Math.hypot(nextPt.x - p.x, nextPt.y - p.y); nn++; }
      if (prevPt) { c += Math.hypot(p.x - prevPt.x, p.y - prevPt.y); nn++; }
      return nn ? c / nn : 40;
    })();

    const angleOf = (handle: { x: number; y: number } | null | undefined, ref: { x: number; y: number }): number | null => {
      if (!handle || Math.hypot(handle.x, handle.y) < 0.5) return null;
      const hLen = Math.hypot(handle.x, handle.y);
      const ux = handle.x / hLen;
      const uy = handle.y / hLen;
      const cross = ref.x * uy - ref.y * ux;
      const dot = ref.x * ux + ref.y * uy;
      return Math.atan2(cross, dot);
    };

    const outAngle = angleOf(p.out, tangent);
    const inAngle = angleOf(p.in, { x: -tangent.x, y: -tangent.y });

    let theta = 0;
    let count = 0;
    if (outAngle != null) { theta += Math.abs(outAngle); count++; }
    if (inAngle != null) { theta += Math.abs(inAngle); count++; }
    if (count > 0) theta /= count;

    const tipFor = (current: { x: number; y: number } | null | undefined, baseDir: { x: number; y: number }, signedAngle: number, fallbackLen: number) => {
      const cos = Math.cos(signedAngle);
      const sin = Math.sin(signedAngle);
      const dirX = baseDir.x * cos - baseDir.y * sin;
      const dirY = baseDir.x * sin + baseDir.y * cos;
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      const newV = { x: dirX * targetLen, y: dirY * targetLen };
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const tOut = tipFor(p.out, tangent, theta, avgChord / 4);
    if (tOut) points.push({ index: sel.index, hole: sel.hole, ...tOut });
    const tIn = tipFor(p.in, { x: -tangent.x, y: -tangent.y }, -theta, avgChord / 4);
    if (tIn) points.push({ index: sel.index, hole: sel.hole, ...tIn });
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "eqangle",
    points,
  });
  setStudioStatus(`Preview · Equal handle angles to tangent · ${selected.length} points`);
  return true;
}

/** Set in/out handle angles of selected points relative to the local tangent proportional to local turning angle (curvature) × factor. Sharper turns get larger angular offset toward the inside of the curve, preserving lengths. Creates short handles if missing. Smooth points re-mirror preferring the out arm. factor scales the curvature-derived offset (default 1). */
export function handlesAngleByCurvatureSelectedPathPoints(factor: number = 1): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tangent = getLocalTangent(prevPt, p, nextPt);
    if (!tangent) continue;

    const avgChord = (() => {
      let c = 0;
      let n = 0;
      if (nextPt) { c += Math.hypot(nextPt.x - p.x, nextPt.y - p.y); n++; }
      if (prevPt) { c += Math.hypot(p.x - prevPt.x, p.y - prevPt.y); n++; }
      return n ? c / n : 40;
    })();

    // Turning angle (0 = straight, π = reverse)
    let turn = 0;
    let turnSign = 1;
    if (prevPt && nextPt) {
      const inX = p.x - prevPt.x;
      const inY = p.y - prevPt.y;
      const outX = nextPt.x - p.x;
      const outY = nextPt.y - p.y;
      const inLen = Math.hypot(inX, inY);
      const outLen = Math.hypot(outX, outY);
      if (inLen > 0.5 && outLen > 0.5) {
        const cos = Math.max(-1, Math.min(1, (inX * outX + inY * outY) / (inLen * outLen)));
        turn = Math.acos(cos);
        const cross = inX * outY - inY * outX;
        turnSign = cross >= 0 ? 1 : -1;
      }
    }
    const phi = Math.min(turn * 0.4 * factor, Math.PI / 2.5); // offset toward inside, scaled by factor

    const rotate = (dir: { x: number; y: number }, ang: number) => {
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      return { x: dir.x * cos - dir.y * sin, y: dir.x * sin + dir.y * cos };
    };

    const outDir = rotate(tangent, phi * turnSign);
    const inDir = rotate({ x: -tangent.x, y: -tangent.y }, -phi * turnSign);

    const setDir = (current: { x: number; y: number } | null | undefined, dir: { x: number; y: number }, fallbackLen: number): { x: number; y: number } | null => {
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      return { x: dir.x * targetLen, y: dir.y * targetLen };
    };

    let newOut = setDir(p.out, outDir, avgChord / 4);
    let newIn = setDir(p.in, inDir, avgChord / 4);

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles angle by curvature ×${factor.toFixed(2)} for ${moved} points`);
  return true;
}

/** Preview handles angle by curvature. Ghosts show new handle tip positions. factor scales the curvature-derived offset (default 1). */
export function previewHandlesAngleByCurvatureSelectedPathPoints(factor: number = 1): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tangent = getLocalTangent(prevPt, p, nextPt);
    if (!tangent) continue;

    const avgChord = (() => {
      let c = 0;
      let n = 0;
      if (nextPt) { c += Math.hypot(nextPt.x - p.x, nextPt.y - p.y); n++; }
      if (prevPt) { c += Math.hypot(p.x - prevPt.x, p.y - prevPt.y); n++; }
      return n ? c / n : 40;
    })();

    let turn = 0;
    let turnSign = 1;
    if (prevPt && nextPt) {
      const inX = p.x - prevPt.x;
      const inY = p.y - prevPt.y;
      const outX = nextPt.x - p.x;
      const outY = nextPt.y - p.y;
      const inLen = Math.hypot(inX, inY);
      const outLen = Math.hypot(outX, outY);
      if (inLen > 0.5 && outLen > 0.5) {
        const cos = Math.max(-1, Math.min(1, (inX * outX + inY * outY) / (inLen * outLen)));
        turn = Math.acos(cos);
        const cross = inX * outY - inY * outX;
        turnSign = cross >= 0 ? 1 : -1;
      }
    }
    const phi = Math.min(turn * 0.4 * factor, Math.PI / 2.5);

    const rotate = (dir: { x: number; y: number }, ang: number) => {
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      return { x: dir.x * cos - dir.y * sin, y: dir.x * sin + dir.y * cos };
    };

    const outDir = rotate(tangent, phi * turnSign);
    const inDir = rotate({ x: -tangent.x, y: -tangent.y }, -phi * turnSign);

    const tipFor = (current: { x: number; y: number } | null | undefined, dir: { x: number; y: number }, fallbackLen: number) => {
      let targetLen = fallbackLen;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        targetLen = Math.hypot(current.x, current.y);
      }
      if (targetLen < 0.5) return null;
      const newV = { x: dir.x * targetLen, y: dir.y * targetLen };
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const tOut = tipFor(p.out, outDir, avgChord / 4);
    if (tOut) points.push({ index: sel.index, hole: sel.hole, ...tOut });
    const tIn = tipFor(p.in, inDir, avgChord / 4);
    if (tIn) points.push({ index: sel.index, hole: sel.hole, ...tIn });
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "curvang",
    points,
  });
  setStudioStatus(`Preview · Handles angle by curvature ×${factor.toFixed(2)} · ${selected.length} points`);
  return true;
}

/** Set in/out handles of selected path points to 1/6 the length of the adjacent chord.
 * Preserves existing directions; creates handles in chord direction if missing.
 * Smooth points re-mirror preferring the out arm. */
export function handlesToSixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 6, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 6, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅙ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅙ chord. Ghosts show new handle tip positions. */
export function previewHandlesToSixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 6, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 6, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "sixthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅙ chord · ${selected.length} points`);
  return true;
}

/** Set in/out handles of selected path points to 1/7 the length of the adjacent chord.
 * Preserves existing directions; creates handles in chord direction if missing.
 * Smooth points re-mirror preferring the out arm. */
export function handlesToSeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 7, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 7, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅐ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅐ chord. Ghosts show new handle tip positions. */
export function previewHandlesToSeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 7, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 7, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "seventhChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅐ chord · ${selected.length} points`);
  return true;
}

/** Set in/out handles of selected points to 1/8 the adjacent chord length. */
export function handlesToEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 8, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 8, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅛ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅛ chord. Ghosts show new handle tip positions. */
export function previewHandlesToEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 8, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 8, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "eighthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅛ chord · ${selected.length} points`);
  return true;
}

/** Set in/out handles of selected points to 1/9 the adjacent chord length. */
export function handlesToNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 9, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 9, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅑ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅑ chord. Ghosts show new handle tip positions. */
export function previewHandlesToNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 9, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 9, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "ninthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅑ chord · ${selected.length} points`);
  return true;
}
export function handlesToTenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 10, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 10, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to ⅒ chord for ${moved} points`);
  return true;
}

/** Preview handles to ⅒ chord. Ghosts show new handle tip positions. */
export function previewHandlesToTenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 10, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 10, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "tenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to ⅒ chord · ${selected.length} points`);
  return true;
}

export function handlesToEleventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 11, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 11, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/11 chord for ${moved} points`);
  return true;
}

/** Preview handles to 1/11 chord. Ghosts show new handle tip positions. */
export function previewHandlesToEleventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 11, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 11, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "eleventhChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/11 chord · ${selected.length} points`);
  return true;
}

export function handlesToTwelfthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 12, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 12, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/12 chord for ${moved} points`);
  return true;
}

/** Preview handles to 1/12 chord. Ghosts show new handle tip positions. */
export function previewHandlesToTwelfthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 12, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 12, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twelfthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/12 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 13, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 13, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/13 chord for ${moved} points (1/13 of adjacent chord)`);
  return true;
}

/** Preview handles to 1/13 chord. Ghosts show new handle tip positions. */
export function previewHandlesToThirteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 13, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 13, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirteenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/13 chord · ${selected.length} points (1/13 of adjacent)`);
  return true;
}

export function handlesToFourteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 14, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 14, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/14 chord for ${moved} points (1/14 of adjacent chord)`);
  return true;
}

/** Preview handles to 1/14 chord. Ghosts show new handle tip positions. */
export function previewHandlesToFourteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 14, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 14, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fourteenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/14 chord · ${selected.length} points (1/14 of adjacent)`);
  return true;
}

export function handlesToFifteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 15, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 15, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/15 chord for ${moved} points (1/15 of adjacent chord)`);
  return true;
}

/** Preview handles to 1/15 chord. Ghosts show new handle tip positions. */
export function previewHandlesToFifteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 15, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 15, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fifteenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/15 chord · ${selected.length} points (1/15 of adjacent)`);
  return true;
}

export function handlesToSixteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 16, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 16, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/16 chord for ${moved} points (1/16 of adjacent chord)`);
  return true;
}

/** Preview handles to 1/16 chord. Ghosts show new handle tip positions. */
export function previewHandlesToSixteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 16, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 16, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "sixteenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/16 chord · ${selected.length} points (1/16 of adjacent)`);
  return true;
}


export function handlesToSeventeenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 17, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 17, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/17 chord for ${moved} points (1/17 of adjacent chord)`);
  return true;
}

/** Preview handles to 1/17 chord. Ghosts show new handle tip positions. */
export function previewHandlesToSeventeenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 17, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 17, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "seventeenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/17 chord · ${selected.length} points (1/17 of adjacent)`);
  return true;
}
export function handlesToEighteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 18, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 18, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/18 chord for ${moved} points (1/18 of adjacent chord)`);
  return true;
}

export function previewHandlesToEighteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 18, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 18, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "eighteenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/18 chord · ${selected.length} points (1/18 of adjacent)`);
  return true;

}

export function handlesToNineteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 19, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 19, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/19 chord for ${moved} points · 1/19 of adjacent`);
  return true;
}

export function previewHandlesToNineteenthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 19, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 19, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "nineteenthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/19 chord · ${selected.length} points`);
  return true;
}

export function handlesToTwentiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 20, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 20, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/20 chord for ${moved} points · 1/20 of adjacent`);
  return true;
}

export function previewHandlesToTwentiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 20, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 20, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentiethChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/20 chord · ${selected.length} points`);
  return true;
}
export function handlesToTwentyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 21, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 21, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/21 chord for ${moved} points · 1/21 of adjacent`);
  return true;
}

export function previewHandlesToTwentyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 21, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 21, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentyFirstChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/21 chord · ${selected.length} points`);
  return true;
}


export function handlesToTwentySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 22, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 22, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/22 chord for ${moved} points · 1/22 of adjacent`);
  return true;
}


export function previewHandlesToTwentySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 22, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 22, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentySecondChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/22 chord · ${selected.length} points`);
  return true;
}


export function handlesToTwentyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 23, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 23, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/23 chord for ${moved} points · 1/23 of adjacent`);
  return true;
}


export function previewHandlesToTwentyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 23, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 23, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentyThirdChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/23 chord · ${selected.length} points`);
  return true;
}


export function handlesToTwentyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 24, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 24, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/24 chord for ${moved} points · 1/24 of adjacent`);
  return true;
}


export function previewHandlesToTwentyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 24, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 24, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentyFourthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/24 chord · ${selected.length} points`);
  return true;
}
export function handlesToTwentyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 25, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 25, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/25 chord for ${moved} points · 1/25 of adjacent`);
  return true;
}


export function previewHandlesToTwentyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 25, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 25, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentyFifthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/25 chord · ${selected.length} points`);
  return true;
}

export function handlesToTwentySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 26, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 26, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/26 chord for ${moved} points · 1/26 of adjacent`);
  return true;
}

export function previewHandlesToTwentySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 26, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 26, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentySixthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/26 chord · ${selected.length} points`);
  return true;
}
export function handlesToTwentySeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 27, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 27, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/27 chord for ${moved} points · 1/27 of adjacent`);
  return true;
}

export function previewHandlesToTwentySeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 27, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 27, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentySeventhChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/27 chord · ${selected.length} points`);
  return true;
}

export function handlesToTwentyEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 28, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 28, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/28 chord for ${moved} points · 1/28 of adjacent`);
  return true;
}

export function previewHandlesToTwentyEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 28, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 28, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentyEighthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/28 chord · ${selected.length} points`);
  return true;
}

export function handlesToTwentyNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 29, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 29, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/29 chord for ${moved} points · 1/29 of adjacent`);
  return true;
}

export function previewHandlesToTwentyNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 29, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 29, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "twentyNinthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/29 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 30, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 30, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/30 chord for ${moved} points · 1/30 of adjacent`);
  return true;
}

export function previewHandlesToThirtiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 30, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 30, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtiethChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/30 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 31, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 31, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/31 chord for ${moved} points · 1/31 of adjacent`);
  return true;
}


export function previewHandlesToThirtyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 31, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 31, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtyFirstChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/31 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 32, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 32, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/32 chord for ${moved} points · 1/32 of adjacent`);
  return true;
}

export function previewHandlesToThirtySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 32, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 32, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtySecondChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/32 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 33, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 33, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/33 chord for ${moved} points · 1/33 of adjacent`);
  return true;
}

export function previewHandlesToThirtyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 33, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 33, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtyThirdChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/33 chord · ${selected.length} points`);
  return true;
}


export function handlesToThirtyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 34, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 34, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/34 chord for ${moved} points · 1/34 of adjacent`);
  return true;
}

export function previewHandlesToThirtyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 34, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 34, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtyFourthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/34 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 35, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 35, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/35 chord for ${moved} points · 1/35 of adjacent`);
  return true;
}

export function previewHandlesToThirtyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 35, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 35, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtyFifthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/35 chord · ${selected.length} points`);
  return true;
}


export function handlesToThirtySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 36, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 36, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/36 chord for ${moved} points · 1/36 of adjacent`);
  return true;
}

export function previewHandlesToThirtySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 36, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 36, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtySixthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/36 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtySeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 37, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 37, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/37 chord for ${moved} points · 1/37 of adjacent`);
  return true;
}

export function previewHandlesToThirtySeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 37, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 37, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtySeventhChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/37 chord · ${selected.length} points`);
  return true;
}
export function handlesToThirtyEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 38, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 38, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/38 chord for ${moved} points · 1/38 of adjacent`);
  return true;
}

export function previewHandlesToThirtyEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 38, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 38, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtyEighthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/38 chord · ${selected.length} points`);
  return true;
}

export function handlesToThirtyNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 39, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 39, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/39 chord for ${moved} points · 1/39 of adjacent`);
  return true;
}

export function previewHandlesToThirtyNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 39, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 39, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "thirtyNinthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/39 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 40, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 40, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/40 chord for ${moved} points · 1/40 of adjacent`);
  return true;
}

export function previewHandlesToFortiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 40, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 40, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortiethChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/40 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 41, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 41, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/41 chord for ${moved} points · 1/41 of adjacent`);
  return true;
}

export function previewHandlesToFortyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 41, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 41, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortyFirstChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/41 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 42, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 42, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/42 chord for ${moved} points · 1/42 of adjacent`);
  return true;
}

export function previewHandlesToFortySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 42, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 42, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortySecondChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/42 chord · ${selected.length} points`);
  return true;
}
export function handlesToFortyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 43, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 43, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/43 chord for ${moved} points · 1/43 of adjacent`);
  return true;
}

export function previewHandlesToFortyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 43, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 43, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortyThirdChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/43 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 44, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 44, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/44 chord for ${moved} points · 1/44 of adjacent`);
  return true;
}

export function previewHandlesToFortyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 44, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 44, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortyFourthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/44 chord · ${selected.length} points`);
  return true;
}
export function handlesToFortyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 45, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 45, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/45 chord for ${moved} points · 1/45 of adjacent`);
  return true;
}

export function previewHandlesToFortyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 45, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 45, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortyFifthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/45 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 46, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 46, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/46 chord for ${moved} points · 1/46 of adjacent`);
  return true;
}

export function previewHandlesToFortySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 46, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 46, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortySixthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/46 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortySeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 47, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 47, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/47 chord for ${moved} points · 1/47 of adjacent`);
  return true;
}

export function previewHandlesToFortySeventhChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 47, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 47, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortySeventhChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/47 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortyEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 48, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 48, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/48 chord for ${moved} points · 1/48 of adjacent`);
  return true;
}

export function previewHandlesToFortyEighthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 48, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 48, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortyEighthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/48 chord · ${selected.length} points`);
  return true;
}

export function handlesToFortyNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 49, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 49, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/49 chord for ${moved} points · 1/49 of adjacent`);
  return true;
}

export function previewHandlesToFortyNinthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 49, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 49, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fortyNinthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/49 chord · ${selected.length} points`);
  return true;
}

export function handlesToFiftiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 50, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 50, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/50 chord for ${moved} points · 1/50 of adjacent`);
  return true;
}

export function previewHandlesToFiftiethChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 50, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 50, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftiethChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/50 chord · ${selected.length} points`);
  return true;
}

export function handlesToFiftyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 51, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 51, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/51 chord for ${moved} points · 1/51 of adjacent`);
  return true;
}

export function previewHandlesToFiftyFirstChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 51, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 51, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftyFirstChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/51 chord · ${selected.length} points`);
  return true;
}

export function handlesToFiftySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 52, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 52, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/52 chord for ${moved} points · 1/52 of adjacent`);
  return true;
}

export function previewHandlesToFiftySecondChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 52, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 52, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftySecondChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/52 chord · ${selected.length} points`);
  return true;
}
export function handlesToFiftyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 53, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 53, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/53 chord for ${moved} points · 1/53 of adjacent`);
  return true;
}

export function previewHandlesToFiftyThirdChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 53, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 53, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftyThirdChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/53 chord · ${selected.length} points`);
  return true;
}

export function handlesToFiftyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 54, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 54, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/54 chord for ${moved} points · 1/54 of adjacent`);
  return true;
}

export function previewHandlesToFiftyFourthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 54, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 54, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftyFourthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/54 chord · ${selected.length} points`);
  return true;
}
export function handlesToFiftyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 55, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 55, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/55 chord for ${moved} points · 1/55 of adjacent`);
  return true;
}

export function previewHandlesToFiftyFifthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 55, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 55, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftyFifthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/55 chord · ${selected.length} points`);
  return true;
}
export function handlesToFiftySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / 56, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / 56, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outLen = Math.hypot(newOut.x, newOut.y);
      const inLen = Math.hypot(newIn.x, newIn.y);
      if (outLen > 0.5) {
        const dir = { x: newOut.x / outLen, y: newOut.y / outLen };
        newIn = { x: -dir.x * inLen, y: -dir.y * inLen };
      } else if (inLen > 0.5) {
        const dir = { x: newIn.x / inLen, y: newIn.y / inLen };
        newOut = { x: -dir.x * outLen, y: -dir.y * outLen };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/56 chord for ${moved} points · 1/56 of adjacent`);
  return true;
}

export function previewHandlesToFiftySixthChordSelectedPathPoints(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: { index: number; hole?: number; fromX: number; fromY: number; toX: number; toY: number }[] = [];

  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? (n.holes?.[sel.hole!] ?? []) : n.points;
    if (ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / 56, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / 56, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "fiftySixthChord",
    points,
  });
  setStudioStatus(`Preview · Handles to 1/56 chord · ${selected.length} points`);
  return true;
}

/** Generalized: set in/out handles of selected path points to 1/divisor the length of the adjacent chord. */
export function handlesToFractionChordSelectedPathPoints(divisor: number): boolean {
  const d = Math.max(1, Math.min(200, Math.round(divisor)));
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const scaleOrCreate = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number): { x: number; y: number } | null => {
      if (targetLen < 0.5) return current ? { ...current } : null;
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        return { x: current.x * sc, y: current.y * sc };
      }
      const dLen = Math.hypot(dirX, dirY);
      if (dLen < 0.5) return null;
      return { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
    };

    let newOut = p.out ? { ...p.out } : null;
    let newIn = p.in ? { ...p.in } : null;

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newOut = scaleOrCreate(p.out, chord / d, dx, dy);
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      newIn = scaleOrCreate(p.in, chord / d, dx, dy);
    }

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles to 1/${d} chord for ${moved} points`);
  return true;
}

/** Preview generalized handles to 1/divisor chord. */
export function previewHandlesToFractionChordSelectedPathPoints(divisor: number): boolean {
  const d = Math.max(1, Math.min(200, Math.round(divisor)));
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  const points: any[] = [];
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? n.holes?.[sel.hole!] : n.points;
    if (!ring || ring.length < 2) continue;
    const p = ring[sel.index];
    if (!p) continue;
    const closed = isHole || n.closed;
    const len = ring.length;

    const nextIdx = closed ? (sel.index + 1) % len : (sel.index + 1 < len ? sel.index + 1 : -1);
    const prevIdx = closed ? (sel.index - 1 + len) % len : (sel.index - 1 >= 0 ? sel.index - 1 : -1);

    const nextPt = nextIdx >= 0 ? ring[nextIdx] : null;
    const prevPt = prevIdx >= 0 ? ring[prevIdx] : null;

    const tipFor = (current: { x: number; y: number } | null | undefined, targetLen: number, dirX: number, dirY: number) => {
      if (targetLen < 0.5) return null;
      let newV: { x: number; y: number };
      if (current && Math.hypot(current.x, current.y) > 0.5) {
        const curLen = Math.hypot(current.x, current.y);
        const sc = targetLen / curLen;
        newV = { x: current.x * sc, y: current.y * sc };
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen < 0.5) return null;
        newV = { x: (dirX / dLen) * targetLen, y: (dirY / dLen) * targetLen };
      }
      const fromX = current && Math.hypot(current.x, current.y) > 0.5 ? p.x + current.x : p.x;
      const fromY = current && Math.hypot(current.x, current.y) > 0.5 ? p.y + current.y : p.y;
      return {
        fromX,
        fromY,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    if (nextPt) {
      const dx = nextPt.x - p.x;
      const dy = nextPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.out, chord / d, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
    if (prevPt) {
      const dx = prevPt.x - p.x;
      const dy = prevPt.y - p.y;
      const chord = Math.hypot(dx, dy);
      const t = tipFor(p.in, chord / d, dx, dy);
      if (t) points.push({ index: sel.index, hole: sel.hole, ...t });
    }
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `fractionChord-${d}`,
    points,
  });
  setStudioStatus(`Preview · Handles to 1/${d} chord · ${selected.length} points`);
  return true;
}

/** Scale in/out handle lengths of selected path points by a factor (directions preserved). */
export function scaleSelectedPathPointHandlesByFactor(factor: number): boolean {
  const f = Math.max(0.05, Math.min(8, Number(factor) || 1));
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const scaleVec = (v: { x: number; y: number } | null | undefined): { x: number; y: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return v ? { ...v } : null;
      return { x: v.x * f, y: v.y * f };
    };

    let newOut = scaleVec(p.out);
    let newIn = scaleVec(p.in);

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles scaled ×${f.toFixed(2)} for ${moved} points`);
  return true;
}

/** Preview scale handles by factor. Ghosts show new tip positions. */
export function previewScaleSelectedPathPointHandlesByFactor(factor: number): boolean {
  const f = Math.max(0.05, Math.min(8, Number(factor) || 1));
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: any[] = [];
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? n.holes?.[sel.hole!] : n.points;
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const tipFor = (current: { x: number; y: number } | null | undefined) => {
      if (!current || Math.hypot(current.x, current.y) < 0.5) return null;
      const newV = { x: current.x * f, y: current.y * f };
      return {
        fromX: p.x + current.x,
        fromY: p.y + current.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const tOut = tipFor(p.out);
    if (tOut) points.push({ index: sel.index, hole: sel.hole, ...tOut });
    const tIn = tipFor(p.in);
    if (tIn) points.push({ index: sel.index, hole: sel.hole, ...tIn });
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `scaleHandles-${f.toFixed(2)}`,
    points,
  });
  setStudioStatus(`Preview · Handles ×${f.toFixed(2)} · ${selected.length} points`);
  return true;
}

/** Set in/out handle lengths of selected path points to an absolute length (directions preserved). */
export function setSelectedPathPointHandlesToLength(length: number): boolean {
  const L = Math.max(0.5, Math.min(400, Number(length) || 20));
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) return false;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? nextHoles?.[sel.hole!] : nextPoints;
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const setLen = (v: { x: number; y: number } | null | undefined): { x: number; y: number } | null => {
      if (!v || Math.hypot(v.x, v.y) < 0.5) return v ? { ...v } : null;
      const len = Math.hypot(v.x, v.y);
      if (len < 0.5) return v;
      const s = L / len;
      return { x: v.x * s, y: v.y * s };
    };

    let newOut = setLen(p.out);
    let newIn = setLen(p.in);

    // Smooth re-mirror preferring out
    if (p.smooth !== false && newIn && newOut) {
      const outL = Math.hypot(newOut.x, newOut.y);
      const inL = Math.hypot(newIn.x, newIn.y);
      if (outL > 0.5) {
        const dir = { x: newOut.x / outL, y: newOut.y / outL };
        newIn = { x: -dir.x * inL, y: -dir.y * inL };
      } else if (inL > 0.5) {
        const dir = { x: newIn.x / inL, y: newIn.y / inL };
        newOut = { x: -dir.x * outL, y: -dir.y * outL };
      }
    }

    const changed =
      (p.in?.x !== newIn?.x || p.in?.y !== newIn?.y) ||
      (p.out?.x !== newOut?.x || p.out?.y !== newOut?.y);
    if (changed) {
      ring[sel.index] = { ...p, in: newIn, out: newOut };
      moved++;
    }
  }

  if (moved === 0) return false;

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Handles set to ${L.toFixed(1)}px for ${moved} points`);
  return true;
}

/** Preview set handles to absolute length. Ghosts show new tip positions. */
export function previewSetSelectedPathPointHandlesToLength(length: number): boolean {
  const L = Math.max(0.5, Math.min(400, Number(length) || 20));
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const points: any[] = [];
  for (const sel of selected) {
    const isHole = sel.hole != null;
    const ring = isHole ? n.holes?.[sel.hole!] : n.points;
    if (!ring) continue;
    const p = ring[sel.index];
    if (!p) continue;

    const tipFor = (current: { x: number; y: number } | null | undefined) => {
      if (!current || Math.hypot(current.x, current.y) < 0.5) return null;
      const len = Math.hypot(current.x, current.y);
      if (len < 0.5) return null;
      const s = L / len;
      const newV = { x: current.x * s, y: current.y * s };
      return {
        fromX: p.x + current.x,
        fromY: p.y + current.y,
        toX: p.x + newV.x,
        toY: p.y + newV.y,
      };
    };

    const tOut = tipFor(p.out);
    if (tOut) points.push({ index: sel.index, hole: sel.hole, ...tOut });
    const tIn = tipFor(p.in);
    if (tIn) points.push({ index: sel.index, hole: sel.hole, ...tIn });
  }

  if (points.length === 0) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `setHandlesLen-${L.toFixed(1)}`,
    points,
  });
  setStudioStatus(`Preview · Handles to ${L.toFixed(1)}px · ${selected.length} points`);
  return true;
}

/** Regularize selected path points to a perfect circle: mean radius + evenly spaced angles over 2π (same ring, 3+). Relative handles travel with anchors. */
export function regularizeSelectedPathPointsOnCircle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumR = 0;
  const withAng = coords.map((c) => {
    const dx = c.x - cx;
    const dy = c.y - cy;
    const r = Math.hypot(dx, dy);
    sumR += r;
    const ang = Math.atan2(dy, dx);
    return { ...c, r, ang };
  });
  const meanR = sumR / coords.length;
  if (meanR < 0.5) return false;

  const sorted = [...withAng].sort((a, b) => a.ang - b.ang);
  const nPts = sorted.length;
  const step = (2 * Math.PI) / nPts;
  const startAng = sorted[0]!.ang;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  sorted.forEach((item, i) => {
    const newAng = startAng + step * i;
    const newX = cx + meanR * Math.cos(newAng);
    const newY = cy + meanR * Math.sin(newAng);
    const dx = newX - item.x;
    const dy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + dx, y: p.in.y + dy } : p.in,
      out: p.out ? { x: p.out.x + dx, y: p.out.y + dy } : p.out,
    };
  });

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  setStudioStatus(`Regularized ${nPts} points on circle (r=${meanR.toFixed(1)}px)`);
  return true;
}

/** Preview regularize selected path points to perfect circle. */
export function previewRegularizeSelectedPathPointsOnCircle(): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  let sumR = 0;
  const withAng = coords.map((c) => {
    const dx = c.x - cx;
    const dy = c.y - cy;
    const r = Math.hypot(dx, dy);
    sumR += r;
    const ang = Math.atan2(dy, dx);
    return { ...c, r, ang };
  });
  const meanR = sumR / coords.length;
  if (meanR < 0.5) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const sorted = [...withAng].sort((a, b) => a.ang - b.ang);
  const nPts = sorted.length;
  const step = (2 * Math.PI) / nPts;
  const startAng = sorted[0]!.ang;

  const points = sorted.map((item, i) => {
    const newAng = startAng + step * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + meanR * Math.cos(newAng),
      toY: cy + meanR * Math.sin(newAng),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "regular-circle",
    points,
  });
  setStudioStatus(`Preview · Regularize on circle · r=${meanR.toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Space polar angles of selected path points around their centroid by a fixed step (radii preserved, sorted by current angle, same ring, 2+). Starts at current min angle. Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarAnglesBy(stepDeg: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const step = Math.abs(stepDeg);
  if (!Number.isFinite(step) || step < 0.5 || step > 180) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startAng = sorted[0]!.angle;
  const stepRad = (step * Math.PI) / 180;
  const dir = reverse ? -1 : 1;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newA = startAng + dir * stepRad * i;
    if (Math.abs(newA - item.angle) < 0.01) return;
    const newX = cx + item.r * Math.cos(newA);
    const newY = cy + item.r * Math.sin(newA);
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Polar angles already spaced by step");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const endAng = startAng + dir * stepRad * (nPts - 1);
  setStudioStatus(`Spaced polar angles by ${step.toFixed(0)}°${reverse ? " rev" : ""} · ${((startAng * 180) / Math.PI).toFixed(1)}–${((endAng * 180) / Math.PI).toFixed(1)}° · ${moved} points`);
  return true;
}

/** Preview space polar angles of selected path points around centroid by fixed step. */
export function previewSpaceSelectedPathPointsPolarAnglesBy(stepDeg: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const step = Math.abs(stepDeg);
  if (!Number.isFinite(step) || step < 0.5 || step > 180) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startAng = sorted[0]!.angle;
  const stepRad = (step * Math.PI) / 180;
  const dir = reverse ? -1 : 1;

  const points = sorted.map((item, i) => {
    const newA = startAng + dir * stepRad * i;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + item.r * Math.cos(newA),
      toY: cy + item.r * Math.sin(newA),
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarangles",
    points,
  });
  const endAng = startAng + dir * stepRad * (nPts - 1);
  setStudioStatus(`Preview · Space polar angles by ${step.toFixed(0)}°${reverse ? " rev" : ""} · ${((startAng * 180) / Math.PI).toFixed(1)}–${((endAng * 180) / Math.PI).toFixed(1)}° · ${points.length} points`);
  return true;
}

/** Space polar radii of selected path points around their centroid by a fixed step (angles preserved, sorted by angle, same ring, 2+). Starts at current min radius. Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarRadiiBy(stepPx: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const step = Math.abs(stepPx);
  if (!Number.isFinite(step) || step < 0.5 || step > 500) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startR = reverse ? maxR : minR;
  const dir = reverse ? -1 : 1;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newR = Math.max(0, startR + dir * step * i);
    if (Math.abs(newR - item.r) < 0.05) return;
    const scale = item.r > 0.01 ? newR / item.r : 1;
    const newX = cx + (item.x - cx) * scale;
    const newY = cy + (item.y - cy) * scale;
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const p = ring[item.sel.index];
    if (!p) return;
    ring[item.sel.index] = {
      ...p,
      x: newX,
      y: newY,
      in: p.in ? { x: p.in.x + ddx, y: p.in.y + ddy } : p.in,
      out: p.out ? { x: p.out.x + ddx, y: p.out.y + ddy } : p.out,
    };
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Polar radii already spaced by step");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const endR = Math.max(0, startR + dir * step * (nPts - 1));
  setStudioStatus(`Spaced polar radii by ${step.toFixed(0)}px${reverse ? " rev" : ""} · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${moved} points`);
  return true;
}

/** Preview space polar radii of selected path points around centroid by fixed step. */
export function previewSpaceSelectedPathPointsPolarRadiiBy(stepPx: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const step = Math.abs(stepPx);
  if (!Number.isFinite(step) || step < 0.5 || step > 500) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startR = reverse ? maxR : minR;
  const dir = reverse ? -1 : 1;

  const points = sorted.map((item, i) => {
    const newR = Math.max(0, startR + dir * step * i);
    const scale = item.r > 0.01 ? newR / item.r : 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (item.x - cx) * scale,
      toY: cy + (item.y - cy) * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: "polarradii",
    points,
  });
  const endR = Math.max(0, startR + dir * step * (nPts - 1));
  setStudioStatus(`Preview · Space polar radii by ${step.toFixed(0)}px${reverse ? " rev" : ""} · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Space polar radii of selected path points around their centroid by a geometric factor (angles preserved, sorted by angle, same ring, 2+). Starts at current min radius, each subsequent radius = prev * factor. Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarRadiiByFactor(factor: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const f = Math.abs(factor);
  if (!Number.isFinite(f) || f < 1.01 || f > 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startR = reverse ? maxR : minR;
  const dirFactor = reverse ? 1 / f : f;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newR = Math.max(0, startR * Math.pow(dirFactor, i));
    if (Math.abs(newR - item.r) < 0.05) return;
    const scale = item.r > 0.01 ? newR / item.r : 1;
    const target = hole == null ? nextPoints : nextHoles![hole]!;
    const pt = target[item.sel.index]!;
    const dx = item.x - cx;
    const dy = item.y - cy;
    pt.x = cx + dx * scale;
    pt.y = cy + dy * scale;
    // Relative handles travel with anchors
    if (pt.in) {
      pt.in.x = cx + (pt.in.x - cx) * scale;
      pt.in.y = cy + (pt.in.y - cy) * scale;
    }
    if (pt.out) {
      pt.out.x = cx + (pt.out.x - cx) * scale;
      pt.out.y = cy + (pt.out.y - cy) * scale;
    }
    moved++;
  });

  if (moved === 0) return false;

  s.updateNode(id, {
    points: nextPoints,
    holes: nextHoles,
  });
  setStudioStatus(`Spaced polar radii by ×${f.toFixed(2)}${reverse ? " rev" : ""} for ${moved} points`);
  return true;
}

/** Preview space polar radii of selected path points around centroid by geometric factor. */
export function previewSpaceSelectedPathPointsPolarRadiiByFactor(factor: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const f = Math.abs(factor);
  if (!Number.isFinite(f) || f < 1.01 || f > 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startR = reverse ? maxR : minR;
  const dirFactor = reverse ? 1 / f : f;

  const points = sorted.map((item, i) => {
    const newR = Math.max(0, startR * Math.pow(dirFactor, i));
    const scale = item.r > 0.01 ? newR / item.r : 1;
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: cx + (item.x - cx) * scale,
      toY: cy + (item.y - cy) * scale,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-radius-factor-${Math.round(f * 100)}`,
    points,
  });
  const endR = Math.max(0, startR * Math.pow(dirFactor, nPts - 1));
  setStudioStatus(`Preview · Space polar radii ×${f.toFixed(2)}${reverse ? " rev" : ""} · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Space polar angles of selected path points around their centroid by a geometric factor (radii preserved, sorted by angle, same ring, 2+). Starts at current min angle, each subsequent angle = prev * factor. Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarAnglesByFactor(factor: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const f = Math.abs(factor);
  if (!Number.isFinite(f) || f < 1.01 || f > 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const dirFactor = reverse ? 1 / f : f;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newA = startA * Math.pow(dirFactor, i);
    if (Math.abs(newA - item.angle) < 0.01) return;
    const newX = cx + item.r * Math.cos(newA);
    const newY = cy + item.r * Math.sin(newA);
    const ddx = newX - item.x;
    const ddy = newY - item.y;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const pt = ring[item.sel.index]!;
    pt.x = newX;
    pt.y = newY;
    // Relative handles travel with anchors
    if (pt.in) {
      pt.in.x += ddx;
      pt.in.y += ddy;
    }
    if (pt.out) {
      pt.out.x += ddx;
      pt.out.y += ddy;
    }
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Polar angles already spaced by factor");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const endA = startA * Math.pow(dirFactor, nPts - 1);
  setStudioStatus(`Spaced polar angles by ×${f.toFixed(2)}${reverse ? " rev" : ""} · ${((startA * 180) / Math.PI).toFixed(1)}–${((endA * 180) / Math.PI).toFixed(1)}° · ${moved} points`);
  return true;
}

/** Preview space polar angles of selected path points around centroid by geometric factor. */
export function previewSpaceSelectedPathPointsPolarAnglesByFactor(factor: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const f = Math.abs(factor);
  if (!Number.isFinite(f) || f < 1.01 || f > 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const dirFactor = reverse ? 1 / f : f;

  const points = sorted.map((item, i) => {
    const newA = startA * Math.pow(dirFactor, i);
    const newX = cx + item.r * Math.cos(newA);
    const newY = cy + item.r * Math.sin(newA);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-angle-factor-${Math.round(f * 100)}`,
    points,
  });
  const endA = startA * Math.pow(dirFactor, nPts - 1);
  setStudioStatus(`Preview · Space polar angles ×${f.toFixed(2)}${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${points.length} points`);
  return true;
}

/** Space selected path points on a logarithmic spiral by geometric angle and radius factors around their centroid (sorted by angle, same ring, 2+). Starts at current min angle and min radius; each subsequent angle = prev * angleFactor, radius = prev * radiusFactor. Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarSpiralByFactors(angleFactor: number, radiusFactor: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const af = Math.abs(angleFactor);
  const rf = Math.abs(radiusFactor);
  if (!Number.isFinite(af) || af < 1.01 || af > 3) return false;
  if (!Number.isFinite(rf) || rf < 1.01 || rf > 3) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const startR = reverse ? maxR : minR;
  const dirAF = reverse ? 1 / af : af;
  const dirRF = reverse ? 1 / rf : rf;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newA = startA * Math.pow(dirAF, i);
    const newR = Math.max(0, startR * Math.pow(dirRF, i));
    const newX = cx + newR * Math.cos(newA);
    const newY = cy + newR * Math.sin(newA);
    const ddx = newX - item.x;
    const ddy = newY - item.y;
    if (Math.abs(ddx) < 0.05 && Math.abs(ddy) < 0.05) return;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const pt = ring[item.sel.index]!;
    pt.x = newX;
    pt.y = newY;
    // Relative handles travel with anchors
    if (pt.in) {
      pt.in.x += ddx;
      pt.in.y += ddy;
    }
    if (pt.out) {
      pt.out.x += ddx;
      pt.out.y += ddy;
    }
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Points already on polar spiral by factors");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const endA = startA * Math.pow(dirAF, nPts - 1);
  const endR = Math.max(0, startR * Math.pow(dirRF, nPts - 1));
  setStudioStatus(`Spaced polar spiral ×${af.toFixed(2)}/×${rf.toFixed(2)}${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${moved} points`);
  return true;
}

/** Preview space selected path points on logarithmic spiral by geometric angle and radius factors. */
export function previewSpaceSelectedPathPointsPolarSpiralByFactors(angleFactor: number, radiusFactor: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const af = Math.abs(angleFactor);
  const rf = Math.abs(radiusFactor);
  if (!Number.isFinite(af) || af < 1.01 || af > 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  if (!Number.isFinite(rf) || rf < 1.01 || rf > 3) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const startR = reverse ? maxR : minR;
  const dirAF = reverse ? 1 / af : af;
  const dirRF = reverse ? 1 / rf : rf;

  const points = sorted.map((item, i) => {
    const newA = startA * Math.pow(dirAF, i);
    const newR = Math.max(0, startR * Math.pow(dirRF, i));
    const newX = cx + newR * Math.cos(newA);
    const newY = cy + newR * Math.sin(newA);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-spiral-factor-${Math.round(af * 100)}-${Math.round(rf * 100)}`,
    points,
  });
  const endA = startA * Math.pow(dirAF, nPts - 1);
  const endR = Math.max(0, startR * Math.pow(dirRF, nPts - 1));
  setStudioStatus(`Preview · Space polar spiral ×${af.toFixed(2)}/×${rf.toFixed(2)}${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${points.length} points`);
  return true;
}

/** Space selected path points on an Archimedean spiral by linear angle and radius steps around their centroid (sorted by angle, same ring, 2+). Starts at current min (or max if reverse) angle and radius; each subsequent angle = prev ± step, radius = prev ± step. Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarArchimedeanBySteps(angleStepDeg: number, radiusStepPx: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const aStep = Math.abs(angleStepDeg);
  const rStep = Math.abs(radiusStepPx);
  if (!Number.isFinite(aStep) || aStep < 0.5 || aStep > 180) return false;
  if (!Number.isFinite(rStep) || rStep < 0.5 || rStep > 500) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const startR = reverse ? maxR : minR;
  const stepRad = (aStep * Math.PI) / 180;
  const dir = reverse ? -1 : 1;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newA = startA + dir * stepRad * i;
    const newR = Math.max(0, startR + dir * rStep * i);
    const newX = cx + newR * Math.cos(newA);
    const newY = cy + newR * Math.sin(newA);
    const ddx = newX - item.x;
    const ddy = newY - item.y;
    if (Math.abs(ddx) < 0.05 && Math.abs(ddy) < 0.05) return;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const pt = ring[item.sel.index]!;
    pt.x = newX;
    pt.y = newY;
    // Relative handles travel with anchors
    if (pt.in) {
      pt.in.x += ddx;
      pt.in.y += ddy;
    }
    if (pt.out) {
      pt.out.x += ddx;
      pt.out.y += ddy;
    }
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Points already on polar Archimedean spiral by steps");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const endA = startA + dir * stepRad * (nPts - 1);
  const endR = Math.max(0, startR + dir * rStep * (nPts - 1));
  setStudioStatus(`Spaced polar Archimedean +${aStep.toFixed(0)}°/+${rStep.toFixed(1)}px${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${moved} points`);
  return true;
}

/** Preview space selected path points on Archimedean spiral by linear angle and radius steps. */
export function previewSpaceSelectedPathPointsPolarArchimedeanBySteps(angleStepDeg: number, radiusStepPx: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const aStep = Math.abs(angleStepDeg);
  const rStep = Math.abs(radiusStepPx);
  if (!Number.isFinite(aStep) || aStep < 0.5 || aStep > 180) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  if (!Number.isFinite(rStep) || rStep < 0.5 || rStep > 500) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const startR = reverse ? maxR : minR;
  const stepRad = (aStep * Math.PI) / 180;
  const dir = reverse ? -1 : 1;

  const points = sorted.map((item, i) => {
    const newA = startA + dir * stepRad * i;
    const newR = Math.max(0, startR + dir * rStep * i);
    const newX = cx + newR * Math.cos(newA);
    const newY = cy + newR * Math.sin(newA);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-archimedean-${Math.round(aStep)}-${Math.round(rStep)}`,
    points,
  });
  const endA = startA + dir * stepRad * (nPts - 1);
  const endR = Math.max(0, startR + dir * rStep * (nPts - 1));
  setStudioStatus(`Preview · Space polar Archimedean +${aStep.toFixed(0)}°/+${rStep.toFixed(1)}px${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${points.length} points`);
  return true;
}

const GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;

/** Space selected path points on a golden spiral: additive angle steps + multiplicative radius by golden ratio (same ring, 2+). Relative handles travel with anchors. */
export function spaceSelectedPathPointsPolarGoldenSpiral(angleStepDeg: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) return false;
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) return false;
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) return false;

  const aStep = Math.abs(angleStepDeg);
  if (!Number.isFinite(aStep) || aStep < 0.5 || aStep > 180) return false;

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) return false;
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) return false;

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) return false;

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const startR = reverse ? maxR : minR;
  const stepRad = (aStep * Math.PI) / 180;
  const dir = reverse ? -1 : 1;
  const rf = reverse ? 1 / GOLDEN_RATIO : GOLDEN_RATIO;

  s.commit();
  const nextPoints = n.points.map(clonePathPoint);
  const nextHoles = n.holes?.map((ring) => ring.map(clonePathPoint));

  let moved = 0;
  sorted.forEach((item, i) => {
    const newA = startA + dir * stepRad * i;
    const newR = Math.max(0, startR * Math.pow(rf, i));
    const newX = cx + newR * Math.cos(newA);
    const newY = cy + newR * Math.sin(newA);
    const ddx = newX - item.x;
    const ddy = newY - item.y;
    if (Math.abs(ddx) < 0.05 && Math.abs(ddy) < 0.05) return;

    const ring = item.sel.hole == null ? nextPoints : nextHoles?.[item.sel.hole];
    if (!ring) return;
    const pt = ring[item.sel.index]!;
    pt.x = newX;
    pt.y = newY;
    // Relative handles travel with anchors
    if (pt.in) {
      pt.in.x += ddx;
      pt.in.y += ddy;
    }
    if (pt.out) {
      pt.out.x += ddx;
      pt.out.y += ddy;
    }
    moved++;
  });

  if (moved === 0) {
    s.undo();
    setStudioStatus("Points already on polar golden spiral (×φ≈1.618)");
    return false;
  }

  s.replaceNode(
    id,
    {
      ...n,
      points: nextPoints,
      holes: nextHoles && nextHoles.length ? nextHoles : undefined,
    },
    false,
  );
  const endA = startA + dir * stepRad * (nPts - 1);
  const endR = Math.max(0, startR * Math.pow(rf, nPts - 1));
  setStudioStatus(`Spaced polar golden spiral +${aStep.toFixed(0)}°/×φ≈1.618${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${moved} points`);
  return true;
}

/** Preview space selected path points on a golden spiral. */
export function previewSpaceSelectedPathPointsPolarGoldenSpiral(angleStepDeg: number, reverse = false): boolean {
  const s = useDesign.getState();
  if (s.selection.length !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const id = s.selection[0]!;
  const n = s.doc?.nodes.find((x) => x.id === id);
  if (!n || !isPath(n)) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const selected = s.pathPointSelection ?? [];
  if (selected.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const aStep = Math.abs(angleStepDeg);
  if (!Number.isFinite(aStep) || aStep < 0.5 || aStep > 180) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const holes = new Set(selected.map((p) => p.hole ?? -1));
  if (holes.size !== 1) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }
  const hole = selected[0]!.hole;
  const ringPoints = hole == null ? n.points : (n.holes?.[hole] ?? []);
  if (ringPoints.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const coords = selected
    .map((sel) => {
      const p = ringPoints[sel.index];
      if (!p) return null;
      return { sel, x: p.x, y: p.y };
    })
    .filter((c): c is { sel: (typeof selected)[0]; x: number; y: number } => c != null);
  if (coords.length < 2) {
    s.setPathPointAlignPreview?.(null);
    return false;
  }

  const cx = coords.reduce((sum, c) => sum + c.x, 0) / coords.length;
  const cy = coords.reduce((sum, c) => sum + c.y, 0) / coords.length;

  const withPolar = coords.map((item) => {
    const dx = item.x - cx;
    const dy = item.y - cy;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return { ...item, r, angle };
  });

  const minA = Math.min(...withPolar.map((p) => p.angle));
  const maxA = Math.max(...withPolar.map((p) => p.angle));
  const minR = Math.min(...withPolar.map((p) => p.r));
  const maxR = Math.max(...withPolar.map((p) => p.r));
  const sorted = [...withPolar].sort((a, b) => a.angle - b.angle);
  const nPts = sorted.length;
  const startA = reverse ? maxA : minA;
  const startR = reverse ? maxR : minR;
  const stepRad = (aStep * Math.PI) / 180;
  const dir = reverse ? -1 : 1;
  const rf = reverse ? 1 / GOLDEN_RATIO : GOLDEN_RATIO;

  const points = sorted.map((item, i) => {
    const newA = startA + dir * stepRad * i;
    const newR = Math.max(0, startR * Math.pow(rf, i));
    const newX = cx + newR * Math.cos(newA);
    const newY = cy + newR * Math.sin(newA);
    return {
      index: item.sel.index,
      hole: item.sel.hole,
      fromX: item.x,
      fromY: item.y,
      toX: newX,
      toY: newY,
    };
  });

  s.setPathPointAlignPreview?.({
    nodeId: id,
    edge: `polar-golden-${Math.round(aStep)}`,
    points,
  });
  const endA = startA + dir * stepRad * (nPts - 1);
  const endR = Math.max(0, startR * Math.pow(rf, nPts - 1));
  setStudioStatus(`Preview · Space polar golden spiral +${aStep.toFixed(0)}°/×φ≈1.618${reverse ? " rev" : ""} · ${((Math.min(startA, endA) * 180) / Math.PI).toFixed(1)}–${((Math.max(startA, endA) * 180) / Math.PI).toFixed(1)}° · ${Math.min(startR, endR).toFixed(1)}–${Math.max(startR, endR).toFixed(1)}px · ${points.length} points`);
  return true;
}
