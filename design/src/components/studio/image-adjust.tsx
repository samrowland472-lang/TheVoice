import {
  cssFilterStyle,
  DEFAULT_FILTERS,
  normalizeCrop,
  normalizeFilters,
} from "@/lib/design/image-filters";
import { useDesign } from "@/lib/design/store";
import type { BitmapAdjust, DesignNode, ImageNode, PaintNode } from "@/lib/design/types";
import type { CSSProperties } from "react";
import { nextFromRangeKey } from "./range-keys";
import { Field } from "./inspector-parts";
import { NumField } from "./num-field";

const FILTERS = [
  { key: "brightness" as const, label: "Brightness", min: 0, max: 2, step: 0.01 },
  { key: "contrast" as const, label: "Contrast", min: 0, max: 2, step: 0.01 },
  { key: "saturate" as const, label: "Saturate", min: 0, max: 2, step: 0.01 },
  { key: "blur" as const, label: "Blur", min: 0, max: 24, step: 0.25 },
];

function patchImage(id: string, patch: Partial<BitmapAdjust>, commit = false) {
  const state = useDesign.getState();
  const doc = state.doc;
  if (!doc) return;
  if (commit) state.commit();
  useDesign.setState({
    doc: {
      ...doc,
      nodes: doc.nodes.map((n: DesignNode) =>
        n.id === id && (n.kind === "image" || n.kind === "paint") ? { ...n, ...patch } : n,
      ),
    },
    dirty: true,
  });
}

export function ImageAdjust({ node }: { node: DesignNode }) {
  if (node.kind !== "image" && node.kind !== "paint") return null;
  const img = node as ImageNode | PaintNode;
  const filters = normalizeFilters(img.filters);
  const crop = normalizeCrop(img.crop) ?? { x: 0, y: 0, w: 1, h: 1 };
  const css = cssFilterStyle(filters);

  return (
    <section className="space-y-1.5 border-b border-border px-3 py-1.5">
      <div className="font-mono text-[8px] uppercase tracking-wide text-ink-faint">Photo</div>
      {FILTERS.map((f) => {
        const value = filters[f.key];
        const shown = f.key === "blur" ? value : Math.round(value * 100);
        const numMin = f.key === "blur" ? f.min : f.min * 100;
        const numMax = f.key === "blur" ? f.max : f.max * 100;
        return (
          <Field key={f.key} label={`${f.label} ${shown}${f.key === "blur" ? "" : "%"}`}>
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className="range-phosphor h-1 min-w-0 flex-1"
                data-fill-range="photo"
                style={{ "--fill-percent": String(Math.max(0, Math.min(1, (value - f.min) / (f.max - f.min || 1)))) } as CSSProperties}
                min={f.min}
                max={f.max}
                step={f.step}
                aria-label={f.label}
                value={value}
                onChange={(e) =>
                  patchImage(img.id, { filters: { ...filters, [f.key]: Number(e.target.value) } })
                }
                onPointerUp={() => useDesign.getState().commit()}
                onMouseEnter={() => useDesign.getState().setFilterHoverKey(f.key)}
                onFocus={() => useDesign.getState().setFilterHoverKey(f.key)}
                onMouseLeave={() => useDesign.getState().setFilterHoverKey(null)}
                onBlur={() => useDesign.getState().setFilterHoverKey(null)}
                onKeyDown={(e) => {
                  const next = nextFromRangeKey(e, value, f.min, f.max, f.step);
                  if (next != null) patchImage(img.id, { filters: { ...filters, [f.key]: next } }, true);
                }}
              />
              <NumField
                className="field w-9 text-[7px] font-mono"
                value={shown}
                min={numMin}
                max={numMax}
                aria-label={`${f.label} value`}
                onFocus={() => useDesign.getState().setFilterHoverKey(f.key)}
                onCommit={(n) => {
                  const raw = f.key === "blur" ? n : n / 100;
                  const clamped = Math.max(f.min, Math.min(f.max, raw));
                  patchImage(img.id, { filters: { ...filters, [f.key]: clamped } }, true);
                }}
              />
            </div>
          </Field>
        );
      })}
      <div className="font-mono text-[8px] uppercase tracking-wide text-ink-faint">Crop</div>
      <p className="font-mono text-[8px] text-ink-faint">Drag the photo corners on the board to crop the frame. Shift locks aspect. Alt+arrows nudge an edge.</p>
      {(
        [
          ["x", crop.x],
          ["y", crop.y],
          ["w", crop.w],
          ["h", crop.h],
        ] as const
      ).map(([key, value]) => {
        const shown = Math.round(value * 100);
        return (
          <Field key={key} label={`Crop ${key} ${shown}`}>
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className="range-phosphor h-1 min-w-0 flex-1"
                data-fill-range="crop"
                style={{ "--fill-percent": String(Math.max(0, Math.min(1, (value - 0.01) / (1 - 0.01)))) } as CSSProperties}
                min={0.01}
                max={1}
                step={0.01}
                aria-label={`Crop ${key}`}
                value={value}
                onChange={(e) =>
                  patchImage(img.id, { crop: normalizeCrop({ ...crop, [key]: Number(e.target.value) }) })
                }
                onPointerUp={() => useDesign.getState().commit()}
                onMouseEnter={() => useDesign.getState().setCropHoverKey(key)}
                onFocus={() => useDesign.getState().setCropHoverKey(key)}
                onMouseLeave={() => useDesign.getState().setCropHoverKey(null)}
                onBlur={() => useDesign.getState().setCropHoverKey(null)}
                onKeyDown={(e) => {
                  const next = nextFromRangeKey(e, value, 0.01, 1, 0.01);
                  if (next != null) patchImage(img.id, { crop: normalizeCrop({ ...crop, [key]: next }) }, true);
                }}
              />
              <NumField
                className="field w-9 text-[7px] font-mono"
                value={shown}
                min={1}
                max={100}
                aria-label={`Crop ${key} value`}
                onFocus={() => useDesign.getState().setCropHoverKey(key)}
                onCommit={(n) => {
                  const raw = Math.max(0.01, Math.min(1, n / 100));
                  patchImage(img.id, { crop: normalizeCrop({ ...crop, [key]: raw }) }, true);
                }}
              />
            </div>
          </Field>
        );
      })}
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
          onClick={() => patchImage(img.id, { filters: { ...DEFAULT_FILTERS }, crop: null }, true)}
        >
          Reset photo
        </button>
        <button
          type="button"
          className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
          onClick={() => patchImage(img.id, { crop: null }, true)}
        >
          Full frame
        </button>
      </div>
      {css ? <p className="font-mono text-[9px] text-ink-faint">{css}</p> : null}
    </section>
  );
}
