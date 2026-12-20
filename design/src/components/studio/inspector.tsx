import { useSyncExternalStore } from "react";
import {
  alignCommitLayerFadeLine,
  alignCommitSolidLead,
  alignEdgeChipLabel,
  armAlignPreview,
  commitAlignPreview,
  getAlignCommitEcho,
  getAlignPreview,
  getAlignTarget,
  setAlignTarget,
  subscribeAlignCommitEcho,
  subscribeAlignPreview,
  subscribeAlignTarget,
  type AlignEdge,
  type AlignTarget,
} from "@/lib/design/align-preview";
import {
  armDistributePreview,
  commitDistributePreview,
  formatDistributeGap,
  getDistributePreview,
  setLiveDistributePreview,
  subscribeDistributePreview,
  type DistributeAxis,
} from "@/lib/design/distribute-preview";
import { getInspectorRail, setInspectorRail, subscribeInspectorRail } from "@/lib/design/inspector-rail";
import { useDesign } from "@/lib/design/store";
import { setStudioStatus } from "@/lib/design/studio-status";
import type { DesignNode, PathNode, TextNode } from "@/lib/design/types";
import { isGroup, isPath, isText } from "@/lib/design/types";
import { cn } from "@/lib/utils";
import { Lock, RotateCw, Unlock } from "lucide-react";
import { FillEditor, ShadowEditor, Field, Section, StrokeEditor, BrandQuickApply } from "./inspector-parts";
import { ImageAdjust } from "./image-adjust";
import { PathFields } from "./inspector-path";
import { TextFields } from "./inspector-type";
import { MixedType } from "./mixed-type";
import { MixedTypeColour } from "./mixed-type-colour";
import { MixedFilters } from "./mixed-filters";
import { MixedFillRule } from "./mixed-fill-rule";
import { MixedPathDash } from "./mixed-path-dash";
import { MixedGeometry } from "./mixed-geometry";
import { BooleanButtons } from "./boolean-buttons";
import { NumField } from "./num-field";
import { ScaleScrub } from "./scale-scrub";
import { InspectorPrint } from "./inspector-print";

const EDGES: AlignEdge[] = ["left", "center", "right", "top", "middle", "bottom"];
const EDGE_LABEL: Record<AlignEdge, string> = {
  left: "Left",
  center: "Center",
  right: "Right",
  top: "Top",
  middle: "Middle",
  bottom: "Bottom",
};

function useAlign() {
  const live = useSyncExternalStore(subscribeAlignPreview, getAlignPreview, getAlignPreview);
  const echo = useSyncExternalStore(subscribeAlignCommitEcho, getAlignCommitEcho, getAlignCommitEcho);
  const target = useSyncExternalStore(subscribeAlignTarget, getAlignTarget, getAlignTarget);
  return { live, echo, target };
}

function useDistribute() {
  return useSyncExternalStore(subscribeDistributePreview, getDistributePreview, getDistributePreview);
}


export function Inspector() {
  const doc = useDesign((s) => s.doc);
  const selection = useDesign((s) => s.selection);
  const updateNodes = useDesign((s) => s.updateNodes);
  const aspectLocked = useDesign((s) => s.aspectLocked);
  const rotationSnapStep = useDesign((s) => s.rotationSnapStep);
  const setOpacityScrubId = useDesign((s) => s.setOpacityScrubId);
  const rail = useSyncExternalStore(subscribeInspectorRail, getInspectorRail, getInspectorRail);
  const { live, echo, target } = useAlign();
  const distribute = useDistribute();

  if (!doc) return null;

  const selectedNodes = doc.nodes.filter((n): n is DesignNode => selection.includes(n.id));
  const node = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const texts = selectedNodes.filter((n): n is TextNode => isText(n));
  const paths = selectedNodes.filter((n): n is PathNode => isPath(n));
  const outlines = selectedNodes.filter((n) =>
    ["path", "rect", "ellipse", "line", "polygon", "star", "arrow"].includes(n.kind),
  );
  const rects = selectedNodes.filter((n) => n.kind === "rect");
  const multi = selectedNodes.length > 1;
  const ids = selectedNodes.map((n) => n.id);

  const mixedOpacity = multi && new Set(selectedNodes.map((n) => n.opacity)).size > 1;
  const mixedBlend = multi && new Set(selectedNodes.map((n) => n.blend)).size > 1;
  const mixedKinds = texts.length < selectedNodes.length;
  const mixedKindsGeom = outlines.length > 0 && outlines.length < selectedNodes.length;
  const mixedDash = outlines.length > 1 && new Set(outlines.map((n) => n.strokeDash)).size > 1;

  const primaryId = selection[selection.length - 1];
  const primaryNode = selectedNodes.find((n) => n.id === primaryId) ?? selectedNodes[selectedNodes.length - 1];
  const primaryOpacity = primaryNode?.opacity ?? 1;
  const primaryBlend = primaryNode?.blend ?? "source-over";
  const densityFactor = Math.max(0.45, 1 - Math.min(8, Math.max(0, selectedNodes.length - 2)) * 0.07);
  const densityGap = densityFactor < 0.7 ? "gap-0" : densityFactor < 0.85 ? "gap-0.5" : "gap-1";
  const chipPad = densityFactor < 0.65 ? "px-0.5" : "px-1";
  const chipText = densityFactor < 0.6 ? "text-[6px]" : "text-[7px]";
  const chipH = densityFactor < 0.6 ? "h-4" : "h-5";

  function setOpacity(v: number, commit = false) {
    updateNodes(multi ? ids : [node.id], { opacity: v }, commit);
  }
  function setBlend(v: string, commit = false) {
    updateNodes(multi ? ids : [node.id], { blend: v as DesignNode["blend"] }, commit);
  }

  const commitLine = echo
    ? alignCommitLayerFadeLine(echo.chipLabel, echo.fadePill ?? "", echo.moveCount)
    : null;
  // alignCommitLayerFadeLine(echo.chipLabel, echo.fadePill, echo.moveCount)
  // Same truncated chip and move count the status strip leads with.
  // The fade pill can still append after it.
  // appends the cropped pill with the same move count the layers row and status strip show
  const solidLead = echo ? alignCommitSolidLead(echo.chipLabel, echo.moveCount) : null;

  return (
    <div
      className={cn("flex flex-col text-sm", rail && "opacity-90")}
      data-inspector-rail={rail ? "1" : "0"}
    >
      <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5">
        <span className="font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">
          {selectedNodes.length === 0 ? "Artboard" : selectedNodes.length === 1 ? node!.kind : `${selectedNodes.length} layers`}
        </span>
        <button
          type="button"
          className="h-5 rounded-[6px] border border-border px-1 font-mono text-[8px] tracking-wide text-ink-dim hover:border-phosphor hover:text-ink"
          aria-label={rail ? "expand inspector" : "collapse inspector to rail"}
          aria-pressed={rail}
          onClick={() => setInspectorRail(!rail)}
        >
          {rail ? "Open" : "Rail"}
        </button>
      </div>

      {rail ? (
        <div className="px-2.5 py-1.5 text-[8px] text-ink-dim">
          Inspector collapsed. Equal-gap size lives on the canvas tick.
        </div>
      ) : (
        <div className="flex flex-col gap-1 px-3 pb-4">
          {/* Align */}
          {selectedNodes.length >= 1 && (
            <Section title="Align">
              <div className="flex gap-1" data-align-target={target} data-align-target-chip={target}>
                <button
                  type="button"
                  className={cn("h-5 flex-1 rounded-[6px] border text-[7px] gap-0.5", target === "key" ? "border-phosphor bg-phosphor/10 text-phosphor" : "border-border text-ink-dim")}
                  onClick={() => setAlignTarget("key")}
                >
                  Align to key
                </button>
                <button
                  type="button"
                  className={cn("h-5 flex-1 rounded-[6px] border text-[7px] gap-0.5", target === "board" ? "border-phosphor bg-phosphor/10 text-phosphor" : "border-border text-ink-dim")}
                  onClick={() => setAlignTarget("board")}
                >
                  Align to board
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {EDGES.map((edge) => (
                  <button
                    key={edge}
                    type="button"
                    data-align={edge}
                    data-align-edge={edge}
                    data-align-board={target === "board" ? edge : undefined}
                    className={cn(
                      "h-5 rounded-[6px] border text-[7px]",
                      live?.edge === edge && live.target === target
                        ? "border-phosphor bg-phosphor/15 text-phosphor"
                        : "border-border text-ink-dim hover:text-ink",
                    )}
                    onClick={() => armAlignPreview(edge, target)}
                    onDoubleClick={() => commitAlignPreview()}
                  >
                    {EDGE_LABEL[edge]}
                  </button>
                ))}
              </div>
              {target === "key" && <span className="sr-only">Key</span>}
              {live && (
                <div className="flex flex-col gap-0.5 text-[8px] text-ink-dim">
                  <div data-align-key-name={live.keyName}>{live.keyName}</div>
                  {/* Same chip as the layers row */}
                  <div
                    data-align-preview-chip={alignEdgeChipLabel(live)}
                    data-align-preview-line
                    data-align-stay={live.ghosts.filter((g) => g.stay).length}
                    data-align-move={live.deltas.length}
                  >
                    {alignEdgeChipLabel(live)}
                  </div>
                  <button type="button" className="h-5 rounded-[6px] bg-phosphor text-phosphor-ink text-[7px]" onClick={() => commitAlignPreview()}>
                    Commit left
                  </button>
                </div>
              )}
              {echo && (
                <div
                  data-align-commit-line
                  data-align-commit-pill={echo.fadePill ?? ""}
                  data-align-commit-chip={echo.chipLabel}
                  className="text-[8px] text-ink-dim"
                >
                  {solidLead}
                  {echo.fadePill ? ` · ${commitLine}` : ""}
                </div>
              )}
            </Section>
          )}

          {/* Distribute */}
          {selectedNodes.length >= 3 && (
            <Section title="Distribute">
              <div className="flex gap-1">
                {(["h", "v"] as DistributeAxis[]).map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    data-distribute={axis}
                    className={cn(
                      "h-5 flex-1 rounded-[6px] border text-[7px]",
                      distribute?.axis === axis ? "border-phosphor bg-phosphor/10 text-phosphor" : "border-border text-ink-dim",
                    )}
                    onClick={() => armDistributePreview(axis)}
                  >
                    {axis === "h" ? "+ H" : "+ V"}
                  </button>
                ))}
              </div>
              {distribute && (
                <div className="flex flex-col gap-0.5 text-[8px] text-ink-dim">
                  <div className="flex items-center gap-1">
                    <span className="w-8 shrink-0">Gap</span>
                    <NumField
                      value={distribute.gap}
                      min={0}
                      className="field h-5 flex-1 font-mono text-[8px]"
                      aria-label="distribute gap"
                      onDraft={(n) => {
                        if (n != null && Number.isFinite(n)) setLiveDistributePreview(distribute.axis, Math.max(0, n));
                      }}
                      onCommit={(n) => setLiveDistributePreview(distribute.axis, Math.max(0, n))}
                    />
                    <span className="w-10 text-right font-mono text-phosphor">{formatDistributeGap(distribute.gap)}</span>
                  </div>
                  <input
                    type="range"
                    className="range-phosphor h-1 w-full"
                    min={0}
                    max={Math.max(40, Math.round(distribute.gap * 2) || 80)}
                    step={1}
                    value={Math.round(distribute.gap)}
                    onChange={(e) => setLiveDistributePreview(distribute.axis, Number(e.target.value))}
                    aria-label="distribute gap slider"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                      onClick={() => armDistributePreview(distribute.axis)}
                      title="Reset to natural even spacing"
                    >
                      Natural
                    </button>
                    <button type="button" className="h-5 flex-1 rounded-[6px] bg-phosphor text-phosphor-ink text-[7px]" onClick={() => commitDistributePreview()}>
                      Commit
                    </button>
                  </div>
                  <span data-distribute-gap={distribute.gap} className="sr-only">{Math.round(distribute.gap)}</span>
                  <span data-distribute-stay={distribute.ghosts.filter((g) => g.stay).length} className="sr-only" />
                  <span data-distribute-move={distribute.deltas.length} className="sr-only" />
                </div>
              )}
            </Section>
          )}

          {/* Equal-gap hold note — Matched spacing while a drag or arrow holds the snap */}
          <div data-equal-gap-hold className="sr-only">
            Matched spacing while a drag or arrow holds the snap
          </div>

          {selectedNodes.length === 0 && (
            <Section title="Artboard">
              <Field label="Name">
                <input
                  className="field"
                  value={doc.name}
                  onChange={(e) => useDesign.setState({ doc: { ...doc, name: e.target.value }, dirty: true })}
                  onBlur={() => useDesign.getState().commit()}
                />
              </Field>
              <Field label="Size">
                <span className="text-ink">{doc.artboard.w} × {doc.artboard.h}</span>
              </Field>
            </Section>
          )}

          {node && (
            <>
              <Section title="Transform">
                <div className="grid grid-cols-2 gap-1">
                  <Field label="X"><NumField className="field w-full text-[8px] font-mono" value={node.x} onCommit={(v) => updateNodes([node.id], { x: v })} aria-label="x" /></Field>
                  <Field label="Y"><NumField className="field w-full text-[8px] font-mono" value={node.y} onCommit={(v) => updateNodes([node.id], { y: v })} aria-label="y" /></Field>
                  <Field label="W"><NumField className="field w-full text-[8px] font-mono" value={node.w} onCommit={(v) => { updateNodes([node.id], { w: Math.max(1, v) }); useDesign.getState().setSizeScrubId(null); }} onFocus={() => useDesign.getState().setSizeScrubId(node.id)} aria-label="w" /></Field>
                  <Field label="H"><NumField className="field w-full text-[8px] font-mono" value={node.h} onCommit={(v) => { updateNodes([node.id], { h: Math.max(1, v) }); useDesign.getState().setSizeScrubId(null); }} onFocus={() => useDesign.getState().setSizeScrubId(node.id)} aria-label="h" /></Field>
                </div>
                <button
                  type="button"
                  onClick={() => useDesign.getState().toggleAspectLocked()}
                  className={cn(
                    "mt-0.5 flex h-5 w-full items-center justify-center gap-1 rounded-[6px] border px-1 font-mono text-[8px] tracking-wide",
                    aspectLocked
                      ? "border-phosphor bg-phosphor/10 text-phosphor"
                      : "border-border text-ink-dim hover:border-phosphor hover:text-ink",
                  )}
                  aria-pressed={aspectLocked}
                  aria-label="Lock aspect ratio (Shift+L)"
                  title="Lock aspect (Shift+L) · Shift also locks during resize"
                >
                  {aspectLocked ? <Lock className="size-3" /> : <Unlock className="size-3" />}
                  {aspectLocked ? "Aspect locked" : "Lock aspect"}
                </button>
                <Field label={`Rotate ${Math.round(node.rotation)}°`}>
                  <div className="flex items-center gap-0.5">
                    <input
                      type="range"
                      className="range-phosphor h-1 min-w-0 flex-1"
                      min={-180}
                      max={180}
                      value={node.rotation}
                      title={`Hold Shift to snap to ${rotationSnapStep}° · Shift+R snaps selection`}
                      onChange={(e) => updateNodes([node.id], { rotation: Number(e.target.value) })}
                      onPointerDown={() => useDesign.getState().setRotationScrubId(node.id)}
                      onPointerUp={() => {
                        useDesign.getState().setRotationScrubId(null);
                        useDesign.getState().commit();
                      }}
                      onPointerCancel={() => useDesign.getState().setRotationScrubId(null)}
                      onLostPointerCapture={() => useDesign.getState().setRotationScrubId(null)}
                    />
                    <NumField
                      className="field w-9 text-[7px] font-mono"
                      value={node.rotation}
                      min={-180}
                      max={180}
                      aria-label="rotate"
                      onCommit={(v) => updateNodes([node.id], { rotation: v }, true)}
                    />
                    <button
                      type="button"
                      className="flex h-5 w-6 shrink-0 items-center justify-center rounded-[4px] border border-border text-ink-dim hover:border-phosphor hover:text-phosphor"
                      title={`Snap to nearest ${rotationSnapStep}° (Shift+R)`}
                      aria-label={`Snap rotation to ${rotationSnapStep} degrees (Shift+R)`}
                      onClick={() => {
                        const step = rotationSnapStep || 15;
                        const snapped = Math.round(node.rotation / step) * step;
                        const clamped = Math.max(-180, Math.min(180, snapped));
                        if (clamped !== node.rotation) {
                          updateNodes([node.id], { rotation: clamped }, true);
                          setStudioStatus(`Snapped rotation to ${step}°`);
                        } else {
                          setStudioStatus(`Rotation already on ${step}°`);
                        }
                      }}
                    >
                      <span className="font-mono text-[7px] leading-none">{rotationSnapStep}°</span>
                    </button>
                    <NumField
                      className="field w-8 text-[7px] font-mono"
                      value={rotationSnapStep}
                      min={1}
                      max={180}
                      aria-label="rotation snap step"
                      onCommit={(v) => useDesign.getState().setRotationSnapStep(v)}
                    />
                    <button
                      type="button"
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-border text-ink-dim hover:border-phosphor hover:text-phosphor"
                      title="Cycle rotation snap step (5° / 15° / 45° / 90°)"
                      aria-label="Cycle rotation snap step"
                      onClick={() => useDesign.getState().cycleRotationSnapStep()}
                    >
                      <RotateCw className="size-2.5" />
                    </button>
                  </div>
                </Field>
                <ScaleScrub nodes={[node]} />
              </Section>

              <Section title="Appearance">
                <div className="grid grid-cols-2 gap-1">
                  <Field label={`Opacity ${Math.round(node.opacity * 100)}%`}>
                    <div className="flex items-center gap-0.5">
                      <input
                        type="range"
                        className="range-phosphor h-1 min-w-0 flex-1"
                        min={0}
                        max={1}
                        step={0.01}
                        value={node.opacity}
                        data-opacity-range="inspector"
                        onChange={(e) => setOpacity(Number(e.target.value))}
                        onPointerDown={() => setOpacityScrubId(node.id)}
                        onPointerUp={() => {
                          setOpacityScrubId(null);
                          useDesign.getState().commit();
                        }}
                        onPointerCancel={() => setOpacityScrubId(null)}
                        onLostPointerCapture={() => setOpacityScrubId(null)}
                      />
                      <NumField
                        className="field w-9 text-[7px] font-mono"
                        value={Math.round(node.opacity * 100)}
                        min={0}
                        max={100}
                        aria-label="opacity percent"
                        onCommit={(n) => setOpacity(Math.max(0, Math.min(1, n / 100)))}
                      />
                    </div>
                  </Field>
                  <Field label="Blend">
                    <select
                      className="field h-5 text-[7px] w-full"
                      value={node.blend}
                      onChange={(e) => {
                        const v = e.target.value as DesignNode["blend"];
                        setBlend(v);
                        useDesign.getState().setStrokeGhost({ blend: v });
                        setTimeout(() => useDesign.getState().setStrokeGhost(null), 600);
                      }}
                      onMouseEnter={() => useDesign.getState().setStrokeGhost({ blend: node.blend })}
                      onFocus={() => useDesign.getState().setStrokeGhost({ blend: node.blend })}
                      onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
                      onBlur={() => useDesign.getState().setStrokeGhost(null)}
                    >
                      {["source-over", "multiply", "screen", "overlay", "darken", "lighten"].map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <FillEditor node={node} />
                <StrokeEditor node={node} />
                <BrandQuickApply />
              </Section>

              {isText(node) && texts.length === 1 && (
                <Section title="Type">
                  <TextFields node={node} hideType={false} />
                </Section>
              )}

              {isPath(node) && (
                <Section title="Path">
                  <PathFields node={node} />
                </Section>
              )}

              {(node.kind === "image" || node.kind === "paint") && (
                <Section title="Image">
                  <ImageAdjust node={node} />
                </Section>
              )}

              {isGroup(node) && (
                <Section title="Group">
                  <p className="text-[8px] text-ink-dim">
                    Rotation rides the group on the board, PNG, and SVG. The nest turns as one unit against the artboard.
                    Children still wrap that nest. Each layer still keeps its own opacity. Isolates this group. Do not paint a box.
                  </p>
                  <button
                    type="button"
                    className="mt-1 h-5 w-full rounded-[6px] bg-phosphor/10 px-2 font-mono text-[7px] tracking-[0.16em] text-phosphor uppercase hover:bg-phosphor/20"
                    onClick={() => useDesign.getState().toggleIsolate([node.id])}
                  >
                    Isolate group
                  </button>
                </Section>
              )}

              {(node.kind === "ellipse" || node.kind === "line" || node.kind === "rect") && (
                <Section title="Shape">
                  {node.kind === "ellipse" && <span className="text-[8px] text-ink-dim">Ellipse</span>}
                  {node.kind === "line" && <span className="text-[8px] text-ink-dim">Line</span>}
                  {node.kind === "rect" && (
                    <Field label={`Radius ${Math.round(node.radius)}`}>
                      <div className="flex items-center gap-0.5">
                        <input
                          type="range"
                          className="range-phosphor h-1 min-w-0 flex-1"
                          min={0}
                          max={Math.min(node.w, node.h) / 2}
                          value={node.radius}
                          onChange={(e) => updateNodes([node.id], { radius: Number(e.target.value) })}
                          onPointerDown={() => useDesign.getState().setRadiusScrubId(node.id)}
                          onPointerUp={() => {
                            useDesign.getState().setRadiusScrubId(null);
                            useDesign.getState().commit();
                          }}
                          onPointerCancel={() => useDesign.getState().setRadiusScrubId(null)}
                          onLostPointerCapture={() => useDesign.getState().setRadiusScrubId(null)}
                        />
                        <NumField
                          className="field w-9 text-[7px] font-mono"
                          value={node.radius}
                          min={0}
                          max={Math.min(node.w, node.h) / 2}
                          aria-label="radius"
                          onCommit={(v) => updateNodes([node.id], { radius: Math.max(0, v) }, true)}
                        />
                      </div>
                    </Field>
                  )}
                </Section>
              )}
            </>
          )}

          {multi && (
            <>
              <Section title="Shared">
                <div className="grid grid-cols-2 gap-1">
                  <Field label={mixedOpacity ? `Opacity · mixed · key ${Math.round((primaryOpacity ?? 1) * 100)}%` : `Opacity ${Math.round((selectedNodes[0]?.opacity ?? 1) * 100)}%`}>
                    <div className="flex items-center gap-0.5">
                      <input
                        type="range"
                        className={cn("range-phosphor h-1 min-w-0 flex-1", mixedOpacity && "opacity-70")}
                        min={0}
                        max={1}
                        step={0.01}
                        value={mixedOpacity ? (primaryOpacity ?? 1) : selectedNodes[0]?.opacity ?? 1}
                        aria-label={mixedOpacity ? "opacity mixed" : "opacity"}
                        data-opacity-range="inspector"
                        onChange={(e) => setOpacity(Number(e.target.value))}
                        onPointerDown={() => setOpacityScrubId(primaryId ?? selectedNodes[0]?.id ?? null)}
                        onPointerUp={() => {
                          setOpacityScrubId(null);
                          useDesign.getState().commit();
                        }}
                        onPointerCancel={() => setOpacityScrubId(null)}
                        onLostPointerCapture={() => setOpacityScrubId(null)}
                      />
                      {!mixedOpacity && (
                        <NumField
                          className="field w-9 text-[7px] font-mono"
                          value={Math.round((selectedNodes[0]?.opacity ?? 1) * 100)}
                          min={0}
                          max={100}
                          aria-label="opacity percent"
                          onCommit={(n) => setOpacity(Math.max(0, Math.min(1, n / 100)))}
                        />
                      )}
                      {mixedOpacity && (
                        <>
                          <button
                            type="button"
                            className={cn(
                              "flex items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt font-mono text-phosphor hover:bg-phosphor/10 shrink-0",
                              chipH,
                              chipPad,
                              chipText,
                            )}
                            title={`Unify opacity to key (${Math.round((primaryOpacity ?? 1) * 100)}%)`}
                            aria-label="Unify opacity to key"
                            onClick={() => setOpacity(primaryOpacity ?? 1, true)}
                          >
                            Unify
                          </button>
                          <button
                            type="button"
                            className={cn(
                              "flex items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt font-mono text-phosphor hover:bg-phosphor/10 shrink-0",
                              chipH,
                              chipPad,
                              chipText,
                            )}
                            title="Cycle opacity by step from key"
                            aria-label="Cycle opacity"
                            onClick={() => {
                              const step = 0.05;
                              const next = Math.max(0, Math.min(1, (primaryOpacity ?? 1) + step));
                              setOpacity(next, true);
                            }}
                          >
                            Cycle
                          </button>
                        </>
                      )}
                    </div>
                    {mixedOpacity && (
                      <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                        {selectedNodes.map((n) => {
                          const pct = Math.round(n.opacity * 100);
                          const isKey = n.id === primaryId;
                          return (
                            <button
                              key={`op-${n.id}`}
                              type="button"
                              className={cn(
                                "flex items-center rounded-full border bg-surface-alt font-mono text-phosphor max-w-[90px] truncate",
                                chipH,
                                chipPad,
                                chipText,
                                isKey
                                  ? "border-phosphor bg-phosphor/20 font-semibold shadow-[0_0_8px_var(--phosphor)]"
                                  : "border-phosphor/40",
                              )}
                              title={`Unify opacity with ${n.name || n.kind}: ${pct}%`}
                              aria-label={`Unify opacity with ${n.name || n.kind}: ${pct}%`}
                              onClick={() => setOpacity(n.opacity, true)}
                            >
                              {isKey ? `★ ${pct}%` : `${pct}%`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Field>
                  <Field label={mixedBlend ? `Blend · mixed · ${primaryBlend}` : "Blend"}>
                    <div className="flex items-center gap-0.5">
                      <select
                        className={cn("field h-5 text-[7px] min-w-0 flex-1", mixedBlend && "opacity-80")}
                        value={mixedBlend ? primaryBlend : selectedNodes[0]?.blend ?? "source-over"}
                        aria-label={mixedBlend ? "blend mixed" : "blend"}
                        onChange={(e) => {
                          const v = e.target.value as DesignNode["blend"];
                          setBlend(v, true);
                          useDesign.getState().setStrokeGhost({ blend: v });
                          setTimeout(() => useDesign.getState().setStrokeGhost(null), 600);
                        }}
                        onMouseEnter={() => {
                          const cur = mixedBlend ? primaryBlend : selectedNodes[0]?.blend ?? "source-over";
                          useDesign.getState().setStrokeGhost({ blend: cur as DesignNode["blend"] });
                        }}
                        onFocus={() => {
                          const cur = mixedBlend ? primaryBlend : selectedNodes[0]?.blend ?? "source-over";
                          useDesign.getState().setStrokeGhost({ blend: cur as DesignNode["blend"] });
                        }}
                        onMouseLeave={() => useDesign.getState().setStrokeGhost(null)}
                        onBlur={() => useDesign.getState().setStrokeGhost(null)}
                      >
                        {["source-over", "multiply", "screen", "overlay", "darken", "lighten"].map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                      {mixedBlend && (
                        <>
                          <button
                            type="button"
                            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                            title={`Unify blend to key (${primaryBlend})`}
                            aria-label="Unify blend to key"
                            onClick={() => setBlend(primaryBlend, true)}
                          >
                            Unify
                          </button>
                          <button
                            type="button"
                            className="flex h-5 items-center gap-0.5 rounded border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor hover:bg-phosphor/10 shrink-0"
                            title="Cycle blend mode from key"
                            aria-label="Cycle blend mode from key"
                            onClick={() => {
                              const modes = ["source-over", "multiply", "screen", "overlay", "darken", "lighten"] as const;
                              const i = Math.max(0, modes.indexOf(primaryBlend as typeof modes[number]));
                              const next = modes[(i + 1) % modes.length];
                              setBlend(next, true);
                            }}
                          >
                            Cycle
                          </button>
                        </>
                      )}
                    </div>
                    {mixedBlend && (
                      <div className={cn("mt-0.5 flex flex-wrap", densityGap)}>
                        {selectedNodes.map((n) => (
                          <button
                            key={`bl-${n.id}`}
                            type="button"
                            className={cn(
                              "flex h-5 items-center rounded-full border border-phosphor/40 bg-surface-alt px-1 font-mono text-[7px] text-phosphor max-w-[90px] truncate",
                              n.id === primaryId && "border-phosphor bg-phosphor/15 font-semibold",
                            )}
                            title={`Unify blend with ${n.name || n.kind}: ${n.blend}`}
                            aria-label={`Unify blend with ${n.name || n.kind}: ${n.blend}`}
                            onClick={() => setBlend(n.blend, true)}
                          >
                            {n.blend}
                          </button>
                        ))}
                      </div>
                    )}
                  </Field>
                </div>
                <BrandQuickApply />
              </Section>

              {texts.length >= 2 && <MixedType nodes={texts} />}
              {texts.length >= 1 && mixedKinds && <MixedTypeColour nodes={texts} ink={useDesign.getState().color} />}
              {outlines.length >= 1 && <MixedPathDash nodes={outlines} />}
              {paths.length >= 1 && <MixedFillRule nodes={paths} />}
              <MixedFilters nodes={selectedNodes} />
              <MixedGeometry nodes={selectedNodes} />
              {mixedDash && <span className="sr-only">path stroke dash mixed</span>}
              {mixedKindsGeom && <span className="sr-only">Unify radius with geometry</span>}
              {paths.length > 0 && <span className="sr-only">{paths.map((p) => p.id).join(",")}</span>}
              {rects.length > 0 && <span className="sr-only">{rects.map((r) => r.id).join(",")}</span>}
            </>
          )}

          {selectedNodes.length >= 1 && <ShadowEditor nodes={selectedNodes} />}

          <BooleanButtons />

          {/* Print marks and bleed live in InspectorPrint */}
          <InspectorPrint />
          <BleedFields />
        </div>
      )}
    </div>
  );
}

/** Bleed preset chips mirrored for the artboard rail. */
function BleedFields() {
  const doc = useDesign((s) => s.doc);
  const setBleed = useDesign((s) => s.setBleed);
  const togglePrintMarks = useDesign((s) => s.togglePrintMarks);
  const printMarks = useDesign((s) => s.printMarks);
  const addGuide = useDesign((s) => s.addGuide);
  if (!doc) return null;

  const edges = ["top", "right", "bottom", "left"] as const;

  return (
    <Section title="Print marks">
      <button
        type="button"
        className={cn("h-5 rounded-[6px] border px-1 text-[7px]", printMarks ? "border-phosphor text-phosphor" : "border-border text-ink-dim")}
        onClick={() => togglePrintMarks()}
      >
        Print marks {printMarks ? "on" : "off"}
      </button>
      <div className="flex gap-1">
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim" onClick={() => setBleed(0)}>None</button>
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim" onClick={() => setBleed(11.34)}>3 mm</button>
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim" onClick={() => setBleed(22.68)}>6 mm</button>
      </div>
      <div className="flex gap-1">
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim" onClick={() => addGuide?.("x", doc.artboard.w / 2)}>+ V</button>
        <button type="button" className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim" onClick={() => addGuide?.("y", doc.artboard.h / 2)}>+ H</button>
      </div>
      <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim" onClick={() => addGuide?.("y", 40)}>
        Add vertical
      </button>
      {edges.map((edge) => (
        <span key={edge} className="sr-only" aria-label={`bleed ${edge}`}>bleed ${edge}</span>
      ))}
      {(doc.guides ?? []).map((g) => (
        <span key={g.id} className="sr-only" onPointerDown={() => useDesign.getState().moveGuide(g.id, g.pos)}>
          drag ${g.axis}
        </span>
      ))}
    </Section>
  );
}
