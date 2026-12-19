import { useEffect } from "react";
import { imageNode } from "@/lib/design/node-factory";
import { applyBoolean, requestFitSelection, smoothSelectedPath } from "@/lib/design/boolean-actions";
import {
  cornerLastPenPoint,
  jumpPathHole,
  jumpPathHolePoint,
  nudgeSelectedPathPoints,
  stepPathHole,
  stepPathHolePoint,
} from "@/lib/design/path-actions";
import { clearDistributePreview, commitDistributePreview, getDistributePreview } from "@/lib/design/distribute-preview";
import { clearAlignCommitEcho, clearAlignPreview, commitAlignPreview, getAlignCommitEcho, getAlignPreview } from "@/lib/design/align-preview";
import { useDesign } from "@/lib/design/store";
import { setStudioStatus } from "@/lib/design/studio-status";
import { copySvgToClipboard } from "@/lib/design/export";
import { selectionDocument } from "@/lib/design/selection-document";
import { toast } from "sonner";
import { cropHandleForArrow, nudgeCropHandle } from "@/lib/design/crop-handles";
import { isBitmap } from "@/lib/design/types";
import type { Tool } from "@/lib/design/types";

const KEYS: Record<string, Tool> = {
  v: "select",
  h: "hand",
  r: "rect",
  o: "ellipse",
  l: "line",
  g: "polygon",
  s: "star",
  a: "arrow",
  t: "text",
  p: "pen",
  k: "knife",
  b: "brush",
  e: "eraser",
  m: "image",
  i: "eyedropper",
  f: "frame",
};

export function useShortcuts(_opts?: { onPalette?: () => void }) {
  useEffect(() => {
    const arrows = new Set<string>();
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable;
      const s = useDesign.getState();
      const meta = e.metaKey || e.ctrlKey;

      if (meta && e.key.toLowerCase() === "k") {
        e.preventDefault();
        s.setPaletteOpen(!s.paletteOpen);
        return;
      }

      if (typing) return;

      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        s.setPaletteOpen(true);
        return;
      }

      if (e.key === "Escape") {
        if (getAlignPreview()) {
          e.preventDefault();
          clearAlignPreview();
          return;
        }
        if (getAlignCommitEcho()) {
          e.preventDefault();
          clearAlignCommitEcho();
          return;
        }
        if (getDistributePreview()) {
          e.preventDefault();
          clearDistributePreview();
          return;
        }
        if (s.paletteOpen) {
          s.setPaletteOpen(false);
          return;
        }
        if (s.present) {
          s.setPresent(false);
          return;
        }
        if (s.tool === "pen") {
          e.preventDefault();
          s.finishPen();
          return;
        }
        s.select([]);
        s.setTool("select");
        return;
      }

      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight") && s.doc?.campaignId) {
        e.preventDefault();
        s.nudgeCampaignPage(s.doc.id, e.key === "ArrowLeft" ? -1 : 1);
        return;
      }

      if (s.present) return;

      // Alt+0–9 sets selection opacity to tenths (0.0–0.9). Alt+Shift+0 sets 100%.
      if (e.altKey && !meta && s.selection.length > 0 && /^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (e.shiftKey && e.key === "0") {
          s.updateNodes(s.selection, { opacity: 1 });
        } else if (!e.shiftKey) {
          const tenths = Number(e.key);
          s.updateNodes(s.selection, { opacity: tenths / 10 });
        } else {
          return;
        }
        s.commit();
        return;
      }

      // Alt+Arrow adjusts selection opacity by 1% while the layers panel is focused.
      if (e.altKey && !meta && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        const panel = document.querySelector("[data-layers-panel]");
        if (panel && panel.contains(t)) {
          e.preventDefault();
          const delta = e.key === "ArrowUp" ? 0.01 : -0.01;
          const live = useDesign.getState();
          if (live.selection.length > 0) {
            live.mapNodes(
              live.selection,
              (n) => ({ ...n, opacity: Math.max(0, Math.min(1, (n.opacity ?? 1) + delta)) }),
              true,
            );
          }
          return;
        }
      }

      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (meta && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (e.shiftKey) s.selectSimilar();
        else s.save();
        return;
      }
      if (meta && e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (e.shiftKey) s.duplicateLinked();
        else s.duplicateSelected();
        return;
      }
      if (meta && e.key.toLowerCase() === "a") {
        e.preventDefault();
        s.selectAll();
        return;
      }
      if (meta && e.key.toLowerCase() === "u") {
        e.preventDefault();
        applyBoolean(e.shiftKey ? "subtract" : "union");
        return;
      }
      if (meta && e.key.toLowerCase() === "i") {
        e.preventDefault();
        applyBoolean(e.shiftKey ? "exclude" : "intersect");
        return;
      }
      if (meta && e.key.toLowerCase() === "g") {
        e.preventDefault();
        if (e.shiftKey) s.ungroupSelection();
        else s.groupSelection();
        return;
      }
      if (meta && e.key.toLowerCase() === "c") {
        e.preventDefault();
        if (e.altKey) s.copyStyle();
        else if (e.shiftKey) s.copyOpacity();
        else s.copySelected();
        return;
      }
      if (meta && e.key.toLowerCase() === "x") {
        e.preventDefault();
        s.cutSelected();
        return;
      }
      if (meta && e.key.toLowerCase() === "v") {
        e.preventDefault();
        if (e.altKey) s.pasteStyle();
        else if (e.shiftKey) s.pasteOpacity();
        else s.pasteClipboard();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (s.guideSelection?.length) {
          s.removeSelectedGuides?.();
          return;
        }
        if (s.tool === "pen") {
          const n = s.doc?.nodes.find((x) => x.id === s.selection[0]);
          if (n?.kind === "path") {
            s.popLastPathPoint();
            return;
          }
        }
        s.removeSelected();
        return;
      }

      if (e.key === "Enter" && getAlignPreview()) {
        e.preventDefault();
        commitAlignPreview();
        return;
      }

      if (e.key === "Enter" && getDistributePreview()) {
        e.preventDefault();
        commitDistributePreview();
        return;
      }

      if (e.key === "Enter" && s.tool === "pen") {
        e.preventDefault();
        s.closeSelectedPath();
        return;
      }

      if ((e.key === "Alt" || e.code === "AltLeft" || e.code === "AltRight") && s.tool === "pen" && !meta) {
        if (cornerLastPenPoint()) {
          e.preventDefault();
        }
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "s" && !meta) {
        e.preventDefault();
        smoothSelectedPath();
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "l" && !meta) {
        e.preventDefault();
        s.toggleAspectLocked();
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "b" && !meta) {
        e.preventDefault();
        const order = ["hanging", "alphabetic", "middle"] as const;
        const cur = s.typeBaseline ?? "hanging";
        const idx = order.indexOf(cur);
        const next = order[(idx + 1) % order.length]!;
        s.setTypeBaseline(next);
        const label = next === "hanging" ? "hanging" : next === "alphabetic" ? "alphabetic" : "middle";
        setStudioStatus(`Type baseline: ${label}`);
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "o" && !meta) {
        e.preventDefault();
        const texts = s.doc?.nodes.filter((n) => s.selection.includes(n.id) && n.kind === "text") ?? [];
        if (texts.length === 0) {
          setStudioStatus("No type selected for optical toggle");
          return;
        }
        const anyManual = texts.some((n) => n.kind === "text" && n.opticalSize != null);
        if (anyManual) {
          s.mapNodes(
            texts.map((n) => n.id),
            (n) => {
              if (n.kind !== "text") return n;
              const next = { ...n };
              delete next.opticalSize;
              return next;
            },
            true,
          );
          setStudioStatus("Type optical: auto from size");
        } else {
          s.mapNodes(
            texts.map((n) => n.id),
            (n) => (n.kind === "text" ? { ...n, opticalSize: n.fontSize } : n),
            true,
          );
          setStudioStatus("Type optical: locked to size");
        }
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "r" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for rotation snap");
          return;
        }
        const nodes = doc.nodes.filter((n) => selection.includes(n.id) && !n.locked);
        if (nodes.length === 0) {
          setStudioStatus("Selection locked — cannot snap rotation");
          return;
        }
        const step = s.rotationSnapStep || 15;
        let changed = 0;
        s.mapNodes(
          nodes.map((n) => n.id),
          (n) => {
            const snapped = Math.round(n.rotation / step) * step;
            const clamped = Math.max(-180, Math.min(180, snapped));
            if (clamped !== n.rotation) changed++;
            return { ...n, rotation: clamped };
          },
          true,
        );
        const count = nodes.length;
        setStudioStatus(
          changed > 0
            ? `Snapped rotation to ${step}° · ${changed} of ${count} layer${count === 1 ? "" : "s"}`
            : `Rotation already on ${step}° · ${count} layer${count === 1 ? "" : "s"}`,
        );
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "k" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for cap cycle");
          return;
        }
        const OUTLINE = new Set(["path", "rect", "ellipse", "line", "polygon", "star", "arrow"]);
        const nodes = doc.nodes.filter((n) => selection.includes(n.id) && !n.locked && OUTLINE.has(n.kind));
        if (nodes.length === 0) {
          setStudioStatus("No outline layers to cycle cap");
          return;
        }
        const CAPS: CanvasLineCap[] = ["butt", "round", "square"];
        const first = nodes[nodes.length - 1]!;
        const cur = (first.lineCap ?? "round") as CanvasLineCap;
        const next = CAPS[(CAPS.indexOf(cur) + 1) % CAPS.length]!;
        s.updateNodes(
          nodes.map((n) => n.id),
          { lineCap: next },
          true,
        );
        setStudioStatus(`Cap · ${next} · ${nodes.length} layer${nodes.length === 1 ? "" : "s"}`);
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "j" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for join cycle");
          return;
        }
        const OUTLINE = new Set(["path", "rect", "ellipse", "line", "polygon", "star", "arrow"]);
        const nodes = doc.nodes.filter((n) => selection.includes(n.id) && !n.locked && OUTLINE.has(n.kind));
        if (nodes.length === 0) {
          setStudioStatus("No outline layers to cycle join");
          return;
        }
        const JOINS: CanvasLineJoin[] = ["miter", "round", "bevel"];
        const first = nodes[nodes.length - 1]!;
        const cur = (first.lineJoin ?? "round") as CanvasLineJoin;
        const next = JOINS[(JOINS.indexOf(cur) + 1) % JOINS.length]!;
        s.updateNodes(
          nodes.map((n) => n.id),
          { lineJoin: next },
          true,
        );
        setStudioStatus(`Join · ${next} · ${nodes.length} layer${nodes.length === 1 ? "" : "s"}`);
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "d" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for dash cycle");
          return;
        }
        const OUTLINE = new Set(["path", "rect", "ellipse", "line", "polygon", "star", "arrow"]);
        const nodes = doc.nodes.filter((n) => selection.includes(n.id) && !n.locked && OUTLINE.has(n.kind));
        if (nodes.length === 0) {
          setStudioStatus("No outline layers to cycle dash");
          return;
        }
        const CYCLE = [0, 2, 4, 6, 8, 12, 16, 24];
        const first = nodes[nodes.length - 1]!;
        const cur = Math.round(first.strokeDash ?? 0);
        const idx = CYCLE.findIndex((d) => d > cur);
        const next = idx === -1 ? CYCLE[0]! : CYCLE[idx]!;
        s.updateNodes(
          nodes.map((n) => n.id),
          { strokeDash: next },
          true,
        );
        setStudioStatus(`Dash · ${next} · ${nodes.length} layer${nodes.length === 1 ? "" : "s"}`);
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "e" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for offset cycle");
          return;
        }
        const OUTLINE = new Set(["path", "rect", "ellipse", "line", "polygon", "star", "arrow"]);
        const nodes = doc.nodes.filter((n) => selection.includes(n.id) && !n.locked && OUTLINE.has(n.kind));
        if (nodes.length === 0) {
          setStudioStatus("No outline layers to cycle offset");
          return;
        }
        const step = s.dashOffsetStep || 2;
        const first = nodes[nodes.length - 1]!;
        const cur = Math.round(first.strokeDashOffset ?? 0);
        let next = cur + step;
        if (next > 24) next = -step;
        if (next < -24) next = 0;
        s.updateNodes(
          nodes.map((n) => n.id),
          { strokeDashOffset: next },
          true,
        );
        setStudioStatus(`Offset · ${next} · ${nodes.length} layer${nodes.length === 1 ? "" : "s"}`);
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "m" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for miter cycle");
          return;
        }
        const OUTLINE = new Set(["path", "rect", "ellipse", "line", "polygon", "star", "arrow"]);
        const nodes = doc.nodes.filter((n) => selection.includes(n.id) && !n.locked && OUTLINE.has(n.kind));
        if (nodes.length === 0) {
          setStudioStatus("No outline layers to cycle miter");
          return;
        }
        const step = s.miterLimitStep || 2;
        const first = nodes[nodes.length - 1]!;
        const cur = Math.round(first.miterLimit ?? 4);
        let next = cur + step;
        if (next > 32) next = 1;
        if (next < 1) next = 1;
        s.updateNodes(
          nodes.map((n) => n.id),
          { miterLimit: next, lineJoin: "miter" },
          true,
        );
        setStudioStatus(`Miter · ${next} · ${nodes.length} layer${nodes.length === 1 ? "" : "s"}`);
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "c" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        const selection = s.selection;
        if (!doc || selection.length === 0) {
          setStudioStatus("No selection for SVG copy");
          toast.error("Select a layer first");
          return;
        }
        s.save();
        const slice = selectionDocument(doc, selection);
        if (!slice) {
          setStudioStatus("Could not prepare selection SVG");
          toast.error("Could not prepare selection SVG");
          return;
        }
        void (async () => {
          try {
            await copySvgToClipboard(slice);
            toast.success("Copied selection SVG to clipboard");
            setStudioStatus(
              `Copied selection SVG · ${slice.nodes.length} layer${slice.nodes.length === 1 ? "" : "s"}`,
            );
          } catch {
            toast.error("Could not copy selection SVG — try download instead");
            setStudioStatus("Clipboard unavailable for selection SVG");
          }
        })();
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === "v" && !meta) {
        e.preventDefault();
        const doc = s.doc;
        if (!doc) {
          setStudioStatus("No document for SVG copy");
          toast.error("No document open");
          return;
        }
        s.save();
        void (async () => {
          try {
            await copySvgToClipboard(doc);
            toast.success("Copied SVG to clipboard");
            setStudioStatus(
              `Copied full SVG · ${doc.nodes.length} layer${doc.nodes.length === 1 ? "" : "s"}`,
            );
          } catch {
            toast.error("Could not copy SVG — try download instead");
            setStudioStatus("Clipboard unavailable for SVG");
          }
        })();
        return;
      }

      if (e.shiftKey && e.code === "KeyP" && !meta) {
        e.preventDefault();
        s.togglePresent();
        return;
      }

      if (e.code === "Digit0" || e.key === "0" || e.key === ")") {
        e.preventDefault();
        if (e.shiftKey) requestFitSelection();
        else s.requestFit();
        return;
      }
      if (e.key === "1" && !meta) {
        e.preventDefault();
        s.requestZoom(1);
        return;
      }
      if (e.key === "2" && !meta) {
        e.preventDefault();
        s.requestZoom(2);
        return;
      }
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        s.requestZoom(s.viewport.zoom * 1.15);
        return;
      }
      if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        s.requestZoom(s.viewport.zoom / 1.15);
        return;
      }
      if (e.key === "[") {
        s.setBrush({ size: Math.max(2, s.brush.size - 4) });
        return;
      }
      if (e.key === "]") {
        s.setBrush({ size: Math.min(120, s.brush.size + 4) });
        return;
      }

      if (!meta && s.pathEditHit?.hole != null && (e.key === "Home" || e.key === "End")) {
        const toEnd = e.key === "End";
        if (e.shiftKey) {
          jumpPathHolePoint(toEnd);
          e.preventDefault();
          return;
        }
        if (jumpPathHole(toEnd)) {
          e.preventDefault();
          return;
        }
      }

      const nudge = e.altKey ? 0.5 : e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        if (
          !meta &&
          (e.key === "ArrowUp" || e.key === "ArrowDown") &&
          s.pathEditHit?.hole != null &&
          stepPathHole(e.key === "ArrowDown" ? 1 : -1)
        ) {
          e.preventDefault();
          return;
        }
        if (
          !meta &&
          (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
          s.pathEditHit?.hole != null &&
          stepPathHolePoint(e.key === "ArrowRight" ? 1 : -1)
        ) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        arrows.add(e.key);
        const dx = e.key === "ArrowLeft" ? -nudge : e.key === "ArrowRight" ? nudge : 0;
        const dy = e.key === "ArrowUp" ? -nudge : e.key === "ArrowDown" ? nudge : 0;
        if (s.guideSelection?.length) {
          s.nudgeGuides?.(dx, dy);
          return;
        }
        // Prefer path-point nudge when points are selected on a single path
        if (
          s.selection.length === 1 &&
          (s.pathPointSelection?.length || s.pathEditHit) &&
          nudgeSelectedPathPoints(dx, dy)
        ) {
          return;
        }
        // Alt+arrow nudges a crop edge on a single selected bitmap
        if (e.altKey && s.selection.length === 1) {
          const n = s.doc?.nodes.find((x) => x.id === s.selection[0]);
          if (n && isBitmap(n)) {
            const handle = cropHandleForArrow(e.key);
            if (handle) {
              const patch = nudgeCropHandle(n, handle, dx, dy);
              s.updateNodes([n.id], patch, true);
              setStudioStatus(`Crop ${handle}`);
              return;
            }
          }
        }
        // Alt is the fine step and the snap bypass, matching a drag.
        useDesign.getState().translateSelected(dx, dy, { snap: s.snap && !e.altKey });
      }
      if (meta) return;
      const tool = KEYS[e.key.toLowerCase()];
      if (tool) s.setTool(tool);
    };

    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (!item) return;
      const file = item.getAsFile();
      if (!file) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result);
        const img = new Image();
        img.onload = () => {
          const doc = useDesign.getState().doc;
          if (!doc) return;
          const max = 720;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          useDesign.getState().addNode(
            imageNode({
              x: 80,
              y: 80,
              w: img.width * scale,
              h: img.height * scale,
              src,
            }),
          );
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    };

    const onUp = (e: KeyboardEvent) => {
      if (!arrows.has(e.key)) return;
      arrows.delete(e.key);
      if (arrows.size === 0) useDesign.getState().releaseNudgeGuides();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("paste", onPaste);
    };
  }, []);
}
