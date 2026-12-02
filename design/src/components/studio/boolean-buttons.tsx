import { canBoolean, type BooleanOp } from "@/lib/design/boolean-ops";
import { applyBoolean, setBooleanPreview } from "@/lib/design/boolean-actions";
import { useDesign } from "@/lib/design/store";
import { cn } from "@/lib/utils";

const OPS: { op: BooleanOp; label: string }[] = [
  { op: "union", label: "Union" },
  { op: "subtract", label: "Subtract" },
  { op: "intersect", label: "Intersect" },
  { op: "exclude", label: "Exclude" },
];

export function BooleanButtons() {
  const doc = useDesign((s) => s.doc);
  const selection = useDesign((s) => s.selection);
  const booleanPreview = useDesign((s) => s.booleanPreview ?? null);
  if (!doc) return null;
  const count = selection.filter((id) => {
    const n = doc.nodes.find((x) => x.id === id);
    return n ? canBoolean(n) : false;
  }).length;
  if (count < 2) return null;
  return (
    <div className="mt-1 px-2">
      <div className="mb-0.5 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">
        Boolean{count > 2 ? ` · ${count}` : ""}
      </div>
      <div className="grid grid-cols-2 gap-0.5">
        {OPS.map(({ op, label }) => (
          <button
            key={op}
            type="button"
            className={cn(
              "h-5 rounded-[5px] border text-[8px]",
              booleanPreview === op
                ? "border-phosphor bg-phosphor/15 text-phosphor"
                : "border-border text-ink-dim hover:border-phosphor hover:text-ink",
            )}
            onMouseEnter={() => setBooleanPreview(op)}
            onMouseLeave={() => setBooleanPreview(null)}
            onFocus={() => setBooleanPreview(op)}
            onBlur={() => setBooleanPreview(null)}
            onClick={() => applyBoolean(op)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
