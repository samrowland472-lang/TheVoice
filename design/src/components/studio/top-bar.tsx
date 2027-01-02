import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Crop, Download, Grid3x3, Maximize2, Minus, Plus, Redo2, Ruler, Save, Scan, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { campaignPages } from "@/lib/design/campaign";
import { campaignDocsFromIndex, campaignReadoutFromSizes, downloadCampaignPdf, downloadCampaignSvg } from "@/lib/design/export-campaign";
import { downloadDataUrl, downloadPrintPdf, downloadSvg, exportJpeg, exportPng, exportPrintPng, slug, copySvgToClipboard } from "@/lib/design/export";
import { drawDocument } from "@/lib/design/render";
import {
  cropIsolateDocument,
  cropSelectionDocument,
  isolateDocument,
  selectionDocument,
} from "@/lib/design/selection-document";
import { FORMATS, formatById, safeInsets } from "@/lib/design/formats";
import { bakePaintNode } from "@/lib/design/paint-bake";
import type { DesignDocument, ProjectMeta } from "@/lib/design/types";
import { markStayOnHub } from "@/lib/design/persist";
import { useDesign } from "@/lib/design/store";
import { setStudioStatus } from "@/lib/design/studio-status";
import { Button } from "@/components/ui/button";
import { NumField } from "./num-field";

function svgGroupExportNote(nodes: { kind: string; opacity: number; blend: string; visible: boolean; rotation?: number }[]) {
  const groups = nodes.filter((n) => n.kind === "group");
  if (!groups.length) return "";
  const rides = groups.some((n) => n.opacity !== 1);
  const isolated = groups.some((n) => n.blend && n.blend !== "source-over");
  const turned = groups.some((n) => n.rotation);
  const hoisted = groups.some(
    (n) => !n.visible && (n.opacity !== 1 || (n.blend && n.blend !== "source-over") || Boolean(n.rotation)),
  );
  return ` · ${groups.length} group${groups.length === 1 ? "" : "s"} wrapped${rides ? " · opacity rides the group" : ""}${isolated ? " · blend isolated" : ""}${turned ? " · rotation rides the group" : ""}${hoisted ? " · hidden nest keeps opacity on PNG" : ""}`;
}


function friendlyAspect(w: number, h: number): string {
  const r = w / h;
  const close = (target: number, tol = 0.015) => Math.abs(r - target) < tol;
  if (close(1)) return "1:1";
  if (close(4 / 5)) return "4:5";
  if (close(5 / 4)) return "5:4";
  if (close(9 / 16)) return "9:16";
  if (close(16 / 9)) return "16:9";
  if (close(3 / 2)) return "3:2";
  if (close(2 / 3)) return "2:3";
  if (close(4 / 1)) return "4:1";
  if (close(Math.SQRT2)) return "√2";
  if (close(1 / Math.SQRT2)) return "1:√2";
  return "";
}

/** One-line practical tip for the selected export preset. Phosphor readout only. */
function formatTip(id: string): string {
  switch (id) {
    case "ig-story":
    case "tiktok":
      return "heavy UI overlays · keep type inside safe";
    case "ig-post":
    case "square":
      return "square feed · center the mark";
    case "ig-portrait":
      return "taller feed · bottom captions";
    case "yt-thumb":
      return "small-size readability · high contrast";
    case "linkedin":
      return "ultra-wide banner · large type only";
    case "x-post":
      return "wide post · 16:9-ish stage";
    case "album":
    case "podcast":
      return "square cover · strong mark";
    case "poster":
    case "flyer":
    case "a4":
      return "print · margins + optional bleed";
    case "card":
      return "small print · high contrast";
    case "logo":
      return "mark · works at small size";
    case "wide":
      return "presentation · 16:9 stage";
    default:
      return "";
  }
}

/** Suggested minimum export scale for the selected preset. Phosphor readout only. */
function recommendedScale(id: string, group: string): number {
  if (group === "Print" || id === "poster" || id === "flyer" || id === "a4" || id === "card") return 2;
  if (id === "album" || id === "podcast" || id === "logo") return 2;
  if (id === "yt-thumb") return 2;
  return 1;
}

/** Color intent hint for the selected export preset. Phosphor readout only. */
function colorIntent(id: string, group: string): string {
  if (group === "Print" || id === "poster" || id === "flyer" || id === "a4" || id === "card") {
    return "print RGB · convert for press";
  }
  return "screen RGB";
}

/** Bleed hint for the selected export preset. Phosphor readout only. */
function bleedNote(id: string, group: string): string {
  if (group === "Print" || id === "poster" || id === "flyer" || id === "a4" || id === "card") {
    return "bleed ~36px (~3mm @300)";
  }
  return "bleed none";
}

/** Crop marks hint for the selected export preset. Phosphor readout only. */
function marksNote(id: string, group: string): string {
  if (group === "Print" || id === "poster" || id === "flyer" || id === "a4" || id === "card") {
    return "crop marks · toggle on for print";
  }
  return "marks none";
}

/** Filename preview for the selected export preset. Phosphor readout only. */
function fileNote(docName: string, presetId: string): string {
  const base = slug(docName || "untitled") || "artboard";
  return `file ${base}-${presetId}.png`;
}

/** DPI target hint for the selected export preset. Phosphor readout only. */
function dpiNote(id: string, group: string): string {
  if (group === "Print" || id === "poster" || id === "flyer" || id === "a4" || id === "card") {
    return "dpi 300 print";
  }
  return "dpi 72–144 screen";
}

/** Rough PNG file-size estimate for the export. Phosphor readout only. */
function sizeNote(pxW: number, pxH: number): string {
  // Uncompressed RGB ~3 bytes/px; typical design PNG compresses ~35–45%.
  const est = pxW * pxH * 3 * 0.4;
  if (est >= 1_000_000) return `~${(est / 1_000_000).toFixed(1)} MB est`;
  return `~${Math.max(1, Math.round(est / 1024))} KB est`;
}

/** Signed pixel delta from current board to selected preset. Phosphor readout only. */
function deltaNote(boardW: number, boardH: number, fmtW: number, fmtH: number): string {
  const dw = fmtW - boardW;
  const dh = fmtH - boardH;
  if (dw === 0 && dh === 0) return "delta exact";
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return `delta ${sign(dw)}×${sign(dh)} px`;
}

export function TopBar() {
  const navigate = useNavigate();
  const doc = useDesign((s) => s.doc);
  const index = useDesign((s) => s.index);
  const dirty = useDesign((s) => s.dirty);
  const save = useDesign((s) => s.save);
  const undo = useDesign((s) => s.undo);
  const redo = useDesign((s) => s.redo);
  const rename = useDesign((s) => s.rename);
  const resizeArtboard = useDesign((s) => s.resizeArtboard);
  const toggleGrid = useDesign((s) => s.toggleGrid);
  const grid = useDesign((s) => s.grid);
  const toggleRulers = useDesign((s) => s.toggleRulers);
  const rulers = useDesign((s) => s.rulers);
  const toggleSafeArea = useDesign((s) => s.toggleSafeArea);
  const safeArea = useDesign((s) => s.safeArea);
  const togglePrintMarks = useDesign((s) => s.togglePrintMarks);
  const printMarks = useDesign((s) => s.printMarks);
  const zoom = useDesign((s) => s.viewport.zoom);
  const togglePresent = useDesign((s) => s.togglePresent);
  const setPaletteOpen = useDesign((s) => s.setPaletteOpen);
  const selection = useDesign((s) => s.selection);
  const isolateSnapshot = useDesign((s) => s.isolateSnapshot);
  const [scale, setScale] = useState(2);
  const [crop, setCrop] = useState<{x:number;y:number;w:number;h:number} | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPreset, setExportPreset] = useState(() => {
    if (typeof localStorage === "undefined") return "ig-post";
    return localStorage.getItem("voice-export-preset") || "ig-post";
  });
  const [presetGroup, setPresetGroup] = useState(() => {
    if (typeof localStorage === "undefined") return "Social";
    return localStorage.getItem("voice-export-preset-group") || "Social";
  });

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem("voice-export-preset", exportPreset);
  }, [exportPreset]);
  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem("voice-export-preset-group", presetGroup);
  }, [presetGroup]);

  if (!doc) return null;

  function exportFile(
    kind:
      | "png"
      | "jpg"
      | "svg"
      | "print"
      | "pdf"
      | "campaign-svg"
      | "campaign-pdf"
      | "sel-png"
      | "sel-svg"
      | "crop-png"
      | "crop-svg"
      | "iso-png"
      | "iso-svg"
      | "iso-crop-png"
      | "iso-crop-svg",
  ) {
    if (!doc) return;
    save();
    const campaign = campaignDocsFromIndex(index, doc);
    if (
      kind === "sel-png" ||
      kind === "sel-svg" ||
      kind === "crop-png" ||
      kind === "crop-svg" ||
      kind === "iso-png" ||
      kind === "iso-svg" ||
      kind === "iso-crop-png" ||
      kind === "iso-crop-svg"
    ) {
      const slice =
        kind === "iso-crop-png" || kind === "iso-crop-svg"
          ? cropIsolateDocument(doc)
          : kind === "iso-png" || kind === "iso-svg"
            ? isolateDocument(doc)
            : kind === "crop-png" || kind === "crop-svg"
              ? cropSelectionDocument(doc, selection)
              : selectionDocument(doc, selection);
      if (!slice) {
        toast.error(kind.startsWith("iso") ? "Isolate a layer first" : "Select a layer first");
        return;
      }
      if (kind.endsWith("svg")) downloadSvg(slice);
      else downloadDataUrl(exportPng(slice, scale), `${slug(slice.name)}.png`);
      const label = kind.startsWith("iso-crop")
        ? "isolate crop"
        : kind.startsWith("iso")
          ? "isolate"
          : kind.startsWith("crop")
            ? "crop"
            : "selection";
      toast.success(
        kind.endsWith("svg")
          ? `Exported ${label} SVG · ${slice.nodes.length} layer${slice.nodes.length === 1 ? "" : "s"}${svgGroupExportNote(slice.nodes)}`
          : `Exported ${label} PNG @${scale}× · ${slice.artboard.width}×${slice.artboard.height}`,
      );
      setExportOpen(false);
      return;
    }
    if (kind === "svg") {
      downloadSvg(doc);
    } else if (kind === "jpg") {
      downloadDataUrl(exportJpeg(doc, scale), `${slug(doc.name)}.jpg`);
    } else if (kind === "print") {
      downloadDataUrl(exportPrintPng(doc), `${slug(doc.name)}-print.png`);
    } else if (kind === "pdf") {
      downloadPrintPdf(doc);
    } else if (kind === "campaign-svg") {
      downloadCampaignSvg(campaign, doc.name);
    } else if (kind === "campaign-pdf") {
      downloadCampaignPdf(campaign, doc.name, scale);
    } else {
      let url = exportPng(doc, scale);
      if (crop) {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * crop.w);
          c.height = Math.round(img.height * crop.h);
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, crop.x * img.width, crop.y * img.height, crop.w * img.width, crop.h * img.height, 0, 0, c.width, c.height);
            downloadDataUrl(c.toDataURL("image/png"), `${slug(doc.name)}.png`);
          }
        };
        img.src = url;
        toast.success(`Exported PNG @${scale}× · cropped`);
        setExportOpen(false);
        return;
      }
      downloadDataUrl(url, `${slug(doc.name)}.png`);
      // cropped or full handled above
    }
    toast.success(
      kind === "campaign-pdf"
        ? `Exported campaign PDF · ${campaignReadoutFromSizes(campaign.map((d) => d.artboard)).label}`
        : kind === "campaign-svg"
          ? `Exported campaign SVG · ${campaignReadoutFromSizes(campaign.map((d) => d.artboard)).label}`
          : kind === "pdf"
            ? "Exported print PDF"
            : kind === "print"
              ? "Exported print PNG @4×"
              : kind === "svg"
                ? `Exported SVG${svgGroupExportNote(doc.nodes)}`
                : `Exported ${kind.toUpperCase()} @${scale}×`,
    );
    setExportOpen(false);
  }

  function exportPresetPng(formatId: string) {
    if (!doc) return;
    save();
    const fmt = formatById(formatId);
    const sx = fmt.width / doc.artboard.width;
    const sy = fmt.height / doc.artboard.height;
    const nodes = doc.nodes.map((n) => {
      const next = { ...n, x: n.x * sx, y: n.y * sy, w: n.w * sx, h: n.kind === "text" ? n.h : n.h * sy };
      if (n.kind === "paint") return bakePaintNode(next, next.w, next.h);
      return next;
    });
    const temp: DesignDocument = {
      ...doc,
      artboard: { ...doc.artboard, width: fmt.width, height: fmt.height, formatId: fmt.id, name: fmt.label },
      nodes,
    };
    downloadDataUrl(exportPng(temp, scale), `${slug(doc.name)}-${fmt.id}.png`);
    toast.success(`Exported ${fmt.label} PNG @${scale}× · ${fmt.width}×${fmt.height}`);
    setExportOpen(false);
  }

  return (
    <header className="flex h-10 shrink-0 items-center gap-0.5 border-b border-border px-1.5 md:gap-1 md:px-2">
      <Button
        variant="ghost"
        size="icon-sm"
        className="size-7 rounded-[6px]"
        onClick={() => {
          markStayOnHub();
          void navigate({ to: "/" });
        }}
        aria-label="Back"
      >
        <ArrowLeft className="size-3.5" />
      </Button>
      <input
        value={doc.name}
        onChange={(e) => rename(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-[10px] font-medium text-ink outline-none md:max-w-xs"
      />
      {dirty && <span className="hidden font-mono text-[8px] text-ink-faint uppercase md:inline">Unsaved</span>}
      <select
        className="hidden h-5 max-w-[120px] rounded-[6px] border border-border bg-surface-alt px-1 text-[8px] text-ink md:block"
        value={doc.artboard.formatId}
        onChange={(e) => resizeArtboard(e.target.value, true)}
        aria-label="Magic resize"
      >
        {FORMATS.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
      </select>
      <div className="hidden items-center gap-0.5 md:flex">
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={() => useDesign.getState().requestZoom(Math.max(0.05, zoom / 1.15))} aria-label="Zoom out">
          <Minus className="size-3.5" />
        </Button>
        <button
          type="button"
          className="min-w-[2.75rem] rounded-[6px] px-1 py-0.5 font-mono text-[9px] text-ink-faint tabular-nums hover:bg-surface-alt hover:text-ink"
          onClick={() => useDesign.getState().requestZoom(1)}
          title="100%"
          aria-label={`Zoom ${Math.round(zoom * 100)} percent, click for 100%`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={() => useDesign.getState().requestZoom(Math.min(8, zoom * 1.15))} aria-label="Zoom in">
          <Plus className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={() => useDesign.getState().requestFit()} aria-label="Fit artboard" title="Fit (0)">
          <Maximize2 className="size-3.5" />
        </Button>
      </div>
      <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={() => setPaletteOpen(true)} aria-label="Command palette">
        <Search className="size-3.5" />
      </Button>
      <div className="hidden items-center gap-1 md:flex">
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={toggleGrid} aria-label="Toggle grid" aria-pressed={grid}>
          <Grid3x3 className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={toggleRulers} aria-label="Toggle rulers" aria-pressed={rulers}>
          <Ruler className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={toggleSafeArea} aria-label="Toggle safe area" aria-pressed={safeArea}>
          <Scan className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={togglePrintMarks} aria-label="Toggle print marks" aria-pressed={printMarks}>
          <Crop className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={togglePresent} aria-label="Present">
          <Maximize2 className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={undo} aria-label="Undo">
          <Undo2 className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={redo} aria-label="Redo">
          <Redo2 className="size-3.5" />
        </Button>
        <Button variant="ghost" size="icon-sm" className="size-7 rounded-[6px]" onClick={() => save()} aria-label="Save">
          <Save className="size-3.5" />
        </Button>
      </div>
      <div className="relative">
        <Button size="sm" className="h-5 rounded-[6px] px-1.5 text-[8px]" onClick={() => setExportOpen((v) => !v)} aria-expanded={exportOpen} aria-label="Export">
          <Download className="size-3.5" />
          <span className="hidden sm:inline">Export</span>
        </Button>
        {exportOpen && (
          <div className="absolute top-9 right-0 z-40 w-48 rounded-[8px] border border-border bg-surface p-1.5 shadow-lg">
            <div className="mb-1.5 rounded-[6px] border border-phosphor/30 bg-surface-alt px-1.5 py-1 font-mono text-[8px] leading-tight text-phosphor">
              <div className="tracking-[0.12em] uppercase text-ink-faint">Export</div>
              <div>
                {doc.artboard.width}×{doc.artboard.height} @ {scale}×
              </div>
            </div>
            <div className="mb-1 flex items-center gap-0.5">
              <input
                type="range"
                min={1}
                max={4}
                step={1}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                aria-label="Export scale"
                className="range-phosphor h-1 flex-1" data-fill-range style={{ ["--fill-percent" as any]: String((scale - 1) / 3) }}
              />
              <NumField
                value={scale}
                min={1}
                max={4}
                onCommit={(n) => setScale(Math.max(1, Math.min(4, Math.round(n))))}
                className="field w-9 text-[7px] font-mono"
                aria-label="Export scale"
              />
            </div>
            <ExportPreview doc={doc} scale={scale} selection={selection} crop={crop} setCrop={setCrop} />
            <Button size="sm" className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]" onClick={() => exportFile("png")}>
              PNG
            </Button>
            <Button size="sm" className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]" onClick={() => exportFile("jpg")}>
              JPG
            </Button>
            <Button size="sm" className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]" onClick={() => exportFile("svg")}>
              SVG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              title="Copy the full artboard SVG · Shift+V"
              onClick={async () => {
                if (!doc) return;
                save();
                try {
                  await copySvgToClipboard(doc);
                  toast.success("Copied SVG to clipboard");
                  setStudioStatus(
                    `Copied full SVG · ${doc.nodes.length} layer${doc.nodes.length === 1 ? "" : "s"}`,
                  );
                  setExportOpen(false);
                } catch {
                  toast.error("Could not copy SVG — try download instead");
                }
              }}
            >
              Copy SVG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={selection.length === 0}
              onClick={() => exportFile("sel-png")}
            >
              Selection PNG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={selection.length === 0}
              onClick={() => exportFile("sel-svg")}
            >
              Selection SVG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={selection.length === 0}
              title="Copy the selected layers (including group contents) as SVG · Shift+C"
              onClick={async () => {
                if (!doc) return;
                save();
                const slice = selectionDocument(doc, selection);
                if (!slice) {
                  toast.error("Select a layer first");
                  return;
                }
                try {
                  await copySvgToClipboard(slice);
                  toast.success("Copied selection SVG to clipboard");
                  setStudioStatus(
                    `Copied selection SVG · ${slice.nodes.length} layer${slice.nodes.length === 1 ? "" : "s"}`,
                  );
                  setExportOpen(false);
                } catch {
                  toast.error("Could not copy selection SVG — try download instead");
                }
              }}
            >
              Copy Selection SVG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={selection.length === 0}
              onClick={() => exportFile("crop-png")}
            >
              Crop PNG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={selection.length === 0}
              onClick={() => exportFile("crop-svg")}
            >
              Crop SVG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={!isolateSnapshot}
              onClick={() => exportFile("iso-png")}
            >
              Isolate PNG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={!isolateSnapshot}
              onClick={() => exportFile("iso-svg")}
            >
              Isolate SVG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={!isolateSnapshot}
              onClick={() => exportFile("iso-crop-png")}
            >
              Isolate crop PNG
            </Button>
            <Button
              size="sm"
              className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]"
              disabled={!isolateSnapshot}
              onClick={() => exportFile("iso-crop-svg")}
            >
              Isolate crop SVG
            </Button>
            <Button size="sm" className="mb-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]" variant="primary" onClick={() => exportFile("print")}>
              Print PNG
            </Button>
            <Button size="sm" className="h-6 w-full rounded-[6px] px-2 text-[9px]" variant="primary" onClick={() => exportFile("pdf")}>
              Print PDF
            </Button>
            <div className="mt-1.5 border-t border-border pt-1.5">
              <div className="mb-1 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">Export presets</div>
              <div className="mb-1 flex flex-wrap gap-0.5">
                {["All", "Social", "Print", "Music", "Brand", "Custom"].map((g) => {
                  const active = presetGroup === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setPresetGroup(g)}
                      aria-pressed={active}
                      className={`rounded-[3px] border px-1 py-px font-mono text-[7px] uppercase tracking-wide transition-all ${
                        active
                          ? "border-phosphor bg-black/85 text-phosphor shadow-[0_0_6px_rgba(63,198,255,0.7)]"
                          : "border-phosphor/35 bg-black/40 text-phosphor/60 hover:border-phosphor/60"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
              <select
                className="mb-1 h-6 w-full rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[9px] text-ink"
                value={exportPreset}
                onChange={(e) => setExportPreset(e.target.value)}
                aria-label="Export preset"
              >
                {FORMATS.filter((f) => presetGroup === "All" || f.group === presetGroup).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} · {f.width}×{f.height}
                  </option>
                ))}
              </select>
              <div className="mb-1.5 flex flex-wrap gap-0.5">
                {FORMATS.filter((f) => presetGroup === "All" || f.group === presetGroup).map((f) => {
                  const isSel = exportPreset === f.id;
                  const filtered = FORMATS.filter((ff) => presetGroup === "All" || ff.group === presetGroup);
                  const n = filtered.length;
                  const density = Math.max(0.65, Math.min(1.1, 5.5 / Math.sqrt(Math.max(1, n))));
                  const short =
                    f.id === "ig-post" ? "IG" :
                    f.id === "ig-portrait" ? "IG·P" :
                    f.id === "ig-story" ? "Story" :
                    f.id === "x-post" ? "X" :
                    f.id === "yt-thumb" ? "YT" :
                    f.id === "linkedin" ? "LI" :
                    f.id === "tiktok" ? "TT" :
                    f.id === "album" ? "Album" :
                    f.id === "podcast" ? "Pod" :
                    f.id === "poster" ? "Post" :
                    f.id === "flyer" ? "Fly" :
                    f.id === "card" ? "Card" :
                    f.id === "logo" ? "Logo" :
                    f.id === "wide" ? "16:9" :
                    f.id === "a4" ? "A4" :
                    f.id === "square" ? "1:1" : f.id.slice(0, 4).toUpperCase();
                  const aspect = f.width / f.height;
                  const miniW = Math.round(9 * density * Math.min(1.5, aspect));
                  const miniH = Math.round(9 * density * Math.min(1.5, 1 / aspect));
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setExportPreset(f.id)}
                      aria-pressed={isSel}
                      title={`${f.label} · ${f.width}×${f.height} · ${f.group}`}
                      className={`relative flex items-center gap-px rounded-[3px] border px-0.5 py-px font-mono text-[7px] leading-none transition-all duration-200 ${
                        isSel
                          ? "border-phosphor bg-black/85 text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.9)] scale-[1.04]"
                          : "border-phosphor/40 bg-black/55 text-phosphor/70 hover:border-phosphor/70 hover:bg-black/70"
                      }`}
                      style={{ fontSize: `${7 * density}px` }}
                    >
                      <span
                        className={`inline-block border ${isSel ? "border-phosphor" : "border-phosphor/50"}`}
                        style={{
                          width: `${miniW}px`,
                          height: `${miniH}px`,
                          background: isSel ? "rgba(63,198,255,0.25)" : "rgba(63,198,255,0.12)",
                        }}
                        aria-hidden
                      />
                      {short}
                    </button>
                  );
                })}
              </div>
              {(() => {
                const fmt = formatById(exportPreset);
                const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
                const d = gcd(fmt.width, fmt.height);
                const aspect = `${fmt.width / d}:${fmt.height / d}`;
                const friendly = friendlyAspect(fmt.width, fmt.height);
                const aspectLabel = friendly && friendly !== aspect ? `${aspect} · ${friendly}` : aspect;
                const matches = doc.artboard.width === fmt.width && doc.artboard.height === fmt.height;
                const insets = safeInsets(exportPreset, fmt.width, fmt.height);
                const safeNote = `safe T${insets.t} B${insets.b} L${insets.l} R${insets.r}`;
                const usableW = Math.max(1, fmt.width - insets.l - insets.r);
                const usableH = Math.max(1, fmt.height - insets.t - insets.b);
                const usablePct = Math.round((usableW * usableH) / (fmt.width * fmt.height) * 100);
                const usableNote = `usable ${usableW}×${usableH} · ${usablePct}%`;
                const baseMp = (fmt.width * fmt.height) / 1e6;
                const exportMp = (baseMp * scale * scale).toFixed(1);
                const exportPxW = Math.round(fmt.width * scale);
                const exportPxH = Math.round(fmt.height * scale);
                const printW = ((fmt.width * scale) / 300).toFixed(1);
                const printH = ((fmt.height * scale) / 300).toFixed(1);
                const resNote = `~${exportMp}MP @${scale}× · ~${printW}×${printH}"@300`;
                const pxNote = `export ${exportPxW}×${exportPxH} px`;
                const orient = fmt.width === fmt.height ? "square" : fmt.width > fmt.height ? "landscape" : "portrait";
                const orientNote = `orient ${orient}`;
                const usableExportW = Math.round(usableW * scale);
                const usableExportH = Math.round(usableH * scale);
                const usablePxNote = `usable export ${usableExportW}×${usableExportH} px`;
                const tip = formatTip(exportPreset);
                const tipNote = tip ? `tip ${tip}` : "";
                const rec = recommendedScale(exportPreset, fmt.group);
                const recNote = scale >= rec ? `rec ${rec}× met` : `rec ${rec}× (now ${scale}×)`;
                const colorNote = colorIntent(exportPreset, fmt.group);
                const bleed = bleedNote(exportPreset, fmt.group);
                const marks = marksNote(exportPreset, fmt.group);
                const file = fileNote(doc.name, exportPreset);
                const dpi = dpiNote(exportPreset, fmt.group);
                const size = sizeNote(exportPxW, exportPxH);
                const boardW = doc.artboard.width;
                const boardH = doc.artboard.height;
                const delta = deltaNote(boardW, boardH, fmt.width, fmt.height);
                const contain = Math.min(fmt.width / boardW, fmt.height / boardH);
                const cover = Math.max(fmt.width / boardW, fmt.height / boardH);
                const fitNote = matches
                  ? "fit exact"
                  : `fit contain ${contain.toFixed(2)}× · cover ${cover.toFixed(2)}×`;
                return (
                  <div
                    className="mt-1.5 rounded-[6px] border border-phosphor/40 bg-black/40 px-1.5 py-1 font-mono text-[7px] leading-tight text-phosphor"
                    title={`${fmt.label} · ${fmt.width}×${fmt.height} · aspect ${aspectLabel} · ${fmt.group}${matches ? " · matches current board" : " · different from current board"} · title-safe ${insets.t}/${insets.b}/${insets.l}/${insets.r} px · usable ${usableW}×${usableH} (${usablePct}%) · ${pxNote} · ${usablePxNote} · ${orientNote} · ${resNote}${tipNote ? " · " + tipNote : ""} · ${recNote} · ${colorNote} · ${bleed} · ${marks} · ${file} · ${dpi} · ${size} · ${delta} · ${fitNote}`}
                    aria-label="Selected export preset readout"
                  >
                    <div className="tracking-[0.1em] uppercase text-ink-faint/80">{fmt.group} · {fmt.label}</div>
                    <div>{fmt.width}×{fmt.height} · {aspectLabel}{matches ? " · board match" : ""}</div>
                    <div className="mt-px text-phosphor/75">{safeNote}</div>
                    <div className="mt-px text-phosphor/75">{usableNote}</div>
                    <div className="mt-px text-phosphor/75">{pxNote}</div>
                    <div className="mt-px text-phosphor/75">{usablePxNote}</div>
                    <div className="mt-px text-phosphor/75">{orientNote}</div>
                    <div className="mt-px text-phosphor/75">{resNote}</div>
                    {tipNote ? <div className="mt-px text-phosphor/75">{tipNote}</div> : null}
                    <div className="mt-px text-phosphor/75">{recNote}</div>
                    <div className="mt-px text-phosphor/75">{colorNote}</div>
                    <div className="mt-px text-phosphor/75">{bleed}</div>
                    <div className="mt-px text-phosphor/75">{marks}</div>
                    <div className="mt-px text-phosphor/75">{file}</div>
                    <div className="mt-px text-phosphor/75">{dpi}</div>
                    <div className="mt-px text-phosphor/75">{size}</div>
                    <div className="mt-px text-phosphor/75">{delta}</div>
                    <div className="mt-px text-phosphor/75">{fitNote}</div>
                  </div>
                );
              })()}
              <div className="flex gap-0.5">
                <Button size="sm" className="h-6 flex-1 rounded-[6px] px-2 text-[9px]" onClick={() => exportPresetPng(exportPreset)}>
                  Export PNG
                </Button>
                <Button
                  size="sm"
                  className="h-6 flex-1 rounded-[6px] px-2 text-[9px]"
                  variant="primary"
                  onClick={() => {
                    resizeArtboard(exportPreset, true);
                    toast.success(`Board set to ${formatById(exportPreset).label}`);
                    setExportOpen(false);
                  }}
                >
                  Apply board
                </Button>
              </div>
            </div>
            {doc.campaignId && (
              <>
                <CampaignExportReadout />
                <Button size="sm" className="mt-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]" onClick={() => exportFile("campaign-svg")}>
                  Campaign SVG
                </Button>
                <Button size="sm" className="mt-0.5 h-6 w-full rounded-[6px] px-2 text-[9px]" variant="primary" onClick={() => exportFile("campaign-pdf")}>
                  Campaign PDF
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}


function ExportPreview({ doc, scale, selection, crop, setCrop }: { doc: DesignDocument; scale: number; selection: string[]; crop: {x:number;y:number;w:number;h:number} | null; setCrop: (c: {x:number;y:number;w:number;h:number} | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [aspectLock, setAspectLock] = useState(false);
  const [hoverHandle, setHoverHandle] = useState<string | null>(null);
  const [focusedHandle, setFocusedHandle] = useState<string | null>(null);
  const [liveNudge, setLiveNudge] = useState(false);
  const [focusedField, setFocusedField] = useState<"x" | "y" | "w" | "h" | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<"x" | "y" | "w" | "h" | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<string | null>(null);
  const [absMode, setAbsMode] = useState(false);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fieldRefs = useRef<Partial<Record<"x" | "y" | "w" | "h", HTMLInputElement | null>>>({});
  const previewDoc = selection.length > 0 ? cropSelectionDocument(doc, selection) ?? doc : doc;
  const isSel = selection.length > 0 && previewDoc !== doc;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const maxW = 168;
    const maxH = 96;
    const aw = Math.max(1, previewDoc.artboard.width);
    const ah = Math.max(1, previewDoc.artboard.height);
    const fit = Math.min(maxW / aw, maxH / ah);
    const cssW = Math.max(32, Math.round(aw * fit));
    const cssH = Math.max(24, Math.round(ah * fit));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawDocument(ctx, previewDoc, {
      dpr,
      viewport: { zoom: fit, x: 0, y: 0 },
      skipChrome: true,
    });
    // Density-aware multi-select index badges on the export preview.
    // 1-based indices in selection order; primary (most recent) gets stronger plate + soft glow.
    if (isSel && selection.length > 1) {
      const primaryId = selection[selection.length - 1];
      const nSel = selection.length;
      const density = Math.max(0.65, Math.min(1.2, 7 / Math.sqrt(nSel)));
      const zoom = fit;
      const selIndex = new Map(selection.map((id, i) => [id, i + 1]));
      ctx.save();
      ctx.font = `${Math.max(7, (9 / zoom) * density)}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const node of previewDoc.nodes) {
        const idx = selIndex.get(node.id);
        if (idx == null) continue;
        const isPrimary = node.id === primaryId;
        const label = String(idx);
        const off = (8 / zoom) * density;
        const ax = node.x + node.w;
        const ay = node.y;
        const bx = ax + off;
        const by = ay - off;
        const pad = (3 / zoom) * density;
        const tw = ctx.measureText(label).width;
        const bw = tw + pad * 2;
        const bh = (11 / zoom) * density;
        const plateX = bx - bw / 2;
        const plateY = by - bh / 2;
        // soft outer glow on primary
        if (isPrimary) {
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.strokeStyle = "rgba(63, 198, 255, 0.9)";
          ctx.lineWidth = (2.4 / zoom) * density;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(plateX - 1.2 / zoom, plateY - 1.2 / zoom, bw + 2.4 / zoom, bh + 2.4 / zoom, 3 / zoom);
          } else {
            ctx.rect(plateX - 1.2 / zoom, plateY - 1.2 / zoom, bw + 2.4 / zoom, bh + 2.4 / zoom);
          }
          ctx.stroke();
          ctx.restore();
        }
        // plate
        ctx.fillStyle = isPrimary ? "rgba(6, 23, 15, 0.95)" : "rgba(6, 23, 15, 0.82)";
        ctx.strokeStyle = isPrimary ? "#7ee0ff" : "#3fc6ff";
        ctx.lineWidth = (isPrimary ? 1.4 : 0.9) / zoom;
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(plateX, plateY, bw, bh, 2.5 / zoom);
        } else {
          ctx.rect(plateX, plateY, bw, bh);
        }
        ctx.fill();
        ctx.stroke();
        // label
        ctx.fillStyle = isPrimary ? "#e8fffb" : "#b8e8ff";
        ctx.fillText(label, bx, by);
      }
      ctx.restore();
    }
    if (crop) {
      ctx.save();
      // Density-aware crop frame: smaller frames get tighter dash and slightly heavier stroke + soft dual glow
      // so the crop window stays legible against dense artboard content in the export preview.
      // Multi-select further densifies the frame so dense layer sets keep a precise crop window.
      const cropArea = crop.w * crop.h;
      const frameDensity = Math.max(0.7, Math.min(1.6, 0.62 / Math.sqrt(cropArea + 0.04))) * (isSel && selection.length > 1 ? Math.max(0.72, Math.min(1.2, 6 / Math.sqrt(selection.length))) : 1);
      ctx.strokeStyle = "rgba(63,198,255,0.92)";
      ctx.lineWidth = (1.05 * frameDensity) * dpr;
      const dash = Math.max(2.5, 4.2 / frameDensity) * dpr;
      const gap = Math.max(1.8, 3.1 / frameDensity) * dpr;
      ctx.setLineDash([dash, gap]);
      const cx = crop.x * canvas.width;
      const cy = crop.y * canvas.height;
      const cw = crop.w * canvas.width;
      const ch = crop.h * canvas.height;
      // soft outer glow
      ctx.save();
      ctx.globalAlpha = 0.28 * frameDensity;
      ctx.lineWidth = (2.8 * frameDensity) * dpr;
      ctx.strokeStyle = "rgba(63,198,255,0.75)";
      ctx.strokeRect(cx, cy, cw, ch);
      ctx.restore();
      ctx.strokeRect(cx, cy, cw, ch);
      // Always-on denser %·px phosphor chips for all four crop edges.
      // Active (focused numeric field or currently dragged handle) edges get brighter stroke + stronger dual-glow plates.
      const aw = previewDoc.artboard.width;
      const ah = previewDoc.artboard.height;
      const activeEdges = new Set<"x" | "y" | "w" | "h">();
      if (focusedField) activeEdges.add(focusedField);
      if (draggingHandle) {
        if (["w", "nw", "sw"].includes(draggingHandle)) activeEdges.add("x");
        if (["e", "ne", "se"].includes(draggingHandle)) activeEdges.add("w");
        if (["n", "nw", "ne"].includes(draggingHandle)) activeEdges.add("y");
        if (["s", "sw", "se"].includes(draggingHandle)) activeEdges.add("h");
      }

      // Solid brighter stroke on active edges
      if (activeEdges.size > 0) {
        ctx.setLineDash([]);
        ctx.strokeStyle = "#3fc6ff";
        ctx.lineWidth = 2.2 * dpr;
        ctx.beginPath();
        if (activeEdges.has("x")) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, cy + ch);
        }
        if (activeEdges.has("y")) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + cw, cy);
        }
        if (activeEdges.has("w")) {
          ctx.moveTo(cx + cw, cy);
          ctx.lineTo(cx + cw, cy + ch);
        }
        if (activeEdges.has("h")) {
          ctx.moveTo(cx, cy + ch);
          ctx.lineTo(cx + cw, cy + ch);
        }
        ctx.stroke();
      }

      ctx.restore();
    }
    if (isSel) {
      ctx.save();
      ctx.strokeStyle = "rgba(63,198,255,0.85)";
      ctx.lineWidth = 1 * dpr;
      const m = 3 * dpr;
      const len = 6 * dpr;
      ctx.beginPath();
      ctx.moveTo(m, m + len);
      ctx.lineTo(m, m);
      ctx.lineTo(m + len, m);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(canvas.width - m, m + len);
      ctx.lineTo(canvas.width - m, m);
      ctx.lineTo(canvas.width - m - len, m);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(m, canvas.height - m - len);
      ctx.lineTo(m, canvas.height - m);
      ctx.lineTo(m + len, canvas.height - m);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(canvas.width - m, canvas.height - m - len);
      ctx.lineTo(canvas.width - m, canvas.height - m);
      ctx.lineTo(canvas.width - m - len, canvas.height - m);
      ctx.stroke();
      ctx.restore();
    }
  }, [previewDoc, isSel, selection, scale, crop, focusedField, draggingHandle, absMode]);

  // Keyboard clear (Esc / Delete / Backspace) and arrows nudge while export preview is open.
  // Focused handle or edge chip + arrows edge-nudges. In % mode: Shift 5%, Ctrl/Cmd 0.2%. In PX mode: 1px / Shift 10px / Ctrl 0.2px (axis-aware). Alt+arrows translates the frame (or edge if hovered/Shift).
  // Tab cycles focus among the eight crop handles and the four always-on edge chips. Live phosphor chip appears beside the active handle during nudge. Edge chips brighten + scale with smooth transition on focus, drag, or hover; Enter focuses the matching numeric field.
  useEffect(() => {
    if (!crop) return;
    const aw = Math.max(1, previewDoc.artboard.width);
    const ah = Math.max(1, previewDoc.artboard.height);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        setCrop(null);
        return;
      }
      // Keyboard shortcut: P toggles absolute PX / percent mode while export preview is active (not typing in a field).
      if ((e.key === "p" || e.key === "P") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
        e.preventDefault();
        setAbsMode((v) => !v);
        return;
      }
      if ((e.altKey || focusedHandle) && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        let stepX = 0.01;
        let stepY = 0.01;
        if (absMode) {
          const pxStep = (e.ctrlKey || e.metaKey) ? 0.2 : e.shiftKey ? 10 : 1;
          stepX = pxStep / aw;
          stepY = pxStep / ah;
        } else {
          const pctStep = (e.ctrlKey || e.metaKey) ? 0.002 : e.shiftKey ? 0.05 : 0.01;
          stepX = pctStep;
          stepY = pctStep;
        }
        let { x, y, w, h } = crop;
        // Focused handle always edge-nudges (arrows alone). Hover prefers edge. Alt without focus translates unless Shift.
        const edge = focusedHandle || (hoverHandle && (e.altKey || e.shiftKey) ? hoverHandle : null);
        const doEdge = Boolean(focusedHandle) || Boolean(edge) || e.shiftKey;
        if (doEdge) {
          const target = edge || focusedHandle || (e.key === "ArrowLeft" ? "w" : e.key === "ArrowRight" ? "e" : e.key === "ArrowUp" ? "n" : "s");
          if (target === "w" || target === "nw" || target === "sw") {
            const nx = Math.max(0, x - stepX);
            const dw = x - nx;
            w = Math.min(1 - nx, w + dw);
            x = nx;
          } else if (target === "e" || target === "ne" || target === "se") {
            w = Math.min(1 - x, w + stepX);
          }
          if (target === "n" || target === "nw" || target === "ne") {
            const ny = Math.max(0, y - stepY);
            const dh = y - ny;
            h = Math.min(1 - ny, h + dh);
            y = ny;
          } else if (target === "s" || target === "sw" || target === "se") {
            h = Math.min(1 - y, h + stepY);
          }
        } else {
          // plain Alt+arrows (no focus/hover): translate the frame
          if (e.key === "ArrowLeft") x = Math.max(0, Math.min(1 - w, x - stepX));
          if (e.key === "ArrowRight") x = Math.max(0, Math.min(1 - w, x + stepX));
          if (e.key === "ArrowUp") y = Math.max(0, Math.min(1 - h, y - stepY));
          if (e.key === "ArrowDown") y = Math.max(0, Math.min(1 - h, y + stepY));
        }
        setCrop({ x, y, w, h });
        setLiveNudge(true);
        if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
        nudgeTimer.current = setTimeout(() => setLiveNudge(false), 900);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [crop, setCrop, hoverHandle, focusedHandle, absMode, previewDoc]);

  const baseW = crop ? Math.round(previewDoc.artboard.width * crop.w) : previewDoc.artboard.width;
  const baseH = crop ? Math.round(previewDoc.artboard.height * crop.h) : previewDoc.artboard.height;
  const outW = Math.round(baseW * scale);
  const outH = Math.round(baseH * scale);
  const aspect = baseH > 0 ? (baseW / baseH).toFixed(2) : "—";
  const glow = 0.18 + scale * 0.12;
  const ring = 0.35 + scale * 0.15;

  const handles = [
    { px: 0, py: 0, k: "nw", cursor: "nwse-resize" },
    { px: 1, py: 0, k: "ne", cursor: "nesw-resize" },
    { px: 1, py: 1, k: "se", cursor: "nwse-resize" },
    { px: 0, py: 1, k: "sw", cursor: "nesw-resize" },
    { px: 0.5, py: 0, k: "n", cursor: "ns-resize" },
    { px: 1, py: 0.5, k: "e", cursor: "ew-resize" },
    { px: 0.5, py: 1, k: "s", cursor: "ns-resize" },
    { px: 0, py: 0.5, k: "w", cursor: "ew-resize" },
  ] as const;

  // Density-aware crop handles: smaller crop frames (higher detail density) get slightly larger hit targets,
  // brighter phosphor fill, and stronger dual-glow so precision work stays readable in the tight export preview.
  // When the export preview is a multi-selection, further densify handles with the selection count so dense
  // layer sets stay legible without the handles swallowing the tight crop window.
  const cropAreaDensity = crop
    ? Math.max(0.72, Math.min(1.55, 0.58 / Math.sqrt(crop.w * crop.h + 0.035)))
    : 1;
  const selDensity = isSel && selection.length > 1
    ? Math.max(0.68, Math.min(1.25, 6.5 / Math.sqrt(selection.length)))
    : 1;
  const cropDensity = cropAreaDensity * selDensity;

  return (
    <div className="mb-1.5 flex flex-col items-center gap-0.5" data-export-preview>
      <div
        className="relative rounded-[4px] border bg-black/40 p-0.5"
        style={{
          borderColor: `rgba(63,198,255,${ring})`,
          boxShadow: `0 0 ${4 + scale * 3}px rgba(63,198,255,${glow})`,
        }}
      >
        <canvas
          ref={canvasRef}
          className="block rounded-[2px]"
          aria-label="Export preview"
          onDoubleClick={() => crop && setCrop(null)}
          title={crop ? "Double-click to clear crop" : undefined}
        />
        {crop && (() => {
          const aw = Math.max(1, previewDoc.artboard.width);
          const ah = Math.max(1, previewDoc.artboard.height);
          const activeEdges = new Set<"x" | "y" | "w" | "h">();
          if (focusedField) activeEdges.add(focusedField);
          if (hoveredEdge) activeEdges.add(hoveredEdge);
          if (draggingHandle) {
            if (["w", "nw", "sw"].includes(draggingHandle)) activeEdges.add("x");
            if (["e", "ne", "se"].includes(draggingHandle)) activeEdges.add("w");
            if (["n", "nw", "ne"].includes(draggingHandle)) activeEdges.add("y");
            if (["s", "sw", "se"].includes(draggingHandle)) activeEdges.add("h");
          }
          const chips: Array<{ field: "x" | "y" | "w" | "h"; label: string; style: CSSProperties }> = [
            { field: "x", label: absMode ? `${Math.round(crop.x * aw)}px · ${Math.round(crop.x * 1000) / 10}%` : `${Math.round(crop.x * 1000) / 10}% · ${Math.round(crop.x * aw)}px`, style: { left: `${crop.x * 100}%`, top: `${(crop.y + crop.h / 2) * 100}%`, transform: "translate(-100%, -50%)", marginLeft: "-4px" } },
            { field: "y", label: absMode ? `${Math.round(crop.y * ah)}px · ${Math.round(crop.y * 1000) / 10}%` : `${Math.round(crop.y * 1000) / 10}% · ${Math.round(crop.y * ah)}px`, style: { left: `${(crop.x + crop.w / 2) * 100}%`, top: `${crop.y * 100}%`, transform: "translate(-50%, -100%)", marginTop: "-4px" } },
            { field: "w", label: absMode ? `${Math.round(crop.w * aw)}px · ${Math.round(crop.w * 1000) / 10}%` : `${Math.round(crop.w * 1000) / 10}% · ${Math.round(crop.w * aw)}px`, style: { left: `${(crop.x + crop.w) * 100}%`, top: `${(crop.y + crop.h / 2) * 100}%`, transform: "translate(0%, -50%)", marginLeft: "4px" } },
            { field: "h", label: absMode ? `${Math.round(crop.h * ah)}px · ${Math.round(crop.h * 1000) / 10}%` : `${Math.round(crop.h * 1000) / 10}% · ${Math.round(crop.h * ah)}px`, style: { left: `${(crop.x + crop.w / 2) * 100}%`, top: `${(crop.y + crop.h) * 100}%`, transform: "translate(-50%, 0%)", marginTop: "4px" } },
          ];
          return chips.map(({ field, label, style }) => {
            const active = activeEdges.has(field);
            return (
              <button
                key={field}
                type="button"
                tabIndex={0}
                className={`pointer-events-auto absolute z-20 rounded-[3px] border px-1 py-px font-mono text-[7px] leading-none shadow-[0_0_6px_rgba(63,198,255,0.6)] outline-none transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-phosphor focus-visible:ring-offset-1 focus-visible:ring-offset-black ${active ? "border-phosphor bg-black/85 text-phosphor shadow-[0_0_12px_rgba(63,198,255,0.95)] scale-105" : "border-phosphor/55 bg-black/65 text-phosphor/80 hover:border-phosphor/80 hover:bg-black/75"} ${absMode ? "ring-1 ring-phosphor/40" : ""}`}
                style={style}
                onFocus={() => setFocusedField(field)}
                onBlur={() => setFocusedField((f) => (f === field ? null : f))}
                onMouseEnter={() => setHoveredEdge(field)}
                onMouseLeave={() => setHoveredEdge(null)}
                onClick={() => {
                  setFocusedField(field);
                  fieldRefs.current[field]?.focus();
                }}
                onDoubleClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setAbsMode((v) => !v);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fieldRefs.current[field]?.focus();
                    return;
                  }
                  if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
                    e.preventDefault();
                    e.stopPropagation();
                    const aw = Math.max(1, previewDoc.artboard.width);
                    const ah = Math.max(1, previewDoc.artboard.height);
                    const step = absMode
                      ? ((e.ctrlKey || e.metaKey) ? 0.2 : e.shiftKey ? 10 : 1) / (field === "x" || field === "w" ? aw : ah)
                      : ((e.ctrlKey || e.metaKey) ? 0.002 : e.shiftKey ? 0.05 : 0.01);
                    let { x, y, w, h } = crop!;
                    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
                    if (field === "x") {
                      const nx = Math.max(0, Math.min(1 - w, x + dir * step));
                      setCrop({ ...crop!, x: nx });
                    } else if (field === "y") {
                      const ny = Math.max(0, Math.min(1 - h, y + dir * step));
                      setCrop({ ...crop!, y: ny });
                    } else if (field === "w") {
                      const nw = Math.max(0.01, Math.min(1 - x, w + dir * step));
                      setCrop({ ...crop!, w: nw });
                    } else if (field === "h") {
                      const nh = Math.max(0.01, Math.min(1 - y, h + dir * step));
                      setCrop({ ...crop!, h: nh });
                    }
                    setLiveNudge(true);
                    if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
                    nudgeTimer.current = setTimeout(() => setLiveNudge(false), 900);
                  }
                }}
                title={`Focus ${field.toUpperCase()} field · ${label} · hover/focus brightens · Tab cycle · Enter focuses field · arrows nudge · double-click or P toggles % / PX`}
                aria-label={`Crop ${field} measurement`}
              >
                {label}
              </button>
            );
          });
        })()}
        {handles.map(({ px, py, k, cursor }) => {
          const cx = crop ? crop.x + px * crop.w : px;
          const cy = crop ? crop.y + py * crop.h : py;
          const isCorner = k.length === 2;
          const baseSize = (isCorner ? 10 : 6) * cropDensity;
          const active = hoverHandle === k || focusedHandle === k;
          const size = active ? baseSize * 1.28 : baseSize;
          const glowA = active ? 0.95 : isCorner ? 0.72 : 0.48;
          const glowSpread = (active ? 11 : isCorner ? 7 : 4.5) * cropDensity;
          const fillA = active ? 1 : isCorner ? 0.55 * cropDensity : 0.32 * cropDensity;
          return (
            <div
              key={k}
              tabIndex={0}
              role="button"
              aria-label={`Crop ${k} handle`}
              className={`absolute rounded-full border border-phosphor outline-none focus-visible:ring-2 focus-visible:ring-phosphor focus-visible:ring-offset-1 focus-visible:ring-offset-black ${focusedHandle === k ? "ring-2 ring-phosphor" : ""}`}
              style={{
                left: `${cx * 100}%`,
                top: `${cy * 100}%`,
                width: size,
                height: size,
                marginLeft: -size / 2,
                marginTop: -size / 2,
                background: `rgba(63,198,255,${fillA})`,
                boxShadow: `0 0 ${glowSpread}px rgba(63,198,255,${glowA}), 0 0 ${glowSpread * 0.45}px rgba(63,198,255,${glowA * 0.55})`,
                cursor,
                transition: "width 120ms ease, height 120ms ease, box-shadow 120ms ease, background 120ms ease",
              }}
              onFocus={() => setFocusedHandle(k)}
              onBlur={() => setFocusedHandle(null)}
              onPointerEnter={() => setHoverHandle(k)}
              onPointerLeave={() => setHoverHandle(null)}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingHandle(k);
                const startX = e.clientX;
                const startY = e.clientY;
                const startCrop = crop || { x: 0, y: 0, w: 1, h: 1 };
                const startAspect = startCrop.h > 0 ? startCrop.w / startCrop.h : 1;
                const move = (ev: PointerEvent) => {
                  const dx = (ev.clientX - startX) / 160;
                  const dy = (ev.clientY - startY) / 90;
                  let nx = startCrop.x, ny = startCrop.y, nw = startCrop.w, nh = startCrop.h;
                  const shiftLock = aspectLock || ev.shiftKey;
                  if (k === "nw") { nx += dx; ny += dy; nw -= dx; nh -= dy; }
                  else if (k === "ne") { ny += dy; nw += dx; nh -= dy; }
                  else if (k === "se") { nw += dx; nh += dy; }
                  else if (k === "sw") { nx += dx; nw -= dx; nh += dy; }
                  else if (k === "n") { ny += dy; nh -= dy; }
                  else if (k === "s") { nh += dy; }
                  else if (k === "e") { nw += dx; }
                  else if (k === "w") { nx += dx; nw -= dx; }
                  if (shiftLock && (k === "nw" || k === "ne" || k === "se" || k === "sw")) {
                    if (Math.abs(dx) > Math.abs(dy)) {
                      nh = nw / startAspect;
                      if (k === "nw" || k === "ne") ny = startCrop.y + startCrop.h - nh;
                    } else {
                      nw = nh * startAspect;
                      if (k === "nw" || k === "sw") nx = startCrop.x + startCrop.w - nw;
                    }
                  }
                  nw = Math.max(0.05, Math.min(1 - nx, nw));
                  nh = Math.max(0.05, Math.min(1 - ny, nh));
                  nx = Math.max(0, Math.min(1 - nw, nx));
                  ny = Math.max(0, Math.min(1 - nh, ny));
                  setCrop({ x: nx, y: ny, w: nw, h: nh });
                };
                const up = () => {
                  window.removeEventListener("pointermove", move);
                  window.removeEventListener("pointerup", up);
                  setDraggingHandle(null);
                };
                window.addEventListener("pointermove", move);
                window.addEventListener("pointerup", up);
              }}
            />
          );
        })}
        {focusedHandle && liveNudge && crop && (() => {
          const h = handles.find((hh) => hh.k === focusedHandle);
          if (!h) return null;
          const cx = crop.x + h.px * crop.w;
          const cy = crop.y + h.py * crop.h;
          const aw = previewDoc.artboard.width;
          const ah = previewDoc.artboard.height;
          const wPct = Math.round(crop.w * 1000) / 10;
          const hPct = Math.round(crop.h * 1000) / 10;
          const wPx = Math.round(crop.w * aw);
          const hPx = Math.round(crop.h * ah);
          const label = (focusedHandle === "w" || focusedHandle === "e" || focusedHandle.includes("w") || focusedHandle.includes("e"))
            ? `W ${wPct}% · ${wPx}px`
            : `H ${hPct}% · ${hPx}px`;
          const corner = focusedHandle.length === 2;
          const full = corner ? `W${wPct}%·${wPx} H${hPct}%·${hPx}` : label;
          return (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-[3px] border border-phosphor bg-black/80 px-1 py-px font-mono text-[7px] leading-none text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.8)]"
              style={{ left: `${cx * 100}%`, top: `${(cy * 100) + 3}%` }}
            >
              {full}
            </div>
          );
        })()}
        <div className="absolute -right-1 -top-1 rounded-[3px] border border-phosphor/60 bg-black/70 px-0.5 py-px font-mono text-[7px] leading-none text-phosphor">
          {scale}×
        </div>
        {isSel && (
          <div className="absolute -left-1 -top-1 rounded-[3px] border border-phosphor/60 bg-black/70 px-0.5 py-px font-mono text-[7px] leading-none text-phosphor">
            SEL·{previewDoc.nodes.length}
          </div>
        )}
        <button
          type="button"
          className={`absolute -right-1 -bottom-1 rounded-[3px] border px-0.5 py-px font-mono text-[7px] leading-none ${aspectLock ? "border-phosphor bg-phosphor/20 text-phosphor" : "border-phosphor/40 bg-black/70 text-ink-faint"}`}
          onClick={() => setAspectLock((v) => !v)}
          title="Aspect lock (or hold Shift)"
          aria-pressed={aspectLock}
        >
          {aspectLock ? "LOCK" : "FREE"}
        </button>
        {crop && (
          <button
            type="button"
            className="absolute -left-1 -bottom-1 rounded-[3px] border border-phosphor/60 bg-black/70 px-0.5 py-px font-mono text-[7px] leading-none text-phosphor"
            onClick={() => setCrop(null)}
            title="Clear crop frame (Esc / Del / double-click) · Tab cycles handles + edge chips · arrows on focused handle or edge chip edge-nudge (%: Shift 5% Ctrl 0.2%; PX: 1px Shift 10px Ctrl 0.2px) · Alt+arrows move frame · type % or absolute px in fields (toggle PX/% · P key or double-click edge chip · arrows ±0.1%/1px Shift ±1%/10px · LOCK keeps aspect · Enter commits) · click or Tab or hover edge chips to focus/brighten the matching field (mode-mirrored %·px or px·%; brighter on focus/drag/hover) · double-click edge chip or P toggles % / PX"
          >
            CLR
          </button>
        )}
      </div>
      <div className={`rounded-[3px] border px-1 py-px font-mono text-[9px] leading-none tracking-wide ${liveNudge || focusedField ? "border-phosphor bg-phosphor/15 text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.6)]" : "border-phosphor/50 bg-black/50 text-phosphor"}`}>
        {outW}×{outH}{isSel ? ` · sel ${selection.length}` : ""}
        {crop ? (
          <span className="ml-1">
            · <span className={focusedField === "x" ? "text-white font-semibold" : ""}>X{absMode ? Math.round(crop.x * previewDoc.artboard.width) : Math.round(crop.x * 1000) / 10}</span>
            · <span className={focusedField === "y" ? "text-white font-semibold" : ""}>Y{absMode ? Math.round(crop.y * previewDoc.artboard.height) : Math.round(crop.y * 1000) / 10}</span>
            · <span className={focusedField === "w" ? "text-white font-semibold" : ""}>W{absMode ? Math.round(crop.w * previewDoc.artboard.width) : Math.round(crop.w * 1000) / 10}</span>
            · <span className={focusedField === "h" ? "text-white font-semibold" : ""}>H{absMode ? Math.round(crop.h * previewDoc.artboard.height) : Math.round(crop.h * 1000) / 10}</span>{absMode ? "px" : "%"}
          </span>
        ) : null}
      </div>
      {crop && (() => {
        const aw = Math.max(1, previewDoc.artboard.width);
        const ah = Math.max(1, previewDoc.artboard.height);
        const unit = absMode ? "px" : "%";
        const step = absMode ? 1 : 0.1;
        const shiftStep = absMode ? 10 : 1;
        const xVal = absMode ? Math.round(crop.x * aw) : Math.round(crop.x * 1000) / 10;
        const yVal = absMode ? Math.round(crop.y * ah) : Math.round(crop.y * 1000) / 10;
        const wVal = absMode ? Math.round(crop.w * aw) : Math.round(crop.w * 1000) / 10;
        const hVal = absMode ? Math.round(crop.h * ah) : Math.round(crop.h * 1000) / 10;
        const applyX = (raw: number) => {
          const nx = absMode
            ? Math.max(0, Math.min(1 - crop.w, raw / aw))
            : Math.max(0, Math.min(1 - crop.w, raw / 100));
          setCrop({ ...crop, x: nx });
          setLiveNudge(true);
          if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
          nudgeTimer.current = setTimeout(() => setLiveNudge(false), 900);
        };
        const applyY = (raw: number) => {
          const ny = absMode
            ? Math.max(0, Math.min(1 - crop.h, raw / ah))
            : Math.max(0, Math.min(1 - crop.h, raw / 100));
          setCrop({ ...crop, y: ny });
          setLiveNudge(true);
          if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
          nudgeTimer.current = setTimeout(() => setLiveNudge(false), 900);
        };
        const applyW = (raw: number) => {
          let nw = absMode
            ? Math.max(1, Math.min(aw - Math.round(crop.x * aw), raw)) / aw
            : Math.max(0.01, Math.min(1 - crop.x, raw / 100));
          let nh = crop.h;
          if (aspectLock && crop.w > 0 && crop.h > 0) {
            const aspect = crop.w / crop.h;
            nh = nw / aspect;
            if (nh > 1 - crop.y) {
              nh = Math.max(0.01, 1 - crop.y);
              nw = Math.max(0.01, Math.min(1 - crop.x, nh * aspect));
            }
            nh = Math.max(0.01, Math.min(1 - crop.y, nh));
          }
          setCrop({ ...crop, w: Math.max(0.01, Math.min(1 - crop.x, nw)), h: nh });
          setLiveNudge(true);
          if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
          nudgeTimer.current = setTimeout(() => setLiveNudge(false), 900);
        };
        const applyH = (raw: number) => {
          let nh = absMode
            ? Math.max(1, Math.min(ah - Math.round(crop.y * ah), raw)) / ah
            : Math.max(0.01, Math.min(1 - crop.y, raw / 100));
          let nw = crop.w;
          if (aspectLock && crop.w > 0 && crop.h > 0) {
            const aspect = crop.w / crop.h;
            nw = nh * aspect;
            if (nw > 1 - crop.x) {
              nw = Math.max(0.01, 1 - crop.x);
              nh = Math.max(0.01, Math.min(1 - crop.y, nw / aspect));
            }
            nw = Math.max(0.01, Math.min(1 - crop.x, nw));
          }
          setCrop({ ...crop, w: nw, h: Math.max(0.01, Math.min(1 - crop.y, nh)) });
          setLiveNudge(true);
          if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
          nudgeTimer.current = setTimeout(() => setLiveNudge(false), 900);
        };
        return (
        <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1 font-mono text-[7px] leading-none text-phosphor">
          <span className="text-ink-faint">X</span>
          <input
            ref={(el) => { fieldRefs.current.x = el; }}
            type="number"
            step={step}
            min={0}
            max={absMode ? Math.round(aw) : 100}
            value={xVal}
            onChange={(e) => {
              const raw = Number(e.target.value);
              if (Number.isFinite(raw)) applyX(raw);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const s = e.shiftKey ? shiftStep : step;
                const cur = Number(e.currentTarget.value);
                if (!Number.isFinite(cur)) return;
                const next = Math.max(0, cur + (e.key === "ArrowUp" ? s : -s));
                applyX(next);
              }
            }}
            onFocus={() => setFocusedField("x")}
            onBlur={() => setFocusedField(null)}
            className="w-9 rounded-[2px] border border-phosphor/40 bg-black/60 px-0.5 py-px text-center text-phosphor outline-none focus:border-phosphor focus:shadow-[0_0_4px_rgba(63,198,255,0.6)]"
            aria-label={`Crop X ${unit}`}
          />
          <span className="text-ink-faint">Y</span>
          <input
            ref={(el) => { fieldRefs.current.y = el; }}
            type="number"
            step={step}
            min={0}
            max={absMode ? Math.round(ah) : 100}
            value={yVal}
            onChange={(e) => {
              const raw = Number(e.target.value);
              if (Number.isFinite(raw)) applyY(raw);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const s = e.shiftKey ? shiftStep : step;
                const cur = Number(e.currentTarget.value);
                if (!Number.isFinite(cur)) return;
                const next = Math.max(0, cur + (e.key === "ArrowUp" ? s : -s));
                applyY(next);
              }
            }}
            onFocus={() => setFocusedField("y")}
            onBlur={() => setFocusedField(null)}
            className="w-9 rounded-[2px] border border-phosphor/40 bg-black/60 px-0.5 py-px text-center text-phosphor outline-none focus:border-phosphor focus:shadow-[0_0_4px_rgba(63,198,255,0.6)]"
            aria-label={`Crop Y ${unit}`}
          />
          <span className="text-ink-faint">W</span>
          <input
            ref={(el) => { fieldRefs.current.w = el; }}
            type="number"
            step={step}
            min={absMode ? 1 : 0.1}
            max={absMode ? Math.round(aw) : 100}
            value={wVal}
            onChange={(e) => {
              const raw = Number(e.target.value);
              if (Number.isFinite(raw)) applyW(raw);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const s = e.shiftKey ? shiftStep : step;
                const cur = Number(e.currentTarget.value);
                if (!Number.isFinite(cur)) return;
                const next = Math.max(absMode ? 1 : 0.1, cur + (e.key === "ArrowUp" ? s : -s));
                applyW(next);
              }
            }}
            onFocus={() => setFocusedField("w")}
            onBlur={() => setFocusedField(null)}
            className="w-9 rounded-[2px] border border-phosphor/40 bg-black/60 px-0.5 py-px text-center text-phosphor outline-none focus:border-phosphor focus:shadow-[0_0_4px_rgba(63,198,255,0.6)]"
            aria-label={`Crop W ${unit}`}
          />
          <span className="text-ink-faint">H</span>
          <input
            ref={(el) => { fieldRefs.current.h = el; }}
            type="number"
            step={step}
            min={absMode ? 1 : 0.1}
            max={absMode ? Math.round(ah) : 100}
            value={hVal}
            onChange={(e) => {
              const raw = Number(e.target.value);
              if (Number.isFinite(raw)) applyH(raw);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const s = e.shiftKey ? shiftStep : step;
                const cur = Number(e.currentTarget.value);
                if (!Number.isFinite(cur)) return;
                const next = Math.max(absMode ? 1 : 0.1, cur + (e.key === "ArrowUp" ? s : -s));
                applyH(next);
              }
            }}
            onFocus={() => setFocusedField("h")}
            onBlur={() => setFocusedField(null)}
            className="w-9 rounded-[2px] border border-phosphor/40 bg-black/60 px-0.5 py-px text-center text-phosphor outline-none focus:border-phosphor focus:shadow-[0_0_4px_rgba(63,198,255,0.6)]"
            aria-label={`Crop H ${unit}`}
          />
          <button
            type="button"
            className={`rounded-[2px] border px-0.5 py-px font-mono text-[7px] leading-none ${absMode ? "border-phosphor bg-phosphor/20 text-phosphor" : "border-phosphor/40 bg-black/70 text-ink-faint"}`}
            onClick={() => setAbsMode((v) => !v)}
            title={absMode ? "Switch to percent (P)" : "Switch to absolute pixels (P)"}
            aria-pressed={absMode}
          >
            {absMode ? "PX" : "%"}
          </button>
        </div>
        );
      })()}
    </div>
  );
}

function CampaignExportReadout() {
  const doc = useDesign((s) => s.doc);
  const index = useDesign((s) => s.index);
  if (!doc?.campaignId) return null;
  const pages = campaignPages(index as ProjectMeta[], doc.campaignId);
  const sizes = pages.length
    ? pages.map((p) => ({
        width: p.id === doc.id ? doc.artboard.width : p.width,
        height: p.id === doc.id ? doc.artboard.height : p.height,
      }))
    : [{ width: doc.artboard.width, height: doc.artboard.height }];
  const readout = campaignReadoutFromSizes(sizes);
  const format = FORMATS.find((f) => f.id === doc.artboard.formatId)?.label ?? doc.artboard.formatId;
  return (
    <div
      className="mt-1.5 rounded-[6px] border border-phosphor/40 bg-surface-alt px-1.5 py-1 font-mono text-[8px] leading-tight tracking-wide text-phosphor"
      data-campaign-readout
      aria-label="Campaign readout"
    >
      <div>{readout.label}</div>
      <div className="text-ink-faint">
        This board {doc.artboard.width}×{doc.artboard.height} · {format}
      </div>
    </div>
  );
}
