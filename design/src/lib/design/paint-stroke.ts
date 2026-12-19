import { brushById, mirrorPoints, strokeSegment } from "./brushes";
import { ensurePaintLayer, useDesign } from "./store";
import type { BrushSettings, PaintNode } from "./types";

type StrokeSession = {
  nodeId: string;
  canvas: HTMLCanvasElement;
  lastWorld: { x: number; y: number } | null;
  lastTime: number;
  /** Last pressure sample (0–1). Mouse / non-pen defaults to 1, or velocity-simulated. */
  pressure: number;
  /** Pointer tilt in degrees (−90…90). Drives dab ellipse and directional scatter. */
  tiltX: number;
  tiltY: number;
  pointerType: string;
};

let session: StrokeSession | null = null;

const strokeListeners = new Set<() => void>();
/** Stable key for useSyncExternalStore: painting|pressure|tiltX|tiltY */
let strokeLiveKey = "0|1|0|0";

function refreshStrokeLive() {
  if (!session) {
    strokeLiveKey = "0|1|0|0";
  } else {
    strokeLiveKey = `1|${session.pressure.toFixed(3)}|${session.tiltX.toFixed(1)}|${session.tiltY.toFixed(1)}`;
  }
  for (const fn of strokeListeners) fn();
}

/** Subscribe to live pressure / tilt changes during a stroke. */
export function subscribeStrokeLive(fn: () => void) {
  strokeListeners.add(fn);
  return () => {
    strokeListeners.delete(fn);
  };
}

/** Snapshot key of the active stroke (idle is full pressure, no tilt). */
export function getStrokeLiveKey(): string {
  return strokeLiveKey;
}

function loadBitmap(canvas: HTMLCanvasElement, bitmap: string): Promise<void> {
  return new Promise((resolve) => {
    if (!bitmap) {
      resolve();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = bitmap;
  });
}

/** Normalize PointerEvent pressure; treat 0 (some mice) as full pressure. */
function normPressure(p: number | undefined): number {
  if (p == null || p <= 0) return 1;
  return Math.min(1, Math.max(0.05, p));
}

/** Simulate pressure from stroke velocity for mouse / non-stylus. Faster = lighter. */
function velocityPressure(dist: number, dt: number): number {
  if (dt <= 0) return 1;
  const speed = dist / dt; // px per ms
  // Soft curve: ~0 px/ms → 1.0, ~1.5 px/ms → ~0.35, clamp
  const t = Math.min(1, speed / 1.6);
  return Math.max(0.18, 1 - t * 0.72);
}

function stamp(x0: number, y0: number, x1: number, y1: number) {
  if (!session) return;
  const state = useDesign.getState();
  const brush: BrushSettings = state.brush;
  const id = state.tool === "eraser" ? "eraser" : brush.id;
  const base = brushById(id);
  // Live hardness / spacing from the dock override the preset defaults
  const def = {
    ...base,
    hardness: brush.hardness ?? base.hardness,
    spacing: brush.spacing ?? base.spacing,
    scatter: brush.scatter ?? base.scatter,
    grain: brush.grain ?? base.grain,
  };
  const layer = state.doc?.nodes.find((n) => n.id === session!.nodeId);
  if (!layer || layer.kind !== "paint") return;
  const ctx = session.canvas.getContext("2d");
  if (!ctx) return;
  const color = brush.color || state.color || "#0a0d0c";
  // Pressure scales size (and a touch of opacity). Tilt flattens dabs into ellipses.
  const pressure = session.pressure;
  const liveSize = Math.max(1, brush.size * (0.2 + 0.8 * pressure));
  const liveOpacity = brush.opacity * (0.55 + 0.45 * pressure);
  const aPoints = mirrorPoints(x0 - layer.x, y0 - layer.y, layer.w, layer.h, brush.symmetry);
  const bPoints = mirrorPoints(x1 - layer.x, y1 - layer.y, layer.w, layer.h, brush.symmetry);
  for (let i = 0; i < aPoints.length; i++) {
    const a = aPoints[i]!;
    const b = bPoints[i] ?? a;
    strokeSegment(
      ctx,
      a.x,
      a.y,
      b.x,
      b.y,
      liveSize,
      color,
      def,
      liveOpacity,
      session.tiltX,
      session.tiltY,
    );
  }
  const url = session.canvas.toDataURL("image/png");
  state.replaceNode(session.nodeId, { ...layer, bitmap: url }, false);
}

export type StrokePointer = {
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  pointerType?: string;
};

export async function beginPaintStroke(
  docX: number,
  docY: number,
  pointer?: StrokePointer,
): Promise<boolean> {
  const state = useDesign.getState();
  const doc = state.doc;
  if (!doc) return false;
  const layer = ensurePaintLayer(doc) as PaintNode;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(layer.w));
  canvas.height = Math.max(1, Math.round(layer.h));
  await loadBitmap(canvas, layer.bitmap);
  session = {
    nodeId: layer.id,
    canvas,
    lastWorld: { x: docX, y: docY },
    lastTime: performance.now(),
    pressure: normPressure(pointer?.pressure),
    tiltX: pointer?.tiltX ?? 0,
    tiltY: pointer?.tiltY ?? 0,
    pointerType: (pointer as { pointerType?: string } | undefined)?.pointerType ?? "mouse",
  };
  stamp(docX, docY, docX, docY);
  refreshStrokeLive();
  return true;
}

export function continuePaintStroke(docX: number, docY: number, pointer?: StrokePointer) {
  if (!session) return;
  const now = performance.now();
  const prev = session.lastWorld;
  let pressure = normPressure(pointer?.pressure);
  // Velocity simulation for mouse or when device reports no real pressure
  const isMouse = (pointer as { pointerType?: string } | undefined)?.pointerType === "mouse" || session.pointerType === "mouse";
  const hasRealPressure = pointer?.pressure != null && pointer.pressure > 0;
  if (prev && (!hasRealPressure || isMouse)) {
    const dist = Math.hypot(docX - prev.x, docY - prev.y);
    const dt = Math.max(1, now - session.lastTime);
    pressure = velocityPressure(dist, dt);
  }
  session.pressure = pressure;
  if (pointer) {
    session.tiltX = pointer.tiltX ?? session.tiltX;
    session.tiltY = pointer.tiltY ?? session.tiltY;
    if ((pointer as { pointerType?: string }).pointerType) {
      session.pointerType = (pointer as { pointerType?: string }).pointerType!;
    }
  }
  session.lastTime = now;
  if (!prev) {
    session.lastWorld = { x: docX, y: docY };
    stamp(docX, docY, docX, docY);
    refreshStrokeLive();
    return;
  }
  stamp(prev.x, prev.y, docX, docY);
  session.lastWorld = { x: docX, y: docY };
  refreshStrokeLive();
}

export function endPaintStroke() {
  if (!session) return;
  const state = useDesign.getState();
  const layer = state.doc?.nodes.find((n) => n.id === session!.nodeId);
  if (layer && layer.kind === "paint") {
    state.replaceNode(session.nodeId, layer, true);
  }
  session = null;
  refreshStrokeLive();
}

export function isPainting() {
  return session != null;
}


/** Live pressure from the active stroke (1 when idle or mouse). */
export function getStrokePressure(): number {
  return session?.pressure ?? 1;
}

/** Live tilt magnitude (degrees) from the active stroke. */
export function getStrokeTilt(): number {
  if (!session) return 0;
  return Math.min(90, Math.hypot(session.tiltX, session.tiltY));
}

/** Live tilt axes (degrees). Zero when idle. */
export function getStrokeTiltAxes(): { tiltX: number; tiltY: number } {
  if (!session) return { tiltX: 0, tiltY: 0 };
  return { tiltX: session.tiltX, tiltY: session.tiltY };
}
