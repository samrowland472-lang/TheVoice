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
  const selection = useDesign((s) => s.selection);
  const rotationSnapStep = useDesign((s) => s.rotationSnapStep);
  if (nodes.length < 2) return null;

  const ids = nodes.map((n) => n.id);
  const mixedRotation = new Set(nodes.map((n) => rotationKey(n.rotation))).size > 1;
  const mixedRadius = new Set(nodes.map((n) => radiusKey(n.radius))).size > 1;

  const primaryId = selection[selection.length - 1];
  const primary = nodes.find((n) => n.id === primaryId) ?? nodes[nodes.length - 1];
  const maxRadius = Math.max(
    0,
    ...nodes.map((n) => Math.min(n.w, n.h) / 2),
  );

  const densityFactor = Math.max(0.45, 1 - Math.min(8, Math.max(0, nodes.length - 2)) * 0.07);
  const densityGap = densityFactor < 0.7 ? "gap-0" : densityFactor < 0.85 ? "gap-0.5" : "gap-1";
  const chipPad = densityFactor < 0.65 ? "px-0.5" : "px-1";

  const rotValue = mixedRotation ? primary.rotation : nodes[0].rotation;
  const radValue = mixedRadius ? primary.radius : nodes[0].radius;

  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-1 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">
        Geometry · {nodes.length}
      </div>
      <p className="mb-1 text-[8px] text-ink-dim">
        Mixed rotation and radius write onto every selected layer. Key (primary) drives the slider.
        Unify stamps the key; Cycle steps from the key. Chips stamp that layer; denser packs tighten spacing and highlight the key.
      </p>
      <ScaleScrub nodes={nodes} />
      <Field label={mixedRotation ? `Rotate · mixed · key ${Math.round(primary.rotation)}°` : `Rotate ${Math.round(rotValue)}°`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixedRotation && "opacity-70")}
            min={-180}
            max={180}
            aria-label={mixedRotation ? "selection rotate mixed" : "selection rotate"}
            value={rotValue}
            onChange={(e) => updateNodes(ids, { rotation: Number(e.target.value) })}
            onPointerDown={() => useDesign.getState().setRotationScrubId(primary.id)}
            onPointerUp={() => {
              useDesign.getState().setRotationScrubId(null);
              useDesign.getState().commit();
            }}
            onPointerCancel={() => useDesign.getState().setRotationScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setRotationScrubId(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono"
            value={rotValue}
            min={-180}
            max={180}
            aria-label="selection rotate"
            onCommit={(n) => updateNodes(ids, { rotation: n }, true)}
          />
          {mixedRotation && (
            <>
              <button
                type="button"
                className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                title={`Unify rotation to key (${Math.round(primary.rotation)}°)`}
                aria-label="Unify rotation to key"
                onClick={() => updateNodes(ids, { rotation: primary.rotation }, true)}
              >
                Unify
              </button>
              <button
                type="button"
                className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                title={`Cycle rotation by ${rotationSnapStep}° from key`}
                aria-label="Cycle rotation from key"
                onClick={() => {
                  let next = primary.rotation + rotationSnapStep;
                  if (next > 180) next = next - 360;
                  if (next < -180) next = next + 360;
                  updateNodes(ids, { rotation: Math.round(next * 10) / 10 }, true);
                }}
              >
                Cycle
              </button>
            </>
          )}
        </div>
      </Field>
      {mixedRotation && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {nodes.map((n) => {
            const label = rotationChipLabel(n.rotation);
            const isPrimary = n.id === primary.id;
            return (
              <button
                key={`rot-${n.id}`}
                type="button"
                className={cn(
                  "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt font-mono text-[7px] text-phosphor max-w-[110px] truncate",
                  chipPad,
                  isPrimary && "border-phosphor bg-phosphor/15 font-semibold",
                )}
                title={`Unify rotation with ${n.name || n.kind}: ${label}${isPrimary ? " (key)" : ""}`}
                aria-label={`Unify rotation with ${n.name || n.kind}: ${label}`}
                onClick={() => updateNodes(ids, { rotation: n.rotation }, true)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      <Field label={mixedRadius ? `Radius · mixed · key ${Math.round(primary.radius)}` : `Radius ${Math.round(radValue)}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className={cn("range-phosphor h-1 min-w-0 flex-1", mixedRadius && "opacity-70")}
            min={0}
            max={Math.max(1, maxRadius)}
            aria-label={mixedRadius ? "selection radius mixed" : "selection radius"}
            value={radValue}
            onChange={(e) => {
              const r = Number(e.target.value);
              ghostRadius(r);
              updateNodes(ids, { radius: r });
            }}
            onPointerDown={() => {
              ghostRadius(primary.radius);
              useDesign.getState().setRadiusScrubId(primary.id);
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
            value={radValue}
            min={0}
            max={Math.max(1, maxRadius)}
            aria-label="selection radius"
            onCommit={(n) => updateNodes(ids, { radius: n }, true)}
          />
          {mixedRadius && (
            <>
              <button
                type="button"
                className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                title={`Unify radius to key (${Math.round(primary.radius)})`}
                aria-label="Unify radius to key"
                onClick={() => updateNodes(ids, { radius: primary.radius }, true)}
              >
                Unify
              </button>
              <button
                type="button"
                className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                title="Cycle radius by 4 from key"
                aria-label="Cycle radius from key"
                onClick={() => {
                  const step = 4;
                  const next = Math.max(0, Math.min(maxRadius, primary.radius + step));
                  updateNodes(ids, { radius: Math.round(next * 10) / 10 }, true);
                }}
              >
                Cycle
              </button>
            </>
          )}
        </div>
      </Field>
      {mixedRadius && (
        <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
          {nodes.map((n) => {
            const label = radiusChipLabel(n.radius);
            const isPrimary = n.id === primary.id;
            return (
              <button
                key={`rad-${n.id}`}
                type="button"
                className={cn(
                  "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt font-mono text-[7px] text-phosphor max-w-[110px] truncate",
                  chipPad,
                  isPrimary && "border-phosphor bg-phosphor/15 font-semibold",
                )}
                title={`Unify radius with ${n.name || n.kind}: ${label}${isPrimary ? " (key)" : ""}`}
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
