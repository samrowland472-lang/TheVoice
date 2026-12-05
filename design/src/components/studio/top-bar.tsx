import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Crop, Download, Grid3x3, Maximize2, Minus, Plus, Redo2, Ruler, Save, Scan, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { campaignPages } from "@/lib/design/campaign";
import { campaignDocsFromIndex, campaignReadoutFromSizes, downloadCampaignPdf, downloadCampaignSvg } from "@/lib/design/export-campaign";
import { downloadDataUrl, downloadPrintPdf, downloadSvg, exportJpeg, exportPng, exportPrintPng, slug } from "@/lib/design/export";
import { drawDocument } from "@/lib/design/render";
import {
  cropIsolateDocument,
  cropSelectionDocument,
  isolateDocument,
  selectionDocument,
} from "@/lib/design/selection-document";
import { FORMATS, formatById } from "@/lib/design/formats";
import { bakePaintNode } from "@/lib/design/paint-bake";
import type { DesignDocument, ProjectMeta } from "@/lib/design/types";
import { markStayOnHub } from "@/lib/design/persist";
import { useDesign } from "@/lib/design/store";
import { Button } from "@/components/ui/button";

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
  const [socialPreset, setSocialPreset] = useState("ig-post");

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

  function exportSocial(formatId: string) {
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
        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-ink outline-none md:max-w-xs"
      />
      {dirty && <span className="hidden font-mono text-[10px] text-ink-faint uppercase md:inline">Unsaved</span>}
      <select
        className="hidden h-6 max-w-[120px] rounded-[6px] border border-border bg-surface-alt px-1.5 text-[10px] text-ink md:block"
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
        <Button size="sm" className="h-6 rounded-[6px] px-2 text-[10px]" onClick={() => setExportOpen((v) => !v)} aria-expanded={exportOpen} aria-label="Export">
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
            <div className="mb-1 flex items-center gap-1.5">
              <input
                type="range"
                min={1}
                max={4}
                step={1}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                aria-label="Export scale"
                className="range-phosphor h-1.5 flex-1" data-fill-range style={{ ["--fill-percent" as any]: String((scale - 1) / 3) }}
              />
              <span className="w-6 shrink-0 text-right font-mono text-[9px] text-phosphor">{scale}×</span>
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
              <div className="mb-1 font-mono text-[8px] tracking-[0.18em] text-ink-faint uppercase">Social preset</div>
              <select
                className="mb-1 h-6 w-full rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[9px] text-ink"
                value={socialPreset}
                onChange={(e) => setSocialPreset(e.target.value)}
                aria-label="Social export preset"
              >
                {FORMATS.filter((f) => f.group === "Social").map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} · {f.width}×{f.height}
                  </option>
                ))}
              </select>
              <Button size="sm" className="h-6 w-full rounded-[6px] px-2 text-[9px]" onClick={() => exportSocial(socialPreset)}>
                Export PNG
              </Button>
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
  const [draggingHandle, setDraggingHandle] = useState<string | null>(null);
  const [absMode, setAbsMode] = useState(false);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    if (crop) {
      ctx.save();
      ctx.strokeStyle = "rgba(63,198,255,0.9)";
      ctx.lineWidth = 1 * dpr;
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      const cx = crop.x * canvas.width;
      const cy = crop.y * canvas.height;
      const cw = crop.w * canvas.width;
      const ch = crop.h * canvas.height;
      ctx.strokeRect(cx, cy, cw, ch);
      // Emphasize the active numeric dimension with a solid brighter edge + denser live value chip
      if (focusedField) {
        ctx.setLineDash([]);
        ctx.strokeStyle = "#3fc6ff";
        ctx.lineWidth = 2.2 * dpr;
        ctx.beginPath();
        if (focusedField === "x") {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, cy + ch);
        } else if (focusedField === "y") {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + cw, cy);
        } else if (focusedField === "w") {
          ctx.moveTo(cx + cw, cy);
          ctx.lineTo(cx + cw, cy + ch);
        } else if (focusedField === "h") {
          ctx.moveTo(cx, cy + ch);
          ctx.lineTo(cx + cw, cy + ch);
        }
        ctx.stroke();

        // Denser phosphor value chip beside the active edge (% + absolute px)
        const val = Math.round((crop as any)[focusedField] * 1000) / 10;
        const aw = previewDoc.artboard.width;
        const ah = previewDoc.artboard.height;
        let px = 0;
        if (focusedField === "x") px = Math.round(crop.x * aw);
        else if (focusedField === "y") px = Math.round(crop.y * ah);
        else if (focusedField === "w") px = Math.round(crop.w * aw);
        else if (focusedField === "h") px = Math.round(crop.h * ah);
        const label = `${val}% · ${px}px`;
        const fontSize = Math.max(6.5, 7.5 * dpr);
        ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const metrics = ctx.measureText(label);
        const padX = 3.5 * dpr;
        const padY = 1.8 * dpr;
        const chipW = metrics.width + padX * 2;
        const chipH = fontSize + padY * 2;
        let chipX = 0;
        let chipY = 0;
        const margin = 5 * dpr;
        if (focusedField === "x") {
          chipX = cx - chipW - margin;
          chipY = cy + ch / 2 - chipH / 2;
        } else if (focusedField === "y") {
          chipX = cx + cw / 2 - chipW / 2;
          chipY = cy - chipH - margin;
        } else if (focusedField === "w") {
          chipX = cx + cw + margin;
          chipY = cy + ch / 2 - chipH / 2;
        } else if (focusedField === "h") {
          chipX = cx + cw / 2 - chipW / 2;
          chipY = cy + ch + margin;
        }
        // Clamp inside canvas
        chipX = Math.max(2, Math.min(canvas.width - chipW - 2, chipX));
        chipY = Math.max(2, Math.min(canvas.height - chipH - 2, chipY));

        // Dual-glow plate (stronger outer ring + inner)
        ctx.save();
        ctx.shadowColor = "rgba(63,198,255,0.85)";
        ctx.shadowBlur = 8 * dpr;
        ctx.fillStyle = "rgba(0,0,0,0.82)";
        ctx.strokeStyle = "#3fc6ff";
        ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath();
        const r = 2.2 * dpr;
        ctx.roundRect(chipX, chipY, chipW, chipH, r);
        ctx.fill();
        ctx.stroke();
        // second softer outer glow ring
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2.8 * dpr;
        ctx.beginPath();
        ctx.roundRect(chipX - 1.4 * dpr, chipY - 1.4 * dpr, chipW + 2.8 * dpr, chipH + 2.8 * dpr, r + 1);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#3fc6ff";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText(label, chipX + chipW / 2, chipY + chipH / 2);
        ctx.restore();
      }

      // Live denser %·px chips during handle drag (primary edges affected)
      if (draggingHandle && crop) {
        const aw = previewDoc.artboard.width;
        const ah = previewDoc.artboard.height;
        const edges: Array<"x" | "y" | "w" | "h"> = [];
        if (["w", "nw", "sw"].includes(draggingHandle)) edges.push("x");
        if (["e", "ne", "se"].includes(draggingHandle)) edges.push("w");
        if (["n", "nw", "ne"].includes(draggingHandle)) edges.push("y");
        if (["s", "sw", "se"].includes(draggingHandle)) edges.push("h");
        // Prefer size edges for corners if both
        const unique = [...new Set(edges)];
        for (const field of unique.slice(0, 2)) { // multi-edge support, max 2
          const val = Math.round((crop as any)[field] * 1000) / 10;
          let px = 0;
          if (field === "x") px = Math.round(crop.x * aw);
          else if (field === "y") px = Math.round(crop.y * ah);
          else if (field === "w") px = Math.round(crop.w * aw);
          else if (field === "h") px = Math.round(crop.h * ah);
          const label = `${val}% · ${px}px`;
          const fontSize = Math.max(6.5, 7.5 * dpr);
          ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          const metrics = ctx.measureText(label);
          const padX = 3.5 * dpr;
          const padY = 1.8 * dpr;
          const chipW = metrics.width + padX * 2;
          const chipH = fontSize + padY * 2;
          let chipX = 0;
          let chipY = 0;
          const margin = 5 * dpr;
          if (field === "x") {
            chipX = cx - chipW - margin;
            chipY = cy + ch / 2 - chipH / 2;
          } else if (field === "y") {
            chipX = cx + cw / 2 - chipW / 2;
            chipY = cy - chipH - margin;
          } else if (field === "w") {
            chipX = cx + cw + margin;
            chipY = cy + ch / 2 - chipH / 2;
          } else if (field === "h") {
            chipX = cx + cw / 2 - chipW / 2;
            chipY = cy + ch + margin;
          }
          chipX = Math.max(2, Math.min(canvas.width - chipW - 2, chipX));
          chipY = Math.max(2, Math.min(canvas.height - chipH - 2, chipY));

          ctx.save();
          ctx.shadowColor = "rgba(63,198,255,0.85)";
          ctx.shadowBlur = 8 * dpr;
          ctx.fillStyle = "rgba(0,0,0,0.82)";
          ctx.strokeStyle = "#3fc6ff";
          ctx.lineWidth = 1.2 * dpr;
          ctx.beginPath();
          const r = 2.2 * dpr;
          ctx.roundRect(chipX, chipY, chipW, chipH, r);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2.8 * dpr;
          ctx.beginPath();
          ctx.roundRect(chipX - 1.4 * dpr, chipY - 1.4 * dpr, chipW + 2.8 * dpr, chipH + 2.8 * dpr, r + 1);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#3fc6ff";
          ctx.textBaseline = "middle";
          ctx.textAlign = "center";
          ctx.fillText(label, chipX + chipW / 2, chipY + chipH / 2);
          ctx.restore();
        }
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
  }, [previewDoc, isSel, scale, crop, focusedField, draggingHandle]);

  // Keyboard clear (Esc / Delete / Backspace) and arrows nudge while export preview is open.
  // Focused handle + arrows edge-nudges. In % mode: Shift 5%, Ctrl/Cmd 0.2%. In PX mode: 1px / Shift 10px / Ctrl 0.2px (axis-aware). Alt+arrows translates the frame (or edge if hovered/Shift).
  // Tab cycles focus among the eight crop handles. Live phosphor chip appears beside the active handle during nudge.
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
        {handles.map(({ px, py, k, cursor }) => {
          const cx = crop ? crop.x + px * crop.w : px;
          const cy = crop ? crop.y + py * crop.h : py;
          const isCorner = k.length === 2;
          return (
            <div
              key={k}
              tabIndex={0}
              role="button"
              aria-label={`Crop ${k} handle`}
              className={`absolute -ml-1 -mt-1 rounded-full border border-phosphor outline-none focus-visible:ring-2 focus-visible:ring-phosphor focus-visible:ring-offset-1 focus-visible:ring-offset-black ${isCorner ? "size-2.5 bg-phosphor/50 shadow-[0_0_6px_rgba(63,198,255,0.7)]" : "size-1.5 bg-phosphor/30"} ${hoverHandle === k || focusedHandle === k ? "scale-125 bg-phosphor shadow-[0_0_10px_rgba(63,198,255,0.9)]" : ""} ${focusedHandle === k ? "ring-2 ring-phosphor" : ""}`}
              style={{ left: `${cx * 100}%`, top: `${cy * 100}%`, cursor }}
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
            title="Clear crop frame (Esc / Del / double-click) · Tab to cycle handles · arrows on focused handle edge-nudge (%: Shift 5% Ctrl 0.2%; PX: 1px Shift 10px Ctrl 0.2px) · Alt+arrows move frame · type % or absolute px in fields (toggle PX/% · arrows ±0.1%/1px Shift ±1%/10px · LOCK keeps aspect · Enter commits) · live denser %·px phosphor chips on focused edge or during handle drag"
          >
            CLR
          </button>
        )}
      </div>
      <div className={`rounded-[3px] border px-1 py-px font-mono text-[9px] leading-none tracking-wide ${liveNudge || focusedField ? "border-phosphor bg-phosphor/15 text-phosphor shadow-[0_0_8px_rgba(63,198,255,0.6)]" : "border-phosphor/50 bg-black/50 text-phosphor"}`}>
        {outW}×{outH}{isSel ? ` · sel` : ""}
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
            title={absMode ? "Switch to percent" : "Switch to absolute pixels"}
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
