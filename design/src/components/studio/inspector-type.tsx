import { nextFromRangeKey } from "./range-keys";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CANVAS_FONTS, clampAxis, faceAxis } from "@/lib/design/fonts";
import { paletteFromSrc, paletteName } from "@/lib/design/palette";
import { bestInk, contrastRatio, solidHex, wcagLevel } from "@/lib/design/contrast";
import { useDesign } from "@/lib/design/store";
import { applyTypeGhost } from "@/lib/design/type-ghost";
import { setStudioStatus } from "@/lib/design/studio-status";
import { pathLength } from "@/lib/design/path-sample";
import type { Align, DesignNode, ImageNode, TextNode } from "@/lib/design/types";
import { Field } from "./inspector-parts";
import { NumField } from "./num-field";
import { cn } from "@/lib/utils";

export function TextFields({ node, hideType = false }: { node: TextNode; hideType?: boolean }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const brand = useDesign((s) => s.brand);
  const typeSizeStep = useDesign((s) => s.typeSizeStep);
  const typeTrackStep = useDesign((s) => s.typeTrackStep);
  const typeLeadStep = useDesign((s) => s.typeLeadStep);
  const typeWeightStep = useDesign((s) => s.typeWeightStep);
  const display = brand.displayFont || "Chakra Petch";
  const body = brand.bodyFont || "Outfit";
  return (
    <>
      <Field label="Copy">
        <textarea
          className="field min-h-20"
          value={node.text}
          onChange={(e) => updateNodes([node.id], { text: e.target.value } as Partial<DesignNode>)}
          onBlur={() => useDesign.getState().commit()}
          aria-label="type copy"
        />
        <CopyMeter text={node.text} />
        <div className="mt-1 flex gap-0.5">
          <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { const next = node.text.toUpperCase(); updateNodes([node.id], { text: next } as Partial<DesignNode>, true); setStudioStatus("Text → UPPER"); }} title="Uppercase">Aa</button>
          <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { const next = node.text.toLowerCase(); updateNodes([node.id], { text: next } as Partial<DesignNode>, true); setStudioStatus("Text → lower"); }} title="Lowercase">aa</button>
          <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { const next = node.text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()); updateNodes([node.id], { text: next } as Partial<DesignNode>, true); setStudioStatus("Text → Title"); }} title="Title Case">Aa Aa</button>
          <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { const next = node.text.charAt(0).toUpperCase() + node.text.slice(1).toLowerCase(); updateNodes([node.id], { text: next } as Partial<DesignNode>, true); setStudioStatus("Text → Sentence"); }} title="Sentence case">Aa.</button>
        </div>
      </Field>
      <OnPathControls node={node} />
      {hideType ? null : (
      <>
      <div className="flex gap-0.5">
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => updateNodes([node.id], { fontFamily: display, fontWeight: 600, fontSize: Math.max(node.fontSize, 40) } as Partial<DesignNode>, true)}>Display</button>
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => updateNodes([node.id], { fontFamily: body, fontWeight: 400, fontSize: Math.min(node.fontSize, 28) } as Partial<DesignNode>, true)}>Body</button>
      </div>
      <ContrastMeter node={node} />
      <Field label="Font">
        <select className="field" value={node.fontFamily} onChange={(e) => updateNodes([node.id], { fontFamily: e.target.value } as Partial<DesignNode>, true)}>
          {CANVAS_FONTS.map((f) => (<option key={f.id} value={f.family}>{f.family}</option>))}
        </select>
      </Field>
      <Field label={`Size ${Math.round(node.fontSize)}`}>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-size" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (node.fontSize - 6) / (400 - 6)))) } as CSSProperties} min={6} max={400} step={0.5} aria-label="type size" value={node.fontSize} onChange={(e) => { const next = Number(e.target.value); useDesign.getState().setTypeGhost({ fontSize: next }); updateNodes([node.id], { fontSize: next } as Partial<DesignNode>); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("size")} onFocus={() => useDesign.getState().setTypeHoverKey("size")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = typeSizeStep || 1; const next = nextFromRangeKey(e, node.fontSize, 6, 400, step); if (next != null) { useDesign.getState().setTypeGhost({ fontSize: next }); updateNodes([node.id], { fontSize: next } as Partial<DesignNode>); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={node.fontSize} min={6} max={400} aria-label="type size" onCommit={(n) => updateNodes([node.id], { fontSize: n } as Partial<DesignNode>, true)} />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle type size by ${typeSizeStep}`}
            aria-label={`Cycle type size by ${typeSizeStep}`}
            onClick={() => {
              const step = typeSizeStep || 1;
              const next = Math.max(6, Math.min(400, Math.round((node.fontSize + step) * 10) / 10));
              updateNodes([node.id], { fontSize: next } as Partial<DesignNode>, true);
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
            value={typeSizeStep}
            min={0.5}
            max={16}
            aria-label="type size step"
            onCommit={(v) => useDesign.getState().setTypeSizeStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle type size step (0.5 / 1 / 1.5 / 2 / 3 / 4 / 6 / 8)"
            aria-label="Cycle type size step"
            onClick={() => useDesign.getState().cycleTypeSizeStep()}
          >
            ⟳
          </button>
        </div>
      </Field>
      <Field label={`Weight ${node.fontWeight}`}>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-weight" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (node.fontWeight - 100) / (900 - 100)))) } as CSSProperties} min={100} max={900} step={typeWeightStep || 100} aria-label="type weight" value={node.fontWeight} onChange={(e) => { const next = Math.min(900, Math.max(100, Math.round(Number(e.target.value)))); useDesign.getState().setTypeGhost({ fontWeight: next }); updateNodes([node.id], { fontWeight: next } as Partial<DesignNode>); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("weight")} onFocus={() => useDesign.getState().setTypeHoverKey("weight")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = typeWeightStep || 100; const next = nextFromRangeKey(e, node.fontWeight, 100, 900, step); if (next != null) { const w = Math.min(900, Math.max(100, Math.round(next))); useDesign.getState().setTypeGhost({ fontWeight: w }); updateNodes([node.id], { fontWeight: w } as Partial<DesignNode>); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={node.fontWeight} min={100} max={900} aria-label="type weight" onCommit={(n) => updateNodes([node.id], { fontWeight: Math.min(900, Math.max(100, Math.round(n))) } as Partial<DesignNode>, true)} />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle type weight by ${typeWeightStep}`}
            aria-label={`Cycle type weight by ${typeWeightStep}`}
            onClick={() => {
              const step = typeWeightStep || 100;
              const next = Math.max(100, Math.min(900, Math.round(node.fontWeight + step)));
              updateNodes([node.id], { fontWeight: next } as Partial<DesignNode>, true);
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
            value={typeWeightStep}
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
      </Field>
      <Field label={`Tracking ${node.letterSpacing}`}>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-tracking" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (node.letterSpacing - (-8)) / (40 - (-8))))) } as CSSProperties} min={-8} max={40} step={0.25} aria-label="type tracking" value={node.letterSpacing} onChange={(e) => { const next = Number(e.target.value); useDesign.getState().setTypeGhost({ letterSpacing: next }); updateNodes([node.id], { letterSpacing: next } as Partial<DesignNode>); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("tracking")} onFocus={() => useDesign.getState().setTypeHoverKey("tracking")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = typeTrackStep || 0.25; const next = nextFromRangeKey(e, node.letterSpacing, -8, 40, step); if (next != null) { useDesign.getState().setTypeGhost({ letterSpacing: next }); updateNodes([node.id], { letterSpacing: next } as Partial<DesignNode>); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={node.letterSpacing} min={-8} max={40} aria-label="type tracking" onCommit={(n) => updateNodes([node.id], { letterSpacing: n } as Partial<DesignNode>, true)} />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle type tracking by ${typeTrackStep}`}
            aria-label={`Cycle type tracking by ${typeTrackStep}`}
            onClick={() => {
              const step = typeTrackStep || 0.25;
              const next = Math.max(-8, Math.min(40, Math.round((node.letterSpacing + step) * 100) / 100));
              updateNodes([node.id], { letterSpacing: next } as Partial<DesignNode>, true);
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
            value={typeTrackStep}
            min={0.25}
            max={8}
            aria-label="type tracking step"
            onCommit={(v) => useDesign.getState().setTypeTrackStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle type tracking step (0.25 / 0.5 / 1 / 1.5 / 2 / 3 / 4 / 6)"
            aria-label="Cycle type tracking step"
            onClick={() => useDesign.getState().cycleTypeTrackStep()}
          >
            ⟳
          </button>
        </div>
      </Field>
      <Field label={`Leading ${node.lineHeight.toFixed(2)}`}>
        <div className="flex items-center gap-0.5">
          <input type="range" className="range-phosphor h-1 min-w-0 flex-1" data-fill-range="type-leading" style={{ "--fill-percent": String(Math.max(0, Math.min(1, (node.lineHeight - 0.7) / (2 - 0.7)))) } as CSSProperties} min={0.7} max={2} step={0.01} aria-label="type leading" value={node.lineHeight} onChange={(e) => { const next = Number(e.target.value); useDesign.getState().setTypeGhost({ lineHeight: next }); updateNodes([node.id], { lineHeight: next } as Partial<DesignNode>); }} onPointerUp={() => { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); }} onKeyUp={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } }} onBlur={() => { if (useDesign.getState().typeGhost) { useDesign.getState().setTypeGhost(null); useDesign.getState().commit(); } useDesign.getState().setTypeHoverKey(null); }} onMouseEnter={() => useDesign.getState().setTypeHoverKey("leading")} onFocus={() => useDesign.getState().setTypeHoverKey("leading")} onMouseLeave={() => { if (!useDesign.getState().typeGhost) useDesign.getState().setTypeHoverKey(null); }} onKeyDown={(e) => { const step = typeLeadStep || 0.02; const next = nextFromRangeKey(e, node.lineHeight, 0.7, 2, step); if (next != null) { useDesign.getState().setTypeGhost({ lineHeight: next }); updateNodes([node.id], { lineHeight: next } as Partial<DesignNode>); } }} />
          <NumField className="field w-9 text-[7px] font-mono" value={node.lineHeight} min={0.7} max={2} aria-label="type leading" onCommit={(n) => updateNodes([node.id], { lineHeight: n } as Partial<DesignNode>, true)} />
          <button
            type="button"
            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title={`Cycle type leading by ${typeLeadStep}`}
            aria-label={`Cycle type leading by ${typeLeadStep}`}
            onClick={() => {
              const step = typeLeadStep || 0.02;
              const next = Math.max(0.7, Math.min(2, Math.round((node.lineHeight + step) * 100) / 100));
              updateNodes([node.id], { lineHeight: next } as Partial<DesignNode>, true);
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
            value={typeLeadStep}
            min={0.01}
            max={0.5}
            aria-label="type leading step"
            onCommit={(v) => useDesign.getState().setTypeLeadStep(v)}
          />
          <button
            type="button"
            className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
            title="Cycle type leading step (0.01 / 0.02 / 0.05 / 0.1 / 0.15 / 0.2 / 0.25 / 0.5)"
            aria-label="Cycle type leading step"
            onClick={() => useDesign.getState().cycleTypeLeadStep()}
          >
            ⟳
          </button>
        </div>
      </Field>
      <TypeRhythmPreview node={node} />
            <Field label="Align">
        <div className="flex gap-0.5">
          {(["left", "center", "right"] as Align[]).map((a) => (
            <button key={a} type="button" className={`h-5 flex-1 rounded-[6px] border text-[7px] capitalize ${node.align === a ? "border-phosphor text-phosphor" : "border-border text-ink-dim"}`} onClick={() => updateNodes([node.id], { align: a } as Partial<DesignNode>, true)}>{a}</button>
          ))}
        </div>
      </Field>
      <label className="flex items-center gap-1 text-[8px] text-ink-dim">
        <input type="checkbox" checked={node.uppercase} onChange={(e) => updateNodes([node.id], { uppercase: e.target.checked } as Partial<DesignNode>, true)} />
        Uppercase
      </label>
      <TypeAxes node={node} />
      </>
      )}
    </>
  );
}

export function CopyMeter({ text }: { text: string }) {
  const chars = [...text].length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const lines = text.length ? text.split("\n").length : 0;
  return (
    <div className="mt-1 flex justify-between text-[8px] text-ink-dim" aria-live="polite">
      <span>
        {chars} {chars === 1 ? "character" : "characters"}
      </span>
      <span>
        {words} {words === 1 ? "word" : "words"} · {lines} {lines === 1 ? "line" : "lines"}
      </span>
    </div>
  );
}



function DensityFactorThumb({ factor, onHoverStart, onHoverEnd, onDoubleClick }: { factor: number; onHoverStart?: () => void; onHoverEnd?: () => void; onDoubleClick?: () => void }) {
  const f = Math.max(0.4, Math.min(2.5, factor || 1));
  const base = 7;
  const step = Math.max(2.4, base / f);
  const ticks: number[] = [];
  let x = 3;
  while (x < 46 && ticks.length < 12) {
    ticks.push(x);
    x += step;
  }
  return (
    <svg
      width="48"
      height="16"
      viewBox="0 0 48 16"
      className="shrink-0 rounded-[3px] border border-border/40 bg-ground/40 cursor-help"
      aria-hidden
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onDoubleClick={onDoubleClick}
    >
      <title>{`Density preview ×${f.toFixed(2)}. Hover to preview on canvas. Double-click to reset factor to 1.`}</title>
      <line x1="1" y1="8" x2="47" y2="8" stroke="rgba(63,198,255,0.25)" strokeWidth="0.6" />
      {ticks.map((tx, i) => (
        <line
          key={i}
          x1={tx}
          y1="4.5"
          x2={tx}
          y2="11.5"
          stroke="rgba(63,198,255,0.85)"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}

export function TypeRhythmPreview({ node }: { node: TextNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const typeGhost = useDesign((s) => s.typeGhost);
  const showPerGlyphTicks = useDesign((s) => s.showPerGlyphTicks);
  const setShowPerGlyphTicks = useDesign((s) => s.setShowPerGlyphTicks);
  const showWeightTickThickness = useDesign((s) => s.showWeightTickThickness);
  const setShowWeightTickThickness = useDesign((s) => s.setShowWeightTickThickness);
  const showGlyphDensityScale = useDesign((s) => s.showGlyphDensityScale);
  const setShowGlyphDensityScale = useDesign((s) => s.setShowGlyphDensityScale);
  const glyphDensityScaleFactor = useDesign((s) => s.glyphDensityScaleFactor);
  const setGlyphDensityScaleFactor = useDesign((s) => s.setGlyphDensityScaleFactor);
  const reverseTypeLeading = useDesign((s) => s.reverseTypeLeading);
  const setReverseTypeLeading = useDesign((s) => s.setReverseTypeLeading);
  const typeBaseline = useDesign((s) => s.typeBaseline);
  const setTypeBaseline = useDesign((s) => s.setTypeBaseline);
  const ghosted = applyTypeGhost(node, typeGhost);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = 220;
    const cssH = 36;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const phosphor = "rgba(63,198,255,0.85)";
    const phosphorSoft = "rgba(63,198,255,0.35)";
    const y = cssH * 0.62;
    const left = 6;
    const right = cssW - 6;

    ctx.strokeStyle = phosphor;
    ctx.lineWidth = typeGhost?.fontWeight != null ? 1.8 : 1.15;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();

    // Left and right baseline ticks
    const tickH = 7;
    const up = reverseTypeLeading ? tickH * 0.35 : tickH;
    const down = reverseTypeLeading ? tickH : tickH * 0.35;
    ctx.beginPath();
    ctx.moveTo(left, y - up);
    ctx.lineTo(left, y + down);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(right, y - up);
    ctx.lineTo(right, y + down);
    ctx.stroke();

    // Mid-line center tick — asymmetric to match reverse leading direction
    const midX = (left + right) / 2;
    const midTick = 9;
    const midUp = reverseTypeLeading ? midTick * 0.35 : midTick;
    const midDown = reverseTypeLeading ? midTick : midTick * 0.35;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(midX, y - midUp);
    ctx.lineTo(midX, y + midDown);
    ctx.stroke();

    // Density marks — prefer leading ghost spacing, else size
    const size = ghosted.fontSize;
    const lineH = ghosted.lineHeight * size;
    const autoDensity = showGlyphDensityScale
      ? Math.max(0.55, Math.min(2.4, Math.sqrt(Math.max(6, size) / 16)))
      : 1;
    const densityFactor = Math.max(0.35, Math.min(4, autoDensity * (Number.isFinite(glyphDensityScaleFactor) ? glyphDensityScaleFactor : 1)));
    const densityStep = typeGhost?.lineHeight != null
      ? Math.max(lineH * 0.42 / densityFactor, 11)
      : Math.max(size * 0.55 / densityFactor, 9);
    if (densityStep > 5 && densityStep < (right - left) * 0.42) {
      ctx.strokeStyle = phosphorSoft;
      ctx.lineWidth = 0.75;
      const shortH = 2.8;
      const sUp = reverseTypeLeading ? shortH * 0.28 : shortH;
      const sDown = reverseTypeLeading ? shortH : shortH * 0.28;
      for (let x = left + densityStep; x < right - densityStep * 0.35; x += densityStep) {
        if (Math.abs(x - midX) < densityStep * 0.32) continue;
        ctx.beginPath();
        ctx.moveTo(x, y - sUp);
        ctx.lineTo(x, y + sDown);
        ctx.stroke();
      }
    }

    // Tracking / weight density marks — spaced by measured average advance of a sample
    // or per-glyph when the preference is on (independent of sample length, capped for the strip).
    if (typeGhost?.letterSpacing != null || typeGhost?.fontWeight != null) {
      ctx.save();
      ctx.font = `${ghosted.fontWeight} ${Math.min(size, 28)}px ${ghosted.fontFamily}`;
      ctx.letterSpacing = "0px";
      const sample = (node.text || "Type").slice(0, 24) || "A";
      const tracking = ghosted.letterSpacing || 0;
      const SHORT = 8;
      const PER_GLYPH_MAX = 24;
      const usePerGlyph = showPerGlyphTicks ? sample.length <= PER_GLYPH_MAX : sample.length <= SHORT;
      ctx.strokeStyle = phosphorSoft;
      let wFactor = 1;
      if (showWeightTickThickness && typeGhost?.fontWeight != null) {
        wFactor = Math.max(0.6, Math.min(2.6, (ghosted.fontWeight || 400) / 400));
      }
      ctx.lineWidth = 0.7 * wFactor;
      const tickH = 4.2 * Math.pow(wFactor, 0.5);
      const tUp = reverseTypeLeading ? tickH * 0.28 : tickH;
      const tDown = reverseTypeLeading ? tickH : tickH * 0.28;
      if (usePerGlyph) {
        let cum = 0;
        for (let g = 0; g < sample.length; g++) {
          const chW = ctx.measureText(sample[g]).width;
          const tickX = left + 4 + cum + chW * 0.5;
          if (tickX > left && tickX < right) {
            ctx.beginPath();
            ctx.moveTo(tickX, y - tUp);
            ctx.lineTo(tickX, y + tDown);
            ctx.stroke();
          }
          cum += chW + (g < sample.length - 1 ? tracking * 0.85 : 0);
        }
      } else {
        const glyphW = ctx.measureText(sample).width;
        const advance = Math.max(
          6,
          (glyphW / Math.max(1, sample.length) + tracking * 0.85) / densityFactor,
        );
        for (let x = left + advance * 0.35; x < right - 3; x += advance) {
          ctx.beginPath();
          ctx.moveTo(x, y - tUp);
          ctx.lineTo(x, y + tDown);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Optical size ticks — drawn when optical size is locked (not auto). Height scales with opsz / font size and absolute font size.
    // Aligned to measured sample text bounds (respecting tracking). Intermediate ticks use per-sample average advance so density matches the canvas rhythm ghosts.
    if (node.opticalSize != null && Number.isFinite(node.opticalSize) && size > 0) {
      const opszRatio = Math.max(0.45, Math.min(2.2, node.opticalSize / size));
      const weightFactor = Math.max(0.68, Math.min(1.72, (ghosted.fontWeight || 400) / 400));
      const weightScale = Math.pow(weightFactor, 0.42);
      const sizeFactor = Math.max(0.76, Math.min(1.48, Math.pow(Math.max(8, size) / 40, 0.32)));
      const sizeDensityFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type spaces intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeThicknessFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type thickens intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeOpacityFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type raises intermediate optical tick opacity more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeColorFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type warms intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeLightnessFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type lifts intermediate optical tick lightness more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeSaturationFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type saturates intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeContrastFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type raises intermediate optical tick contrast more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeSharpnessFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type hardens intermediate optical tick edges more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeGlowFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type blooms intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeBlurFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type softens intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeHeightFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, size) / 40, 0.55))); // deeper: larger type raises intermediate optical tick height more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const trackingRaw = ghosted.letterSpacing || 0;
      const trackNorm = Math.max(-0.35, Math.min(0.55, trackingRaw / Math.max(3.5, size * 0.12)));
      const trackingHeightFactor = Math.max(0.55, Math.min(1.85, 1 + trackNorm * 0.68)); // deeper: looser tracking lifts intermediate optical tick size/height more noticeably (stronger range 0.55–1.85, coeff 0.68); tighter compresses them more
      const trackingOpacityFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking raises intermediate optical tick opacity more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser lowers them more
      const trackingThicknessFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking thickens intermediate optical ticks more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser thins them more
      const trackingColorFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking warms intermediate optical ticks more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser cools them more
      const trackingLightnessFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking lifts intermediate optical tick lightness more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser lowers them more
      const trackingSaturationFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking saturates intermediate optical ticks more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser desaturates them more
      const trackingContrastFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking raises intermediate optical tick contrast more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser lowers them more
      const trackingSharpnessFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking hardens intermediate optical tick edges more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser softens them more
      const trackingGlowFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking blooms intermediate optical ticks more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser reduces glow more
      const trackingBlurFactor = Math.max(0.55, Math.min(1.85, 1 - trackNorm * 0.68)); // deeper: tighter tracking softens intermediate optical ticks more noticeably further (stronger range 0.55–1.85, coeff 0.68); looser reduces blur more
      const trackingDensityFactor = Math.max(0.55, Math.min(1.85, 1 + trackNorm * 0.68)); // deeper: looser tracking spaces intermediate optical ticks more noticeably (stronger range 0.55–1.85, coeff 0.68); tighter densifies them more
      const opTickH = 5.2 * opszRatio * weightScale * sizeFactor;
      // Baseline response for optical ticks: alphabetic prefers longer upper arm (flipped by reverse),
      // hanging prefers longer lower arm (flipped by reverse), middle stays balanced.
      // Height and thickness also scale with font weight.
      let opUp: number;
      let opDown: number;
      if (typeBaseline === "middle") {
        opUp = opDown = opTickH * 0.62;
      } else {
        const preferLongerUp = typeBaseline === "alphabetic" ? !reverseTypeLeading : reverseTypeLeading;
        opUp = preferLongerUp ? opTickH : opTickH * 0.32;
        opDown = preferLongerUp ? opTickH * 0.32 : opTickH;
      }
      const sample = ((node.text || "Type").replace(/\s+/g, " ").trim().slice(0, 22)) || "Type";
      ctx.save();
      const measureSize = Math.min(Math.max(size * 0.42, 12), 22);
      ctx.font = `${ghosted.fontWeight} ${measureSize}px ${ghosted.fontFamily}`;
      ctx.letterSpacing = "0px";
      const tracking = (ghosted.letterSpacing || 0) * 0.6;
      let lineW = 0;
      for (let g = 0; g < sample.length; g++) {
        lineW += ctx.measureText(sample[g]).width;
        if (g < sample.length - 1) lineW += tracking;
      }
      const stripW = right - left;
      const textW = Math.min(lineW * 0.92, stripW - 16);
      const leftBound = left + Math.max(8, (stripW - textW) / 2);
      const rightBound = leftBound + Math.max(textW, 18);
      const textMid = (leftBound + rightBound) / 2;
      const opticalInset = 3.5;
      const leftTick = leftBound + opticalInset;
      const rightTick = rightBound - opticalInset;
      ctx.strokeStyle = "rgba(63,198,255,0.62)";
      ctx.lineWidth = 0.85 * weightFactor * 0.85;
      if (rightTick - leftTick > 10) {
        ctx.beginPath();
        ctx.moveTo(leftTick, y - opUp);
        ctx.lineTo(leftTick, y + opDown);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rightTick, y - opUp);
        ctx.lineTo(rightTick, y + opDown);
        ctx.stroke();
        // Subtle center optical bridge on measured text midpoint
        ctx.lineWidth = 0.6 * weightFactor * 0.8;
        ctx.beginPath();
        ctx.moveTo(textMid - 3.5, y - opTickH * 0.35);
        ctx.lineTo(textMid + 3.5, y - opTickH * 0.35);
        ctx.stroke();
        // Glyph-aware intermediate ticks from average advance (matches canvas density scaling).
        // Density also responds more deeply to tracking: looser tracking spaces the intermediate marks more noticeably further (stronger trackingDensityFactor with wider range 0.55–1.85 and higher coefficient 0.68; tighter densifies them more) so the strip matches the canvas optical rhythm.
        // Density also responds more deeply to absolute font size: larger type spaces the intermediate marks more noticeably further (stronger sizeDensityFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Thickness also responds more deeply to absolute font size: larger type thickens the intermediate marks more noticeably further (stronger sizeThicknessFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Opacity also responds more deeply to absolute font size: larger type raises the intermediate marks more noticeably further (stronger sizeOpacityFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Color also responds more deeply to absolute font size: larger type warms the phosphor more noticeably further (stronger sizeColorFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Lightness also responds more deeply to absolute font size: larger type lifts the intermediate marks more noticeably further (stronger sizeLightnessFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Saturation also responds more deeply to absolute font size: larger type saturates the intermediate marks more noticeably further (stronger sizeSaturationFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Contrast also responds more deeply to absolute font size: larger type raises the intermediate mark contrast more noticeably further (stronger sizeContrastFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Contrast also responds more deeply to tracking: tighter tracking raises the intermediate mark contrast more noticeably (stronger trackingContrastFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more).
        // Sharpness also responds more deeply to absolute font size (larger type hardens the edge definition more noticeably further via a stronger sizeSharpnessFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking hardens the edges more noticeably via a stronger trackingSharpnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser softens them more).
        // Glow also responds more deeply to absolute font size: larger type blooms the intermediate marks more noticeably further (stronger sizeGlowFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking blooms more noticeably further via stronger trackingGlowFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces it more).
        // Blur also responds more deeply to absolute font size: larger type softens the intermediate marks more noticeably further (stronger sizeBlurFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking softens more noticeably further via stronger trackingBlurFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces blur more).
        // Height also responds more deeply to absolute font size: larger type raises the intermediate marks more noticeably further (stronger sizeHeightFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Opacity also responds more deeply to tracking: tighter tracking raises the intermediate marks more noticeably further (stronger trackingOpacityFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more).
        // Thickness also responds more deeply to tracking: tighter tracking thickens the intermediate marks more noticeably further (stronger trackingThicknessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser thins them more).
        // Color also responds more deeply to tracking: tighter tracking warms the intermediate marks more noticeably further (stronger trackingColorFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser cools them more).
        // Lightness also responds more deeply to tracking: tighter tracking lifts the intermediate marks more noticeably further (stronger trackingLightnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more).
        // Saturation also responds more deeply to tracking: tighter tracking saturates the intermediate marks more noticeably further (stronger trackingSaturationFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser desaturates them more).
        // Bloom is multi-layer: a soft outer phosphor halo (larger blur, lower opacity, slight warm shift) under the core tick when size is large enough.
        if (sample.length >= 3 && textW > 28) {
          const avgAdvance = Math.max(4.5, (textW / Math.max(1, sample.length)) * 0.88);
          const density = Math.max(1, Math.min(5, Math.round(sample.length / 5)));
          const step = Math.max(avgAdvance * (1.15 - density * 0.07) * trackingDensityFactor * sizeDensityFactor, 9);
          if (step > 7 && step < textW * 0.42) {
            const interOpacity = Math.max(0.28, Math.min(0.62, 0.42 * sizeOpacityFactor * trackingOpacityFactor));
            const shift = (sizeColorFactor - 1) * 0.55 + (trackingColorFactor - 1) * 0.48;
            const lightBias = (sizeLightnessFactor - 1) * 0.38 + (trackingLightnessFactor - 1) * 0.55; // amplified for deeper tracking lightness response
            const satScale = sizeSaturationFactor * trackingSaturationFactor;
            const contrastScale = sizeContrastFactor * trackingContrastFactor;
            const r0 = Math.max(40, Math.min(120, Math.round(63 + shift * 48 + lightBias * 36)));
            const g0 = Math.max(160, Math.min(240, Math.round(198 + shift * 28 + lightBias * 32)));
            const b0 = Math.max(200, Math.min(255, Math.round(255 - shift * 18 + lightBias * 22)));
            const gray = (r0 + g0 + b0) / 3;
            let r = Math.max(30, Math.min(140, Math.round(gray + (r0 - gray) * satScale)));
            let g = Math.max(150, Math.min(250, Math.round(gray + (g0 - gray) * satScale)));
            let b = Math.max(190, Math.min(255, Math.round(gray + (b0 - gray) * satScale)));
            const mid = (r + g + b) / 3;
            r = Math.max(28, Math.min(145, Math.round(mid + (r - mid) * contrastScale)));
            g = Math.max(145, Math.min(252, Math.round(mid + (g - mid) * contrastScale)));
            b = Math.max(185, Math.min(255, Math.round(mid + (b - mid) * contrastScale)));
            const combinedSharpness = sizeSharpnessFactor * trackingSharpnessFactor;
            const sharpBoost = Math.max(0, (combinedSharpness - 1) * 0.22);
            const finalOpacity = Math.min(0.68, interOpacity * (1 + sharpBoost * 0.6));
            ctx.strokeStyle = `rgba(${r},${g},${b},${finalOpacity.toFixed(2)})`;
            ctx.lineWidth = 0.5 * weightFactor * 0.75 * sizeThicknessFactor * trackingThicknessFactor;
            ctx.lineCap = combinedSharpness > 1.04 ? "butt" : "round";
            const combinedGlow = sizeGlowFactor * trackingGlowFactor;
            const glowBlur = Math.max(0, (combinedGlow - 1) * 7.2) * trackingBlurFactor * sizeBlurFactor; // blur also responds more deeply to tracking (tighter softens more noticeably) and absolute font size (larger softens more); glow bloom amplified for deeper tracking response
            const shortH = opTickH * 0.55 * trackingHeightFactor * sizeHeightFactor;
            let sUp: number;
            let sDown: number;
            if (typeBaseline === "middle") {
              sUp = sDown = shortH * 0.58;
            } else {
              const preferLongerUp = typeBaseline === "alphabetic" ? !reverseTypeLeading : reverseTypeLeading;
              sUp = preferLongerUp ? shortH : shortH * 0.28;
              sDown = preferLongerUp ? shortH * 0.28 : shortH;
            }
            const drawTicks = () => {
              for (let x = leftTick + step * 0.55; x < rightTick - step * 0.3; x += step) {
                if (Math.abs(x - textMid) < step * 0.4) continue;
                ctx.beginPath();
                ctx.moveTo(x, y - sUp);
                ctx.lineTo(x, y + sDown);
                ctx.stroke();
              }
            };
            // Multi-layer bloom: soft outer halo when glow is significant
            if (glowBlur > 0.4) {
              const outerBlur = glowBlur * 2.2;
              const outerOpacity = Math.min(0.48, finalOpacity * 0.62);
              const warmShift = Math.max(0, (combinedGlow - 1) * 0.28);
              const or = Math.min(255, Math.round(r + warmShift * 40));
              const og = Math.min(255, Math.round(g + warmShift * 18));
              const ob = Math.max(180, Math.round(b - warmShift * 12));
              ctx.strokeStyle = `rgba(${or},${og},${ob},${outerOpacity.toFixed(2)})`;
              ctx.shadowBlur = outerBlur;
              ctx.shadowColor = `rgba(${or},${og},${ob},${(outerOpacity * 0.65).toFixed(2)})`;
              ctx.lineWidth = 0.5 * weightFactor * 0.75 * sizeThicknessFactor * trackingThicknessFactor * 1.15;
              drawTicks();
            }
            // Core tick with existing glow
            ctx.strokeStyle = `rgba(${r},${g},${b},${finalOpacity.toFixed(2)})`;
            ctx.lineWidth = 0.5 * weightFactor * 0.75 * sizeThicknessFactor * trackingThicknessFactor;
            if (glowBlur > 0.35) {
              ctx.shadowBlur = glowBlur;
              ctx.shadowColor = `rgba(${r},${g},${b},${(finalOpacity * 0.48).toFixed(2)})`;
            } else {
              ctx.shadowBlur = 0;
            }
            drawTicks();
            ctx.shadowBlur = 0;
          }
        }
      }
      ctx.restore();
    }

    // Faint sample type sitting on the rhythm baseline so ticks relate to real metrics
    ctx.save();
    const previewSize = Math.min(Math.max(size * 0.38, 11), 20);
    ctx.font = `${ghosted.fontWeight} ${previewSize}px ${ghosted.fontFamily}`;
    ctx.letterSpacing = `${(ghosted.letterSpacing || 0) * 0.55}px`;
    ctx.fillStyle = "rgba(63,198,255,0.48)";
    const baselineAlign = typeBaseline === "hanging" ? "top" : typeBaseline === "middle" ? "middle" : "alphabetic";
    ctx.textBaseline = baselineAlign;
    const sampleText = ((node.text || "Type").replace(/\s+/g, " ").trim().slice(0, 18)) || "Aa";
    const textY = typeBaseline === "hanging" ? y - previewSize * 0.72 : typeBaseline === "middle" ? y : y;
    ctx.fillText(sampleText, left + 3, textY);
    ctx.restore();
  }, [node, typeGhost, ghosted.fontSize, ghosted.lineHeight, ghosted.letterSpacing, ghosted.fontWeight, ghosted.fontFamily, showPerGlyphTicks, showWeightTickThickness, showGlyphDensityScale, glyphDensityScaleFactor, reverseTypeLeading, typeBaseline]);

  return (
    <div className="mt-2">
      <div className="mb-1 flex items-center justify-between gap-1">
        <div className="text-[8px] text-ink-dim" title="Rhythm strip. Optical size ticks appear when optical size is locked (height scales with opsz / size, absolute font size, and font weight). Tick asymmetry responds to type baseline (alphabetic longer upper, hanging longer lower, middle balanced) and reverse leading. Left/right ticks and center bridge align to measured sample text bounds; intermediate ticks use average advance density matching the canvas, densify or space with tracking, and scale density more deeply with absolute font size (larger type spaces intermediate marks more noticeably further via stronger sizeDensityFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick thickness also scales more deeply with absolute font size (larger type thickens the marks more noticeably further via stronger sizeThicknessFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking thickens the marks more noticeably further via stronger trackingThicknessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser thins them more). Intermediate tick opacity also scales more deeply with absolute font size (larger type raises the marks more noticeably further via stronger sizeOpacityFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking raises the marks more noticeably via stronger trackingOpacityFactor with wider range; looser lowers them more). Intermediate tick color also scales more deeply with absolute font size (larger type warms the phosphor more noticeably further via stronger sizeColorFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking warms the marks more noticeably via stronger trackingColorFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser cools them more). Intermediate tick lightness also scales more deeply with absolute font size (larger type lifts the marks more noticeably further via stronger sizeLightnessFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking lifts the marks more noticeably further via stronger trackingLightnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more). Intermediate tick saturation also scales more deeply with absolute font size (larger type saturates the phosphor more noticeably further via stronger sizeSaturationFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking saturates the marks more noticeably further via stronger trackingSaturationFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser desaturates them more). Intermediate tick contrast also scales more deeply with absolute font size (larger type raises the mark contrast more noticeably further via stronger sizeContrastFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking raises the mark contrast more noticeably further via stronger trackingContrastFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more). Intermediate tick sharpness also scales more deeply with absolute font size (larger type hardens the edge definition more noticeably further via stronger sizeSharpnessFactor with wider range 0.55–1.85 and higher exponent 0.55) and with tracking (tighter tracking hardens the edges more noticeably via stronger trackingSharpnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser softens them more). Intermediate tick glow also scales more deeply with absolute font size (larger type blooms the marks more noticeably further via stronger sizeGlowFactor with wider range 0.55–1.85 and higher exponent 0.55, multi-layer soft outer phosphor halo) and with tracking (tighter tracking blooms the marks more noticeably further via stronger trackingGlowFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces glow more). Intermediate tick blur also responds more deeply to absolute font size (larger type softens the marks more noticeably further via stronger sizeBlurFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking softens the marks more noticeably further via stronger trackingBlurFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces blur more). Intermediate tick height/size also responds more deeply to absolute font size (larger type raises the marks more noticeably further via stronger sizeHeightFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (looser tracking lifts the marks more noticeably via stronger trackingHeightFactor with wider range 0.55–1.85 and higher coefficient 0.68; tighter compresses them more). Optical marks thicken and raise with heavier weights and larger sizes. Intermediate tick density also responds more deeply to tracking (looser tracking spaces the marks more noticeably via stronger trackingDensityFactor with wider range 0.55–1.85 and higher coefficient 0.68; tighter densifies them more).">Rhythm</div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={cn(
              "h-5 rounded-[4px] px-1.5 text-[7px] tabular-nums",
              showWeightTickThickness ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
            )}
            aria-pressed={showWeightTickThickness}
            title="Scale rhythm tick thickness and height with font weight while scrubbing weight"
            onClick={() => setShowWeightTickThickness(!showWeightTickThickness)}
          >
            Wt
          </button>
          <button
            type="button"
            className={cn(
              "h-5 rounded-[4px] px-1.5 text-[7px] tabular-nums",
              showGlyphDensityScale ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
            )}
            aria-pressed={showGlyphDensityScale}
            title="Scale rhythm density marks with font size (denser for larger type) on canvas and strip. Factor slider multiplies the densification (Arrow keys while focused; Shift for larger nudge). Exact number and density preview thumbnail beside the slider. Scrub the factor to preview density ghosts live on the canvas. Hover the thumbnail to preview density ghosts on the canvas. Double-click the slider or thumbnail to reset the factor to 1."
            onClick={() => setShowGlyphDensityScale(!showGlyphDensityScale)}
          >
            Den
          </button>
          {showGlyphDensityScale && (
            <>
              <input
                type="range"
                min={0.4}
                max={2.5}
                step={0.05}
                value={glyphDensityScaleFactor}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setGlyphDensityScaleFactor(next);
                  // Live canvas density preview while scrubbing the factor
                  if (!useDesign.getState().typeGhost) {
                    useDesign.getState().setTypeGhost({ fontSize: node.fontSize });
                  }
                }}
                onPointerUp={() => {
                  const g = useDesign.getState().typeGhost;
                  if (g && g.fontSize === node.fontSize && g.letterSpacing == null && g.lineHeight == null && g.fontWeight == null) {
                    useDesign.getState().setTypeGhost(null);
                  }
                }}
                onBlur={() => {
                  const g = useDesign.getState().typeGhost;
                  if (g && g.fontSize === node.fontSize && g.letterSpacing == null && g.lineHeight == null && g.fontWeight == null) {
                    useDesign.getState().setTypeGhost(null);
                  }
                }}
                onDoubleClick={() => {
                  setGlyphDensityScaleFactor(1);
                  const g = useDesign.getState().typeGhost;
                  if (g && g.fontSize === node.fontSize && g.letterSpacing == null && g.lineHeight == null && g.fontWeight == null) {
                    useDesign.getState().setTypeGhost(null);
                  }
                }}
                onKeyDown={(e) => {
                  const special = nextFromRangeKey(e, glyphDensityScaleFactor, 0.4, 2.5, 0.05);
                  if (special != null) {
                    setGlyphDensityScaleFactor(special);
                    if (!useDesign.getState().typeGhost) {
                      useDesign.getState().setTypeGhost({ fontSize: node.fontSize });
                    }
                    return;
                  }
                  const dir =
                    e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 :
                    e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
                  if (dir === 0) return;
                  e.preventDefault();
                  const step = e.shiftKey ? 0.25 : 0.05;
                  const next = Math.min(2.5, Math.max(0.4, glyphDensityScaleFactor + dir * step));
                  setGlyphDensityScaleFactor(next);
                  if (!useDesign.getState().typeGhost) {
                    useDesign.getState().setTypeGhost({ fontSize: node.fontSize });
                  }
                }}
                className="h-1 w-12 cursor-pointer accent-phosphor"
                title={`Density factor ×${glyphDensityScaleFactor.toFixed(2)} (higher = denser). Arrow keys nudge (Shift for larger). Exact number beside. Scrub to preview density ghosts live on the canvas. Double-click to reset to 1.`}
                aria-label="Density scale factor"
              />
              <NumField
                value={glyphDensityScaleFactor}
                min={0.4}
                max={2.5}
                aria-label="Density scale factor exact"
                className="h-5 w-9 shrink-0 rounded-[4px] border border-border/70 bg-surface/40 px-0.5 text-center font-mono text-[7px] tabular-nums text-phosphor"
                onCommit={(n) => setGlyphDensityScaleFactor(n)}
              />
              <DensityFactorThumb
                factor={glyphDensityScaleFactor}
                onHoverStart={() => {
                  if (useDesign.getState().typeGhost) return;
                  useDesign.getState().setTypeGhost({ fontSize: node.fontSize });
                }}
                onHoverEnd={() => {
                  const g = useDesign.getState().typeGhost;
                  if (g && g.fontSize === node.fontSize && g.letterSpacing == null && g.lineHeight == null && g.fontWeight == null) {
                    useDesign.getState().setTypeGhost(null);
                  }
                }}
                onDoubleClick={() => {
                  setGlyphDensityScaleFactor(1);
                  const g = useDesign.getState().typeGhost;
                  if (g && g.fontSize === node.fontSize && g.letterSpacing == null && g.lineHeight == null && g.fontWeight == null) {
                    useDesign.getState().setTypeGhost(null);
                  }
                }}
              />
            </>
          )}
          <button
            type="button"
            className={cn(
              "h-5 rounded-[4px] px-1.5 text-[7px] tabular-nums",
              showPerGlyphTicks ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
            )}
            aria-pressed={showPerGlyphTicks}
            title="Show per-glyph ticks on the canvas and rhythm strip (independent of line length)"
            onClick={() => setShowPerGlyphTicks(!showPerGlyphTicks)}
          >
            Glyph
          </button>
          <button
            type="button"
            className={cn(
              "h-5 rounded-[4px] px-1.5 text-[7px] tabular-nums",
              reverseTypeLeading ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
            )}
            aria-pressed={reverseTypeLeading}
            title="Reverse leading direction: stack rhythm baselines from the bottom of the text box (first line at bottom). Ticks in the strip flip to match."
            onClick={() => setReverseTypeLeading(!reverseTypeLeading)}
          >
            Rev
          </button>
          {(["hanging", "alphabetic", "middle"] as const).map((b) => (
            <button
              key={b}
              type="button"
              className={cn(
                "h-5 rounded-[4px] px-1.5 text-[7px] tabular-nums",
                typeBaseline === b ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
              )}
              aria-pressed={typeBaseline === b}
              title={`Baseline alignment: ${b}. Changes how type sits relative to the line y (hanging ≈ top, alphabetic, middle). Rhythm ticks follow the chosen baseline. Shift+B cycles.`}
              onClick={() => {
                setTypeBaseline(b);
                setStudioStatus(`Type baseline: ${b === "hanging" ? "hanging" : b === "alphabetic" ? "alphabetic" : "middle"}`);
              }}
            >
              {b === "hanging" ? "Hng" : b === "alphabetic" ? "Alp" : "Mid"}
            </button>
          ))}
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="w-full max-w-[220px] rounded-[6px] border border-border/50 bg-ground/30"
        aria-hidden
      />
    </div>
  );
}

const FALLBACK_OPSZ = { tag: "opsz" as const, min: 6, max: 144, fallback: 14 };
const OPSZ_FALLBACK = FALLBACK_OPSZ;

export function TypeAxes({ node }: { node: TextNode }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const typeOpszStep = useDesign((s) => s.typeOpszStep);
  const typeWdthStep = useDesign((s) => s.typeWdthStep);
  const typeSlntStep = useDesign((s) => s.typeSlntStep);
  const typeGradStep = useDesign((s) => s.typeGradStep);
  const typeItalStep = useDesign((s) => s.typeItalStep);
  const typeSoftStep = useDesign((s) => s.typeSoftStep);
  const typeWonkStep = useDesign((s) => s.typeWonkStep);
  const opsz = faceAxis(node.fontFamily, "opsz") ?? OPSZ_FALLBACK;
  const wdth = faceAxis(node.fontFamily, "wdth");
  const slnt = faceAxis(node.fontFamily, "slnt");
  const ital = faceAxis(node.fontFamily, "ital");
  const grad = faceAxis(node.fontFamily, "GRAD");
  const soft = faceAxis(node.fontFamily, "SOFT");
  const wonk = faceAxis(node.fontFamily, "WONK");
  const opszValue = clampAxis(opsz, node.opticalSize, node.fontSize);
  const wdthValue = wdth ? clampAxis(wdth, node.fontWidth) : 0;
  const slntValue = slnt ? clampAxis(slnt, node.fontSlant) : 0;
  const italValue = ital ? clampAxis(ital, node.fontItalic) : 0;
  const gradValue = grad ? clampAxis(grad, node.fontGrade) : 0;
  const softValue = soft ? clampAxis(soft, node.fontSoft) : 0;
  const wonkValue = wonk ? clampAxis(wonk, node.fontWonk) : 0;
  const opszStep = typeOpszStep || 1;
  const wdthStep = typeWdthStep || 1;
  const slntStep = typeSlntStep || 0.1;
  const italStep = typeItalStep || 0.01;
  const gradStep = typeGradStep || 1;
  const softStep = typeSoftStep || 1;
  const wonkStep = typeWonkStep || 0.01;
  return (
    <>
      {
        <Field label={`Optical ${Math.round(opszValue * 10) / 10}${node.opticalSize == null ? " · auto" : ""}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={opsz.min}
              max={opsz.max}
              step={opszStep}
              aria-label="type optical size"
              value={opszValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { opticalSize: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("opsz")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("opsz")}
              onFocus={() => useDesign.getState().setAxisHoverTag("opsz")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "opsz") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "opsz") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, opszValue, opsz.min, opsz.max, opszStep);
                if (next != null) {
                  updateNodes([node.id], { opticalSize: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={opszValue} min={opsz.min} max={opsz.max} aria-label="type optical size" onCommit={(n) => updateNodes([node.id], { opticalSize: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type optical size by ${opszStep}`}
              aria-label={`Cycle type optical size by ${opszStep}`}
              onClick={() => {
                const next = Math.max(opsz.min, Math.min(opsz.max, Math.round((opszValue + opszStep) * 10) / 10));
                updateNodes([node.id], { opticalSize: next } as Partial<DesignNode>, true);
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
              value={opszStep}
              min={0.5}
              max={20}
              aria-label="type optical size step"
              onCommit={(v) => useDesign.getState().setTypeOpszStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type optical size step (0.5 / 1 / 2 / 5 / 10)"
              aria-label="Cycle type optical size step"
              onClick={() => useDesign.getState().cycleTypeOpszStep()}
            >
              ⟳
            </button>
          </div>
          <button type="button" className="mt-1 h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" title="Reset optical size to follow font size. Shift+O toggles auto/locked on selection." onClick={() => { useDesign.getState().commit(); const doc = useDesign.getState().doc; if (!doc) return; useDesign.setState({ doc: { ...doc, nodes: doc.nodes.map((n) => { if (n.id !== node.id || n.kind !== "text") return n; const next = { ...n }; delete next.opticalSize; return next; }) }, dirty: true }); }}>Auto from size</button>
        </Field>
      }
      {wdth && (
        <Field label={`Width ${Math.round(wdthValue * 10) / 10}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={wdth.min}
              max={wdth.max}
              step={wdthStep}
              aria-label="type width"
              value={wdthValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { fontWidth: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("wdth")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("wdth")}
              onFocus={() => useDesign.getState().setAxisHoverTag("wdth")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "wdth") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "wdth") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, wdthValue, wdth.min, wdth.max, wdthStep);
                if (next != null) {
                  updateNodes([node.id], { fontWidth: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={wdthValue} min={wdth.min} max={wdth.max} aria-label="type width" onCommit={(n) => updateNodes([node.id], { fontWidth: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type width by ${wdthStep}`}
              aria-label={`Cycle type width by ${wdthStep}`}
              onClick={() => {
                const next = Math.max(wdth.min, Math.min(wdth.max, Math.round((wdthValue + wdthStep) * 10) / 10));
                updateNodes([node.id], { fontWidth: next } as Partial<DesignNode>, true);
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
              value={wdthStep}
              min={0.5}
              max={25}
              aria-label="type width step"
              onCommit={(v) => useDesign.getState().setTypeWdthStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type width step (0.5 / 1 / 2 / 5 / 10)"
              aria-label="Cycle type width step"
              onClick={() => useDesign.getState().cycleTypeWdthStep()}
            >
              ⟳
            </button>
          </div>
        </Field>
      )}
      {slnt && (
        <Field label={`Slant ${Math.round(slntValue * 100) / 100}${node.fontSlant == null ? " · auto" : ""}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={slnt.min}
              max={slnt.max}
              step={slntStep}
              aria-label="type slant"
              value={slntValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { fontSlant: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("slnt")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("slnt")}
              onFocus={() => useDesign.getState().setAxisHoverTag("slnt")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "slnt") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "slnt") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, slntValue, slnt.min, slnt.max, slntStep);
                if (next != null) {
                  updateNodes([node.id], { fontSlant: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={slntValue} min={slnt.min} max={slnt.max} aria-label="type slant" onCommit={(n) => updateNodes([node.id], { fontSlant: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type slant by ${slntStep}`}
              aria-label={`Cycle type slant by ${slntStep}`}
              onClick={() => {
                const next = Math.max(slnt.min, Math.min(slnt.max, Math.round((slntValue + slntStep) * 100) / 100));
                updateNodes([node.id], { fontSlant: next } as Partial<DesignNode>, true);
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
              value={slntStep}
              min={0.05}
              max={5}
              aria-label="type slant step"
              onCommit={(v) => useDesign.getState().setTypeSlntStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type slant step (0.1 / 0.25 / 0.5 / 1 / 2)"
              aria-label="Cycle type slant step"
              onClick={() => useDesign.getState().cycleTypeSlntStep()}
            >
              ⟳
            </button>
          </div>
          <button type="button" className="mt-1 h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" title="Reset slant to upright (auto)." onClick={() => { useDesign.getState().commit(); const doc = useDesign.getState().doc; if (!doc) return; useDesign.setState({ doc: { ...doc, nodes: doc.nodes.map((n) => { if (n.id !== node.id || n.kind !== "text") return n; const next = { ...n }; delete next.fontSlant; return next; }) }, dirty: true }); }}>Upright</button>
        </Field>
      )}
      {ital && (
        <Field label={`Italic ${Math.round(italValue * 100) / 100}${node.fontItalic == null ? " · auto" : ""}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={ital.min}
              max={ital.max}
              step={italStep}
              aria-label="type italic"
              value={italValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { fontItalic: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("ital")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("ital")}
              onFocus={() => useDesign.getState().setAxisHoverTag("ital")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "ital") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "ital") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, italValue, ital.min, ital.max, italStep);
                if (next != null) {
                  updateNodes([node.id], { fontItalic: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={italValue} min={ital.min} max={ital.max} aria-label="type italic" onCommit={(n) => updateNodes([node.id], { fontItalic: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type italic by ${italStep}`}
              aria-label={`Cycle type italic by ${italStep}`}
              onClick={() => {
                const next = Math.max(ital.min, Math.min(ital.max, Math.round((italValue + italStep) * 100) / 100));
                updateNodes([node.id], { fontItalic: next } as Partial<DesignNode>, true);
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
              value={italStep}
              min={0.01}
              max={1}
              aria-label="type italic step"
              onCommit={(v) => useDesign.getState().setTypeItalStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type italic step (0.01 / 0.05 / 0.1 / 0.25 / 0.5)"
              aria-label="Cycle type italic step"
              onClick={() => useDesign.getState().cycleTypeItalStep()}
            >
              ⟳
            </button>
          </div>
          <button type="button" className="mt-1 h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" title="Reset italic to Roman (auto)." onClick={() => { useDesign.getState().commit(); const doc = useDesign.getState().doc; if (!doc) return; useDesign.setState({ doc: { ...doc, nodes: doc.nodes.map((n) => { if (n.id !== node.id || n.kind !== "text") return n; const next = { ...n }; delete next.fontItalic; return next; }) }, dirty: true }); }}>Roman</button>
        </Field>
      )}
      {grad && (
        <Field label={`Grade ${Math.round(gradValue * 10) / 10}${node.fontGrade == null ? " · auto" : ""}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={grad.min}
              max={grad.max}
              step={gradStep}
              aria-label="type grade"
              value={gradValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { fontGrade: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("GRAD")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("GRAD")}
              onFocus={() => useDesign.getState().setAxisHoverTag("GRAD")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "GRAD") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "GRAD") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, gradValue, grad.min, grad.max, gradStep);
                if (next != null) {
                  updateNodes([node.id], { fontGrade: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={gradValue} min={grad.min} max={grad.max} aria-label="type grade" onCommit={(n) => updateNodes([node.id], { fontGrade: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type grade by ${gradStep}`}
              aria-label={`Cycle type grade by ${gradStep}`}
              onClick={() => {
                const next = Math.max(grad.min, Math.min(grad.max, Math.round((gradValue + gradStep) * 10) / 10));
                updateNodes([node.id], { fontGrade: next } as Partial<DesignNode>, true);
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
              value={gradStep}
              min={0.5}
              max={100}
              aria-label="type grade step"
              onCommit={(v) => useDesign.getState().setTypeGradStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type grade step (1 / 5 / 10 / 25 / 50)"
              aria-label="Cycle type grade step"
              onClick={() => useDesign.getState().cycleTypeGradStep()}
            >
              ⟳
            </button>
          </div>
          <button type="button" className="mt-1 h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" title="Reset grade to default (auto)." onClick={() => { useDesign.getState().commit(); const doc = useDesign.getState().doc; if (!doc) return; useDesign.setState({ doc: { ...doc, nodes: doc.nodes.map((n) => { if (n.id !== node.id || n.kind !== "text") return n; const next = { ...n }; delete next.fontGrade; return next; }) }, dirty: true }); }}>Default</button>
        </Field>
      )}
      {soft && (
        <Field label={`Softness ${Math.round(softValue * 10) / 10}${node.fontSoft == null ? " · auto" : ""}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={soft.min}
              max={soft.max}
              step={softStep}
              aria-label="type softness"
              value={softValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { fontSoft: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("SOFT")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("SOFT")}
              onFocus={() => useDesign.getState().setAxisHoverTag("SOFT")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "SOFT") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "SOFT") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, softValue, soft.min, soft.max, softStep);
                if (next != null) {
                  updateNodes([node.id], { fontSoft: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={softValue} min={soft.min} max={soft.max} aria-label="type softness" onCommit={(n) => updateNodes([node.id], { fontSoft: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type softness by ${softStep}`}
              aria-label={`Cycle type softness by ${softStep}`}
              onClick={() => {
                const next = Math.max(soft.min, Math.min(soft.max, Math.round((softValue + softStep) * 10) / 10));
                updateNodes([node.id], { fontSoft: next } as Partial<DesignNode>, true);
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
              value={softStep}
              min={0.5}
              max={25}
              aria-label="type softness step"
              onCommit={(v) => useDesign.getState().setTypeSoftStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type softness step (0.5 / 1 / 2 / 5 / 10)"
              aria-label="Cycle type softness step"
              onClick={() => useDesign.getState().cycleTypeSoftStep()}
            >
              ⟳
            </button>
          </div>
          <button type="button" className="mt-1 h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" title="Reset softness to sharp (auto)." onClick={() => { useDesign.getState().commit(); const doc = useDesign.getState().doc; if (!doc) return; useDesign.setState({ doc: { ...doc, nodes: doc.nodes.map((n) => { if (n.id !== node.id || n.kind !== "text") return n; const next = { ...n }; delete next.fontSoft; return next; }) }, dirty: true }); }}>Sharp</button>
        </Field>
      )}
      {wonk && (
        <Field label={`Wonk ${Math.round(wonkValue * 100) / 100}${node.fontWonk == null ? " · auto" : ""}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={wonk.min}
              max={wonk.max}
              step={wonkStep}
              aria-label="type wonk"
              value={wonkValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateNodes([node.id], { fontWonk: next } as Partial<DesignNode>);
              }}
              onPointerDown={() => useDesign.getState().setAxisScrubTag("WONK")}
              onPointerUp={() => { useDesign.getState().setAxisScrubTag(null); useDesign.getState().commit(); }}
              onPointerCancel={() => useDesign.getState().setAxisScrubTag(null)}
              onLostPointerCapture={() => useDesign.getState().setAxisScrubTag(null)}
              onMouseEnter={() => useDesign.getState().setAxisHoverTag("WONK")}
              onFocus={() => useDesign.getState().setAxisHoverTag("WONK")}
              onMouseLeave={() => { if (useDesign.getState().axisScrubTag !== "WONK") useDesign.getState().setAxisHoverTag(null); }}
              onBlur={() => { if (useDesign.getState().axisScrubTag !== "WONK") useDesign.getState().setAxisHoverTag(null); }}
              onKeyDown={(e) => {
                const next = nextFromRangeKey(e, wonkValue, wonk.min, wonk.max, wonkStep);
                if (next != null) {
                  updateNodes([node.id], { fontWonk: next } as Partial<DesignNode>);
                }
              }}
            />
            <NumField className="field w-9 text-[7px] font-mono" value={wonkValue} min={wonk.min} max={wonk.max} aria-label="type wonk" onCommit={(n) => updateNodes([node.id], { fontWonk: n } as Partial<DesignNode>, true)} />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle type wonk by ${wonkStep}`}
              aria-label={`Cycle type wonk by ${wonkStep}`}
              onClick={() => {
                const next = Math.max(wonk.min, Math.min(wonk.max, Math.round((wonkValue + wonkStep) * 100) / 100));
                updateNodes([node.id], { fontWonk: next } as Partial<DesignNode>, true);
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
              value={wonkStep}
              min={0.01}
              max={1}
              aria-label="type wonk step"
              onCommit={(v) => useDesign.getState().setTypeWonkStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle type wonk step (0.01 / 0.05 / 0.1 / 0.25 / 0.5)"
              aria-label="Cycle type wonk step"
              onClick={() => useDesign.getState().cycleTypeWonkStep()}
            >
              ⟳
            </button>
          </div>
          <button type="button" className="mt-1 h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" title="Reset wonk to unwonk (auto)." onClick={() => { useDesign.getState().commit(); const doc = useDesign.getState().doc; if (!doc) return; useDesign.setState({ doc: { ...doc, nodes: doc.nodes.map((n) => { if (n.id !== node.id || n.kind !== "text") return n; const next = { ...n }; delete next.fontWonk; return next; }) }, dirty: true }); }}>Unwonk</button>
        </Field>
      )}
    </>
  );
}

export function ContrastMeter({ node }: { node: TextNode }) {
  const doc = useDesign((s) => s.doc);
  const brand = useDesign((s) => s.brand);
  if (!doc) return null;
  const ink = solidHex(node.fill, "#d9f5e3");
  const ground = solidHex(doc.artboard.background, "#0a0d0c");
  const ratio = contrastRatio(ink, ground);
  const large = node.fontSize >= 24 || (node.fontSize >= 18 && node.fontWeight >= 700);
  const level = ratio == null ? "fail" : wcagLevel(ratio, large);
  const suggested = bestInk(ground, brand.colors.map((c) => c.hex));
  return (
    <div className="flex items-center justify-between gap-1 text-[8px] text-ink-dim">
      <span>Contrast {ratio == null ? "\u2014" : ratio.toFixed(1)} \u00b7 {level.toUpperCase()}</span>
      {level === "fail" && (
        <button type="button" className="text-phosphor" onClick={() => useDesign.getState().updateNodes([node.id], { fill: suggested } as Partial<DesignNode>, true)}>Fix ink</button>
      )}
    </div>
  );
}

export function LinkedRow({ nodeId, linkId }: { nodeId: string; linkId?: string }) {
  const unlinkSelected = useDesign((s) => s.unlinkSelected);
  const duplicateLinked = useDesign((s) => s.duplicateLinked);
  const select = useDesign((s) => s.select);
  const doc = useDesign((s) => s.doc);
  const siblings = (doc?.nodes ?? []).filter((n) => linkId && n.linkId === linkId);
  return (
    <div className="flex items-center justify-between gap-1 text-[8px] text-ink-dim">
      <span>{linkId ? `Linked \u00b7 ${siblings.length}` : "Standalone"}</span>
      <div className="flex gap-1">
        {linkId && siblings.length > 1 && (
          <button type="button" className="h-5 rounded-[6px] border border-border px-1.5 text-[7px] hover:border-phosphor hover:text-ink" onClick={() => select(siblings.map((n) => n.id))}>Select all</button>
        )}
        {linkId ? (
          <button type="button" className="h-5 rounded-[6px] border border-border px-1.5 text-[7px] hover:border-phosphor hover:text-ink" onClick={() => { select([nodeId]); unlinkSelected(); }}>Unlink</button>
        ) : (
          <button type="button" className="h-5 rounded-[6px] border border-border px-1.5 text-[7px] hover:border-phosphor hover:text-ink" onClick={() => { select([nodeId]); duplicateLinked(); }}>Instance</button>
        )}
      </div>
    </div>
  );
}

export function HotspotField({ node }: { node: DesignNode }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const index = useDesign((s) => s.index);
  const doc = useDesign((s) => s.doc);
  const pages = index.filter((p) => p.id !== doc?.id);
  return (
    <Field label="Hotspot">
      <input className="field" placeholder="https:// or pick a page" value={node.href ?? ""} onChange={(e) => updateNodes([node.id], { href: e.target.value || undefined }, true)} />
      {pages.length > 0 && (
        <select className="field mt-1" value={node.href?.startsWith("doc:") ? node.href : ""} onChange={(e) => updateNodes([node.id], { href: e.target.value || undefined }, true)}>
          <option value="">Page link</option>
          {pages.map((p) => (<option key={p.id} value={`doc:${p.id}`}>{p.name}</option>))}
        </select>
      )}
    </Field>
  );
}

function OnPathControls({ node }: { node: TextNode }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const doc = useDesign((s) => s.doc);
  const selection = useDesign((s) => s.selection);
  const paths = (doc?.nodes ?? []).filter((n): n is import("@/lib/design/types").PathNode => n.kind === "path" && n.points.length >= 2);
  const selectedPath = paths.find((p) => selection.includes(p.id));
  const attached = paths.find((p) => p.id === node.onPathId);

  return (
    <Field label="On path">
      <div className="flex flex-col gap-1">
        {attached ? (
          <div className="flex items-center gap-1 text-[7px] text-ink-dim">
            <span className="truncate flex-1">Following {attached.name || "path"}</span>
            <button
              type="button"
              className="h-5 shrink-0 rounded-[6px] border border-border px-1.5 hover:border-phosphor hover:text-ink"
              onClick={() => { updateNodes([node.id], { onPathId: undefined, pathOffset: undefined, pathEndOffset: undefined, pathSideOffset: undefined, pathBaselineShift: undefined, pathBaselineVar: undefined, pathBaselineOpacityVar: undefined, pathCharRotation: undefined, pathCharRotationVar: undefined, pathCharScale: undefined, pathCharScaleVar: undefined, pathOpacityVar: undefined, pathTrackingVar: undefined, pathColorVar: undefined, pathColorFreq: undefined, pathStrokeVar: undefined, pathStrokeFreq: undefined, pathStrokeWidthVar: undefined, pathStrokeOpacityVar: undefined, pathReverse: undefined, pathAlign: undefined, pathVAlign: undefined, pathDensity: undefined, pathLeading: undefined, pathOptical: undefined, pathOpticalStrength: undefined, pathKernOverrides: undefined } as Partial<DesignNode>, true); setStudioStatus("Text detached from path"); }}
            >
              Detach
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink disabled:opacity-40"
            disabled={!selectedPath}
            title={selectedPath ? `Attach to ${selectedPath.name || "selected path"}` : "Select a path first"}
            onClick={() => {
              if (!selectedPath) return;
              updateNodes([node.id], { onPathId: selectedPath.id, pathOffset: 0 } as Partial<DesignNode>, true);
              setStudioStatus(`Text → ${selectedPath.name || "path"}`);
            }}
          >
            {selectedPath ? `Attach to ${selectedPath.name || "path"}` : "Select a path to attach"}
          </button>
        )}
        {node.onPathId && (
          <>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Offset</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathOffset ?? 0}
                min={-2000}
                max={2000}
                aria-label="path offset"
                onCommit={(n) => updateNodes([node.id], { pathOffset: n } as Partial<DesignNode>, true)}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">End</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathEndOffset ?? 0}
                min={0}
                max={4000}
                aria-label="path end offset"
                onCommit={(n) => updateNodes([node.id], { pathEndOffset: n > 0 ? n : undefined } as Partial<DesignNode>, true)}
              />
            </div>
            {attached && (
              <div className="flex items-center gap-1 text-[7px] text-ink-dim font-mono">
                <span className="flex-1">
                  {(() => {
                    const total = Math.round(pathLength(attached));
                    const start = node.pathOffset ?? 0;
                    const end = node.pathEndOffset;
                    const range = end != null && end > start + 4 ? Math.round(end - start) : "auto";
                    return `Range ${range} / ${total}`;
                  })()}
                </span>
                <button
                  type="button"
                  className="h-5 shrink-0 rounded-[6px] border border-border px-1.5 hover:border-phosphor hover:text-ink"
                  title="Fit end offset to natural text length"
                  onClick={() => {
                    if (!attached) return;
                    const canvas = document.createElement("canvas");
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return;
                    ctx.font = `${node.fontWeight || 400} ${node.fontSize}px ${node.fontFamily || "Outfit"}`;
                    const text = node.uppercase ? node.text.toUpperCase() : node.text;
                    const chars = [...text].filter((ch) => ch !== "\n");
                    if (!chars.length) return;
                    const widths = chars.map((ch) => ctx.measureText(ch).width);
                    const natural = widths.reduce((a, b) => a + b, 0);
                    const spacing = node.letterSpacing || 0;
                    const needed = natural + spacing * Math.max(0, chars.length - 1);
                    const start = Math.max(0, node.pathOffset ?? 0);
                    const total = pathLength(attached);
                    const end = Math.min(total, start + Math.max(needed, 8));
                    updateNodes([node.id], { pathEndOffset: end } as Partial<DesignNode>, true);
                    setStudioStatus(`Fit to path · ${Math.round(end - start)} of ${Math.round(total)}`);
                  }}
                >
                  Fit
                </button>
              </div>
            )}
            {attached && node.pathEndOffset != null && node.pathEndOffset > (node.pathOffset ?? 0) + 4 && (
              <div className="flex items-center gap-1 text-[7px] text-ink-dim font-mono">
                <span className="flex-1">
                  {(() => {
                    const canvas = document.createElement("canvas");
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return "Tracking —";
                    ctx.font = `${node.fontWeight || 400} ${node.fontSize}px ${node.fontFamily || "Outfit"}`;
                    const text = node.uppercase ? node.text.toUpperCase() : node.text;
                    const chars = [...text].filter((ch) => ch !== "\n");
                    if (chars.length < 2) return "Tracking 0";
                    const widths = chars.map((ch) => ctx.measureText(ch).width);
                    const natural = widths.reduce((a, b) => a + b, 0);
                    const start = node.pathOffset ?? 0;
                    const available = node.pathEndOffset! - start;
                    const gaps = chars.length - 1;
                    const effective = (available - natural) / gaps;
                    return `Tracking ${effective.toFixed(1)}`;
                  })()}
                </span>
                <button
                  type="button"
                  className="h-5 shrink-0 rounded-[6px] border border-border px-1.5 hover:border-phosphor hover:text-ink"
                  title="Bake the fitted tracking into letter-spacing and clear the range"
                  onClick={() => {
                    if (!attached) return;
                    const canvas = document.createElement("canvas");
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return;
                    ctx.font = `${node.fontWeight || 400} ${node.fontSize}px ${node.fontFamily || "Outfit"}`;
                    const text = node.uppercase ? node.text.toUpperCase() : node.text;
                    const chars = [...text].filter((ch) => ch !== "\n");
                    if (chars.length < 2) {
                      updateNodes([node.id], { letterSpacing: 0, pathEndOffset: undefined } as Partial<DesignNode>, true);
                      setStudioStatus("Tracking baked · 0");
                      return;
                    }
                    const widths = chars.map((ch) => ctx.measureText(ch).width);
                    const natural = widths.reduce((a, b) => a + b, 0);
                    const start = node.pathOffset ?? 0;
                    const available = node.pathEndOffset! - start;
                    const gaps = chars.length - 1;
                    const effective = (available - natural) / gaps;
                    updateNodes([node.id], { letterSpacing: Math.round(effective * 10) / 10, pathEndOffset: undefined } as Partial<DesignNode>, true);
                    setStudioStatus(`Tracking baked · ${effective.toFixed(1)}`);
                  }}
                >
                  Bake
                </button>
              </div>
            )}
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Align</span>
              {(["start", "center", "end"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={cn(
                    "h-5 flex-1 rounded-[6px] border px-1 text-[7px] capitalize hover:border-phosphor hover:text-ink",
                    (node.pathAlign ?? "start") === a
                      ? "border-phosphor bg-phosphor/15 text-phosphor-ink"
                      : "border-border text-ink-dim",
                  )}
                  title={`Align text to ${a} of the path range`}
                  onClick={() => {
                    const next = a === "start" ? undefined : a;
                    updateNodes([node.id], { pathAlign: next } as Partial<DesignNode>, true);
                    setStudioStatus(`Path align · ${a}`);
                  }}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Vertical</span>
              {(["top", "middle", "bottom"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={cn(
                    "h-5 flex-1 rounded-[6px] border px-1 text-[7px] capitalize hover:border-phosphor hover:text-ink",
                    (node.pathVAlign ?? "middle") === a
                      ? "border-phosphor bg-phosphor/15 text-phosphor-ink"
                      : "border-border text-ink-dim",
                  )}
                  title={`Align text ${a} relative to the path (font metrics)`}
                  onClick={() => {
                    const next = a === "middle" ? undefined : a;
                    updateNodes([node.id], { pathVAlign: next } as Partial<DesignNode>, true);
                    setStudioStatus(`Path vertical · ${a}`);
                  }}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Side</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathSideOffset ?? 0}
                min={-400}
                max={400}
                aria-label="path side offset"
                onCommit={(n) => updateNodes([node.id], { pathSideOffset: n } as Partial<DesignNode>, true)}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Baseline</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathBaselineShift ?? 0}
                min={-200}
                max={200}
                aria-label="path baseline shift"
                onCommit={(n) => {
                  updateNodes([node.id], { pathBaselineShift: n === 0 ? undefined : n } as Partial<DesignNode>, true);
                  setStudioStatus(n === 0 ? "Baseline shift cleared" : `Baseline shift · ${n}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                title="Set path end offset so text fits at natural width from current start (no stretch)"
                onClick={() => {
                  const canvas = document.createElement("canvas");
                  const ctx = canvas.getContext("2d");
                  if (!ctx) return;
                  ctx.font = `${node.fontWeight || 400} ${node.fontSize}px ${node.fontFamily || "Outfit"}`;
                  const text = node.uppercase ? node.text.toUpperCase() : node.text;
                  const chars = [...text].filter((ch) => ch !== "\n");
                  if (chars.length === 0) return;
                  const widths = chars.map((ch) => ctx.measureText(ch).width);
                  const natural = widths.reduce((a, b) => a + b, 0);
                  const spacing = node.letterSpacing || 0;
                  const available = natural + spacing * Math.max(0, chars.length - 1);
                  const start = node.pathOffset ?? 0;
                  const end = Math.round((start + available) * 10) / 10;
                  updateNodes([node.id], { pathEndOffset: end } as Partial<DesignNode>, true);
                  setStudioStatus(`Fitted natural · ${available.toFixed(1)} px`);
                }}
              >
                Fit natural
              </button>
              <button
                type="button"
                className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                title="Center the natural text length on the full path"
                onClick={() => {
                  if (!attached) return;
                  const canvas = document.createElement("canvas");
                  const ctx = canvas.getContext("2d");
                  if (!ctx) return;
                  ctx.font = `${node.fontWeight || 400} ${node.fontSize}px ${node.fontFamily || "Outfit"}`;
                  const text = node.uppercase ? node.text.toUpperCase() : node.text;
                  const chars = [...text].filter((ch) => ch !== "\n");
                  if (chars.length === 0) return;
                  const widths = chars.map((ch) => ctx.measureText(ch).width);
                  const natural = widths.reduce((a, b) => a + b, 0);
                  const spacing = node.letterSpacing || 0;
                  const textLen = natural + spacing * Math.max(0, chars.length - 1);
                  const total = pathLength(attached);
                  if (textLen >= total) {
                    updateNodes([node.id], { pathOffset: 0, pathEndOffset: total } as Partial<DesignNode>, true);
                    setStudioStatus("Text longer than path · fitted full");
                    return;
                  }
                  const start = Math.round(((total - textLen) / 2) * 10) / 10;
                  const end = Math.round((start + textLen) * 10) / 10;
                  updateNodes([node.id], { pathOffset: start, pathEndOffset: end, pathAlign: undefined } as Partial<DesignNode>, true);
                  setStudioStatus(`Centered · ${textLen.toFixed(1)} px on ${total.toFixed(0)}`);
                }}
              >
                Center
              </button>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Base Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathBaselineVar ?? 0}
                min={0}
                max={80}
                aria-label="path baseline variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.5 ? undefined : n;
                  updateNodes([node.id], { pathBaselineVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Baseline variation cleared" : `Baseline variation · ${next.toFixed(0)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Base Op Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathBaselineOpacityVar ?? 0}
                min={0}
                max={1}
                aria-label="path baseline opacity variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathBaselineOpacityVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Baseline opacity variation cleared" : `Baseline opacity variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Rotate</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathCharRotation ?? 0}
                min={-180}
                max={180}
                aria-label="path character rotation"
                onCommit={(n) => {
                  updateNodes([node.id], { pathCharRotation: n === 0 ? undefined : n } as Partial<DesignNode>, true);
                  setStudioStatus(n === 0 ? "Character rotation cleared" : `Character rotation · ${n}°`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Rot Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathCharRotationVar ?? 0}
                min={0}
                max={90}
                aria-label="path character rotation variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.5 ? undefined : n;
                  updateNodes([node.id], { pathCharRotationVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Rotation variation cleared" : `Rotation variation · ${next.toFixed(0)}°`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Scale</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathCharScale ?? 1}
                min={0.2}
                max={4}
                aria-label="path character scale"
                onCommit={(n) => {
                  const next = Math.abs(n - 1) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathCharScale: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Character scale cleared" : `Character scale · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathCharScaleVar ?? 0}
                min={0}
                max={1.5}
                aria-label="path character scale variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathCharScaleVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Scale variation cleared" : `Scale variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Op Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathOpacityVar ?? 0}
                min={0}
                max={1}
                aria-label="path opacity variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathOpacityVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Opacity variation cleared" : `Opacity variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Track Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathTrackingVar ?? 0}
                min={0}
                max={40}
                aria-label="path tracking variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.5 ? undefined : n;
                  updateNodes([node.id], { pathTrackingVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Tracking variation cleared" : `Tracking variation · ${next.toFixed(0)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Color Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathColorVar ?? 0}
                min={0}
                max={1}
                aria-label="path color variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathColorVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Color variation cleared" : `Color variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Color Freq</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathColorFreq ?? 0.65}
                min={0.1}
                max={3}
                aria-label="path color frequency"
                onCommit={(n) => {
                  const next = Math.abs(n - 0.65) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathColorFreq: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Color frequency cleared" : `Color frequency · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Stroke Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathStrokeVar ?? 0}
                min={0}
                max={1}
                aria-label="path stroke variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathStrokeVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Stroke variation cleared" : `Stroke variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Stroke Freq</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathStrokeFreq ?? (node.pathColorFreq ?? 0.65)}
                min={0.1}
                max={3}
                aria-label="path stroke frequency"
                onCommit={(n) => {
                  const def = node.pathColorFreq ?? 0.65;
                  const next = Math.abs(n - def) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathStrokeFreq: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Stroke frequency cleared" : `Stroke frequency · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Stroke W Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathStrokeWidthVar ?? 0}
                min={0}
                max={1.5}
                aria-label="path stroke width variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathStrokeWidthVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Stroke width variation cleared" : `Stroke width variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Stroke Op Var</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathStrokeOpacityVar ?? 0}
                min={0}
                max={1}
                aria-label="path stroke opacity variation"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathStrokeOpacityVar: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Stroke opacity variation cleared" : `Stroke opacity variation · ${next.toFixed(2)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Density</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathDensity ?? 1}
                min={0.2}
                max={4}
                
                // step handled by field

                aria-label="path density"
                onCommit={(n) => {
                  const next = Math.abs(n - 1) < 0.01 ? undefined : n;
                  updateNodes([node.id], { pathDensity: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Density cleared" : `Density · ${next.toFixed(1)}`);
                }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[7px] text-ink-dim">Leading</span>
              <NumField
                className="field w-12 text-[7px] font-mono"
                value={node.pathLeading ?? 0}
                min={-50}
                max={100}
                aria-label="path leading"
                onCommit={(n) => {
                  const next = Math.abs(n) < 0.1 ? undefined : n;
                  updateNodes([node.id], { pathLeading: next } as Partial<DesignNode>, true);
                  setStudioStatus(next == null ? "Leading cleared" : `Leading · ${next}`);
                }}
              />
            </div>
            <button
              type="button"
              className={cn(
                "h-5 rounded-[6px] border px-1.5 text-[7px]",
                node.pathOptical
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:border-phosphor hover:text-ink",
              )}
              title="Apply simple optical kerning adjustments for common pairs"
              onClick={() => {
                const next = !node.pathOptical;
                updateNodes([node.id], { pathOptical: next || undefined, pathOpticalStrength: next ? node.pathOpticalStrength : undefined } as Partial<DesignNode>, true);
                setStudioStatus(next ? "Optical spacing on" : "Optical spacing off");
              }}
            >
              Optical spacing
            </button>
            {node.pathOptical && (
              <div className="flex items-center gap-1">
                <span className="text-[7px] text-ink-dim">Strength</span>
                <NumField
                  className="field w-12 text-[7px] font-mono"
                  value={node.pathOpticalStrength ?? 1}
                  min={0}
                  max={3}
                  aria-label="optical strength"
                  onCommit={(n) => {
                    const next = Math.abs(n - 1) < 0.05 ? undefined : n;
                    updateNodes([node.id], { pathOpticalStrength: next } as Partial<DesignNode>, true);
                    setStudioStatus(next == null ? "Optical strength cleared" : `Optical strength · ${next.toFixed(1)}`);
                  }}
                />
              </div>
            )}
            {node.pathOptical && (() => {
              const raw = node.uppercase ? node.text.toUpperCase() : node.text;
              const text = raw.replace(/\n/g, "");
              const pairs = new Set<string>();
              for (let i = 0; i < text.length - 1; i++) {
                const p = (text[i]! + text[i + 1]!).toUpperCase();
                if (/^[A-Z]{2}$/.test(p)) pairs.add(p);
              }
              const list = Array.from(pairs).slice(0, 10);
              if (!list.length) return null;
              const overrides = node.pathKernOverrides ?? {};
              const OPTICAL: Record<string, number> = {
                AV: -0.18, AW: -0.14, AY: -0.12, FA: -0.12, FO: -0.04, PA: -0.10, PO: -0.05,
                TA: -0.12, TO: -0.08, TY: -0.07, VA: -0.16, VO: -0.06, WA: -0.12, WO: -0.05,
                YA: -0.12, YO: -0.08, AT: -0.10, OT: -0.04, WE: -0.06, LT: -0.05, LY: -0.06,
                RT: -0.04, RY: -0.05, TT: -0.03, VV: -0.14, WW: -0.10, YY: -0.08,
              };
              return (
                <div className="mt-1 flex flex-col gap-0.5 rounded border border-phosphor/30 bg-phosphor/5 p-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[7px] text-phosphor">Pairs</span>
                    {Object.keys(overrides).length > 0 && (
                      <button
                        type="button"
                        className="text-[6px] text-ink-dim hover:text-phosphor"
                        onClick={() => {
                          updateNodes([node.id], { pathKernOverrides: undefined } as Partial<DesignNode>, true);
                          setStudioStatus("Kern overrides cleared");
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {list.map((pair) => {
                    const base = overrides[pair] ?? OPTICAL[pair] ?? 0;
                    const isOverride = pair in overrides;
                    return (
                      <div key={pair} className="flex items-center gap-1">
                        <span className={cn("w-6 font-mono text-[7px]", isOverride ? "text-phosphor" : "text-ink-dim")}>{pair}</span>
                        <NumField
                          className="field w-10 text-[7px] font-mono"
                          value={base}
                          min={-0.5}
                          max={0.5}
                          aria-label={"kern " + pair}
                          onCommit={(n) => {
                            const nextOverrides = { ...overrides };
                            const table = OPTICAL[pair] ?? 0;
                            if (Math.abs(n - table) < 0.005) {
                              delete nextOverrides[pair];
                            } else {
                              nextOverrides[pair] = Math.round(n * 100) / 100;
                            }
                            const clean = Object.keys(nextOverrides).length ? nextOverrides : undefined;
                            updateNodes([node.id], { pathKernOverrides: clean } as Partial<DesignNode>, true);
                            setStudioStatus(clean ? "Kern " + pair + " · " + n.toFixed(2) : "Kern " + pair + " cleared");
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            {node.pathOptical && (
              <button
                type="button"
                className="h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                title="Bake optical pair adjustments into leading and turn optical off"
                onClick={() => {
                  const OPTICAL: Record<string, number> = {
                    AV: -0.18, AW: -0.14, AY: -0.12, FA: -0.12, FO: -0.04, PA: -0.10, PO: -0.05,
                    TA: -0.12, TO: -0.08, TY: -0.07, VA: -0.16, VO: -0.06, WA: -0.12, WO: -0.05,
                    YA: -0.12, YO: -0.08, AT: -0.10, OT: -0.04, WE: -0.06, LT: -0.05, LY: -0.06,
                    RT: -0.04, RY: -0.05, TT: -0.03, VV: -0.14, WW: -0.10, YY: -0.08,
                  };
                  const raw = node.uppercase ? node.text.toUpperCase() : node.text;
                  const text = raw.replace(/\n/g, "");
                  const chars = [...text];
                  if (chars.length < 2) {
                    updateNodes([node.id], { pathOptical: undefined, pathOpticalStrength: undefined, pathKernOverrides: undefined } as Partial<DesignNode>, true);
                    setStudioStatus("Optical cleared (no pairs)");
                    return;
                  }
                  const strength = node.pathOpticalStrength ?? 1;
                  const overrides = node.pathKernOverrides ?? {};
                  let extraSum = 0;
                  for (let i = 0; i < chars.length - 1; i++) {
                    const pair = (chars[i]! + chars[i + 1]!).toUpperCase();
                    const base = overrides[pair] ?? OPTICAL[pair] ?? 0;
                    extraSum += base * strength * node.fontSize;
                  }
                  const gaps = chars.length - 1;
                  const perGap = extraSum / gaps;
                  const currentLead = node.pathLeading ?? 0;
                  const nextLead = Math.round((currentLead + perGap) * 10) / 10;
                  const leadVal = Math.abs(nextLead) < 0.1 ? undefined : nextLead;
                  updateNodes([node.id], {
                    pathLeading: leadVal,
                    pathOptical: undefined,
                    pathOpticalStrength: undefined,
                    pathKernOverrides: undefined,
                  } as Partial<DesignNode>, true);
                  setStudioStatus(`Baked optical · ${perGap.toFixed(1)} px into leading`);
                }}
              >
                Bake optical
              </button>
            )}
            <button
              type="button"
              className={cn(
                "h-5 rounded-[6px] border px-1.5 text-[7px]",
                node.pathReverse
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:border-phosphor hover:text-ink",
              )}
              title="Reverse text direction along the path (flip facing)"
              onClick={() => {
                const next = !node.pathReverse;
                updateNodes([node.id], { pathReverse: next || undefined } as Partial<DesignNode>, true);
                setStudioStatus(next ? "Text direction reversed" : "Text direction normal");
              }}
            >
              Reverse direction
            </button>
          </>
        )}
      </div>
    </Field>
  );
}
