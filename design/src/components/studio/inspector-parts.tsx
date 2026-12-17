import { clearRecentColors, loadRecentColors, rememberColor, loadBrand } from "@/lib/design/persist";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { nextFromRangeKey } from "./range-keys";
import { CANVAS_FONTS } from "@/lib/design/fonts";
import { paletteFromSrc, paletteName } from "@/lib/design/palette";
import { bestInk, contrastRatio, solidHex, wcagLevel } from "@/lib/design/contrast";
import {
  DEFAULT_SHADOW,
  shadowInset,
  shadowPreviewCss,
  shadowSpread,
  stampShadowBlur,
  stampShadowColor,
  stampShadowInset,
  stampShadowOx,
  stampShadowOy,
  stampShadowSpread,
} from "@/lib/design/shadow";
import { useDesign } from "@/lib/design/store";
import { setStudioStatus } from "@/lib/design/studio-status";
import type { Align, DesignNode, GradientFill, ImageNode, TextNode } from "@/lib/design/types";
import { isGradient } from "@/lib/design/types";
import { cn } from "@/lib/utils";
import { NumField } from "./num-field";


function gradientPreviewCss(g: GradientFill): string {
  const stops = [...g.stops].sort((a, b) => a.offset - b.offset);
  if (g.type === "radial") {
    const cx = ((g.cx ?? 0.5) * 100).toFixed(1);
    const cy = ((g.cy ?? 0.5) * 100).toFixed(1);
    const r0 = Math.max(0, Math.min(0.95, g.r0 ?? 0));
    // Remap stops so inner radius appears as solid core in CSS preview
    const remapped = stops.map((s) => {
      const off = r0 + (1 - r0) * s.offset;
      return `${s.color} ${(off * 100).toFixed(1)}%`;
    });
    const parts = remapped.join(", ");
    return `radial-gradient(circle at ${cx}% ${cy}%, ${parts})`;
  }
  const parts = stops.map((s) => `${s.color} ${(s.offset * 100).toFixed(1)}%`).join(", ");
  return `linear-gradient(${g.angle}deg, ${parts})`;
}

function normalizeHex(raw: string): string | null {
  let h = raw.trim();
  if (!h.startsWith("#")) h = "#" + h;
  if (/^#[0-9a-fA-F]{3}$/.test(h)) {
    h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  }
  if (/^#[0-9a-fA-F]{6}$/.test(h)) return h.toLowerCase();
  return null;
}

export function HexColorField({
  value,
  onChange,
  label = "Colour",
  dense = false,
  emphasized = false,
  onFocus,
  onBlur,
  onPointerDown,
  onPointerUp,
}: {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
  dense?: boolean;
  emphasized?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  onPointerDown?: () => void;
  onPointerUp?: () => void;
}) {
  const safe = value && value !== "transparent" && value.startsWith("#") ? value : "#d9f5e3";
  const [draft, setDraft] = useState(safe);
  useEffect(() => {
    setDraft(safe);
  }, [safe]);

  function commit() {
    const n = normalizeHex(draft);
    if (n) {
      onChange(n);
      setDraft(n);
    } else {
      setDraft(safe);
    }
  }

  return (
    <div className={cn("flex items-center", dense ? "gap-1" : "gap-1")}>
      <input
        type="color"
        className={cn(
          "shrink-0 rounded-[8px] border transition-all",
          dense ? "h-5 w-7" : "h-6 w-9",
          emphasized
            ? "border-phosphor shadow-[0_0_0_1px_#3fc6ff,0_0_8px_rgba(63,198,255,0.6)] scale-110"
            : "border-border",
        )}
        value={safe.length === 7 ? safe : "#d9f5e3"}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
        aria-label={`${label} colour`}
      />
      <input
        type="text"
        className={cn(
          "field min-w-0 flex-1 font-mono uppercase tracking-wide",
          dense ? "text-[8px] h-5" : "text-[9px] h-6",
          emphasized && "border-phosphor text-phosphor",
        )}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={onFocus}
        onBlur={(e) => { commit(); onBlur?.(); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === "Escape") {
            setDraft(safe);
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder="#rrggbb"
        aria-label={`${label} hex`}
        spellCheck={false}
        maxLength={7}
      />
    </div>
  );
}

export function FillEditor({ node }: { node: DesignNode }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const gradientHoverStop = useDesign((s) => s.gradientHoverStop);
  const gradientHoverKey = useDesign((s) => s.gradientHoverKey);
  const fill = node.fill;
  const gradient = isGradient(fill);
  const barRef = useRef<HTMLDivElement>(null);
  const [hoverStop, setHoverStop] = useState<number | null>(null);
  const [dragStop, setDragStop] = useState<number | null>(null);
  const [reorderDrag, setReorderDrag] = useState<number | null>(null);

  function toggle() {
    if (gradient) {
      updateNodes([node.id], { fill: fill.stops[0]?.color ?? "#d9f5e3" }, true);
    } else {
      const c = typeof fill === "string" && fill !== "transparent" ? fill : "#3fc6ff";
      updateNodes(
        [node.id],
        {
          fill: {
            type: "linear",
            angle: 180,
            stops: [
              { offset: 0, color: c },
              { offset: 1, color: "#0a0d0c" },
            ],
          } satisfies GradientFill,
        },
        true,
      );
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[8px] text-ink-dim">Fill</span>
        <button type="button" className="text-[8px] text-phosphor" onClick={toggle}>
          {gradient ? "Solid" : "Gradient"}
        </button>
      </div>
      {!gradient && (
        <div className="flex items-center gap-0.5">
          <div className="min-w-0 flex-1">
            <HexColorField
              dense
              label="Fill"
              value={typeof fill === "string" && fill !== "transparent" ? fill : "#d9f5e3"}
              onChange={(hex) => {
                rememberColor(hex);
                updateNodes([node.id], { fill: hex }, true);
              }}
              onPointerDown={() => useDesign.getState().setSolidColorDragging(true)}
              onPointerUp={() => useDesign.getState().setSolidColorDragging(false)}
            />
          </div>
          <NumField
            value={Math.round(node.opacity * 100)}
            min={0}
            max={100}
            className="field w-9 font-mono text-[7px] text-right"
            aria-label="Fill opacity percent"
            onDraft={(n) => {
              if (n == null || !Number.isFinite(n)) return;
              const op = Math.max(0, Math.min(1, n / 100));
              updateNodes([node.id], { opacity: op }, false);
            }}
            onCommit={(n) => {
              const op = Math.max(0, Math.min(1, n / 100));
              updateNodes([node.id], { opacity: op }, true);
            }}
          />
          <span className="shrink-0 text-[7px] text-ink-dim" aria-hidden="true">%</span>
        </div>
      )}
      {!gradient && (
        <BrandSwatches
          onPick={(hex) => {
            rememberColor(hex);
            updateNodes([node.id], { fill: hex }, true);
          }}
        />
      )}
      {!gradient && (
        <RecentSwatches
          onPick={(hex) => {
            rememberColor(hex);
            updateNodes([node.id], { fill: hex }, true);
          }}
        />
      )}
      {gradient && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              className={cn(
                "flex-1 rounded-[6px] border px-1.5 py-0.5 text-[8px] transition-colors",
                fill.type !== "radial" ? "border-phosphor bg-phosphor/10 text-phosphor" : "border-border text-ink-dim hover:text-ink",
              )}
              onClick={() => updateNodes([node.id], { fill: { ...fill, type: "linear" } }, true)}
            >
              Linear
            </button>
            <button
              type="button"
              className={cn(
                "flex-1 rounded-[6px] border px-1.5 py-0.5 text-[8px] transition-colors",
                fill.type === "radial" ? "border-phosphor bg-phosphor/10 text-phosphor" : "border-border text-ink-dim hover:text-ink",
              )}
              onClick={() => updateNodes([node.id], { fill: { ...fill, type: "radial" } }, true)}
            >
              Radial
            </button>
          </div>
          {fill.type === "radial" && (
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-2 gap-1">
                <Field label="Centre X">
                  <div className="flex items-center gap-0.5" onMouseEnter={() => useDesign.getState().setGradientHoverKey("centre")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("centre")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                    <NumField
                      value={Math.round((fill.cx ?? 0.5) * 100)}
                      min={0}
                      max={100}
                      className={cn(
                        "field w-9 font-mono text-[7px] text-right",
                        gradientHoverKey === "centre" && "border-phosphor text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.5)] scale-105",
                      )}
                      aria-label="Radial centre X percent"
                      onDraft={(n) => {
                        if (n == null || !Number.isFinite(n)) return;
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, cx: v } }, false);
                      }}
                      onCommit={(n) => {
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, cx: v } }, true);
                      }}
                    />
                    <span className={cn("text-[8px] transition-all", gradientHoverKey === "centre" ? "text-phosphor font-medium scale-110" : "text-ink-dim")}>%</span>
                  </div>
                </Field>
                <Field label="Centre Y">
                  <div className="flex items-center gap-0.5" onMouseEnter={() => useDesign.getState().setGradientHoverKey("centre")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("centre")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                    <NumField
                      value={Math.round((fill.cy ?? 0.5) * 100)}
                      min={0}
                      max={100}
                      className={cn(
                        "field w-9 font-mono text-[7px] text-right",
                        gradientHoverKey === "centre" && "border-phosphor text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.5)] scale-105",
                      )}
                      aria-label="Radial centre Y percent"
                      onDraft={(n) => {
                        if (n == null || !Number.isFinite(n)) return;
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, cy: v } }, false);
                      }}
                      onCommit={(n) => {
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, cy: v } }, true);
                      }}
                    />
                    <span className={cn("text-[8px] transition-all", gradientHoverKey === "centre" ? "text-phosphor font-medium scale-110" : "text-ink-dim")}>%</span>
                  </div>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <Field label="Focal X">
                  <div className="flex items-center gap-0.5" onMouseEnter={() => useDesign.getState().setGradientHoverKey("focal")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("focal")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                    <NumField
                      value={Math.round((fill.fx ?? fill.cx ?? 0.5) * 100)}
                      min={0}
                      max={100}
                      className={cn(
                        "field w-9 font-mono text-[7px] text-right",
                        gradientHoverKey === "focal" && "border-phosphor text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.5)] scale-105",
                      )}
                      aria-label="Radial focal X percent"
                      onDraft={(n) => {
                        if (n == null || !Number.isFinite(n)) return;
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, fx: v } }, false);
                      }}
                      onCommit={(n) => {
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, fx: v } }, true);
                      }}
                    />
                    <span className={cn("text-[8px] transition-all", gradientHoverKey === "focal" ? "text-phosphor font-medium scale-110" : "text-ink-dim")}>%</span>
                  </div>
                </Field>
                <Field label="Focal Y">
                  <div className="flex items-center gap-0.5" onMouseEnter={() => useDesign.getState().setGradientHoverKey("focal")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("focal")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                    <NumField
                      value={Math.round((fill.fy ?? fill.cy ?? 0.5) * 100)}
                      min={0}
                      max={100}
                      className={cn(
                        "field w-9 font-mono text-[7px] text-right",
                        gradientHoverKey === "focal" && "border-phosphor text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.5)] scale-105",
                      )}
                      aria-label="Radial focal Y percent"
                      onDraft={(n) => {
                        if (n == null || !Number.isFinite(n)) return;
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, fy: v } }, false);
                      }}
                      onCommit={(n) => {
                        const v = Math.max(0, Math.min(100, n)) / 100;
                        updateNodes([node.id], { fill: { ...fill, fy: v } }, true);
                      }}
                    />
                    <span className={cn("text-[8px] transition-all", gradientHoverKey === "focal" ? "text-phosphor font-medium scale-110" : "text-ink-dim")}>%</span>
                  </div>
                </Field>
              </div>
              <Field label="Inner radius">
                <div className="flex items-center gap-1" onMouseEnter={() => useDesign.getState().setGradientHoverKey("r0")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("r0")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                  <input
                    type="range"
                    className="range-phosphor h-1 min-w-0 flex-1"
                    min={0}
                    max={95}
                    value={Math.round((fill.r0 ?? 0) * 100)}
                    onChange={(e) =>
                      updateNodes(
                        [node.id],
                        { fill: { ...fill, r0: Number(e.target.value) / 100 } },
                        false,
                      )
                    }
                    onPointerUp={() => useDesign.getState().commit()}
                  />
                  <NumField
                    value={Math.round((fill.r0 ?? 0) * 100)}
                    min={0}
                    max={95}
                    className={cn(
                      "field w-9 font-mono text-[7px] text-right",
                      gradientHoverKey === "r0" && "border-phosphor text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.5)] scale-105",
                    )}
                    aria-label="Radial inner radius percent"
                    onDraft={(n) => {
                      if (n == null || !Number.isFinite(n)) return;
                      const v = Math.max(0, Math.min(95, n)) / 100;
                      updateNodes([node.id], { fill: { ...fill, r0: v } }, false);
                    }}
                    onCommit={(n) => {
                      const v = Math.max(0, Math.min(95, n)) / 100;
                      updateNodes([node.id], { fill: { ...fill, r0: v } }, true);
                    }}
                  />
                  <span className={cn("shrink-0 text-[8px] transition-all", gradientHoverKey === "r0" ? "text-phosphor font-medium scale-110" : "text-ink-dim")}>%</span>
                </div>
              </Field>
            </div>
          )}
          {fill.type !== "radial" && (
            <>
            <Field label="Angle">
              <div className="flex items-center gap-0.5">
                <input
                  type="range"
                  className="range-phosphor h-1 min-w-0 flex-1"
                  min={0}
                  max={360}
                  value={fill.angle}
                  onChange={(e) =>
                    updateNodes([node.id], { fill: { ...fill, angle: Number(e.target.value) } }, false)
                  }
                  onPointerDown={() => useDesign.getState().setGradientAngleScrubId(node.id)}
                  onPointerUp={() => {
                    useDesign.getState().setGradientAngleScrubId(null);
                    useDesign.getState().commit();
                  }}
                  onPointerCancel={() => useDesign.getState().setGradientAngleScrubId(null)}
                  onLostPointerCapture={() => useDesign.getState().setGradientAngleScrubId(null)}
                  onMouseEnter={() => useDesign.getState().setGradientHoverKey("angle")}
                  onFocus={() => useDesign.getState().setGradientHoverKey("angle")}
                  onMouseLeave={() => { if (!useDesign.getState().gradientAngleScrubId) useDesign.getState().setGradientHoverKey(null); }}
                  onBlur={() => useDesign.getState().setGradientHoverKey(null)}
                />
                <NumField
                  value={Math.round(fill.angle)}
                  min={0}
                  max={360}
                  className="field w-9 font-mono text-[7px] text-right"
                  aria-label="Gradient angle degrees"
                  onDraft={(n) => {
                    if (n == null || !Number.isFinite(n)) return;
                    const ang = Math.max(0, Math.min(360, n));
                    updateNodes([node.id], { fill: { ...fill, angle: ang } }, false);
                  }}
                  onCommit={(n) => {
                    const ang = Math.max(0, Math.min(360, n));
                    updateNodes([node.id], { fill: { ...fill, angle: ang } }, true);
                  }}
                />
                <span className="shrink-0 text-[8px] text-ink-dim" aria-hidden="true">°</span>
              </div>
            </Field>
            <Field label="Length">
              <div className="flex items-center gap-0.5">
                <input
                  type="range"
                  className="range-phosphor h-1 min-w-0 flex-1"
                  min={20}
                  max={300}
                  value={Math.round((fill.llen ?? 1) * 100)}
                  onChange={(e) =>
                    updateNodes([node.id], { fill: { ...fill, llen: Number(e.target.value) / 100 } }, false)
                  }
                  onPointerUp={() => useDesign.getState().commit()}
                  onMouseEnter={() => useDesign.getState().setGradientHoverKey("length")}
                  onFocus={() => useDesign.getState().setGradientHoverKey("length")}
                  onMouseLeave={() => { if (!useDesign.getState().gradientAngleScrubId) useDesign.getState().setGradientHoverKey(null); }}
                  onBlur={() => useDesign.getState().setGradientHoverKey(null)}
                />
                <NumField
                  value={Math.round((fill.llen ?? 1) * 100)}
                  min={20}
                  max={300}
                  className="field w-9 font-mono text-[7px] text-right"
                  aria-label="Linear gradient length percent"
                  onDraft={(n) => {
                    if (n == null || !Number.isFinite(n)) return;
                    const v = Math.max(20, Math.min(300, n)) / 100;
                    updateNodes([node.id], { fill: { ...fill, llen: v } }, false);
                  }}
                  onCommit={(n) => {
                    const v = Math.max(20, Math.min(300, n)) / 100;
                    updateNodes([node.id], { fill: { ...fill, llen: v } }, true);
                  }}
                />
                <span className="shrink-0 text-[8px] text-ink-dim" aria-hidden="true">%</span>
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-1">
              <Field label="Offset X">
                <div className="flex items-center gap-0.5" onMouseEnter={() => useDesign.getState().setGradientHoverKey("offset")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("offset")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                  <NumField
                    value={Math.round((fill.lox ?? 0.5) * 100)}
                    min={0}
                    max={100}
                    className="field w-9 font-mono text-[7px] text-right"
                    aria-label="Linear gradient offset X percent"
                    onDraft={(n) => {
                      if (n == null || !Number.isFinite(n)) return;
                      const v = Math.max(0, Math.min(100, n)) / 100;
                      updateNodes([node.id], { fill: { ...fill, lox: v } }, false);
                    }}
                    onCommit={(n) => {
                      const v = Math.max(0, Math.min(100, n)) / 100;
                      updateNodes([node.id], { fill: { ...fill, lox: v } }, true);
                    }}
                  />
                  <span className="text-[8px] text-ink-dim">%</span>
                </div>
              </Field>
              <Field label="Offset Y">
                <div className="flex items-center gap-0.5" onMouseEnter={() => useDesign.getState().setGradientHoverKey("offset")} onMouseLeave={() => useDesign.getState().setGradientHoverKey(null)} onFocus={() => useDesign.getState().setGradientHoverKey("offset")} onBlur={() => useDesign.getState().setGradientHoverKey(null)}>
                  <NumField
                    value={Math.round((fill.loy ?? 0.5) * 100)}
                    min={0}
                    max={100}
                    className="field w-9 font-mono text-[7px] text-right"
                    aria-label="Linear gradient offset Y percent"
                    onDraft={(n) => {
                      if (n == null || !Number.isFinite(n)) return;
                      const v = Math.max(0, Math.min(100, n)) / 100;
                      updateNodes([node.id], { fill: { ...fill, loy: v } }, false);
                    }}
                    onCommit={(n) => {
                      const v = Math.max(0, Math.min(100, n)) / 100;
                      updateNodes([node.id], { fill: { ...fill, loy: v } }, true);
                    }}
                  />
                  <span className="text-[8px] text-ink-dim">%</span>
                </div>
              </Field>
            </div>
            </>
          )}
          <div className="mt-1 text-[8px] text-ink-dim">
            {fill.type === "radial" ? "Stops along radial ray" : "Gradient stops"}
          </div>
          <div
            ref={barRef}
            className="relative h-8 w-full rounded-[8px] border border-border"
            style={{ background: gradientPreviewCss(fill) }}
          >
            {fill.stops.map((stop, i) => {
              const active = gradientHoverStop === i || dragStop === i;
              return (
              <button
                key={i}
                type="button"
                className={cn(
                  "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-sm border-2 border-phosphor shadow-[0_0_0_1px_#000] transition-all",
                  active ? "size-4 scale-110 shadow-[0_0_10px_#3fc6ff]" : "size-3",
                )}
                style={{ left: `${stop.offset * 100}%`, backgroundColor: stop.color }}
                onMouseEnter={() => { setHoverStop(i); useDesign.getState().setGradientHoverStop(i); }}
                onMouseLeave={() => { setHoverStop(null); useDesign.getState().setGradientHoverStop(null); }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragStop(i);
                  useDesign.getState().setGradientHoverStop(i);
                  const bar = barRef.current;
                  if (!bar) return;
                  const rect = bar.getBoundingClientRect();
                  const startX = e.clientX;
                  const startOffset = stop.offset;
                  const onMove = (ev: PointerEvent) => {
                    const dx = ev.clientX - startX;
                    const newOff = Math.max(0, Math.min(1, startOffset + dx / rect.width));
                    const stops = fill.stops.map((s, j) => (j === i ? { ...s, offset: newOff } : s));
                    updateNodes([node.id], { fill: { ...fill, stops } }, false);
                  };
                  const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    setDragStop(null);
                    useDesign.getState().setGradientHoverStop(null);
                    useDesign.getState().commit();
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
                aria-label={`Drag gradient stop ${i + 1}`}
              />
              );
            })}
            {(dragStop ?? gradientHoverStop) != null && fill.stops[dragStop ?? gradientHoverStop!] && (
              <div
                className="pointer-events-none absolute -top-6 z-10 -translate-x-1/2 scale-110 rounded border border-phosphor bg-ground/95 px-1.5 py-0.5 text-[8px] font-mono text-phosphor shadow-[0_0_0_1px_#000,0_0_8px_#3fc6ff,0_0_16px_rgba(63,198,255,0.4)] transition-all"
                style={{ left: `${fill.stops[dragStop ?? gradientHoverStop!].offset * 100}%` }}
              >
                {Math.round(fill.stops[dragStop ?? gradientHoverStop!].offset * 100)}%
              </div>
            )}
          </div>
          {fill.stops
            .map((stop, i) => ({ stop, i }))
            .sort((a, b) => a.stop.offset - b.stop.offset)
            .map(({ stop, i }) => {
              const active = gradientHoverStop === i || reorderDrag === i;
              return (
              <div
                key={i}
                className={cn(
                  "relative flex flex-col gap-1 rounded-[6px] p-1 transition-all",
                  active
                    ? "border border-phosphor bg-phosphor/8 shadow-[0_0_0_1px_#3fc6ff,0_0_12px_rgba(63,198,255,0.35)] scale-[1.015]"
                    : "border border-transparent",
                  reorderDrag === i && "opacity-80",
                )}
                onMouseEnter={() => useDesign.getState().setGradientHoverStop(i)}
                onMouseLeave={() => { if (reorderDrag !== i) useDesign.getState().setGradientHoverStop(null); }}
                onFocus={() => useDesign.getState().setGradientHoverStop(i)}
                onBlur={() => useDesign.getState().setGradientHoverStop(null)}
              >
                <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="cursor-grab text-phosphor/60 hover:text-phosphor active:cursor-grabbing shrink-0"
                  aria-label="Drag to reorder stop"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setReorderDrag(i);
                    useDesign.getState().setGradientHoverStop(i);
                    const startY = e.clientY;
                    const rowH = 42;
                    const onMove = (ev: PointerEvent) => {
                      const dy = ev.clientY - startY;
                      const steps = Math.round(dy / rowH);
                      const st = useDesign.getState();
                      const curNode = st.doc.nodes.find((n) => n.id === node.id);
                      if (!curNode || typeof curNode.fill !== "object" || curNode.fill == null || !("stops" in curNode.fill)) return;
                      const curFill = curNode.fill as GradientFill;
                      const sorted = curFill.stops.map((s, j) => ({ s, j })).sort((a, b) => a.s.offset - b.s.offset);
                      const curPos = sorted.findIndex((x) => x.j === i);
                      if (curPos < 0) return;
                      const targetPos = Math.max(0, Math.min(sorted.length - 1, curPos + steps));
                      if (targetPos === curPos) return;
                      let newOff: number;
                      if (targetPos < curPos) {
                        const neighbor = sorted[targetPos]!.s.offset;
                        newOff = Math.max(0, neighbor - 0.005);
                      } else {
                        const neighbor = sorted[targetPos]!.s.offset;
                        newOff = Math.min(1, neighbor + 0.005);
                      }
                      const stops = curFill.stops.map((s, j) => (j === i ? { ...s, offset: newOff } : s));
                      updateNodes([node.id], { fill: { ...curFill, stops } }, false);
                    };
                    const onUp = () => {
                      window.removeEventListener("pointermove", onMove);
                      window.removeEventListener("pointerup", onUp);
                      setReorderDrag(null);
                      useDesign.getState().setGradientHoverStop(null);
                      useDesign.getState().commit();
                    };
                    window.addEventListener("pointermove", onMove);
                    window.addEventListener("pointerup", onUp);
                  }}
                >
                  <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden className="stroke-current">
                    <path d="M1.5 3.5h7M1.5 7h7M1.5 10.5h7" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </button>
                <HexColorField
                  dense
                  emphasized={active}
                  label={`Stop ${i + 1}`}
                  value={stop.color}
                  onFocus={() => useDesign.getState().setGradientHoverStop(i)}
                  onBlur={() => { if (reorderDrag !== i) useDesign.getState().setGradientHoverStop(null); }}
                  onPointerDown={() => useDesign.getState().setGradientColorDraggingStop(i)}
                  onPointerUp={() => useDesign.getState().setGradientColorDraggingStop(null)}
                  onChange={(hex) => {
                    rememberColor(hex);
                    const stops = fill.stops.map((s, j) => (j === i ? { ...s, color: hex } : s));
                    updateNodes([node.id], { fill: { ...fill, stops } }, true);
                  }}
                />
                <div className={cn("flex items-center gap-0.5 transition-all ml-auto", active && "scale-110")}>
                  <NumField
                    value={Math.round(stop.offset * 100)}
                    min={0}
                    max={100}
                    className={cn(
                      "field w-9 font-mono text-[7px] text-right",
                      active && "border-phosphor text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.5)]",
                    )}
                    aria-label={`Stop ${i + 1} offset percent`}
                    onDraft={(n) => {
                      if (n == null || !Number.isFinite(n)) return;
                      const off = Math.max(0, Math.min(1, n / 100));
                      const stops = fill.stops.map((s, j) => (j === i ? { ...s, offset: off } : s));
                      updateNodes([node.id], { fill: { ...fill, stops } }, false);
                    }}
                    onCommit={(n) => {
                      const off = Math.max(0, Math.min(1, n / 100));
                      const stops = fill.stops.map((s, j) => (j === i ? { ...s, offset: off } : s));
                      updateNodes([node.id], { fill: { ...fill, stops } }, true);
                    }}
                  />
                  <span className={cn("text-[8px]", active ? "text-phosphor font-medium" : "text-ink-dim")}>%</span>
                </div>
                <button
                  type="button"
                  className="text-[8px] text-ink-dim hover:text-phosphor disabled:opacity-30 shrink-0"
                  disabled={fill.stops.length <= 2}
                  onClick={() => {
                    if (fill.stops.length <= 2) return;
                    const stops = fill.stops.filter((_, j) => j !== i);
                    updateNodes([node.id], { fill: { ...fill, stops } }, true);
                  }}
                  aria-label="Remove stop"
                >
                  Remove
                </button>
                </div>
                <div className="flex flex-col gap-0.5 pl-5 pt-0.5">
                <input
                  type="range"
                  className="range-phosphor h-1 flex-1"
                  min={0}
                  max={1}
                  step={0.01}
                  value={stop.offset}
                  onChange={(e) => {
                    const stops = fill.stops.map((s, j) => (j === i ? { ...s, offset: Number(e.target.value) } : s));
                    updateNodes([node.id], { fill: { ...fill, stops } }, false);
                  }}
                  onPointerUp={() => useDesign.getState().commit()}
                  onPointerCancel={() => useDesign.getState().commit()}
                />
                <BrandSwatches
                  compact
                  onPick={(hex) => {
                    rememberColor(hex);
                    const stops = fill.stops.map((s, j) => (j === i ? { ...s, color: hex } : s));
                    updateNodes([node.id], { fill: { ...fill, stops } }, true);
                  }}
                />
                <RecentSwatches
                  compact
                  onPick={(hex) => {
                    rememberColor(hex);
                    const stops = fill.stops.map((s, j) => (j === i ? { ...s, color: hex } : s));
                    updateNodes([node.id], { fill: { ...fill, stops } }, true);
                  }}
                />
                </div>
              </div>
              );
            })}
          <button
            type="button"
            className="text-[8px] text-phosphor self-start"
            onClick={() => {
              const sorted = [...fill.stops].sort((a, b) => a.offset - b.offset);
              let at = 0.5;
              let maxGap = 0;
              for (let k = 0; k < sorted.length - 1; k++) {
                const gap = sorted[k + 1].offset - sorted[k].offset;
                if (gap > maxGap) {
                  maxGap = gap;
                  at = (sorted[k].offset + sorted[k + 1].offset) / 2;
                }
              }
              const color = sorted[0]?.color ?? "#d9f5e3";
              const stops = [...fill.stops, { offset: at, color }].sort((a, b) => a.offset - b.offset);
              updateNodes([node.id], { fill: { ...fill, stops } }, true);
            }}
          >
            Add stop
          </button>
        </div>
      )}
    </>
  );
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

export function StrokeEditor({ node }: { node: DesignNode }) {
  const miterLimitStep = useDesign((s) => s.miterLimitStep);
  const updateNodes = useDesign((s) => s.updateNodes);
  const stroke = node.stroke;
  const width = node.strokeWidth;
  const dash = node.strokeDash ?? 0;
  const offset = node.strokeDashOffset ?? 0;
  const cap = node.lineCap ?? "round";
  const join = node.lineJoin ?? "round";
  const miter = node.miterLimit ?? 4;

  const CAPS: CanvasLineCap[] = ["butt", "round", "square"];
  const JOINS: CanvasLineJoin[] = ["miter", "round", "bevel"];

  return (
    <>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[8px] text-ink-dim">Stroke</span>
      </div>
      <div className="flex items-center gap-0.5">
        <div className="min-w-0 flex-1">
          <HexColorField
            dense
            label="Stroke"
            value={stroke === "transparent" || !stroke ? "#3fc6ff" : stroke}
            onChange={(hex) => {
              rememberColor(hex);
              updateNodes([node.id], { stroke: hex, strokeWidth: Math.max(width, 1) }, true);
            }}
            onPointerDown={() => useDesign.getState().setStrokeColorDragging(true)}
            onPointerUp={() => useDesign.getState().setStrokeColorDragging(false)}
          />
        </div>
        <NumField
          value={Math.round(node.opacity * 100)}
          min={0}
          max={100}
          className="field w-9 font-mono text-[7px] text-right"
          aria-label="Stroke opacity percent"
          onDraft={(n) => {
            if (n == null || !Number.isFinite(n)) return;
            const op = Math.max(0, Math.min(1, n / 100));
            updateNodes([node.id], { opacity: op }, false);
          }}
          onCommit={(n) => {
            const op = Math.max(0, Math.min(1, n / 100));
            updateNodes([node.id], { opacity: op }, true);
          }}
        />
        <span className="shrink-0 text-[7px] text-ink-dim" aria-hidden="true">%</span>
        <NumField
          className="field w-9 text-[7px] font-mono"
          value={width}
          min={0}
          aria-label="stroke width"
          onCommit={(n) => updateNodes([node.id], { strokeWidth: n }, true)}
        />
        <span className="shrink-0 text-[7px] text-ink-dim" aria-hidden="true">w</span>
      </div>
      <BrandSwatches
        compact
        onPick={(hex) => {
          rememberColor(hex);
          updateNodes([node.id], { stroke: hex, strokeWidth: Math.max(width, 1) }, true);
        }}
      />
      <RecentSwatches
        compact
        onPick={(hex) => {
          rememberColor(hex);
          updateNodes([node.id], { stroke: hex, strokeWidth: Math.max(width, 1) }, true);
        }}
      />
      <div className="mt-1 flex flex-wrap gap-1" aria-label="stroke width presets">
        {[
          { id: 1, label: "Hair" },
          { id: 2, label: "Fine" },
          { id: 4, label: "Medium" },
          { id: 8, label: "Bold" },
        ].map((preset) => {
          const active = Math.abs(width - preset.id) < 0.05;
          return (
            <button
              key={preset.id}
              type="button"
              className={cn(
                "flex h-5 items-center gap-0.5 rounded border px-1 text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} stroke width (${preset.id})`}
              aria-label={`Apply ${preset.label} stroke width`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { strokeWidth: preset.id }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Width · ${preset.label}`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ strokeWidth: preset.id })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ strokeWidth: preset.id })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              <span className="font-mono">{preset.id}</span>
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex flex-wrap gap-1" aria-label="stroke width numeric chips">
        {[0.5, 1.5, 3, 6].map((w) => {
          const active = Math.abs(width - w) < 0.05;
          return (
            <button
              key={w}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1 font-mono text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply stroke width ${w}`}
              aria-label={`Apply stroke width ${w}`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { strokeWidth: w }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Width · ${w}`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ strokeWidth: w })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ strokeWidth: w })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              {w}
            </button>
          );
        })}
      </div>

      <Field label={`Dash ${Math.round(dash)}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className="range-phosphor h-1 min-w-0 flex-1"
            min={0}
            max={48}
            step={1}
            aria-label="stroke dash"
            value={dash}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateNodes([node.id], { strokeDash: v });
              useDesign.getState().setStrokeGhost({ strokeDash: v });
            }}
            onPointerDown={() => useDesign.getState().setStrokeDashScrubId(node.id)}
            onPointerUp={() => {
              useDesign.getState().setStrokeDashScrubId(null);
              useDesign.getState().commit();
              useDesign.getState().setStrokeGhost(null);
            }}
            onPointerCancel={() => useDesign.getState().setStrokeDashScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setStrokeDashScrubId(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono"
            value={dash}
            min={0}
            max={96}
            aria-label="stroke dash"
            onCommit={(n) => updateNodes([node.id], { strokeDash: n }, true)}
          />
        </div>
      </Field>

      <div className="mt-1 flex flex-wrap gap-0.5" aria-label="dash named presets">
        {[
          { label: "Solid", dash: 0, offset: 0 },
          { label: "Dash", dash: 8, offset: 0 },
          { label: "Dot", dash: 2, offset: 0 },
          { label: "Long", dash: 16, offset: 0 },
          { label: "Gap", dash: 4, offset: 4 },
        ].map((preset) => {
          const active = Math.abs(dash - preset.dash) < 0.05 && Math.abs(offset - preset.offset) < 0.05;
          return (
            <button
              key={preset.label}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1 text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} dash`}
              aria-label={`Apply ${preset.label} dash preset`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { strokeDash: preset.dash, strokeDashOffset: preset.offset }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`${preset.label} dash`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ strokeDash: preset.dash, strokeDashOffset: preset.offset })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ strokeDash: preset.dash, strokeDashOffset: preset.offset })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="mt-1 flex flex-wrap gap-1" aria-label="dash pattern numeric chips">
        {[0, 4, 8, 16].map((d) => {
          const active = Math.abs(dash - d) < 0.05;
          return (
            <button
              key={d}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1 font-mono text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply dash ${d}`}
              aria-label={`Apply dash ${d}`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { strokeDash: d }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Dash · ${d}`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ strokeDash: d })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ strokeDash: d })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              {d}
            </button>
          );
        })}
      </div>

      <Field label={`Offset ${Math.round(offset)}`}>
        <div className="flex items-center gap-0.5">
          <input
            type="range"
            className="range-phosphor h-1 min-w-0 flex-1"
            min={-48}
            max={48}
            step={1}
            aria-label="stroke dash offset"
            value={offset}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateNodes([node.id], { strokeDashOffset: v });
              useDesign.getState().setStrokeGhost({ strokeDashOffset: v });
            }}
            onPointerDown={() => useDesign.getState().setStrokeDashOffsetScrubId(node.id)}
            onPointerUp={() => {
              useDesign.getState().setStrokeDashOffsetScrubId(null);
              useDesign.getState().commit();
              useDesign.getState().setStrokeGhost(null);
            }}
            onPointerCancel={() => useDesign.getState().setStrokeDashOffsetScrubId(null)}
            onLostPointerCapture={() => useDesign.getState().setStrokeDashOffsetScrubId(null)}
          />
          <NumField
            className="field w-9 text-[7px] font-mono"
            value={offset}
            min={-96}
            max={96}
            aria-label="stroke dash offset"
            onCommit={(n) => updateNodes([node.id], { strokeDashOffset: n }, true)}
          />
        </div>
      </Field>

      <div className="mt-1 flex flex-wrap gap-1" aria-label="dash offset numeric chips">
        {[0, 2, 4, 8, -4].map((o) => {
          const active = Math.abs(offset - o) < 0.05;
          return (
            <button
              key={o}
              type="button"
              className={cn(
                "flex h-5 items-center justify-center rounded border px-1 font-mono text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply dash offset ${o}`}
              aria-label={`Apply dash offset ${o}`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { strokeDashOffset: o }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Offset · ${o}`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ strokeDashOffset: o })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ strokeDashOffset: o })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              {o}
            </button>
          );
        })}
      </div>

      <Field label="Cap">
        <div className="flex items-center gap-0.5">
          <select
            className="field text-[7px] h-5 min-w-0 flex-1"
            value={cap}
            aria-label="stroke line cap"
            onChange={(e) => {
              const v = e.target.value as CanvasLineCap;
              updateNodes([node.id], { lineCap: v }, true);
              useDesign.getState().setStrokeGhost({ lineCap: v });
            }}
            onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
            onBlur={() => useDesign.getState().setStrokeGhost(null)}
          >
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
              const next = CAPS[(CAPS.indexOf(cap) + 1) % CAPS.length]!;
              updateNodes([node.id], { lineCap: next }, true);
              useDesign.getState().setStrokeGhost(null);
              setStudioStatus(`Cap · ${next}`);
            }}
            onMouseEnter={() => useDesign.getState().setStrokeGhost({ lineCap: CAPS[(CAPS.indexOf(cap) + 1) % CAPS.length]! })}
            onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
            onFocus={() => useDesign.getState().setStrokeGhost({ lineCap: CAPS[(CAPS.indexOf(cap) + 1) % CAPS.length]! })}
            onBlur={() => useDesign.getState().setStrokeGhost(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
        </div>
      </Field>
      <div className="mt-1 flex flex-wrap gap-1" aria-label="line cap presets">
        {([
          { id: "butt" as const, label: "Butt" },
          { id: "round" as const, label: "Round" },
          { id: "square" as const, label: "Square" },
        ] as const).map((preset) => {
          const active = cap === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className={cn(
                "flex h-5 items-center gap-0.5 rounded border px-1 text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} line cap`}
              aria-label={`Apply ${preset.label} line cap`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { lineCap: preset.id }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Cap · ${preset.label}`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ lineCap: preset.id })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ lineCap: preset.id })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              <CapIcon cap={preset.id} />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      <Field label="Join">
        <div className="flex items-center gap-0.5">
          <select
            className="field text-[7px] h-5 min-w-0 flex-1"
            value={join}
            aria-label="stroke line join"
            onChange={(e) => {
              const v = e.target.value as CanvasLineJoin;
              updateNodes([node.id], { lineJoin: v }, true);
              useDesign.getState().setStrokeGhost({ lineJoin: v });
            }}
            onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
            onBlur={() => useDesign.getState().setStrokeGhost(null)}
          >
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
              const next = JOINS[(JOINS.indexOf(join) + 1) % JOINS.length]!;
              updateNodes([node.id], { lineJoin: next }, true);
              useDesign.getState().setStrokeGhost(null);
              setStudioStatus(`Join · ${next}`);
            }}
            onMouseEnter={() => useDesign.getState().setStrokeGhost({ lineJoin: JOINS[(JOINS.indexOf(join) + 1) % JOINS.length]! })}
            onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
            onFocus={() => useDesign.getState().setStrokeGhost({ lineJoin: JOINS[(JOINS.indexOf(join) + 1) % JOINS.length]! })}
            onBlur={() => useDesign.getState().setStrokeGhost(null)}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
              <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Cycle
          </button>
        </div>
      </Field>
      <div className="mt-1 flex flex-wrap gap-1" aria-label="line join presets">
        {([
          { id: "miter" as const, label: "Miter" },
          { id: "round" as const, label: "Round" },
          { id: "bevel" as const, label: "Bevel" },
        ] as const).map((preset) => {
          const active = join === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className={cn(
                "flex h-5 items-center gap-0.5 rounded border px-1 text-[7px] transition-colors",
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor"
                  : "border-border text-ink-dim hover:bg-surface hover:text-ink",
              )}
              title={`Apply ${preset.label} line join`}
              aria-label={`Apply ${preset.label} line join`}
              aria-pressed={active}
              onClick={() => {
                updateNodes([node.id], { lineJoin: preset.id }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Join · ${preset.label}`);
              }}
              onMouseEnter={() => useDesign.getState().setStrokeGhost({ lineJoin: preset.id })}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => useDesign.getState().setStrokeGhost({ lineJoin: preset.id })}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              <JoinIcon join={preset.id} />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {join === "miter" && (
        <Field label={`Miter ${Math.round(miter)}`}>
          <div className="flex items-center gap-0.5">
            <input
              type="range"
              className="range-phosphor h-1 min-w-0 flex-1"
              min={1}
              max={20}
              step={0.5}
              aria-label="stroke miter limit"
              value={miter}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateNodes([node.id], { miterLimit: v });
                useDesign.getState().setStrokeGhost({ miterLimit: v });
              }}
              onPointerDown={() => useDesign.getState().setMiterLimitScrubId(node.id)}
              onPointerUp={() => {
                useDesign.getState().setMiterLimitScrubId(null);
                useDesign.getState().commit();
                useDesign.getState().setStrokeGhost(null);
              }}
              onPointerCancel={() => useDesign.getState().setMiterLimitScrubId(null)}
              onLostPointerCapture={() => useDesign.getState().setMiterLimitScrubId(null)}
            />
            <NumField
              className="field w-9 text-[7px] font-mono"
              value={miter}
              min={1}
              max={32}
              aria-label="stroke miter limit"
              onCommit={(n) => updateNodes([node.id], { miterLimit: n }, true)}
            />
            <button
              type="button"
              className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1.5 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title={`Cycle miter limit by ${miterLimitStep} (Shift+M)`}
              aria-label={`Cycle miter limit by ${miterLimitStep} (Shift+M)`}
              onClick={() => {
                const step = useDesign.getState().miterLimitStep || 2;
                let next = miter + step;
                if (next > 32) next = 1;
                next = Math.round(next * 10) / 10;
                updateNodes([node.id], { miterLimit: next, lineJoin: "miter" }, true);
                useDesign.getState().setStrokeGhost(null);
                setStudioStatus(`Miter · ${next}`);
              }}
              onMouseEnter={() => {
                const step = useDesign.getState().miterLimitStep || 2;
                let next = miter + step;
                if (next > 32) next = 1;
                next = Math.round(next * 10) / 10;
                useDesign.getState().setStrokeGhost({ miterLimit: next, lineJoin: "miter" });
              }}
              onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
              onFocus={() => {
                const step = useDesign.getState().miterLimitStep || 2;
                let next = miter + step;
                if (next > 32) next = 1;
                next = Math.round(next * 10) / 10;
                useDesign.getState().setStrokeGhost({ miterLimit: next, lineJoin: "miter" });
              }}
              onBlur={() => useDesign.getState().setStrokeGhost(null)}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-current fill-none" aria-hidden>
                <path d="M2 5a3 3 0 0 1 5.2-2M8 5a3 3 0 0 1-5.2 2" strokeWidth="1.2" strokeLinecap="round" />
                <path d="M7.2 1.5V3.2H5.5M2.8 8.5V6.8H4.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Cycle
            </button>
            <NumField
              className="field w-8 text-[7px] font-mono"
              value={miterLimitStep}
              min={0.5}
              max={10}
              aria-label="miter limit step"
              onCommit={(v) => useDesign.getState().setMiterLimitStep(v)}
            />
            <button
              type="button"
              className="flex h-5 items-center justify-center rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
              title="Cycle miter limit step (0.5 / 1 / 1.5 / 2 / 4 / 6 / 8)"
              aria-label="Cycle miter limit step"
              onClick={() => useDesign.getState().cycleMiterLimitStep()}
            >
              ⟳
            </button>
          </div>
        </Field>
      )}
      {join === "miter" && (
        <div className="mt-1 flex flex-wrap gap-1" aria-label="miter limit presets">
          {[
            { label: "Soft", value: 2 },
            { label: "Default", value: 4 },
            { label: "Sharp", value: 10 },
            { label: "Hard", value: 20 },
          ].map((preset) => {
            const active = Math.abs(miter - preset.value) < 0.05;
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
                title={`Apply ${preset.label} miter limit (${preset.value})`}
                aria-label={`Apply ${preset.label} miter limit`}
                aria-pressed={active}
                onClick={() => {
                  updateNodes([node.id], { miterLimit: preset.value, lineJoin: "miter" }, true);
                  useDesign.getState().setStrokeGhost(null);
                  setStudioStatus(`${preset.label} miter · ${preset.value}`);
                }}
                onMouseEnter={() => useDesign.getState().setStrokeGhost({ miterLimit: preset.value, lineJoin: "miter" })}
                onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
                onFocus={() => useDesign.getState().setStrokeGhost({ miterLimit: preset.value, lineJoin: "miter" })}
                onBlur={() => useDesign.getState().setStrokeGhost(null)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

export function BrandSwatches({ onPick, compact = false }: { onPick: (hex: string) => void; compact?: boolean }) {
  const kit = loadBrand();
  if (!kit.colors.length) return null;
  return (
    <div className={compact ? "mt-0.5" : "mt-2"}>
      {!compact && <span className="mb-1 block text-[8px] tracking-[0.12em] text-ink-faint uppercase">Brand</span>}
      <div className={cn("flex flex-wrap", compact ? "gap-0.5" : "gap-1")}>
        {kit.colors.map((c) => (
          <button
            key={c.hex}
            type="button"
            className={cn(
              "rounded-full border border-border hover:ring-1 hover:ring-phosphor/60",
              compact ? "size-3.5" : "size-5",
            )}
            style={{ background: c.hex }}
            onClick={() => onPick(c.hex)}
            aria-label={c.name}
            title={c.name}
          />
        ))}
      </div>
    </div>
  );
}

export function BrandQuickApply() {
  const selection = useDesign((s) => s.selection);
  const updateNodes = useDesign((s) => s.updateNodes);
  const [target, setTarget] = useState<"fill" | "stroke">("fill");
  const kit = loadBrand();
  if (!kit.colors.length || selection.length === 0) return null;

  function apply(hex: string) {
    rememberColor(hex);
    const patch = target === "fill" ? { fill: hex } : { stroke: hex };
    updateNodes(selection, patch, true);
    const name = kit.colors.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex;
    setStudioStatus(`Brand ${target} · ${name}`);
  }

  return (
    <div className="mt-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[8px] tracking-[0.12em] text-ink-faint uppercase">Brand apply</span>
        <div className="flex gap-0.5">
          <button
            type="button"
            className={cn(
              "rounded px-1 py-0.5 text-[7px] transition-colors",
              target === "fill" ? "bg-phosphor/15 text-phosphor" : "text-ink-dim hover:text-ink",
            )}
            onClick={() => setTarget("fill")}
            aria-pressed={target === "fill"}
          >
            Fill
          </button>
          <button
            type="button"
            className={cn(
              "rounded px-1 py-0.5 text-[7px] transition-colors",
              target === "stroke" ? "bg-phosphor/15 text-phosphor" : "text-ink-dim hover:text-ink",
            )}
            onClick={() => setTarget("stroke")}
            aria-pressed={target === "stroke"}
          >
            Stroke
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {kit.colors.map((c) => (
          <button
            key={c.hex}
            type="button"
            className="size-5 rounded-full border border-border hover:ring-1 hover:ring-phosphor/60"
            style={{ background: c.hex }}
            onClick={() => apply(c.hex)}
            aria-label={`Apply ${c.name} to ${target}`}
            title={`Apply ${c.name} to ${target}`}
          />
        ))}
      </div>
    </div>
  );
}

export function RecentSwatches({ onPick, compact = false }: { onPick: (hex: string) => void; compact?: boolean }) {
  const [colors, setColors] = useState<string[]>(() => loadRecentColors());
  useEffect(() => {
    const sync = () => setColors(loadRecentColors());
    sync();
    window.addEventListener("voice-design:recent-colors", sync);
    return () => window.removeEventListener("voice-design:recent-colors", sync);
  }, []);
  if (!colors.length) return null;
  return (
    <div className={compact ? "mt-0.5" : "mt-2"}>
      {!compact && (
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[8px] tracking-[0.12em] text-ink-faint uppercase">Recent</span>
          <button
            type="button"
            className="text-[8px] text-ink-faint hover:text-phosphor"
            onClick={() => clearRecentColors()}
            aria-label="Clear recent colours"
          >
            Clear
          </button>
        </div>
      )}
      {compact && (
        <button
          type="button"
          className="mb-0.5 text-[8px] text-ink-faint hover:text-phosphor"
          onClick={() => clearRecentColors()}
          aria-label="Clear recent colours"
        >
          Clear
        </button>
      )}
      <div className={cn("flex flex-wrap", compact ? "gap-0.5" : "gap-1")}>
        {colors.map((hex) => (
          <button
            key={hex}
            type="button"
            className={cn(
              "rounded-full border border-border hover:ring-1 hover:ring-phosphor/60",
              compact ? "size-3.5" : "size-5",
            )}
            style={{ background: hex }}
            onClick={() => onPick(hex)}
            aria-label={hex}
            title={hex}
          />
        ))}
      </div>
    </div>
  );
}

export function ShadowEditor({ nodes }: { nodes: DesignNode[] }) {
  const updateNodes = useDesign((s) => s.updateNodes);
  const mapNodes = useDesign((s) => s.mapNodes);
  const commit = () => useDesign.getState().commit();
  const node = nodes[nodes.length - 1];
  if (!node) return null;
  const ids = nodes.map((n) => n.id);
  const multi = nodes.length > 1;
  const sh = node.shadow;
  const ghost = sh ?? DEFAULT_SHADOW;
  const inset = shadowInset(sh);
  const spread = shadowSpread(sh);
  const mixedOn = multi && new Set(nodes.map((n) => Boolean(n.shadow))).size > 1;
  const mixedColor =
    multi && new Set(nodes.map((n) => n.shadow?.color ?? DEFAULT_SHADOW.color)).size > 1;
  const mixedBlur =
    multi && new Set(nodes.map((n) => n.shadow?.blur ?? DEFAULT_SHADOW.blur)).size > 1;
  const mixedOx =
    multi && new Set(nodes.map((n) => n.shadow?.ox ?? DEFAULT_SHADOW.ox)).size > 1;
  const mixedOy =
    multi && new Set(nodes.map((n) => n.shadow?.oy ?? DEFAULT_SHADOW.oy)).size > 1;
  const mixedSpread = multi && new Set(nodes.map((n) => shadowSpread(n.shadow))).size > 1;
  const mixedInset = multi && new Set(nodes.map((n) => shadowInset(n.shadow))).size > 1;
  const anyOn = nodes.some((n) => n.shadow);
  const densityFactor = Math.max(0.45, 1 - Math.min(8, Math.max(0, nodes.length - 2)) * 0.07);
  const densityGap = densityFactor < 0.7 ? "gap-0" : densityFactor < 0.85 ? "gap-0.5" : "gap-1";
  const primary = node;

  function stampAll(map: (shadow: DesignNode["shadow"]) => NonNullable<DesignNode["shadow"]>, commitNow = false) {
    mapNodes(
      ids,
      (layer) => ({
        ...layer,
        shadow: map(layer.shadow),
      }),
      commitNow,
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-1">
        <span className="text-[8px] text-ink-dim">
          {mixedOn
            ? "Shadow \u00b7 mixed"
            : sh
              ? inset
                ? "Shadow \u00b7 inset"
                : "Shadow \u00b7 drop"
              : "Shadow off"}
        </span>
        <div className="flex items-center gap-0.5">
          {(sh || mixedOn) && (
            <span
              aria-hidden="true"
              title={inset ? "Inset preview" : "Drop preview"}
              className="inline-block size-5 shrink-0 rounded-[4px] border border-border bg-surface-alt"
              data-shadow-preview={inset ? "inset" : "drop"}
              style={{ boxShadow: shadowPreviewCss(ghost) }}
            />
          )}
          <button
            type="button"
            className="h-5 px-1 text-[7px] text-phosphor border border-phosphor/30 rounded"
            onClick={() => updateNodes(ids, { shadow: anyOn ? null : { ...DEFAULT_SHADOW } }, true)}
          >
            {anyOn ? "Clear" : "Add"}
          </button>
        </div>
      </div>
      {(sh || multi) && (
        <div className="mt-1 flex flex-col gap-1">
          <Field label={mixedColor ? "Colour \u00b7 mixed" : "Colour"}>
            <HexColorField
              label="Shadow"
              value={ghost.color}
              onChange={(hex) => {
                rememberColor(hex);
                stampAll((cur) => stampShadowColor(cur, hex), true);
              }}
              onPointerDown={() => useDesign.getState().setShadowColorDragging(true)}
              onPointerUp={() => useDesign.getState().setShadowColorDragging(false)}
            />
            {mixedColor && (
              <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                {nodes.map((n) => {
                  const c = n.shadow?.color ?? DEFAULT_SHADOW.color;
                  return (
                    <button
                      key={`shc-${n.id}`}
                      type="button"
                      className={cn(
                        "flex h-5 items-center gap-0.5 rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[90px] truncate",
                        n.id === primary.id && "border-phosphor bg-phosphor/15 font-semibold",
                      )}
                      title={`Unify colour with ${n.name || n.kind}: ${c}`}
                      aria-label={`Unify colour with ${n.name || n.kind}: ${c}`}
                      onClick={() => stampAll((cur) => stampShadowColor(cur, c), true)}
                    >
                      <span className="size-2 rounded-full border border-border" style={{ background: c }} />
                      {c}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <Field label={mixedBlur ? "Blur \u00b7 mixed" : `Blur ${ghost.blur}`}>
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className={cn("range-phosphor h-1 min-w-0 flex-1", mixedBlur && "opacity-70")}
                data-fill-range="shadow-blur"
                style={{ "--fill-percent": String(Math.max(0, Math.min(1, (mixedBlur ? 0 : ghost.blur) / 80))) } as CSSProperties}
                min={0}
                max={80}
                value={mixedBlur ? 0 : ghost.blur}
                aria-label={mixedBlur ? "layer shadow blur mixed" : "layer shadow blur"}
                onChange={(e) => stampAll((cur) => stampShadowBlur(cur, Number(e.target.value)))}
                onPointerDown={() => useDesign.getState().setShadowBlurScrubId(nodes[0]?.id ?? null)}
                onPointerUp={() => {
                  useDesign.getState().setShadowBlurScrubId(null);
                  commit();
                }}
                onPointerCancel={() => useDesign.getState().setShadowBlurScrubId(null)}
                onLostPointerCapture={() => useDesign.getState().setShadowBlurScrubId(null)}
                onKeyDown={(e) => {
                  const curVal = mixedBlur ? 0 : ghost.blur;
                  const next = nextFromRangeKey(e, curVal, 0, 80, 1);
                  if (next != null) {
                    stampAll((cur) => stampShadowBlur(cur, next));
                    commit();
                  }
                }}
              />
              <NumField
                className="field w-9 text-[7px] font-mono"
                value={mixedBlur ? 0 : ghost.blur}
                mixed={mixedBlur}
                min={0}
                max={80}
                aria-label="shadow blur"
                onCommit={(n) => stampAll((cur) => stampShadowBlur(cur, Math.max(0, Math.min(80, n))), true)}
              />
              {mixedBlur && (
                <>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title={`Unify blur to key (${primary.shadow?.blur ?? DEFAULT_SHADOW.blur})`}
                    aria-label="Unify blur to key"
                    onClick={() => stampAll((cur) => stampShadowBlur(cur, primary.shadow?.blur ?? DEFAULT_SHADOW.blur), true)}
                  >
                    Unify
                  </button>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title="Cycle blur from key"
                    aria-label="Cycle blur from key"
                    onClick={() => {
                      const cur = primary.shadow?.blur ?? DEFAULT_SHADOW.blur;
                      const next = Math.min(80, cur + 2);
                      stampAll((c) => stampShadowBlur(c, next), true);
                    }}
                  >
                    Cycle
                  </button>
                </>
              )}
            </div>
            {mixedBlur && (
              <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                {nodes.map((n) => {
                  const b = n.shadow?.blur ?? DEFAULT_SHADOW.blur;
                  return (
                    <button
                      key={`shb-${n.id}`}
                      type="button"
                      className={cn(
                        "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[70px] truncate",
                        n.id === primary.id && "border-phosphor bg-phosphor/15 font-semibold",
                      )}
                      title={`Unify blur with ${n.name || n.kind}: ${b}`}
                      aria-label={`Unify blur with ${n.name || n.kind}: ${b}`}
                      onClick={() => stampAll((cur) => stampShadowBlur(cur, b), true)}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <Field label={mixedOx ? "X \u00b7 mixed" : `X ${ghost.ox}`}>
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className={cn("range-phosphor h-1 min-w-0 flex-1", mixedOx && "opacity-70")}
                min={-40}
                max={40}
                value={mixedOx ? 0 : ghost.ox}
                aria-label={mixedOx ? "layer shadow x mixed" : "layer shadow x"}
                onChange={(e) => stampAll((cur) => stampShadowOx(cur, Number(e.target.value)))}
                onPointerDown={() => useDesign.getState().setShadowOxScrubId(nodes[0]?.id ?? null)}
                onPointerUp={() => {
                  useDesign.getState().setShadowOxScrubId(null);
                  commit();
                }}
                onPointerCancel={() => useDesign.getState().setShadowOxScrubId(null)}
                onLostPointerCapture={() => useDesign.getState().setShadowOxScrubId(null)}
              />
              <NumField
                className="field w-9 text-[7px] font-mono"
                value={mixedOx ? 0 : ghost.ox}
                mixed={mixedOx}
                min={-40}
                max={40}
                aria-label="shadow x"
                onCommit={(n) => stampAll((cur) => stampShadowOx(cur, Math.max(-40, Math.min(40, n))), true)}
              />
              {mixedOx && (
                <>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title={`Unify X to key (${primary.shadow?.ox ?? DEFAULT_SHADOW.ox})`}
                    aria-label="Unify X to key"
                    onClick={() => stampAll((cur) => stampShadowOx(cur, primary.shadow?.ox ?? DEFAULT_SHADOW.ox), true)}
                  >
                    Unify
                  </button>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title="Cycle X from key"
                    aria-label="Cycle X from key"
                    onClick={() => {
                      const cur = primary.shadow?.ox ?? DEFAULT_SHADOW.ox;
                      const next = Math.max(-40, Math.min(40, cur + 2));
                      stampAll((c) => stampShadowOx(c, next), true);
                    }}
                  >
                    Cycle
                  </button>
                </>
              )}
            </div>
            {mixedOx && (
              <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                {nodes.map((n) => {
                  const v = n.shadow?.ox ?? DEFAULT_SHADOW.ox;
                  return (
                    <button
                      key={`shx-${n.id}`}
                      type="button"
                      className={cn(
                        "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[70px] truncate",
                        n.id === primary.id && "border-phosphor bg-phosphor/15 font-semibold",
                      )}
                      title={`Unify X with ${n.name || n.kind}: ${v}`}
                      aria-label={`Unify X with ${n.name || n.kind}: ${v}`}
                      onClick={() => stampAll((cur) => stampShadowOx(cur, v), true)}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <Field label={mixedOy ? "Y \u00b7 mixed" : `Y ${ghost.oy}`}>
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className={cn("range-phosphor h-1 min-w-0 flex-1", mixedOy && "opacity-70")}
                min={-40}
                max={40}
                value={mixedOy ? 0 : ghost.oy}
                aria-label={mixedOy ? "layer shadow y mixed" : "layer shadow y"}
                onChange={(e) => stampAll((cur) => stampShadowOy(cur, Number(e.target.value)))}
                onPointerDown={() => useDesign.getState().setShadowOyScrubId(nodes[0]?.id ?? null)}
                onPointerUp={() => {
                  useDesign.getState().setShadowOyScrubId(null);
                  commit();
                }}
                onPointerCancel={() => useDesign.getState().setShadowOyScrubId(null)}
                onLostPointerCapture={() => useDesign.getState().setShadowOyScrubId(null)}
              />
              <NumField
                className="field w-9 text-[7px] font-mono"
                value={mixedOy ? 0 : ghost.oy}
                mixed={mixedOy}
                min={-40}
                max={40}
                aria-label="shadow y"
                onCommit={(n) => stampAll((cur) => stampShadowOy(cur, Math.max(-40, Math.min(40, n))), true)}
              />
              {mixedOy && (
                <>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title={`Unify Y to key (${primary.shadow?.oy ?? DEFAULT_SHADOW.oy})`}
                    aria-label="Unify Y to key"
                    onClick={() => stampAll((cur) => stampShadowOy(cur, primary.shadow?.oy ?? DEFAULT_SHADOW.oy), true)}
                  >
                    Unify
                  </button>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title="Cycle Y from key"
                    aria-label="Cycle Y from key"
                    onClick={() => {
                      const cur = primary.shadow?.oy ?? DEFAULT_SHADOW.oy;
                      const next = Math.max(-40, Math.min(40, cur + 2));
                      stampAll((c) => stampShadowOy(c, next), true);
                    }}
                  >
                    Cycle
                  </button>
                </>
              )}
            </div>
            {mixedOy && (
              <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                {nodes.map((n) => {
                  const v = n.shadow?.oy ?? DEFAULT_SHADOW.oy;
                  return (
                    <button
                      key={`shy-${n.id}`}
                      type="button"
                      className={cn(
                        "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[70px] truncate",
                        n.id === primary.id && "border-phosphor bg-phosphor/15 font-semibold",
                      )}
                      title={`Unify Y with ${n.name || n.kind}: ${v}`}
                      aria-label={`Unify Y with ${n.name || n.kind}: ${v}`}
                      onClick={() => stampAll((cur) => stampShadowOy(cur, v), true)}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <Field label={mixedSpread ? "Spread \u00b7 mixed" : `Spread ${spread}`}>
            <div className="flex items-center gap-0.5">
              <input
                type="range"
                className={cn("range-phosphor h-1 min-w-0 flex-1", mixedSpread && "opacity-70")}
                min={0}
                max={40}
                value={mixedSpread ? 0 : spread}
                aria-label={mixedSpread ? "layer shadow spread mixed" : "layer shadow spread"}
                onChange={(e) => stampAll((cur) => stampShadowSpread(cur, Number(e.target.value)))}
                onPointerDown={() => useDesign.getState().setShadowSpreadScrubId(nodes[0]?.id ?? null)}
                onPointerUp={() => {
                  useDesign.getState().setShadowSpreadScrubId(null);
                  commit();
                }}
                onPointerCancel={() => useDesign.getState().setShadowSpreadScrubId(null)}
                onLostPointerCapture={() => useDesign.getState().setShadowSpreadScrubId(null)}
              />
              <NumField
                className="field w-9 text-[7px] font-mono"
                value={mixedSpread ? 0 : spread}
                mixed={mixedSpread}
                min={0}
                max={40}
                aria-label="shadow spread"
                onCommit={(n) => stampAll((cur) => stampShadowSpread(cur, Math.max(0, Math.min(40, n))), true)}
              />
              {mixedSpread && (
                <>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title={`Unify spread to key (${shadowSpread(primary.shadow)})`}
                    aria-label="Unify spread to key"
                    onClick={() => stampAll((cur) => stampShadowSpread(cur, shadowSpread(primary.shadow)), true)}
                  >
                    Unify
                  </button>
                  <button
                    type="button"
                    className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                    title="Cycle spread from key"
                    aria-label="Cycle spread from key"
                    onClick={() => {
                      const cur = shadowSpread(primary.shadow);
                      const next = Math.min(40, cur + 1);
                      stampAll((c) => stampShadowSpread(c, next), true);
                    }}
                  >
                    Cycle
                  </button>
                </>
              )}
            </div>
            {mixedSpread && (
              <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                {nodes.map((n) => {
                  const v = shadowSpread(n.shadow);
                  return (
                    <button
                      key={`shs-${n.id}`}
                      type="button"
                      className={cn(
                        "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[70px] truncate",
                        n.id === primary.id && "border-phosphor bg-phosphor/15 font-semibold",
                      )}
                      title={`Unify spread with ${n.name || n.kind}: ${v}`}
                      aria-label={`Unify spread with ${n.name || n.kind}: ${v}`}
                      onClick={() => stampAll((cur) => stampShadowSpread(cur, v), true)}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <Field label={mixedInset ? "Inset \u00b7 mixed" : inset ? "Inset" : "Drop"}>
            <label className="flex items-center gap-1 text-[8px] text-ink-dim">
              <input
                type="checkbox"
                checked={mixedInset ? false : inset}
                aria-label={mixedInset ? "layer shadow inset mixed" : "layer shadow inset"}
                onChange={(e) => stampAll((cur) => stampShadowInset(cur, e.target.checked), true)}
              />
              Inset
            </label>
            {mixedInset && (
              <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                {nodes.map((n) => {
                  const ins = shadowInset(n.shadow);
                  return (
                    <button
                      key={`shi-${n.id}`}
                      type="button"
                      className={cn(
                        "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[70px] truncate",
                        n.id === primary.id && "border-phosphor bg-phosphor/15 font-semibold",
                      )}
                      title={`Unify inset with ${n.name || n.kind}: ${ins ? "inset" : "drop"}`}
                      aria-label={`Unify inset with ${n.name || n.kind}: ${ins ? "inset" : "drop"}`}
                      onClick={() => stampAll((cur) => stampShadowInset(cur, ins), true)}
                    >
                      {ins ? "in" : "drop"}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        </div>
      )}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[8px] text-ink-dim">
      <span className="mb-0.5 block">{label}</span>
      {children}
    </label>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border py-1.5">
      <div className="mb-1 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">{title}</div>
      <div className="flex flex-col gap-1">{children}</div>
    </section>
  );
}

export function Swatches({ colors, onPick }: { colors: { name: string; hex: string }[]; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {colors.map((c) => (
        <button
          key={c.hex}
          type="button"
          className="size-5 rounded-full border border-border"
          style={{ background: c.hex }}
          onClick={() => onPick(c.hex)}
          aria-label={c.name}
          title={c.name}
        />
      ))}
    </div>
  );
}
