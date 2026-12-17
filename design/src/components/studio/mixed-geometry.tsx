import { radiusChipLabel, radiusKey, rotationChipLabel, rotationKey } from "@/lib/design/geometry-chips";
import { useDesign } from "@/lib/design/store";
import type { DesignNode } from "@/lib/design/types";
import { cn } from "@/lib/utils";
import { Field } from "./inspector-parts";
import { NumField } from "./num-field";
import { ScaleScrub } from "./scale-scrub";

function ghostRadius(radius: number | null) {
  useDesign.getState().setStrokeGhost(radius == null ? null : { radius });
}

export function MixedGeometry({ nodes }: { nodes: DesignNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  if (nodes.length < 2) return null;

  const ids = nodes.map((n) => n.id);
  const mixedRotation = new Set(nodes.map((n) => rotationKey(n.rotation))).size > 1;
  const mixedRadius = new Set(nodes.map((n) => radiusKey(n.radius))).size > 1;
  const first = nodes[0];
  const maxRadius = Math.max(
    0,
    ...nodes.map((n) => Math.min(n.w, n.h) / 2),
  );

  const densityFactor = Math.max(0.45, 1 - Math.min(8, Math.max(0, nodes.length - 2)) * 0.07);
  const densityGap = densityFactor < 0.7 ? "gap-0" : densityFactor < 0.85 ? "gap-0.5" : "gap-1";
  const chipPad = densityFactor < 0.65 ? "px-0.5" : "px-1";

  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-1 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">
        Geometry · {nodes.length}
      </div>
      <p className="mb-1 text-[8px] text-ink-dim">
        Mixed rotation and radius write onto every selected layer. A chip stamps that
        layer’s angle or corner. Denser packs tighten chip spacing.
      </p>
      <ScaleScrub nodes={nodes} />
      <Field label={mixedRotation ? "Rotate · mixed" : `Rotate ${Math.round(first.rotation)}°`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixedRotation && "opacity-70")}
            min={-180}
            max={180}
            aria-label={mixedRotation ? "selection rotate mixed" : "selection rotate"}
            value={first.rotation}
            onChange={(e) => updateNodes(ids, { rotation: Number(e.target.value) })}
            onPointerDown={() => useDesign.getState().setRotationScrubId(first.id)}
            onPointerUp={() => {
              useDesign.getState().setRotationScrubId(null);
              useDesign.getState().commit();
            }}
            onPointerCancel={() => useDesign.getState().setRotationScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setRotationScrubId(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono"
            value={first.rotation}
            min={-180}
            max={180}
            aria-label="selection rotate"
            onCommit={(n) => updateNodes(ids, { rotation: n }, true)}
          />
        </div>
      </Field>
      {mixedRotation && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {nodes.map((n) => {
            const label = rotationChipLabel(n.rotation);
            return (
              <button
                key={`rot-${n.id}`}
                type="button"
                className={cn(
                  "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt font-mono text-[7px] text-phosphor max-w-[110px] truncate",
                  chipPad,
                )}
                title={`Unify rotation with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify rotation with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { rotation: n.rotation }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      <Field label={mixedRadius ? "Radius · mixed" : `Radius ${Math.round(first.radius)}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixedRadius && "opacity-70")}
            min={0}
            max={Math.max(1, maxRadius)}
            aria-label={mixedRadius ? "selection radius mixed" : "selection radius"}
            value={first.radius}
            onChange={(e) => {
              const r = Number(e.target.value);
              ghostRadius(r);
              updateNodes(ids, { radius: r });
            }}
            onPointerDown={() => {
              ghostRadius(first.radius);
              useDesign.getState().setRadiusScrubId(first.id);
            }}
            onPointerUp={() => {
              ghostRadius(null);
              useDesign.getState().setRadiusScrubId(null);
              useDesign.getState().commit();
            }}
            onPointerCancel={() => useDesign.getState().setRadiusScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setRadiusScrubId(null)}
            onPointerLeave={() => {
              ghostRadius(null);
              useDesign.getState().setRadiusScrubId(null);
            }}
            onBlur={() => {
              ghostRadius(null);
              useDesign.getState().setRadiusScrubId(null);
            }}
          />
          <NumField
            className="field w-9 text-[7px] font-mono"
            value={first.radius}
            min={0}
            max={Math.max(1, maxRadius)}
            aria-label="selection radius"
            onCommit={(n) => updateNodes(ids, { radius: n }, true)}
          />
        </div>
      </Field>
      {mixedRadius && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {nodes.map((n) => {
            const label = radiusChipLabel(n.radius);
            return (
              <button
                key={`rad-${n.id}`}
                type="button"
                className={cn(
                  "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt font-mono text-[7px] text-phosphor max-w-[110px] truncate",
                  chipPad,
                )}
                title={`Unify radius with ${n.name || n.kind}: ${label}`}
                aria-label={`Unify radius with ${n.name || n.kind}: ${label}`}
                onMouseEnter={() => ghostRadius(n.radius)}
                onFocus={() => ghostRadius(n.radius)}
                onMouseLeave={() => ghostRadius(null)}
                onBlur={() => ghostRadius(null)}
                onClick={() => updateNodes(ids, { radius: n.radius }, true)}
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
