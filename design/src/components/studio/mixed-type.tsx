import { CANVAS_FONTS, anyFaceHasAxis, clampAxis, faceAxis } from "@/lib/design/fonts";
import type { CSSProperties } from "react";
import { useDesign } from "@/lib/design/store";
import { nextFromRangeKey } from "./range-keys";
import {
  clampTypeSize,
  cloneType,
  scaledTypeSizes,
  typeChipLabel,
  typeKey,
  type TypeStyle,
} from "@/lib/design/text-style";
import type { Align, DesignNode, TextNode } from "@/lib/design/types";
import { NumField } from "./num-field";
import { MixedAxisSliders } from "./mixed-type-axes";
import { CopyMeter, TypeRhythmPreview } from "./inspector-type";

const ALIGNS: Align[] = ["left", "center", "right"];

const ALIGN_LABEL: Record<Align, string> = { left: "Left", center: "Center", right: "Right" };

export function alignLegendEntries(nodes: TextNode[]) {
  const map = new Map<Align, number>();
  for (const n of nodes) {
    const id = n.align;
    map.set(id, (map.get(id) ?? 0) + 1);
  }
  return ALIGNS.filter((id) => map.has(id)).map((id) => ({
    id,
    label: ALIGN_LABEL[id],
    count: map.get(id) ?? 0,
  }));
}

function AlignIcon({ align }: { align: Align }) {
  const common = "stroke-phosphor fill-none";
  if (align === "left") {
    return (
      <svg width="14" height="10" viewBox="0 0 14 10" className={common} aria-hidden>
        <line x1="1" y1="2" x2="9" y2="2" strokeWidth="1.5" />
        <line x1="1" y1="5" x2="7" y2="5" strokeWidth="1.5" />
        <line x1="1" y1="8" x2="10" y2="8" strokeWidth="1.5" />
      </svg>
    );
  }
  if (align === "center") {
    return (
      <svg width="14" height="10" viewBox="0 0 14 10" className={common} aria-hidden>
        <line x1="3" y1="2" x2="11" y2="2" strokeWidth="1.5" />
        <line x1="4" y1="5" x2="10" y2="5" strokeWidth="1.5" />
        <line x1="2" y1="8" x2="12" y2="8" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg width="14" height="10" viewBox="0 0 14 10" className={common} aria-hidden>
      <line x1="5" y1="2" x2="13" y2="2" strokeWidth="1.5" />
      <line x1="7" y1="5" x2="13" y2="5" strokeWidth="1.5" />
      <line x1="4" y1="8" x2="13" y2="8" strokeWidth="1.5" />
    </svg>
  );
}

function MixedAlignLegend({ nodes }: { nodes: TextNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const ids = nodes.map((n) => n.id);
  const entries = alignLegendEntries(nodes);
  if (entries.length < 2) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1" aria-label="mixed align legend">
      {entries.map(({ id, label, count }) => (
        <button
          key={id}
          type="button"
          className="flex h-5 items-center gap-0.5 rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10"
          title={`Unify align to ${label} · ${count} layer${count === 1 ? "" : "s"}`}
          aria-label={`Set align to ${label}`}
          onClick={() => updateNodes(ids, { align: id }, true)}
        >
          <AlignIcon align={id} />
          <span>{label}</span>
          <span className="rounded-full bg-phosphor/20 px-1 text-phosphor/90">{count}</span>
        </button>
      ))}
    </div>
  );
}


// MixedAxisSliders exposes "type optical size mixed" and "type width mixed".

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function formatNum(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function faceSupports(family: string, tag: "opsz" | "wdth") {
  return Boolean(faceAxis(family, tag));
}

export function MixedType({ nodes }: { nodes: TextNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const brand = useDesign((s) => s.brand);
  const ids = nodes.map((n) => n.id);
  const sizes = unique(nodes.map((n) => Math.round(n.fontSize)));
  const weights = unique(nodes.map((n) => n.fontWeight));
  const families = unique(nodes.map((n) => n.fontFamily));
  const trackings = unique(nodes.map((n) => Math.round(n.letterSpacing * 100) / 100));
  const leadings = unique(nodes.map((n) => Math.round(n.lineHeight * 100) / 100));
  const aligns = unique(nodes.map((n) => n.align));
  const mixedSize = sizes.length > 1;
  const mixedWeight = weights.length > 1;
  const mixedFamily = families.length > 1;
  const mixedTracking = trackings.length > 1;
  const mixedLeading = leadings.length > 1;
  const mixedAlign = aligns.length > 1;
  const mixedCase = unique(nodes.map((n) => Boolean(n.uppercase))).length > 1;
  const mixedStack = new Set(nodes.map((n) => typeKey(n))).size > 1;
  const mixedCopy = unique(nodes.map((n) => n.text)).length > 1;
  const joinedCopy = nodes.map((n) => n.text).join("\n");
  const keyNode = nodes[nodes.length - 1]!;
  const display = brand.displayFont || "Chakra Petch";
  const body = brand.bodyFont || "Outfit";

  function patch(partial: Partial<TextNode>, commit = true) {
    updateNodes(ids, partial as Partial<DesignNode>, commit);
  }

  function stampType(style: TypeStyle, commit = true) {
    patch(cloneType(style), commit);
  }

  function writeAxis(tag: "opsz" | "wdth", value: number | undefined, commit = true) {
    const idsForAxis = new Set(nodes.filter((n) => faceSupports(n.fontFamily, tag)).map((n) => n.id));
    if (!idsForAxis.size) return;
    if (value != null) {
      const partial = tag === "opsz" ? { opticalSize: value } : { fontWidth: value };
      updateNodes([...idsForAxis], partial as Partial<DesignNode>, commit);
      return;
    }
    if (commit) useDesign.getState().commit();
    const doc = useDesign.getState().doc;
    if (!doc) return;
    useDesign.setState({
      doc: {
        ...doc,
        nodes: doc.nodes.map((n) => {
          if (!idsForAxis.has(n.id) || n.kind !== "text") return n;
          const next = { ...n };
          if (tag === "opsz") delete next.opticalSize;
          else delete next.fontWidth;
          return next;
        }),
      },
      dirty: true,
    });
  }

  function writeSize(nextKeySize: number, commit: boolean, flatten: boolean) {
    const size = clampTypeSize(nextKeySize);
    if (flatten || !mixedSize) {
      patch({ fontSize: size }, commit);
      return;
    }
    const scaled = scaledTypeSizes(nodes, keyNode.id, size);
    if (commit) useDesign.getState().commit();
    const doc = useDesign.getState().doc;
    if (!doc) return;
    useDesign.setState({
      doc: {
        ...doc,
        nodes: doc.nodes.map((n) => {
          const next = scaled.get(n.id);
          return next == null ? n : { ...n, fontSize: next };
        }),
      },
      dirty: true,
    });
  }

  function patchAxes(partial: Partial<TextNode>, commit = true) {
    if ("opticalSize" in partial) {
      writeAxis("opsz", partial.opticalSize, commit);
      return;
    }
    if ("fontWidth" in partial) {
      writeAxis("wdth", partial.fontWidth, commit);
      return;
    }
    patch(partial, commit);
  }

  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-1.5 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">Type · {nodes.length} layers</div>
      <p className="mb-1.5 text-[8px] text-ink-dim">Family, weight, tracking, leading and align write onto every selected text layer. Mixed size scales from the key; Unify flattens mixed tracking/leading/axes to the key value. Cycle steps from the current key.</p>
      <CopyMeter text={joinedCopy} />
      {mixedCopy && (
        <ul className="mt-1 space-y-0.5" aria-label="per-layer copy counts">
          {nodes.map((n) => (
            <li key={n.id} className="flex justify-between gap-1 font-mono text-[8px] text-ink-faint">
              <span className="truncate">{n.name || "text"}</span>
              <span>{[...n.text].length}c · {n.text.trim() ? n.text.trim().split(/\s+/).length : 0}w</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mb-2 flex gap-0.5">
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => patch({ fontFamily: display, fontWeight: 600, fontSize: Math.max(...nodes.map((n) => n.fontSize), 40) })}>Display</button>
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => patch({ fontFamily: body, fontWeight: 400, fontSize: Math.min(...nodes.map((n) => n.fontSize), 28) })}>Body</button>
      </div>
      <label className="mb-2 block text-[8px] text-ink-dim">
        <span className="mb-1 block">{mixedFamily ? "Family · mixed" : "Family"}</span>
        <select className="field" aria-label={mixedFamily ? "type family mixed" : "type family"} value={mixedFamily ? "" : keyNode.fontFamily} onChange={(e) => { const family = e.target.value; if (!family) return; patch({ fontFamily: family }); }}>
          {mixedFamily && (<option value="" disabled>Mixed</option>)}
          {CANVAS_FONTS.map((f) => (<option key={f.id} value={f.family}>{f.family}</option>))}
        </select>
      </label>
      <label className="block text-[8px] text-ink-dim">
        <span className="mb-1 block">{mixedSize ? "Size · mixed · scale from key" : `Size ${formatNum(keyNode.fontSize)}`}</span>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-size" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (keyNode.fontSize - 6) / (400 - 6)))) } as CSSProperties} min={6} max={400} step={0.5} aria-label={mixedSize ? "type size mixed" : "type size"} value={keyNode.fontSize} onChange={(e) => { const next = Number(e.target.value); useDesign.getState().setTypeGhost({ fontSize: next }); writeSize(next, false, false); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("size")} onFocus={() => useDesign.getState().setTypeHoverKey("size")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = useDesign.getState().typeSizeStep || 1; const next = nextFromRangeKey(e, keyNode.fontSize, 6, 400, step); if (next != null) { useDesign.getState().setTypeGhost({ fontSize: next }); writeSize(next, false, false); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={keyNode.fontSize} mixed={mixedSize} min={6} max={400} aria-label="type size" onCommit={(n) => writeSize(n, true, true)} />
        </div>
      </label>
      <label className="mt-2 block text-[8px] text-ink-dim">
        <span className="mb-1 block">{mixedWeight ? "Weight · mixed" : `Weight ${formatNum(keyNode.fontWeight)}`}</span>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-weight" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (keyNode.fontWeight - 100) / (900 - 100)))) } as CSSProperties} min={100} max={900} step={useDesign.getState().typeWeightStep || 100} aria-label={mixedWeight ? "type weight mixed" : "type weight"} value={keyNode.fontWeight} onChange={(e) => { const next = Math.min(900, Math.max(100, Math.round(Number(e.target.value)))); useDesign.getState().setTypeGhost({ fontWeight: next }); patch({ fontWeight: next }, false); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("weight")} onFocus={() => useDesign.getState().setTypeHoverKey("weight")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = useDesign.getState().typeWeightStep || 100; const next = nextFromRangeKey(e, keyNode.fontWeight, 100, 900, step); if (next != null) { const w = Math.min(900, Math.max(100, Math.round(next))); useDesign.getState().setTypeGhost({ fontWeight: w }); patch({ fontWeight: w }, false); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={keyNode.fontWeight} mixed={mixedWeight} min={100} max={900} aria-label="type weight" onCommit={(n) => patch({ fontWeight: Math.min(900, Math.max(100, Math.round(n))) })} />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle type weight by ${useDesign.getState().typeWeightStep}`}
            aria-label={`Cycle type weight by ${useDesign.getState().typeWeightStep}`}
            onClick={() => {
              const step = useDesign.getState().typeWeightStep || 100;
              const next = Math.max(100, Math.min(900, Math.round(keyNode.fontWeight + step)));
              patch({ fontWeight: next });
              useDesign.getState().setTypeGhost(null);
            }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
          <NumField
            className="field w-8 text-[7px] font-mono text-right"
            value={useDesign.getState().typeWeightStep}
            min={25}
            max={200}
            aria-label="type weight step"
            onCommit={(v) => useDesign.getState().setTypeWeightStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle type weight step (25 / 50 / 100 / 150 / 200)"
            aria-label="Cycle type weight step"
            onClick={() => useDesign.getState().cycleTypeWeightStep()}
          >
            ⟳
          </button>
        </div>
      </label>
      <label className="mt-2 block text-[8px] text-ink-dim">
        <span className="mb-1 block">{mixedTracking ? "Tracking · mixed" : `Tracking ${formatNum(keyNode.letterSpacing)}`}</span>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-tracking" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (keyNode.letterSpacing - (-8)) / (40 - (-8))))) } as CSSProperties} min={-8} max={40} step={0.25} aria-label={mixedTracking ? "type tracking mixed" : "type tracking"} value={keyNode.letterSpacing} onChange={(e) => { const next = Number(e.target.value); useDesign.getState().setTypeGhost({ letterSpacing: next }); patch({ letterSpacing: next }, false); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("tracking")} onFocus={() => useDesign.getState().setTypeHoverKey("tracking")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = useDesign.getState().typeTrackStep || 0.25; const next = nextFromRangeKey(e, keyNode.letterSpacing, -8, 40, step); if (next != null) { useDesign.getState().setTypeGhost({ letterSpacing: next }); patch({ letterSpacing: next }, false); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={keyNode.letterSpacing} mixed={mixedTracking} min={-8} max={40} aria-label="type tracking" onCommit={(n) => patch({ letterSpacing: n })} />
          {mixedTracking && (
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Unify tracking to key (${formatNum(keyNode.letterSpacing)}) · ${trackings.length} values`}
              aria-label="Unify tracking to key"
              onClick={() => patch({ letterSpacing: keyNode.letterSpacing })}
            >
              Unify
            </button>
          )}
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle tracking by ${useDesign.getState().typeTrackStep || 0.25}`}
            aria-label="Cycle type tracking"
            onClick={() => {
              const step = useDesign.getState().typeTrackStep || 0.25;
              const next = Math.max(-8, Math.min(40, keyNode.letterSpacing + step));
              patch({ letterSpacing: next });
            }}
          >
            Cycle
          </button>
        </div>
      </label>
      <label className="mt-2 block text-[8px] text-ink-dim">
        <span className="mb-1 block">{mixedLeading ? "Leading · mixed" : `Leading ${formatNum(keyNode.lineHeight)}`}</span>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-leading" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (keyNode.lineHeight - 0.7) / (2 - 0.7)))) } as CSSProperties} min={0.7} max={2} step={0.02} aria-label={mixedLeading ? "type leading mixed" : "type leading"} value={keyNode.lineHeight} onChange={(e) => { const next = Number(e.target.value); useDesign.getState().setTypeGhost({ lineHeight: next }); patch({ lineHeight: next }, false); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("leading")} onFocus={() => useDesign.getState().setTypeHoverKey("leading")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = useDesign.getState().typeLeadStep || 0.02; const next = nextFromRangeKey(e, keyNode.lineHeight, 0.7, 2, step); if (next != null) { useDesign.getState().setTypeGhost({ lineHeight: next }); patch({ lineHeight: next }, false); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={keyNode.lineHeight} mixed={mixedLeading} min={0.7} max={2} aria-label="type leading" onCommit={(n) => patch({ lineHeight: n })} />
          {mixedLeading && (
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Unify leading to key (${formatNum(keyNode.lineHeight)}) · ${leadings.length} values`}
              aria-label="Unify leading to key"
              onClick={() => patch({ lineHeight: keyNode.lineHeight })}
            >
              Unify
            </button>
          )}
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle leading by ${useDesign.getState().typeLeadStep || 0.02}`}
            aria-label="Cycle type leading"
            onClick={() => {
              const step = useDesign.getState().typeLeadStep || 0.02;
              const next = Math.max(0.7, Math.min(2, keyNode.lineHeight + step));
              patch({ lineHeight: next });
            }}
          >
            Cycle
          </button>
        </div>
      </label>
      <TypeRhythmPreview node={keyNode} />
            <MixedAxisSliders nodes={nodes} patch={patchAxes} />
      <div className="mt-2">
        <div className="mb-1 text-[8px] text-ink-dim">{mixedAlign ? "Align · mixed" : "Align"}</div>
        <div className="flex gap-1" role="group" aria-label={mixedAlign ? "type align mixed" : "type align"}>
          {ALIGNS.map((a) => (
            <button key={a} type="button" className={`h-5 flex-1 rounded-[6px] border text-[7px] capitalize ${!mixedAlign && keyNode.align === a ? "border-phosphor text-phosphor" : "border-border text-ink-dim"}`} onClick={() => patch({ align: a })}>{a}</button>
          ))}
        </div>
        {mixedAlign && <MixedAlignLegend nodes={nodes} />}
      </div>
      <label className="mt-1.5 flex items-center gap-1.5 text-[8px] text-ink-dim">
        <input type="checkbox" aria-label={mixedCase ? "type uppercase mixed" : "type uppercase"} checked={!mixedCase && keyNode.uppercase} onChange={(e) => patch({ uppercase: e.target.checked })} />
        {mixedCase ? "Uppercase · mixed" : "Uppercase"}
      </label>
      {mixedStack && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {nodes.map((n) => (
            <button key={n.id} type="button" className="flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[110px] truncate" title={`Unify full type with ${n.name || "text"}: ${typeChipLabel(n, nodes)}`} aria-label={`Unify full type with ${n.name || "text"}: ${typeChipLabel(n, nodes)}`} onClick={() => stampType(n)}>{typeChipLabel(n, nodes)}</button>
          ))}
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-1">
        <button type="button" className="h-5 rounded-[6px] border border-phosphor/40 text-[7px] text-phosphor hover:bg-phosphor/10" onClick={() => stampType(keyNode)}>Match key</button>
        <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => patch({ fontFamily: "Chakra Petch", fontWeight: 600, fontSize: 48, letterSpacing: 0, lineHeight: 1.1, align: "left", uppercase: false, opticalSize: undefined, fontWidth: undefined })}>Reset type</button>
      </div>
    </section>
  );
}
