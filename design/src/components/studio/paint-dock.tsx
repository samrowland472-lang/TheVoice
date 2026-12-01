import { BRUSHES } from "@/lib/design/brushes";
import { rememberColor } from "@/lib/design/persist";
import { useDesign } from "@/lib/design/store";
import { cn } from "@/lib/utils";
import { BrushPreview } from "./brush-preview";

export function PaintDock() {
  const tool = useDesign((s) => s.tool);
  const brush = useDesign((s) => s.brush);
  const setBrush = useDesign((s) => s.setBrush);
  const color = useDesign((s) => s.color);

  if (tool !== "brush" && tool !== "eraser") return null;

  const liveColor = brush.color || color || "#0a0d0c";
  const hardnessPct = Math.round((brush.hardness ?? 0.5) * 100);
  const spacingPct = Math.round((brush.spacing ?? 0.12) * 100);
  const baseScatter = BRUSHES.find((b) => b.id === brush.id)?.scatter ?? 0;
  const liveScatter = brush.scatter ?? baseScatter;
  const scatterLabel = liveScatter < 0.05 ? "Off" : liveScatter.toFixed(1);

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface px-2.5 py-1.5">
      <BrushPreview brush={{ ...brush, color: liveColor }} />
      <div className="flex gap-0.5 overflow-x-auto">
        {BRUSHES.filter((b) => (tool === "eraser" ? b.id === "eraser" : b.id !== "eraser")).map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setBrush({ id: b.id })}
            className={cn(
              "h-6 rounded-[6px] px-2 text-[9px]",
              brush.id === b.id ? "bg-phosphor text-phosphor-ink" : "text-ink-dim hover:bg-surface-alt hover:text-ink",
            )}
          >
            {b.name}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Size {brush.size}
        <input
          type="range"
          className="range-phosphor w-20"
          min={2}
          max={120}
          value={brush.size}
          onChange={(e) => setBrush({ size: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Flow {Math.round(brush.opacity * 100)}
        <input
          type="range"
          className="range-phosphor w-16"
          min={0.05}
          max={1}
          step={0.05}
          value={brush.opacity}
          onChange={(e) => setBrush({ opacity: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Hard {hardnessPct}
        <input
          type="range"
          className="range-phosphor w-16"
          min={0.05}
          max={1}
          step={0.05}
          value={brush.hardness ?? 0.5}
          aria-label="Brush hardness"
          onChange={(e) => setBrush({ hardness: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Space {spacingPct}
        <input
          type="range"
          className="range-phosphor w-14"
          min={0.04}
          max={1}
          step={0.02}
          value={brush.spacing ?? 0.12}
          aria-label="Brush spacing"
          onChange={(e) => setBrush({ spacing: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Scatter {scatterLabel}
        <input
          type="range"
          className="range-phosphor w-16"
          min={0}
          max={3}
          step={0.1}
          value={liveScatter}
          aria-label="Brush scatter strength"
          onChange={(e) => setBrush({ scatter: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Color
        <input
          type="color"
          className="h-5 w-7 cursor-pointer rounded-[6px] border border-border bg-transparent"
          value={liveColor}
          aria-label="Brush colour"
          onChange={(e) => { rememberColor(e.target.value); setBrush({ color: e.target.value }); }}
        />
      </label>
      <label className="flex items-center gap-1.5 text-[9px] text-ink-dim">
        Mirror
        <select
          className="h-6 rounded-[6px] border border-border bg-surface-alt px-1.5 text-[9px] text-ink"
          value={brush.symmetry}
          onChange={(e) => setBrush({ symmetry: e.target.value as typeof brush.symmetry })}
        >
          <option value="none">Off</option>
          <option value="x">Vertical</option>
          <option value="y">Horizontal</option>
          <option value="xy">Quad</option>
          <option value="radial">Radial</option>
        </select>
      </label>
    </div>
  );
}
