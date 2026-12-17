import {
  capChipLabel,
  dashChipLabel,
  dashOffsetChipLabel,
  headScaleChipLabel,
  joinChipLabel,
  miterChipLabel,
  sidesChipLabel,
  strokeRhythmChipLabel,
} from "@/lib/design/geometry-chips";
import { setStudioStatus } from "@/lib/design/studio-status";
import { useDesign } from "@/lib/design/store";
import type { DesignNode } from "@/lib/design/types";
import { cn } from "@/lib/utils";
import { Field } from "./inspector-parts";
import { NumField } from "./num-field";

const WIDTH_PRESETS = [
  { id: 1, label: "Hair" },
  { id: 2, label: "Fine" },
  { id: 4, label: "Medium" },
  { id: 8, label: "Bold" },
] as const;
const WIDTH_NUMERIC = [0.5, 1.5, 3, 6] as const;
const OFFSET_NUMERIC = [0, 2, 4, 8, -4] as const;
const DASH_NUMERIC = [0, 4, 8, 16] as const;
const CAPS: CanvasLineCap[] = ["butt", "round", "square"];
const JOINS: CanvasLineJoin[] = ["miter", "round", "bevel"];
const OUTLINE_KINDS = new Set(["path", "rect", "ellipse", "line", "polygon", "star", "arrow"]);

function dashKey(n: DesignNode) {
  return Math.round((n.strokeDash ?? 0) * 100) / 100;
}

function widthKey(n: DesignNode) {
  return Math.round((n.strokeWidth ?? 0) * 100) / 100;
}

function offsetKey(n: DesignNode) {
  return Math.round((n.strokeDashOffset ?? 0) * 100) / 100;
}

function miterKey(n: DesignNode) {
  return Math.round((n.miterLimit ?? 4) * 100) / 100;
}

function chipClass() {
  return "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[110px] truncate";
}

function nextDash(current: number, step: number): number {
  const s = Math.max(0.5, step || 2);
  let next = current + s;
  if (next > 48) next = 0;
  return Math.round(next * 10) / 10;
}


function nextOffset(current: number, step: number): number {
  const s = Math.max(0.5, step || 2);
  let next = current + s;
  if (next > 24) next = -s;
  if (next < -24) next = 0;
  return Math.round(next * 10) / 10;
}

function nextWidth(current: number, step: number): number {
  const s = Math.max(0.5, step || 1);
  let next = current + s;
  if (next > 48) next = 0;
  return Math.round(next * 10) / 10;
}

function nextCap(current: CanvasLineCap): CanvasLineCap {
  const idx = CAPS.indexOf(current);
  return CAPS[(idx + 1) % CAPS.length]!;
}

function nextJoin(current: CanvasLineJoin): CanvasLineJoin {
  const idx = JOINS.indexOf(current);
  return JOINS[(idx + 1) % JOINS.length]!;
}

function DashPreview({ dash, offset, width }: { dash: number; offset: number; width: number }) {
  const d = Math.max(0, dash);
  const array = d > 0 ? `${d} ${d}` : "none";
  return (
    <svg width="72" height="10" viewBox="0 0 72 10" className="shrink-0" aria-hidden>
      <line
        x1="2"
        y1="5"
        x2="70"
        y2="5"
        stroke="currentColor"
        strokeWidth={Math.max(1, Math.min(3, width / 2))}
        strokeDasharray={array}
        strokeDashoffset={offset}
        strokeLinecap="butt"
      />
    </svg>
  );
}

function ghostStroke(
  patch: {
    strokeWidth?: number;
    lineCap?: CanvasLineCap;
    lineJoin?: CanvasLineJoin;
    strokeDash?: number;
    strokeDashOffset?: number;
    miterLimit?: number;
    sides?: number;
    headScale?: number;
  } | null,
) {
  useDesign.getState().setStrokeGhost(patch);
}

function CapIcon({ cap }: { cap: CanvasLineCap }) {
  const common = "stroke-phosphor fill-none";
  if (cap === "round") {
    return (
      <svg width="16" height="8" viewBox="0 0 16 8" className={common} aria-hidden>
        <line x1="2" y1="4" x2="14" y2="4" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (cap === "square") {
    return (
      <svg width="16" height="8" viewBox="0 0 16 8" className={common} aria-hidden>
        <line x1="2" y1="4" x2="14" y2="4" strokeWidth="3" strokeLinecap="square" />
      </svg>
    );
  }
  return (
    <svg width="16" height="8" viewBox="0 0 16 8" className={common} aria-hidden>
      <line x1="3" y1="4" x2="13" y2="4" strokeWidth="3" strokeLinecap="butt" />
    </svg>
  );
}

function JoinIcon({ join }: { join: CanvasLineJoin }) {
  const common = "stroke-phosphor fill-none";
  if (join === "round") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" className={common} aria-hidden>
        <path d="M2 12 L7 2 L12 12" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (join === "bevel") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" className={common} aria-hidden>
        <path d="M2 12 L7 2 L12 12" strokeWidth="2.5" strokeLinejoin="bevel" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" className={common} aria-hidden>
      <path d="M2 12 L7 2 L12 12" strokeWidth="2.5" strokeLinejoin="miter" />
    </svg>
  );
}


export function capLegendEntries(outlines: DesignNode[]) {
  const map = new Map<CanvasLineCap, number>();
  for (const n of outlines) {
    const id = n.lineCap ?? "round";
    map.set(id, (map.get(id) ?? 0) + 1);
  }
  return CAPS.filter((id) => map.has(id)).map((id) => ({
    id,
    label: capChipLabel(id),
    count: map.get(id) ?? 0,
  }));
}

export function joinLegendEntries(outlines: DesignNode[]) {
  const map = new Map<CanvasLineJoin, number>();
  for (const n of outlines) {
    const id = n.lineJoin ?? "round";
    map.set(id, (map.get(id) ?? 0) + 1);
  }
  return JOINS.filter((id) => map.has(id)).map((id) => ({
    id,
    label: joinChipLabel(id),
    count: map.get(id) ?? 0,
  }));
}

/** Compact unique-cap legend. Click unifies the selection to that cap. */
export function MixedCapLegend({ outlines }: { outlines: DesignNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const ids = outlines.map((n) => n.id);
  const entries = capLegendEntries(outlines);
  if (entries.length < 2) return null;
  return (
    <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="mixed line cap legend">
      {entries.map(({ id, label, count }) => (
        <button
          key={id}
          type="button"
          className="flex h-5 items-center gap-1 rounded-full border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10"
          title={`Unify line cap to ${label} · ${count} layer${count === 1 ? "" : "s"}`}
          aria-label={`Set line cap to ${label}`}
          onMouseEnter={() => ghostStroke({ lineCap: id })}
          onFocus={() => ghostStroke({ lineCap: id })}
          onMouseLeave={() => ghostStroke(null)}
          onBlur={() => ghostStroke(null)}
          onClick={() => updateNodes(ids, { lineCap: id }, true)}
        >
          <CapIcon cap={id} />
          <span>{label}</span>
          <span className="rounded-full bg-phosphor/20 px-1 text-phosphor/90">{count}</span>
        </button>
      ))}
    </div>
  );
}

/** Compact unique-join legend. Click unifies the selection to that join. */
export function MixedJoinLegend({ outlines }: { outlines: DesignNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const ids = outlines.map((n) => n.id);
  const entries = joinLegendEntries(outlines);
  if (entries.length < 2) return null;
  return (
    <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="mixed line join legend">
      {entries.map(({ id, label, count }) => (
        <button
          key={id}
          type="button"
          className="flex h-5 items-center gap-1 rounded-full border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10"
          title={`Unify line join to ${label} · ${count} layer${count === 1 ? "" : "s"}`}
          aria-label={`Set line join to ${label}`}
          onMouseEnter={() => ghostStroke({ lineJoin: id })}
          onFocus={() => ghostStroke({ lineJoin: id })}
          onMouseLeave={() => ghostStroke(null)}
          onBlur={() => ghostStroke(null)}
          onClick={() => updateNodes(ids, { lineJoin: id }, true)}
        >
          <JoinIcon join={id} />
          <span>{label}</span>
          <span className="rounded-full bg-phosphor/20 px-1 text-phosphor/90">{count}</span>
        </button>
      ))}
    </div>
  );
}



export function MixedPathDash({ nodes }: { nodes: DesignNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const dashOffsetStep = useDesign((s) => s.dashOffsetStep);
  const miterLimitStep = useDesign((s) => s.miterLimitStep);
  const strokeWidthStep = useDesign((s) => s.strokeWidthStep);
  const dashStep = useDesign((s) => s.dashStep);
  const outlines = nodes.filter((n) => OUTLINE_KINDS.has(n.kind));
  if (outlines.length < 1) return null;
  const ids = outlines.map((n) => n.id);
  const mixed = new Set(outlines.map(dashKey)).size > 1;
  const mixedWidth = new Set(outlines.map(widthKey)).size > 1;
  const mixedOffset = new Set(outlines.map(offsetKey)).size > 1;
  const mixedCap = new Set(outlines.map((n) => n.lineCap ?? "round")).size > 1;
  const mixedJoin = new Set(outlines.map((n) => n.lineJoin ?? "round")).size > 1;
  const mixedMiter = new Set(outlines.map(miterKey)).size > 1;
  const mixedRhythm = mixed || mixedCap || mixedJoin;
  const first = outlines[outlines.length - 1]!;
  const densityFactor = Math.max(0.45, 1 - Math.min(8, Math.max(0, outlines.length - 2)) * 0.07);
  const densityGap = densityFactor < 0.7 ? "gap-0" : densityFactor < 0.85 ? "gap-0.5" : "gap-1";
  const value = first.strokeDash ?? 0;
  const width = first.strokeWidth ?? 1;
  const offset = first.strokeDashOffset ?? 0;
  const cap = first.lineCap ?? "round";
  const join = first.lineJoin ?? "round";
  const miter = first.miterLimit ?? 4;

  const polygons = outlines.filter((n) => n.kind === "polygon" || n.kind === "star");
  const arrows = outlines.filter((n) => n.kind === "arrow");
  const polyIds = polygons.map((n) => n.id);
  const arrowIds = arrows.map((n) => n.id);
  const mixedSides =
    polygons.length > 1 &&
    new Set(polygons.map((n) => Math.max(3, Math.round(("sides" in n ? n.sides : undefined) ?? 5)))).size > 1;
  const mixedHead =
    arrows.length > 1 &&
    new Set(arrows.map((n) => Math.round((("headScale" in n ? n.headScale : undefined) ?? 1) * 100) / 100)).size > 1;
  const sidesValue = Math.max(3, Math.round(("sides" in first ? first.sides : undefined) ?? 5));
  const headValue = ("headScale" in first ? first.headScale : undefined) ?? 1;

  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-1.5 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">
        Stroke · {outlines.length}
      </div>
      <p className="mb-1.5 text-[8px] text-ink-dim">
        Width, dash, cap, join, miter, sides, and arrow head write onto selected outlines — paths, rectangles, ellipses, lines,
        polygons, stars, and arrows. Scrub any of those for a live phosphor overlay. Zero dash is a solid stroke. A chip stamps that outline’s
        values onto the rest of the pick.
      </p>
      <Field label={mixedWidth ? "Width · mixed" : `Width ${Number.isInteger(width) ? width : Math.round(width * 10) / 10}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixedWidth && "opacity-70")}
            min={0}
            max={48}
            step={0.5}
            aria-label={mixedWidth ? "path stroke width mixed" : "path stroke width"}
            value={mixedWidth ? 0 : width}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateNodes(ids, { strokeWidth: v });
              ghostStroke({ strokeWidth: v });
            }}
            onPointerDown={() => useDesign.getState().setStrokeWidthScrubId(first.id)}
            onPointerUp={() => {
              useDesign.getState().setStrokeWidthScrubId(null);
              useDesign.getState().commit();
              ghostStroke(null);
            }}
            onPointerCancel={() => useDesign.getState().setStrokeWidthScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setStrokeWidthScrubId(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono text-right"
            value={width}
            mixed={mixedWidth}
            min={0}
            max={96}
            aria-label="path stroke width"
            onCommit={(n) => updateNodes(ids, { strokeWidth: n }, true)}
          />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle stroke width by ${strokeWidthStep}`}
            aria-label={`Cycle stroke width by ${strokeWidthStep}`}
            onClick={() => {
              const next = nextWidth(mixedWidth ? 0 : width, strokeWidthStep);
              updateNodes(ids, { strokeWidth: next }, true);
              ghostStroke(null);
              setStudioStatus(`Width · ${next} · ${ids.length} layer${ids.length === 1 ? "" : "s"}`);
            }}
            onMouseEnter={() => ghostStroke({ strokeWidth: nextWidth(mixedWidth ? 0 : width, strokeWidthStep) })}
            onMouseLeave={() => ghostStroke(null)}
            onFocus={() => ghostStroke({ strokeWidth: nextWidth(mixedWidth ? 0 : width, strokeWidthStep) })}
            onBlur={() => ghostStroke(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
          <NumField
            className="field w-8 text-[7px] font-mono text-right"
            value={strokeWidthStep}
            min={0.5}
            max={8}
            aria-label="stroke width step"
            onCommit={(v) => useDesign.getState().setStrokeWidthStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle stroke width step (0.5 / 1 / 1.5 / 2 / 3 / 4 / 6 / 8)"
            aria-label="Cycle stroke width step"
            onClick={() => useDesign.getState().cycleStrokeWidthStep()}
          >
            ⟳
          </button>
        </div>
      </Field>
      <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="stroke width presets">
        {WIDTH_PRESETS.map((preset) => {
          const active = !mixedWidth && Math.abs(width - preset.id) < 0.05;
          return (
            <button
              key={preset.id}
              type="button"
              className={cn(
                "flex h-5 items-center gap-0.5 rounded border px-1 text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} stroke width (${preset.id}) to selected outlines`}
              aria-label={`Apply ${preset.label} stroke width`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { strokeWidth: preset.id }, true);
                ghostStroke(null);
                setStudioStatus(`Width · ${preset.label}`);
              }}
              onMouseEnter={() => ghostStroke({ strokeWidth: preset.id })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ strokeWidth: preset.id })}
              onBlur={() => ghostStroke(null)}
            >
              <span className="font-mono">{preset.id}</span>
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="stroke width numeric chips">
        {WIDTH_NUMERIC.map((w) => {
          const active = !mixedWidth && Math.abs(width - w) < 0.05;
          return (
            <button
              key={w}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1.5 font-mono text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply stroke width ${w} to selected outlines`}
              aria-label={`Apply stroke width ${w}`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { strokeWidth: w }, true);
                ghostStroke(null);
                setStudioStatus(`Width · ${w}`);
              }}
              onMouseEnter={() => ghostStroke({ strokeWidth: w })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ strokeWidth: w })}
              onBlur={() => ghostStroke(null)}
            >
              {w}
            </button>
          );
        })}
      </div>
      <Field label={mixed ? "Dash · mixed" : `Dash ${Number.isInteger(value) ? value : Math.round(value * 10) / 10}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixed && "opacity-70")}
            min={0}
            max={48}
            step={0.5}
            aria-label={mixed ? "path stroke dash mixed" : "path stroke dash"}
            value={mixed ? 0 : value}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateNodes(ids, { strokeDash: v });
              ghostStroke({ strokeDash: v });
            }}
            onPointerDown={() => useDesign.getState().setStrokeDashScrubId(first.id)}
            onPointerUp={() => {
              useDesign.getState().setStrokeDashScrubId(null);
              useDesign.getState().commit();
              ghostStroke(null);
            }}
            onPointerCancel={() => useDesign.getState().setStrokeDashScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setStrokeDashScrubId(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono text-right"
            value={value}
            mixed={mixed}
            min={0}
            max={96}
            aria-label="path stroke dash"
            onCommit={(n) => updateNodes(ids, { strokeDash: n }, true)}
          />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle dash by ${dashStep}`}
            aria-label={`Cycle stroke dash by ${dashStep}`}
            onClick={() => {
              const next = nextDash(mixed ? 0 : value, dashStep);
              updateNodes(ids, { strokeDash: next }, true);
              ghostStroke(null);
              setStudioStatus(`Dash · ${next} · ${ids.length} layer${ids.length === 1 ? "" : "s"}`);
            }}
            onMouseEnter={() => ghostStroke({ strokeDash: nextDash(mixed ? 0 : value, dashStep) })}
            onMouseLeave={() => ghostStroke(null)}
            onFocus={() => ghostStroke({ strokeDash: nextDash(mixed ? 0 : value, dashStep) })}
            onBlur={() => ghostStroke(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
          <NumField
            className="field w-8 text-[7px] font-mono text-right"
            value={dashStep}
            min={0.5}
            max={8}
            aria-label="stroke dash step"
            onCommit={(v) => useDesign.getState().setDashStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle dash step (0.5 / 1 / 1.5 / 2 / 3 / 4 / 6 / 8)"
            aria-label="Cycle stroke dash step"
            onClick={() => useDesign.getState().cycleDashStep()}
          >
            ⟳
          </button>
        </div>
      </Field>
      <div className="mt-1 flex items-center gap-1.5 text-phosphor">
        <DashPreview dash={mixed ? 0 : value} offset={mixed ? 0 : offset} width={mixed ? 2 : width} />
        <button
          type="button"
          className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10"
          title="Cycle dash pattern (Shift+D)"
          aria-label="Cycle stroke dash (Shift+D)"
          onClick={() => {
            const next = nextDash(mixed ? 0 : value, dashStep);
            updateNodes(ids, { strokeDash: next }, true);
            ghostStroke(null);
            setStudioStatus(`Dash · ${next}`);
          }}
          onMouseEnter={() => ghostStroke({ strokeDash: nextDash(mixed ? 0 : value, dashStep) })}
          onMouseLeave={() => ghostStroke(null)}
          onFocus={() => ghostStroke({ strokeDash: nextDash(mixed ? 0 : value, dashStep) })}
          onBlur={() => ghostStroke(null)}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
            <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Cycle
        </button>
      </div>
      <div className="mt-0.5 flex flex-wrap gap-0.5">
        {[
          { label: "Solid", dash: 0, offset: 0 },
          { label: "Dash", dash: 8, offset: 0 },
          { label: "Dot", dash: 2, offset: 0 },
          { label: "Long", dash: 16, offset: 0 },
          { label: "Gap", dash: 4, offset: 4 },
        ].map((preset) => {
          const active = !mixed && Math.abs(value - preset.dash) < 0.05 && Math.abs(offset - preset.offset) < 0.05;
          return (
            <button
              key={preset.label}
              type="button"
              className={cn(
                "rounded border px-1 py-0.5 text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} dash to selected outlines`}
              aria-label={`Apply ${preset.label} dash preset`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { strokeDash: preset.dash, strokeDashOffset: preset.offset }, true);
                ghostStroke(null);
                setStudioStatus(`${preset.label} dash`);
              }}
              onMouseEnter={() => ghostStroke({ strokeDash: preset.dash, strokeDashOffset: preset.offset })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ strokeDash: preset.dash, strokeDashOffset: preset.offset })}
              onBlur={() => ghostStroke(null)}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="dash pattern numeric chips">
        {DASH_NUMERIC.map((d) => {
          const active = !mixed && Math.abs(value - d) < 0.05;
          return (
            <button
              key={d}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1.5 font-mono text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply dash ${d} to selected outlines`}
              aria-label={`Apply dash ${d}`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { strokeDash: d }, true);
                ghostStroke(null);
                setStudioStatus(`Dash · ${d}`);
              }}
              onMouseEnter={() => ghostStroke({ strokeDash: d })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ strokeDash: d })}
              onBlur={() => ghostStroke(null)}
            >
              {d}
            </button>
          );
        })}
      </div>
      {mixed && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {outlines.map((n) => {
            const d = n.strokeDash ?? 0;
            const label = dashChipLabel(d);
            return (
              <button
                key={`dash-${n.id}`}
                type="button"
                className={cn(chipClass(), n.id === first.id && "border-phosphor bg-phosphor/15 font-semibold")}
                title={`Unify dash with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify dash with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { strokeDash: d }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      <Field label={mixedOffset ? "Offset · mixed" : `Offset ${Math.round(offset)}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixedOffset && "opacity-70")}
            min={-48}
            max={48}
            step={1}
            aria-label={mixedOffset ? "path dash offset mixed" : "path dash offset"}
            value={mixedOffset ? 0 : offset}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateNodes(ids, { strokeDashOffset: v });
              ghostStroke({ strokeDashOffset: v });
            }}
            onPointerDown={() => useDesign.getState().setStrokeDashOffsetScrubId(first.id)}
            onPointerUp={() => {
              useDesign.getState().setStrokeDashOffsetScrubId(null);
              useDesign.getState().commit();
              ghostStroke(null);
            }}
            onPointerCancel={() => useDesign.getState().setStrokeDashOffsetScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setStrokeDashOffsetScrubId(null)}
            onMouseEnter={() => useDesign.getState().setPathDashHoverKey("offset")}
            onFocus={() => useDesign.getState().setPathDashHoverKey("offset")}
            onMouseLeave={() => { if (!useDesign.getState().strokeDashOffsetScrubId) useDesign.getState().setPathDashHoverKey(null); }}
            onBlur={() => useDesign.getState().setPathDashHoverKey(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono text-right"
            value={offset}
            mixed={mixedOffset}
            min={-96}
            max={96}
            aria-label="path dash offset"
            onCommit={(n) => {
              updateNodes(ids, { strokeDashOffset: n }, true);
              setStudioStatus(`Offset · ${n}`);
            }}
          />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle dash offset by ${dashOffsetStep} (Shift+E)`}
            aria-label={`Cycle stroke dash offset by ${dashOffsetStep} (Shift+E)`}
            onClick={() => {
              const next = nextOffset(mixedOffset ? 0 : offset, dashOffsetStep);
              updateNodes(ids, { strokeDashOffset: next }, true);
              ghostStroke(null);
              setStudioStatus(`Offset · ${next} · ${ids.length} layer${ids.length === 1 ? "" : "s"}`);
            }}
            onMouseEnter={() => ghostStroke({ strokeDashOffset: nextOffset(mixedOffset ? 0 : offset, dashOffsetStep) })}
            onMouseLeave={() => ghostStroke(null)}
            onFocus={() => ghostStroke({ strokeDashOffset: nextOffset(mixedOffset ? 0 : offset, dashOffsetStep) })}
            onBlur={() => ghostStroke(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
          <NumField
            className="field w-8 text-[7px] font-mono text-right"
            value={dashOffsetStep}
            min={0.5}
            max={24}
            aria-label="dash offset step"
            onCommit={(v) => useDesign.getState().setDashOffsetStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle dash offset step (0.5 / 1 / 1.5 / 2 / 4 / 6 / 8 / 12)"
            aria-label="Cycle dash offset step"
            onClick={() => useDesign.getState().cycleDashOffsetStep()}
          >
            ⟳
          </button>
        </div>
      </Field>
      {mixedOffset && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {outlines.map((n) => {
            const off = n.strokeDashOffset ?? 0;
            const label = dashOffsetChipLabel(off);
            return (
              <button
                key={`off-${n.id}`}
                type="button"
                className={cn(chipClass(), n.id === first.id && "border-phosphor bg-phosphor/15 font-semibold")}
                title={`Unify dash offset with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify dash offset with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { strokeDashOffset: off }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="dash offset numeric chips">
        {OFFSET_NUMERIC.map((o) => {
          const active = !mixedOffset && Math.abs(offset - o) < 0.05;
          return (
            <button
              key={o}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1.5 font-mono text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply dash offset ${o} to selected outlines`}
              aria-label={`Apply dash offset ${o}`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { strokeDashOffset: o }, true);
                ghostStroke(null);
                setStudioStatus(`Offset · ${o}`);
              }}
              onMouseEnter={() => ghostStroke({ strokeDashOffset: o })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ strokeDashOffset: o })}
              onBlur={() => ghostStroke(null)}
            >
              {o}
            </button>
          );
        })}
      </div>
      <Field label={mixedCap ? "Cap · mixed" : "Cap"}>
        <div className="flex items-center gap-0.5">
          <select
            className="field min-w-0 flex-1"
            value={mixedCap ? "" : cap}
            aria-label={mixedCap ? "path line cap mixed" : "path line cap"}
            onMouseEnter={() => ghostStroke({ lineCap: (mixedCap ? "round" : cap) as CanvasLineCap })}
            onFocus={() => ghostStroke({ lineCap: (mixedCap ? "round" : cap) as CanvasLineCap })}
            onMouseLeave={() => ghostStroke(null)}
            onBlur={() => ghostStroke(null)}
            onChange={(e) => {
              const v = e.target.value as CanvasLineCap;
              updateNodes(ids, { lineCap: v }, true);
              ghostStroke({ lineCap: v });
            }}
          >
            {mixedCap && (
              <option value="" disabled>
                —
              </option>
            )}
            {CAPS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle line cap (Shift+K)"
            aria-label="Cycle stroke line cap (Shift+K)"
            onClick={() => {
              const cur = (mixedCap ? "round" : cap) as CanvasLineCap;
              const next = nextCap(cur);
              updateNodes(ids, { lineCap: next }, true);
              ghostStroke(null);
              setStudioStatus(`Cap · ${next} · ${ids.length} layer${ids.length === 1 ? "" : "s"}`);
            }}
            onMouseEnter={() => ghostStroke({ lineCap: nextCap((mixedCap ? "round" : cap) as CanvasLineCap) })}
            onMouseLeave={() => ghostStroke(null)}
            onFocus={() => ghostStroke({ lineCap: nextCap((mixedCap ? "round" : cap) as CanvasLineCap) })}
            onBlur={() => ghostStroke(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
        </div>
      </Field>
      <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="line cap presets">
        {([
          { id: "butt" as const, label: "Butt" },
          { id: "round" as const, label: "Round" },
          { id: "square" as const, label: "Square" },
        ] as const).map((preset) => {
          const active = !mixedCap && cap === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className={cn(
                "flex h-5 items-center gap-0.5 rounded border px-1 text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} line cap to selected outlines`}
              aria-label={`Apply ${preset.label} line cap`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { lineCap: preset.id }, true);
                ghostStroke(null);
                setStudioStatus(`Cap · ${preset.label}`);
              }}
              onMouseEnter={() => ghostStroke({ lineCap: preset.id })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ lineCap: preset.id })}
              onBlur={() => ghostStroke(null)}
            >
              <CapIcon cap={preset.id} />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
      {mixedCap && <MixedCapLegend outlines={outlines} />}
      {mixedCap && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {outlines.map((n) => {
            const c = n.lineCap ?? "round";
            const label = capChipLabel(c);
            return (
              <button
                key={`cap-${n.id}`}
                type="button"
                className={cn(chipClass(), n.id === first.id && "border-phosphor bg-phosphor/15 font-semibold")}
                title={`Unify cap with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify cap with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { lineCap: c }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      <Field label={mixedJoin ? "Join · mixed" : "Join"}>
        <div className="flex items-center gap-0.5">
          <select
            className="field min-w-0 flex-1"
            value={mixedJoin ? "" : join}
            aria-label={mixedJoin ? "path line join mixed" : "path line join"}
            onMouseEnter={() => ghostStroke({ lineJoin: (mixedJoin ? "round" : join) as CanvasLineJoin })}
            onFocus={() => ghostStroke({ lineJoin: (mixedJoin ? "round" : join) as CanvasLineJoin })}
            onMouseLeave={() => ghostStroke(null)}
            onBlur={() => ghostStroke(null)}
            onChange={(e) => {
              const v = e.target.value as CanvasLineJoin;
              updateNodes(ids, { lineJoin: v }, true);
              ghostStroke({ lineJoin: v });
            }}
          >
            {mixedJoin && (
              <option value="" disabled>
                —
              </option>
            )}
            {JOINS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle line join (Shift+J)"
            aria-label="Cycle stroke line join (Shift+J)"
            onClick={() => {
              const cur = (mixedJoin ? "round" : join) as CanvasLineJoin;
              const next = nextJoin(cur);
              updateNodes(ids, { lineJoin: next }, true);
              ghostStroke(null);
              setStudioStatus(`Join · ${next} · ${ids.length} layer${ids.length === 1 ? "" : "s"}`);
            }}
            onMouseEnter={() => ghostStroke({ lineJoin: nextJoin((mixedJoin ? "round" : join) as CanvasLineJoin) })}
            onMouseLeave={() => ghostStroke(null)}
            onFocus={() => ghostStroke({ lineJoin: nextJoin((mixedJoin ? "round" : join) as CanvasLineJoin) })}
            onBlur={() => ghostStroke(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
        </div>
      </Field>
      <div className="mt-0.5 flex flex-wrap gap-0.5" aria-label="line join presets">
        {([
          { id: "miter" as const, label: "Miter" },
          { id: "round" as const, label: "Round" },
          { id: "bevel" as const, label: "Bevel" },
        ] as const).map((preset) => {
          const active = !mixedJoin && join === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className={cn(
                "flex h-5 items-center gap-0.5 rounded border px-1 text-[8px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} line join to selected outlines`}
              aria-label={`Apply ${preset.label} line join`}
              aria-pressed={active}
              onClick={() => {
                updateNodes(ids, { lineJoin: preset.id }, true);
                ghostStroke(null);
                setStudioStatus(`Join · ${preset.label}`);
              }}
              onMouseEnter={() => ghostStroke({ lineJoin: preset.id })}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => ghostStroke({ lineJoin: preset.id })}
              onBlur={() => ghostStroke(null)}
            >
              <JoinIcon join={preset.id} />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
      {mixedJoin && <MixedJoinLegend outlines={outlines} />}
      {mixedJoin && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {outlines.map((n) => {
            const j = n.lineJoin ?? "round";
            const label = joinChipLabel(j);
            return (
              <button
                key={`join-${n.id}`}
                type="button"
                className={cn(chipClass(), n.id === first.id && "border-phosphor bg-phosphor/15 font-semibold")}
                title={`Unify join with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify join with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { lineJoin: j }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {mixedRhythm && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {outlines.map((n) => {
            const d = n.strokeDash ?? 0;
            const c = n.lineCap ?? "round";
            const j = n.lineJoin ?? "round";
            const label = strokeRhythmChipLabel(d, c, j);
            return (
              <button
                key={`rhythm-${n.id}`}
                type="button"
                className={cn(chipClass(), n.id === first.id && "border-phosphor bg-phosphor/15 font-semibold")}
                title={`Unify dash / cap / join with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify dash / cap / join with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { strokeDash: d, lineCap: c, lineJoin: j }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {(mixedJoin || join === "miter") && (
        <Field label={mixedMiter ? "Miter · mixed" : `Miter ${Math.round(miter)}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className={cn("range-phosphor min-w-0 flex-1", mixedMiter && "opacity-70")}
              min={1}
              max={20}
              step={0.5}
              aria-label={mixedMiter ? "path miter limit mixed" : "path miter limit"}
              value={mixedMiter ? 4 : miter}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateNodes(ids, { miterLimit: v });
                ghostStroke({ miterLimit: v });
              }}
              onPointerDown={() => useDesign.getState().setMiterLimitScrubId(first.id)}
              onMouseEnter={() => useDesign.getState().setPathDashHoverKey("miter")}
              onFocus={() => useDesign.getState().setPathDashHoverKey("miter")}
              onMouseLeave={() => { if (!useDesign.getState().miterLimitScrubId) useDesign.getState().setPathDashHoverKey(null); }}
              onBlur={() => useDesign.getState().setPathDashHoverKey(null)}
              onPointerUp={() => {
                useDesign.getState().setMiterLimitScrubId(null);
                useDesign.getState().commit();
                ghostStroke(null);
              }}
              onPointerCancel={() => useDesign.getState().setMiterLimitScrubId(null)}
              onLostPointerCapture={() => useDesign.getState().setMiterLimitScrubId(null)}
            />
            <NumField
              className="field w-9 text-[7px] font-mono text-right"
              value={miter}
              mixed={mixedMiter}
              min={1}
              max={40}
              aria-label="path miter limit"
              onCommit={(n) => updateNodes(ids, { miterLimit: n }, true)}
            />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle miter limit by ${miterLimitStep} (Shift+M)`}
              aria-label={`Cycle miter limit by ${miterLimitStep} (Shift+M)`}
              onClick={() => {
                const step = miterLimitStep || 2;
                const cur = mixedMiter ? 4 : miter;
                let next = Math.round(cur) + step;
                if (next > 32) next = 1;
                updateNodes(ids, { miterLimit: next, lineJoin: "miter" }, true);
                setStudioStatus(`Miter · ${next}`);
              }}
              onMouseEnter={() => {
                const step = miterLimitStep || 2;
                const cur = mixedMiter ? 4 : miter;
                let next = Math.round(cur) + step;
                if (next > 32) next = 1;
                ghostStroke({ miterLimit: next, lineJoin: "miter" });
              }}
              onMouseLeave={() => ghostStroke(null)}
              onFocus={() => {
                const step = miterLimitStep || 2;
                const cur = mixedMiter ? 4 : miter;
                let next = Math.round(cur) + step;
                if (next > 32) next = 1;
                ghostStroke({ miterLimit: next, lineJoin: "miter" });
              }}
              onBlur={() => ghostStroke(null)}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
                <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
                <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Cycle
            </button>
            <NumField
              className="field w-8 text-[7px] font-mono text-right"
              value={miterLimitStep}
              min={1}
              max={10}
              aria-label="miter limit step"
              onCommit={(v) => useDesign.getState().setMiterLimitStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle miter limit step (1 / 2 / 4 / 6 / 8)"
              aria-label="Cycle miter limit step"
              onClick={() => useDesign.getState().cycleMiterLimitStep()}
            >
              ⟳
            </button>
          </div>
        </Field>
      )}
      {(mixedJoin || join === "miter") && (
        <div className="mt-1 flex flex-wrap gap-1" aria-label="miter limit presets">
          {[
            { label: "Soft", value: 2 },
            { label: "Default", value: 4 },
            { label: "Sharp", value: 10 },
            { label: "Hard", value: 20 },
          ].map((preset) => {
            const active = !mixedMiter && Math.abs(miter - preset.value) < 0.05;
            return (
              <button
                key={preset.label}
                type="button"
                className={cn(
                  "rounded border px-1 py-0.5 text-[8px] transition-colors",
                  active
                    ? "border-phosphor bg-phosphor/15 text-phosphor"
                    : "border-border text-ink-dim hover:bg-surface hover:text-ink",
                )}
                title={`Apply ${preset.label} miter limit (${preset.value}) to selected outlines`}
                aria-label={`Apply ${preset.label} miter limit`}
                aria-pressed={active}
                onClick={() => {
                  updateNodes(ids, { miterLimit: preset.value, lineJoin: "miter" }, true);
                  ghostStroke(null);
                  setStudioStatus(`${preset.label} miter · ${preset.value}`);
                }}
                onMouseEnter={() => ghostStroke({ miterLimit: preset.value, lineJoin: "miter" })}
                onMouseLeave={() => ghostStroke(null)}
                onFocus={() => ghostStroke({ miterLimit: preset.value, lineJoin: "miter" })}
                onBlur={() => ghostStroke(null)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
      {mixedMiter && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {outlines.map((n) => {
            const m = n.miterLimit ?? 4;
            const label = miterChipLabel(m);
            return (
              <button
                key={`mit-${n.id}`}
                type="button"
                className={cn(chipClass(), n.id === first.id && "border-phosphor bg-phosphor/15 font-semibold")}
                title={`Unify miter with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify miter with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { miterLimit: m }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {polygons.length > 0 && (
        <Field label={mixedSides ? "Sides · mixed" : `Sides ${sidesValue}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className={cn("range-phosphor h-1 min-w-0 flex-1", mixedSides && "opacity-70")}
              min={3}
              max={16}
              step={1}
              aria-label={mixedSides ? "polygon sides mixed" : "polygon sides"}
              value={mixedSides ? 5 : sidesValue}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateNodes(polyIds, { sides: v });
                ghostStroke({ sides: v });
              }}
              onPointerDown={() => useDesign.getState().setSidesScrubId(first.id)}
              onMouseEnter={() => useDesign.getState().setPathDashHoverKey("sides")}
              onFocus={() => useDesign.getState().setPathDashHoverKey("sides")}
              onMouseLeave={() => { if (!useDesign.getState().sidesScrubId) useDesign.getState().setPathDashHoverKey(null); }}
              onBlur={() => useDesign.getState().setPathDashHoverKey(null)}
              onPointerUp={() => {
                useDesign.getState().setSidesScrubId(null);
                useDesign.getState().commit();
                ghostStroke(null);
              }}
              onPointerCancel={() => useDesign.getState().setSidesScrubId(null)}
              onLostPointerCapture={() => useDesign.getState().setSidesScrubId(null)}
            />
            <NumField
              className="field w-9 text-[7px] font-mono text-right"
              value={sidesValue}
              mixed={mixedSides}
              min={3}
              max={24}
              aria-label="polygon sides"
              onCommit={(n) => updateNodes(polyIds, { sides: n }, true)}
            />
          </div>
        </Field>
      )}
      {mixedSides && (
        <div className="mt-0.5 flex flex-wrap gap-0.5">
          {polygons.map((n) => {
            const s = Math.max(3, Math.round(("sides" in n ? n.sides : undefined) ?? 5));
            const label = sidesChipLabel(s, n.kind);
            return (
              <button
                key={`sides-${n.id}`}
                type="button"
                className={chipClass()}
                title={`Unify sides with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify sides with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(polyIds, { sides: s }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {arrows.length > 0 && (
        <Field label={mixedHead ? "Head · mixed" : `Head ${Math.round(headValue * 100)}%`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className={cn("range-phosphor h-1 min-w-0 flex-1", mixedHead && "opacity-70")}
              min={0.4}
              max={2.4}
              step={0.05}
              aria-label={mixedHead ? "arrow head scale mixed" : "arrow head scale"}
              value={mixedHead ? 1 : headValue}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateNodes(arrowIds, { headScale: v });
                ghostStroke({ headScale: v });
              }}
              onPointerDown={() => useDesign.getState().setHeadScaleScrubId(first.id)}
              onMouseEnter={() => useDesign.getState().setPathDashHoverKey("headScale")}
              onFocus={() => useDesign.getState().setPathDashHoverKey("headScale")}
              onMouseLeave={() => { if (!useDesign.getState().headScaleScrubId) useDesign.getState().setPathDashHoverKey(null); }}
              onBlur={() => useDesign.getState().setPathDashHoverKey(null)}
              onPointerUp={() => {
                useDesign.getState().setHeadScaleScrubId(null);
                useDesign.getState().commit();
                ghostStroke(null);
              }}
              onPointerCancel={() => useDesign.getState().setHeadScaleScrubId(null)}
              onLostPointerCapture={() => useDesign.getState().setHeadScaleScrubId(null)}
            />
            <NumField
              className="field w-9 text-[7px] font-mono text-right"
              value={Math.round(headValue * 100)}
              mixed={mixedHead}
              min={20}
              max={300}
              aria-label="arrow head scale"
              onCommit={(n) => updateNodes(arrowIds, { headScale: n / 100 }, true)}
            />
          </div>
        </Field>
      )}
      {mixedHead && (
        <div className="mt-0.5 flex flex-wrap gap-0.5">
          {arrows.map((n) => {
            const h = ("headScale" in n ? n.headScale : undefined) ?? 1;
            const label = headScaleChipLabel(h);
            return (
              <button
                key={`head-${n.id}`}
                type="button"
                className={chipClass()}
                title={`Unify arrowhead with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify arrowhead with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(arrowIds, { headScale: h }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
