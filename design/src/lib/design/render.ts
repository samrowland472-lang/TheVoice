import { applyFontFace } from "./fonts";
import { cropSourceRect } from "./image-filters";
import { degToRad, nodeCenter } from "./geometry";
import { hitNode, nodeLocalPoint } from "./hit";
import { solidOf } from "./ink";
import { tracePath } from "./path-curve";
import { samplePath, pathLength } from "./path-sample";
import { canvasShadowParams } from "./shadow";
import { arrowPoints } from "./shape-to-path";
import { layoutTextLines } from "./text-layout";
import { useDesign } from "./store";
import { isGradient, isGroup, isImage, isPaint, isPath, isText, type DesignDocument, type DesignNode, type Fill, type GroupNode, type PathNode, type Shadow, type Viewport } from "./types";

const imageCache = new Map<string, HTMLImageElement>();

function clampFilter(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function getCachedImage(src: string): HTMLImageElement | null {
  const hit = imageCache.get(src);
  if (hit) return hit;
  if (typeof Image === "undefined") return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  imageCache.set(src, img);
  return img;
}

export function applyFill(ctx: CanvasRenderingContext2D, fill: Fill, x: number, y: number, w: number, h: number) {
  if (isGradient(fill)) {
    if (fill.type === "radial") {
      const ox = fill.cx ?? 0.5;
      const oy = fill.cy ?? 0.5;
      const cx = x + w * ox;
      const cy = y + h * oy;
      // Radius to the farthest corner so the gradient covers the bounds
      const corners = [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ];
      let r = 0;
      for (const [px, py] of corners) {
        r = Math.max(r, Math.hypot(px - cx, py - cy));
      }
      r = Math.max(r, 1);
      const fx = fill.fx ?? ox;
      const fy = fill.fy ?? oy;
      const fxPos = x + w * fx;
      const fyPos = y + h * fy;
      // Inner radius as fraction of outer (clamped)
      const r0Frac = Math.max(0, Math.min(0.95, fill.r0 ?? 0));
      const innerR = r0Frac * r;
      // Inner (focal) circle at focal point; outer at centre covering bounds
      const g = ctx.createRadialGradient(fxPos, fyPos, innerR, cx, cy, r);
      for (const s of fill.stops) g.addColorStop(Math.max(0, Math.min(1, s.offset)), s.color);
      ctx.fillStyle = g;
    } else {
      const ang = (fill.angle * Math.PI) / 180;
      const baseLen = Math.max(Math.abs(w), Math.abs(h));
      const llen = fill.llen ?? 1;
      const len = Math.max(1, baseLen * llen);
      const ox = fill.lox ?? 0.5;
      const oy = fill.loy ?? 0.5;
      const cx = x + w * ox;
      const cy = y + h * oy;
      const g = ctx.createLinearGradient(cx - Math.cos(ang) * len, cy - Math.sin(ang) * len, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      for (const s of fill.stops) g.addColorStop(Math.max(0, Math.min(1, s.offset)), s.color);
      ctx.fillStyle = g;
    }
  } else {
    ctx.fillStyle = fill;
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function polygonPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, sides = 6) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const px = cx + rx * Math.cos(a);
    const py = cy + ry * Math.sin(a);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function arrowPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, headScale = 1) {
  const pts = arrowPoints(w, h, headScale);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (i === 0) ctx.moveTo(x + p.x, y + p.y);
    else ctx.lineTo(x + p.x, y + p.y);
  }
  ctx.closePath();
}

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, points = 5) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? 1 : 0.4;
    const px = cx + rx * r * Math.cos(a);
    const py = cy + ry * r * Math.sin(a);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function applyStrokeStyle(ctx: CanvasRenderingContext2D, n: DesignNode) {
  const dash = n.strokeDash ?? 0;
  if (dash > 0) {
    ctx.setLineDash([dash, dash]);
    ctx.lineDashOffset = n.strokeDashOffset ?? 0;
  } else {
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  ctx.lineCap = n.lineCap ?? "butt";
  ctx.lineJoin = n.lineJoin ?? "miter";
  ctx.miterLimit = n.miterLimit ?? 10;
}

function varyLightness(hex: string, delta: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 3 && clean.length !== 6) return hex;
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean;
  const num = parseInt(full, 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  const factor = 1 + delta;
  r = Math.max(0, Math.min(255, Math.round(r * factor)));
  g = Math.max(0, Math.min(255, Math.round(g * factor)));
  b = Math.max(0, Math.min(255, Math.round(b * factor)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function fillSilhouette(ctx: CanvasRenderingContext2D, n: DesignNode) {
  if (isText(n)) {
    applyFontFace(ctx, n);
    if (n.onPathId) {
      const doc = useDesign.getState().doc;
      const path = doc.nodes.find((p): p is PathNode => p.id === n.onPathId && isPath(p));
      if (path && path.points.length >= 2) {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const text = n.uppercase ? n.text.toUpperCase() : n.text;
        const measure = (s: string) => ctx.measureText(s).width;
        const chars = [...text].filter((ch) => ch !== "\n");
        if (!chars.length) return;
        const baseWidths = chars.map(measure);
        const baseScale = Math.max(0.05, n.pathCharScale ?? 1);
        const varAmt = Math.max(0, Math.min(1.5, n.pathCharScaleVar ?? 0));
        const charScales = chars.map((_, i) => {
          if (varAmt === 0) return baseScale;
          // Gentle sine pulse so characters breathe along the path; average ~1
          const pulse = Math.sin(i * 0.85 + 0.4);
          return baseScale * Math.max(0.25, 1 + varAmt * pulse * 0.55);
        });
        const baseRot = n.pathCharRotation ?? 0;
        const rotVar = Math.max(0, Math.min(90, n.pathCharRotationVar ?? 0));
        const charRots = chars.map((_, i) => {
          if (rotVar === 0) return baseRot;
          // Gentle sine wobble so characters rock along the path
          const pulse = Math.sin(i * 0.7 + 1.2);
          return baseRot + rotVar * pulse;
        });
        const baseLine = n.pathBaselineShift ?? 0;
        const baseVar = Math.max(0, Math.min(80, n.pathBaselineVar ?? 0));
        const charBases = chars.map((_, i) => {
          if (baseVar === 0) return baseLine;
          // Gentle sine wave so characters rise and fall along the path
          const pulse = Math.sin(i * 0.9 + 0.3);
          return baseLine + baseVar * pulse;
        });
        const opVar = Math.max(0, Math.min(1, n.pathOpacityVar ?? 0));
        const charOps = chars.map((_, i) => {
          if (opVar === 0) return 1;
          // Gentle sine fade so characters pulse in opacity along the path
          const pulse = Math.sin(i * 0.75 + 0.6);
          return Math.max(0.08, 1 - opVar * 0.75 * Math.max(0, pulse));
        });
        const baseOpVar = Math.max(0, Math.min(1, n.pathBaselineOpacityVar ?? 0));
        const charBaseOps = chars.map((_, i) => {
          if (baseOpVar === 0) return 1;
          // Independent sine tied to baseline wave (different phase) so opacity follows the rise/fall
          const pulse = Math.sin(i * 0.9 + 0.3 + Math.PI / 2); // phase shift from baseline position pulse
          return Math.max(0.08, 1 - baseOpVar * 0.75 * Math.max(0, pulse));
        });
        const trackVar = Math.max(0, Math.min(40, n.pathTrackingVar ?? 0));
        const charTrackVars = chars.map((_, i) => {
          if (trackVar === 0 || i >= chars.length - 1) return 0;
          // Gentle sine so gaps breathe along the path
          const pulse = Math.sin(i * 0.8 + 0.5);
          return trackVar * pulse;
        });
        const colorVar = Math.max(0, Math.min(1, n.pathColorVar ?? 0));
        const colorFreq = Math.max(0.1, Math.min(3, n.pathColorFreq ?? 0.65));
        const baseFill = solidOf(n.fill, "#d9f5e3");
        const charColorPulses = chars.map((_, i) => {
          if (colorVar === 0) return 0;
          // Gentle sine so color lightness pulses along the path
          return Math.sin(i * colorFreq + 0.8);
        });
        const strokeVar = Math.max(0, Math.min(1, n.pathStrokeVar ?? 0));
        const strokeFreq = Math.max(0.1, Math.min(3, n.pathStrokeFreq ?? colorFreq));
        const charStrokePulses = chars.map((_, i) => {
          if (strokeVar === 0) return 0;
          // Independent sine for stroke lightness (different phase by default)
          return Math.sin(i * strokeFreq + 1.6);
        });
        const widthVar = Math.max(0, Math.min(1.5, n.pathStrokeWidthVar ?? 0));
        const charStrokeWidths = chars.map((_, i) => {
          if (widthVar === 0) return n.strokeWidth;
          // Gentle sine so stroke weight breathes along the path
          const pulse = Math.sin(i * strokeFreq + 0.3);
          return Math.max(0.15, n.strokeWidth * (1 + widthVar * pulse * 0.65));
        });
        const strokeOpVar = Math.max(0, Math.min(1, n.pathStrokeOpacityVar ?? 0));
        const charStrokeOps = chars.map((_, i) => {
          if (strokeOpVar === 0) return 1;
          // Independent sine fade for stroke opacity (different phase)
          const pulse = Math.sin(i * strokeFreq + 2.1);
          return Math.max(0.08, 1 - strokeOpVar * 0.75 * Math.max(0, pulse));
        });
        const widths = baseWidths.map((w, i) => w * charScales[i]!);
        const natural = widths.reduce((a, b) => a + b, 0);
        const start = n.pathOffset ?? 0;
        const end = n.pathEndOffset;
        let spacing = n.letterSpacing || 0;
        let available = natural + spacing * Math.max(0, chars.length - 1);
        if (end != null && end > start + 4) {
          available = end - start;
          const gaps = Math.max(1, chars.length - 1);
          spacing = (available - natural) / gaps;
        }
        const density = n.pathDensity ?? 1;
        if (density !== 1) {
          spacing *= density;
          available = natural + spacing * Math.max(0, chars.length - 1);
        }
        const leading = n.pathLeading ?? 0;
        if (leading !== 0) {
          spacing += leading;
          available = natural + spacing * Math.max(0, chars.length - 1);
        }
        // Optical pair adjustments (fraction of fontSize, negative = tighter)
        const OPTICAL: Record<string, number> = {
          AV: -0.18, AW: -0.14, AY: -0.12, FA: -0.12, FO: -0.04, PA: -0.10, PO: -0.05,
          TA: -0.12, TO: -0.08, TY: -0.07, VA: -0.16, VO: -0.06, WA: -0.12, WO: -0.05,
          YA: -0.12, YO: -0.08, AT: -0.10, OT: -0.04, WE: -0.06, LT: -0.05, LY: -0.06,
          RT: -0.04, RY: -0.05, TT: -0.03, VV: -0.14, WW: -0.10, YY: -0.08,
        };
        const optical = !!n.pathOptical;
        const strength = n.pathOpticalStrength ?? 1;
        const overrides = n.pathKernOverrides ?? {};
        const pairExtras: number[] = [];
        if (optical && chars.length > 1) {
          for (let i = 0; i < chars.length - 1; i++) {
            const pair = (chars[i]! + chars[i + 1]!).toUpperCase();
            const base = overrides[pair] ?? OPTICAL[pair] ?? 0;
            const frac = base * strength;
            pairExtras.push(frac * n.fontSize);
          }
          const extraSum = pairExtras.reduce((a, b) => a + b, 0);
          available = natural + spacing * (chars.length - 1) + extraSum;
        }
        const total = pathLength(path);
        const rangeEnd = (end != null && end > start + 4) ? end : start + available;
        const reverse = !!n.pathReverse;
        const pathAlign = n.pathAlign ?? "start";
        let effectiveStart = start;
        if (pathAlign !== "start") {
          const rangeLen = rangeEnd - start;
          const textLen = available;
          if (pathAlign === "center") {
            effectiveStart = start + Math.max(0, (rangeLen - textLen) / 2);
          } else if (pathAlign === "end") {
            effectiveStart = start + Math.max(0, rangeLen - textLen);
          }
        }
        // Vertical align shift using font metrics (positive shifts "up" relative to normal? wait, we add to side)
        let vShift = 0;
        const vAlign = n.pathVAlign ?? "middle";
        if (vAlign !== "middle") {
          const metrics = ctx.measureText(chars[0] || "x");
          const ascent = metrics.actualBoundingBoxAscent ?? (n.fontSize * 0.8);
          const descent = metrics.actualBoundingBoxDescent ?? (n.fontSize * 0.2);
          if (vAlign === "top") {
            vShift = ascent / 2;
          } else if (vAlign === "bottom") {
            vShift = -descent / 2;
          }
        }
        let dist = effectiveStart;
        for (let i = 0; i < chars.length; i++) {
          const w = widths[i]!;
          const mid = dist + w / 2;
          let sampleDist = mid;
          if (reverse) {
            sampleDist = rangeEnd - (mid - effectiveStart);
          }
          const s = samplePath(path, sampleDist);
          if (s) {
            const side = (n.pathSideOffset ?? 0) + (charBases[i] ?? 0) + vShift;
            // Normal from original tangent so side stays consistent relative to path
            const nx = -Math.sin(s.angle) * side;
            const ny = Math.cos(s.angle) * side;
            let angle = s.angle;
            if (reverse) angle += Math.PI;
            const extra = (charRots[i]! * Math.PI) / 180;
            ctx.save();
            ctx.translate(s.x + nx, s.y + ny);
            ctx.rotate(angle + extra);
            const cscale = charScales[i]!;
            if (cscale !== 1) ctx.scale(cscale, cscale);
            const cop = charOps[i]!;
            const bop = charBaseOps[i]!;
            if (cop !== 1) ctx.globalAlpha *= cop;
            if (bop !== 1) ctx.globalAlpha *= bop;
            const pulse = charColorPulses[i]!;
            if (colorVar > 0 && typeof baseFill === "string" && baseFill.startsWith("#")) {
              ctx.fillStyle = varyLightness(baseFill, pulse * colorVar * 0.55);
            }
            ctx.fillText(chars[i]!, 0, 0);
            // Per-character stroke when stroke is set (independent lightness pulse when Stroke Var is set)
            if (n.strokeWidth > 0 && n.stroke && n.stroke !== "transparent" && typeof n.stroke === "string" && n.stroke.startsWith("#")) {
              const baseStroke = n.stroke;
              const sPulse = strokeVar > 0 ? charStrokePulses[i]! : pulse;
              const sVar = strokeVar > 0 ? strokeVar : colorVar;
              ctx.strokeStyle = sVar > 0 ? varyLightness(baseStroke, sPulse * sVar * 0.55) : baseStroke;
              ctx.lineWidth = charStrokeWidths[i]! ?? n.strokeWidth;
              applyStrokeStyle(ctx, n);
              const sOp = charStrokeOps[i]!;
              if (sOp !== 1) ctx.globalAlpha *= sOp;
              ctx.strokeText(chars[i]!, 0, 0);
            }
            ctx.restore();
          }
          const gapExtra = (optical && i < chars.length - 1) ? (pairExtras[i] ?? 0) : 0;
          const trackExtra = charTrackVars[i] ?? 0;
          dist += w + (i < chars.length - 1 ? spacing + gapExtra + trackExtra : 0);
        }
        return;
      }
    }
    // Normal box text
    ctx.textAlign = n.align === "center" ? "center" : n.align === "right" ? "right" : "left";
    const baseline = useDesign.getState().typeBaseline ?? "hanging";
    ctx.textBaseline = baseline;
    const measure = (s: string) => ctx.measureText(s).width;
    const { lines, lineHeight, startY } = layoutTextLines(n, measure);
    ctx.beginPath();
    ctx.rect(n.x, n.y, n.w, n.h);
    ctx.clip();
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      let ax = n.x;
      if (n.align === "center") ax = n.x + n.w / 2;
      if (n.align === "right") ax = n.x + n.w;
      const maxW = n.wrap === false ? n.w : undefined;
      ctx.fillText(line, ax, n.y + startY + i * lineHeight, maxW);
    }
    return;
  }
  if (isImage(n) || isPaint(n)) {
    ctx.fillRect(n.x, n.y, n.w, n.h);
    return;
  }
  if (isPath(n) && n.points.length) {
    ctx.beginPath();
    tracePath(ctx, n.x, n.y, n.points, n.closed);
    const holes = n.holes ?? [];
    for (const hole of holes) {
      if (hole.length < 3) continue;
      tracePath(ctx, n.x, n.y, hole, true);
    }
    ctx.fill(n.fillRule ?? (holes.length ? "evenodd" : "nonzero"));
    return;
  }
  switch (n.kind) {
    case "rect":
      roundRect(ctx, n.x, n.y, n.w, n.h, "radius" in n ? (n.radius as number) : 0);
      break;
    case "ellipse":
      ctx.beginPath();
      ctx.ellipse(n.x + n.w / 2, n.y + n.h / 2, Math.abs(n.w / 2), Math.abs(n.h / 2), 0, 0, Math.PI * 2);
      break;
    case "polygon":
      polygonPath(ctx, n.x, n.y, n.w, n.h, "sides" in n ? (n.sides as number) ?? 6 : 6);
      break;
    case "star":
      starPath(ctx, n.x, n.y, n.w, n.h, "sides" in n ? (n.sides as number) ?? 5 : 5);
      break;
    case "arrow":
      arrowPath(ctx, n.x, n.y, n.w, n.h, "headScale" in n ? (n.headScale as number) ?? 1 : 1);
      break;
    default:
      roundRect(ctx, n.x, n.y, n.w, n.h, 0);
  }
  ctx.fill();
}

function paintInsetShadow(ctx: CanvasRenderingContext2D, n: DesignNode, shadow: Shadow) {
  if (typeof document === "undefined") return;
  const p = canvasShadowParams(shadow);
  const pad = Math.ceil(p.blur * 2 + Math.abs(p.ox) + Math.abs(p.oy) + p.spread + 8);
  const w = Math.max(2, Math.ceil(Math.abs(n.w) + pad * 2));
  const h = Math.max(2, Math.ceil(Math.abs(n.h) + pad * 2));
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const m = mask.getContext("2d");
  if (!m) return;
  m.translate(pad - n.x, pad - n.y);
  fillSilhouette(m, n);

  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  const s = layer.getContext("2d");
  if (!s) return;
  s.fillStyle = p.color;
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = "destination-out";
  s.shadowColor = "#000000";
  s.shadowBlur = p.blur;
  s.shadowOffsetX = p.ox;
  s.shadowOffsetY = p.oy;
  s.drawImage(mask, 0, 0);
  s.globalCompositeOperation = "destination-in";
  s.shadowColor = "transparent";
  s.shadowBlur = 0;
  s.shadowOffsetX = 0;
  s.shadowOffsetY = 0;
  s.drawImage(mask, 0, 0);

  ctx.save();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.drawImage(layer, n.x - pad, n.y - pad);
  ctx.restore();
}

export function fitViewport(
  artW: number,
  artH: number,
  viewW: number,
  viewH: number,
  pad = 24,
): Viewport {
  const zoom = Math.max(0.05, Math.min((viewW - pad * 2) / artW, (viewH - pad * 2) / artH));
  return {
    zoom,
    x: (viewW - artW * zoom) / 2,
    y: (viewH - artH * zoom) / 2,
  };
}

export function fitBoxViewport(
  box: { x: number; y: number; w: number; h: number },
  viewW: number,
  viewH: number,
  pad = 48,
): Viewport {
  const bw = Math.max(8, box.w);
  const bh = Math.max(8, box.h);
  const zoom = Math.max(0.05, Math.min((viewW - pad * 2) / bw, (viewH - pad * 2) / bh));
  return {
    zoom,
    x: viewW / 2 - (box.x + bw / 2) * zoom,
    y: viewH / 2 - (box.y + bh / 2) * zoom,
  };
}

export function screenToDoc(sx: number, sy: number, viewport: Viewport): { x: number; y: number } {
  return {
    x: (sx - viewport.x) / viewport.zoom,
    y: (sy - viewport.y) / viewport.zoom,
  };
}

export type DrawOpts = {
  dpr?: number;
  skipChrome?: boolean;
  viewport?: Viewport;
  ox?: number;
  oy?: number;
};

function outlineNode(ctx: CanvasRenderingContext2D, n: DesignNode) {
  if (isText(n) || isImage(n) || isPaint(n)) {
    ctx.beginPath();
    ctx.rect(n.x, n.y, n.w, n.h);
    return;
  }
  if (isPath(n) && n.points.length) {
    ctx.beginPath();
    tracePath(ctx, n.x, n.y, n.points, n.closed);
    const holes = n.holes ?? [];
    for (const hole of holes) {
      if (hole.length < 3) continue;
      tracePath(ctx, n.x, n.y, hole, true);
    }
    return;
  }
  switch (n.kind) {
    case "ellipse":
      ctx.beginPath();
      ctx.ellipse(n.x + n.w / 2, n.y + n.h / 2, Math.abs(n.w / 2), Math.abs(n.h / 2), 0, 0, Math.PI * 2);
      break;
    case "polygon":
      polygonPath(ctx, n.x, n.y, n.w, n.h, "sides" in n ? (n.sides as number) ?? 6 : 6);
      break;
    case "star":
      starPath(ctx, n.x, n.y, n.w, n.h, "sides" in n ? (n.sides as number) ?? 5 : 5);
      break;
    case "arrow":
      arrowPath(ctx, n.x, n.y, n.w, n.h, "headScale" in n ? (n.headScale as number) ?? 1 : 1);
      break;
    case "line":
      ctx.beginPath();
      ctx.moveTo(n.x, n.y + n.h / 2);
      ctx.lineTo(n.x + n.w, n.y + n.h / 2);
      break;
    default:
      roundRect(ctx, n.x, n.y, n.w, n.h, "radius" in n ? (n.radius as number) : 0);
  }
}

function drawNode(ctx: CanvasRenderingContext2D, n: DesignNode) {
  if (!n.visible) return;
  ctx.save();
  ctx.globalAlpha *= n.opacity;
  ctx.globalCompositeOperation = n.blend;
  const c = nodeCenter(n);
  if (n.rotation) {
    ctx.translate(c.x, c.y);
    ctx.rotate(degToRad(n.rotation));
    ctx.translate(-c.x, -c.y);
  }
  if (n.shadow && n.shadow.inset) paintInsetShadow(ctx, n, n.shadow);
  if (n.shadow && !n.shadow.inset) {
    const p = canvasShadowParams(n.shadow);
    ctx.shadowColor = p.color;
    ctx.shadowBlur = p.blur;
    ctx.shadowOffsetX = p.ox;
    ctx.shadowOffsetY = p.oy;
  }
  if (isImage(n)) {
    const img = getCachedImage(n.src);
    if (img && img.complete && img.naturalWidth) {
      const src = cropSourceRect(img, n.crop);
      ctx.drawImage(img, src.sx, src.sy, src.sw, src.sh, n.x, n.y, n.w, n.h);
    } else {
      applyFill(ctx, n.fill, n.x, n.y, n.w, n.h);
      ctx.fillRect(n.x, n.y, n.w, n.h);
    }
  } else if (isPaint(n)) {
    const img = getCachedImage(n.bitmap);
    if (img && img.complete && img.naturalWidth) {
      const src = cropSourceRect(img, n.crop);
      ctx.drawImage(img, src.sx, src.sy, src.sw, src.sh, n.x, n.y, n.w, n.h);
    } else {
      applyFill(ctx, n.fill, n.x, n.y, n.w, n.h);
      ctx.fillRect(n.x, n.y, n.w, n.h);
    }
  } else {
    applyFill(ctx, n.fill, n.x, n.y, n.w, n.h);
    fillSilhouette(ctx, n);
  }
  if (n.strokeWidth > 0 && n.stroke && n.stroke !== "transparent" && !(isText(n) && n.onPathId)) {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    outlineNode(ctx, n);
    ctx.strokeStyle = n.stroke;
    ctx.lineWidth = n.strokeWidth;
    applyStrokeStyle(ctx, n);
    ctx.stroke();
  }
  ctx.restore();
}

/** Group rotation, opacity, and a non-normal blend ride the nest on the canvas, matching SVG.
 *  Rotation turns the nest about the group box centre before opacity and blend.
 *  A non-normal blend isolates the nest (offscreen) so it composites as one unit.
 *  Opacity under 1 multiplies the nest. A fully opaque, unrotated, normal blend paints straight through.
 */
export function paintGroupRotation(ctx: CanvasRenderingContext2D, n: GroupNode, paint: (ctx: CanvasRenderingContext2D) => void) {
  const rot = n.rotation || 0;
  if (!rot) {
    paint(ctx);
    return;
  }
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(degToRad(rot));
  ctx.translate(-cx, -cy);
  paint(ctx);
  ctx.restore();
}

export function paintGroupNest(ctx: CanvasRenderingContext2D, n: GroupNode, paint: (ctx: CanvasRenderingContext2D) => void) {
  const fade = n.opacity !== 1 && !Number.isNaN(n.opacity);
  const isolate = Boolean(n.blend && n.blend !== "source-over");
  const spin = Boolean(n.rotation);
  const paintSpun = (target: CanvasRenderingContext2D) => paintGroupRotation(target, n, paint);
  if (!fade && !isolate && !spin) {
    paint(ctx);
    return;
  }
  if (!isolate) {
    ctx.save();
    if (fade) ctx.globalAlpha *= n.opacity;
    paintSpun(ctx);
    ctx.restore();
    return;
  }
  const src = ctx.canvas;
  const off = document.createElement("canvas");
  off.width = Math.max(1, src.width);
  off.height = Math.max(1, src.height);
  const octx = off.getContext("2d");
  if (!octx) {
    ctx.save();
    ctx.globalAlpha *= n.opacity;
    ctx.globalCompositeOperation = n.blend;
    paintSpun(ctx);
    ctx.restore();
    return;
  }
  octx.setTransform(ctx.getTransform());
  paintSpun(octx);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= n.opacity;
  ctx.globalCompositeOperation = n.blend;
  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

/** Hidden groups hoist: no group box. Opacity, blend, and rotation still wrap visible children.
 *  A fully opaque, unrotated, normal blend is a bare hoist.
 */
export function paintHiddenGroupHoist(ctx: CanvasRenderingContext2D, n: GroupNode, paint: (ctx: CanvasRenderingContext2D) => void) {
  paintGroupNest(ctx, n, paint);
}

function paintForest(ctx: CanvasRenderingContext2D, nodes: DesignNode[]) {
  const ids = new Set(nodes.map((n) => n.id));
  const byParent = new Map<string | undefined, DesignNode[]>();
  for (const n of nodes) {
    const key = n.parentId && ids.has(n.parentId) ? n.parentId : undefined;
    const list = byParent.get(key) ?? [];
    list.push(n);
    byParent.set(key, list);
  }
  const paintList = (parentId: string | undefined, target: CanvasRenderingContext2D) => {
    const kids = byParent.get(parentId) ?? [];
    for (const n of kids) {
      if (isGroup(n)) {
        const paintKids = (childCtx: CanvasRenderingContext2D) => paintList(n.id, childCtx);
        if (!n.visible) {
          paintHiddenGroupHoist(target, n, paintKids);
          continue;
        }
        paintGroupNest(target, n, paintKids);
        continue;
      }
      if (!n.visible) continue;
      drawNode(target, n);
    }
  };
  paintList(undefined, ctx);
}

export function drawDocument(ctx: CanvasRenderingContext2D, doc: DesignDocument, opts: DrawOpts = {}) {
  const dpr = opts.dpr ?? 1;
  const vp = opts.viewport ?? { zoom: 1, x: opts.ox ?? 0, y: opts.oy ?? 0 };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!opts.skipChrome) {
    ctx.fillStyle = "#0b0f0c";
    ctx.fillRect(0, 0, ctx.canvas.width / dpr, ctx.canvas.height / dpr);
  }
  ctx.translate(vp.x, vp.y);
  ctx.scale(vp.zoom, vp.zoom);
  applyFill(ctx, doc.artboard.background, 0, 0, doc.artboard.width, doc.artboard.height);
  ctx.fillRect(0, 0, doc.artboard.width, doc.artboard.height);
  paintForest(ctx, doc.nodes);
}
