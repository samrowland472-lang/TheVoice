import { cloneFilters, DEFAULT_FILTERS, filterChipLabel, filterKey, normalizeFilters } from "@/lib/design/image-filters";
import { useDesign } from "@/lib/design/store";
import type { DesignNode, ImageNode, PaintNode } from "@/lib/design/types";
import { isBitmap } from "@/lib/design/types";
import type { CSSProperties } from "react";
import { nextFromRangeKey } from "./range-keys";
import { cn } from "@/lib/utils";
import { Field } from "./inspector-parts";
import { NumField } from "./num-field";

const SLIDERS = [
  { key: "brightness" as const, label: "Brightness", min: 0, max: 2, step: 0.01 },
  { key: "contrast" as const, label: "Contrast", min: 0, max: 2, step: 0.01 },
  { key: "saturate" as const, label: "Saturate", min: 0, max: 2, step: 0.01 },
  { key: "blur" as const, label: "Blur", min: 0, max: 24, step: 0.25 },
];

function patchImageFilters(
  ids: string[],
  patch: Partial<ImageNode["filters"]>,
  commit = false,
) {
  const state = useDesign.getState();
  const doc = state.doc;
  if (!doc) return;
  if (commit) state.commit();
  const idset = new Set(ids);
  useDesign.setState({
    doc: {
      ...doc,
      nodes: doc.nodes.map((n: DesignNode) => {
        if (!idset.has(n.id) || (n.kind !== "image" && n.kind !== "paint")) return n;
        return { ...n, filters: { ...normalizeFilters(n.filters), ...patch } };
      }),
    },
    dirty: true,
  });
}

export function MixedFilters({ nodes }: { nodes: DesignNode[] }) {
  const photos = nodes.filter(isBitmap);
  if (photos.length < 2) return null;

  const selection = useDesign((s) => s.selection);
  const primaryId = selection[selection.length - 1];
  const primaryPhoto = photos.find((p) => p.id === primaryId) ?? photos[photos.length - 1];
  const primaryFilters = normalizeFilters(primaryPhoto.filters);

  const ids = photos.map((n) => n.id);
  const mixedAll = new Set(photos.map((n) => filterKey(n.filters))).size > 1;

  const densityFactor = Math.max(0.45, 1 - Math.min(8, Math.max(0, photos.length - 2)) * 0.07);
  const densityGap = densityFactor < 0.7 ? "gap-0" : densityFactor < 0.85 ? "gap-0.5" : "gap-1";
  const densityPad = densityFactor < 0.7 ? "px-0.5" : "px-1";

  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-2 font-mono text-[8px] tracking-[0.2em] text-ink-faint uppercase">
        Photos · {photos.length}
      </div>
      <p className="mb-2 text-[8px] text-ink-dim">
        Mixed filters write brightness, contrast, saturate, and blur onto every selected photo. A
        chip stamps that layer’s full stack.
      </p>
      {SLIDERS.map((f) => {
        const mixed = new Set(photos.map((n) => normalizeFilters(n.filters)[f.key])).size > 1;
        const value = mixed ? primaryFilters[f.key] : normalizeFilters(photos[0].filters)[f.key];
        const shown = f.key === "blur" ? value : Math.round(value * 100);
        const numMin = f.key === "blur" ? f.min : f.min * 100;
        const numMax = f.key === "blur" ? f.max : f.max * 100;
        const keyShown = f.key === "blur" ? value.toFixed(2) : Math.round(value * 100);
        return (
          <Field
            key={f.key}
            label={mixed ? `${f.label} · mixed · ${keyShown}${f.key === "blur" ? "" : "%"}` : `${f.label} ${shown}${f.key === "blur" ? "" : "%"}`}
          >
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className={cn("range-phosphor h-1 min-w-0 flex-1", mixed && "opacity-70")}
                data-fill-range="photo-mixed"
                style={{ "--fill-percent": String(Math.max(0, Math.min(1, (value - f.min) / (f.max - f.min || 1)))) } as CSSProperties}
                min={f.min}
                max={f.max}
                step={f.step}
                aria-label={mixed ? `selection ${f.label.toLowerCase()} mixed` : `selection ${f.label.toLowerCase()}`}
                value={value}
                onChange={(e) => patchImageFilters(ids, { [f.key]: Number(e.target.value) })}
                onPointerUp={() => useDesign.getState().commit()}
                onMouseEnter={() => useDesign.getState().setFilterHoverKey(f.key)}
                onFocus={() => useDesign.getState().setFilterHoverKey(f.key)}
                onMouseLeave={() => useDesign.getState().setFilterHoverKey(null)}
                onBlur={() => useDesign.getState().setFilterHoverKey(null)}
                onKeyDown={(e) => {
                  const next = nextFromRangeKey(e, value, f.min, f.max, f.step);
                  if (next != null) {
                    patchImageFilters(ids, { [f.key]: next });
                    useDesign.getState().commit();
                  }
                }}
              />
              <NumField
                className="field w-10 text-[8px] font-mono"
                value={shown}
                mixed={mixed}
                min={numMin}
                max={numMax}
                aria-label={`selection ${f.label.toLowerCase()} value`}
                onFocus={() => useDesign.getState().setFilterHoverKey(f.key)}
                onCommit={(n) => {
                  const raw = f.key === "blur" ? n : n / 100;
                  const clamped = Math.max(f.min, Math.min(f.max, raw));
                  patchImageFilters(ids, { [f.key]: clamped }, true);
                }}
              />
              {mixed && (
                <>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title={`Unify ${f.label.toLowerCase()} to key (${keyShown}${f.key === "blur" ? "" : "%"})`}
                    aria-label={`Unify ${f.label.toLowerCase()} to key`}
                    onClick={() => patchImageFilters(ids, { [f.key]: primaryFilters[f.key] }, true)}
                  >
                    Unify
                  </button>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title={`Cycle ${f.label.toLowerCase()} by step from key`}
                    aria-label={`Cycle ${f.label.toLowerCase()} from key`}
                    onClick={() => {
                      const next = Math.max(f.min, Math.min(f.max, primaryFilters[f.key] + f.step));
                      patchImageFilters(ids, { [f.key]: next }, true);
                    }}
                  >
                    Cycle
                  </button>
                </>
              )}
            </div>
          </Field>
        );
      })}
      {mixedAll && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {photos.map((n: ImageNode | PaintNode) => (
            <button
              key={n.id}
              type="button"
              className={cn(
                "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt font-mono text-[7px] text-phosphor max-w-[110px] truncate",
                densityPad,
                n.id === primaryPhoto.id && "border-phosphor bg-phosphor/15 font-semibold",
              )}
              title={`Unify full filters with ${n.name || "photo"}: ${filterChipLabel(n.filters)}`}
              aria-label={`Unify full filters with ${n.name || "photo"}: ${filterChipLabel(n.filters)}`}
              onClick={() => patchImageFilters(ids, cloneFilters(n.filters), true)}
              onMouseEnter={() => useDesign.getState().setFilterHoverKey(null)}
              onFocus={() => useDesign.getState().setFilterHoverKey(null)}
            >
              {filterChipLabel(n.filters)}
            </button>
          ))}
        </div>
      )}
      <div className="mt-1 grid grid-cols-2 gap-0.5">
        <button
          type="button"
          className="h-5 rounded-[6px] border border-phosphor/40 text-[7px] text-phosphor hover:bg-phosphor/10"
          onClick={() => patchImageFilters(ids, cloneFilters(primaryFilters), true)}
        >
          Match key
        </button>
        <button
          type="button"
          className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
          onClick={() => patchImageFilters(ids, { ...DEFAULT_FILTERS }, true)}
        >
          Reset all
        </button>
      </div>
    </section>
  );
}
