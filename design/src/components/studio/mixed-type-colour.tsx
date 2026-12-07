import { cloneFill, fillChipLabel, fillKey, solidOf } from "@/lib/design/ink";
import { useDesign } from "@/lib/design/store";
import type { DesignNode, TextNode } from "@/lib/design/types";
import { cn } from "@/lib/utils";
import { rememberColor } from "@/lib/design/persist";
import { BrandSwatches, Field, RecentSwatches } from "./inspector-parts";

export function MixedTypeColour({
  nodes,
  ink,
}: {
  nodes: TextNode[];
  ink: string;
}) {
  const updateNodes = useDesign((s) => s.updateNodes);
  if (nodes.length < 1) return null;
  const ids = nodes.map((n) => n.id);
  const key = nodes[nodes.length - 1]!;
  const hex = solidOf(key.fill, ink);
  const mixed = new Set(nodes.map((n) => fillKey(n.fill))).size > 1;
  function writeFill(fill: DesignNode["fill"]) {
    if (typeof fill === "string" && fill !== "transparent") rememberColor(fill);
    updateNodes(ids, { fill: cloneFill(fill) } as Partial<DesignNode>, true);
  }
  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-1.5 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">
        Type colour · {nodes.length}
      </div>
      <p className="mb-1.5 text-[8px] text-ink-dim">
        Writes onto type only — shapes in the same selection keep their own fill.
      </p>
      <Field label={mixed ? "Type colour · mixed" : "Type colour"}>
        <div className="flex gap-1">
          <input
            type="color"
            className={cn("h-6 w-8 shrink-0 rounded-[6px] border border-border", mixed && "opacity-60")}
            value={hex === "transparent" ? "#3fc6ff" : hex}
            aria-label={mixed ? "type colour mixed" : "type colour"}
            onChange={(e) => writeFill(e.target.value)}
          />
          <input
            className="field font-mono flex-1"
            value={mixed ? "" : hex}
            placeholder={mixed ? "\u2014" : undefined}
            aria-label={mixed ? "type colour hex mixed" : "type colour hex"}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (/^#([0-9a-fA-F]{6})$/.test(raw)) writeFill(raw);
            }}
            onBlur={(e) => {
              const raw = e.target.value.trim();
              if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)) {
                const next =
                  raw.length === 4
                    ? `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`
                    : raw;
                writeFill(next);
              }
            }}
          />
        </div>
        <BrandSwatches onPick={(picked) => writeFill(picked)} />
        <RecentSwatches onPick={(hex) => writeFill(hex)} />
        <button
          type="button"
          className="mt-1 text-[8px] text-phosphor"
          onClick={() => writeFill(key.fill)}
        >
          Apply key type colour to all type
        </button>
        {mixed && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {nodes.map((n) => {
              const nHex = solidOf(n.fill, ink);
              const label = fillChipLabel(n.fill);
              return (
                <button
                  key={`type-fill-${n.id}`}
                  type="button"
                  className="flex h-6 items-center gap-1 rounded-full border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[8px] text-phosphor max-w-[140px] truncate"
                  title={`Unify type colour with ${n.name || "text"}: ${label}`}
                  aria-label={`Unify type colour with ${n.name || "text"}: ${label}`}
                  onClick={() => writeFill(n.fill)}
                >
                  <span
                    className="size-3 shrink-0 rounded-full border border-phosphor/30"
                    style={{ background: n.fill === "transparent" ? "transparent" : nHex }}
                  />
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </Field>
    </section>
  );
}
