import { layoutTextLines, measureTracked } from "./text-layout";
import type { DesignNode, TextNode } from "./types";
import { isText } from "./types";

export type TypeGhost = {
  fontSize?: number;
  letterSpacing?: number;
  lineHeight?: number;
  fontWeight?: number;
} | null;

export function applyTypeGhost(n: TextNode, ghost: TypeGhost): TextNode {
  if (!ghost) return n;
  return {
    ...n,
    fontSize: ghost.fontSize ?? n.fontSize,
    letterSpacing: ghost.letterSpacing ?? n.letterSpacing,
    lineHeight: ghost.lineHeight ?? n.lineHeight,
    fontWeight: ghost.fontWeight ?? n.fontWeight,
  };
}

/**
 * Draw phosphor rhythm guides for selected text layers while type properties are being scrubbed.
 * Horizontal lines mark leading intervals; tracking density marks follow the measured average advance of each line.
 * Weight ghosts update the measured advance and may thicken the leading lines.
 * Size and leading ghosts add baseline ticks at the left and right of each line.
 * Size and leading ghosts also add a mid-line center tick and intermediate density marks along each baseline.
 * Leading density spacing follows the ghosted line height so the vertical rhythm is readable while scrubbing.
 * Tracking ghosts on short lines (≤8 glyphs) draw per-glyph advance ticks aligned to the text.
 * When preferPerGlyph is true, per-glyph ticks are used for all lines up to a safe length, independent of the short-line cutoff.
 * When weightTickThickness is true, density and per-glyph ticks scale thickness and height with the ghosted font weight.
 * When glyphDensityScale is true, intermediate density and average-advance tick spacing scale with the ghosted font size (denser for larger type).
 * densityScaleFactor multiplies that spacing (1 = default densification, higher = denser ticks).
 * When reverseLeading is true, the vertical stack of leading lines and baseline ticks is reversed (first line at the bottom).
 * typeBaseline shifts the reference y of each line so ticks match the canvas textBaseline (hanging / alphabetic / middle).
 * When optical size is locked (not auto), inset optical ticks appear on each baseline; their height scales with the opsz / font-size ratio and absolute font size (larger type raises the marks), and a subtle center bridge marks the optical lock. Intermediate ticks gain per-line glyph awareness: denser spacing on lines with more or narrower glyphs, scaled from the measured average advance, respond to tracking (tighter densifies, looser spaces), and scale density more deeply with absolute font size (larger type spaces intermediate marks more noticeably further via a stronger sizeDensityFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick density also responds more deeply to tracking (looser tracking spaces the marks more noticeably via a stronger trackingDensityFactor with wider range 0.55–1.85 and higher coefficient 0.68; tighter densifies them more). Intermediate tick thickness also responds more deeply to absolute font size (larger type thickens the marks more noticeably further via a stronger sizeThicknessFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick opacity also responds more deeply to absolute font size (larger type raises the marks more noticeably further via a stronger sizeOpacityFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick opacity also responds more deeply to tracking (tighter tracking raises the marks more noticeably further via a stronger trackingOpacityFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more). Intermediate tick thickness also responds more deeply to tracking (tighter tracking thickens the marks more noticeably further via a stronger trackingThicknessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser thins them more). Intermediate tick color also responds more deeply to tracking (tighter tracking warms the marks more noticeably further via a stronger trackingColorFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser cools them more). Intermediate tick lightness also responds more deeply to tracking (tighter tracking lifts the marks more noticeably further via a stronger trackingLightnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more). Intermediate tick saturation also responds more deeply to tracking (tighter tracking saturates the marks more noticeably further via a stronger trackingSaturationFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser desaturates them more). Intermediate tick color also responds more deeply to absolute font size (larger type warms the phosphor more noticeably further via a stronger sizeColorFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick lightness also responds more deeply to absolute font size (larger type lifts the marks more noticeably further via a stronger sizeLightnessFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick saturation also responds more deeply to absolute font size (larger type saturates the phosphor more noticeably further via a stronger sizeSaturationFactor with wider range 0.55–1.85 and higher exponent 0.55). Intermediate tick contrast also responds more deeply to absolute font size (larger type raises the mark contrast more noticeably further via a stronger sizeContrastFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking raises the mark contrast more noticeably via a stronger trackingContrastFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more). Intermediate tick sharpness also responds more deeply to absolute font size (larger type hardens the edge definition more noticeably further via a stronger sizeSharpnessFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking hardens the edges more noticeably via a stronger trackingSharpnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser softens them more). Intermediate tick glow also responds more deeply to absolute font size (larger type blooms the marks more noticeably further via a stronger sizeGlowFactor with wider range 0.55–1.85 and higher exponent 0.55, multi-layer soft outer phosphor halo) and to tracking (tighter tracking blooms the marks more noticeably further via a stronger trackingGlowFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces glow more). Intermediate tick blur also responds more deeply to absolute font size (larger type softens the marks more noticeably further via a stronger sizeBlurFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking softens the marks more noticeably further via a stronger trackingBlurFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces blur more). Intermediate tick height/size also responds more deeply to absolute font size (larger type raises the marks more noticeably further via a stronger sizeHeightFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (looser tracking lifts the marks more noticeably via stronger trackingHeightFactor with wider range 0.55–1.85 and higher coefficient 0.68; tighter compresses them more). Optical ticks also scale height and thickness with font weight (heavier weights raise and thicken the marks).
 */
export function drawTypeRhythmGhosts(
  ctx: CanvasRenderingContext2D,
  nodes: DesignNode[],
  ghost: NonNullable<TypeGhost>,
  zoom: number,
  preferPerGlyph = true,
  weightTickThickness = true,
  glyphDensityScale = true,
  densityScaleFactor = 1,
  reverseLeading = false,
  typeBaseline: "hanging" | "alphabetic" | "middle" = "hanging",
) {
  const phosphor = "rgba(63,198,255,0.85)";
  const phosphorSoft = "rgba(63,198,255,0.35)";
  const tickH = Math.max(4 / zoom, 3);

  for (const raw of nodes) {
    if (!isText(raw)) continue;
    const n = applyTypeGhost(raw, ghost);
    const autoDensity = glyphDensityScale
      ? Math.max(0.55, Math.min(2.4, Math.sqrt(Math.max(6, n.fontSize) / 16)))
      : 1;
    const densityFactor = Math.max(0.35, Math.min(4, autoDensity * (Number.isFinite(densityScaleFactor) ? densityScaleFactor : 1)));
    const measure = (s: string) => {
      ctx.save();
      ctx.font = `${n.fontWeight} ${n.fontSize}px ${n.fontFamily}`;
      ctx.letterSpacing = "0px";
      const w = ctx.measureText(s).width;
      ctx.restore();
      return w;
    };
    const { lines, lineHeight, startY } = layoutTextLines(n, measure);
    if (!lines.length) continue;

    const em = n.fontSize;
    // Tick sits on the chosen textBaseline relative to the line's reference y (the y passed to fillText).
    const baselineShift = typeBaseline === "alphabetic" ? em * 0.8 : typeBaseline === "middle" ? em * 0.5 : em * 0.12;

    const lineY = (i: number) => {
      const idx = reverseLeading ? lines.length - 1 - i : i;
      return n.y + startY + idx * lineHeight + baselineShift;
    };

    ctx.save();
    ctx.strokeStyle = phosphor;
    // Slightly thicker lines when weight is being ghosted
    const baseW = Math.max(1 / zoom, 0.75);
    ctx.lineWidth = ghost.fontWeight != null ? baseW * 1.6 : baseW;
    ctx.globalAlpha = 0.9;

    // Leading lines — one per line, spanning the text box width
    for (let i = 0; i < lines.length; i++) {
      const y = lineY(i);
      ctx.beginPath();
      ctx.moveTo(n.x, y);
      ctx.lineTo(n.x + n.w, y);
      ctx.stroke();
    }

    // Baseline ticks — left and right markers when size or leading is being ghosted.
    // Asymmetric so the longer arm points in the leading direction (more above when normal, more below when reverse).
    if (ghost.fontSize != null || ghost.lineHeight != null) {
      const tickLen = Math.max(7 / zoom, 5);
      const up = reverseLeading ? tickLen * 0.35 : tickLen;
      const down = reverseLeading ? tickLen : tickLen * 0.35;
      ctx.lineWidth = Math.max(1.4 / zoom, 1);
      for (let i = 0; i < lines.length; i++) {
        const y = lineY(i);
        ctx.beginPath();
        // left tick
        ctx.moveTo(n.x, y - up);
        ctx.lineTo(n.x, y + down);
        // right tick
        ctx.moveTo(n.x + n.w, y - up);
        ctx.lineTo(n.x + n.w, y + down);
        ctx.stroke();
      }
    }

    // Size ghosts: mid-line center tick + intermediate density marks along the baseline
    if (ghost.fontSize != null) {
      const midTick = Math.max(5 / zoom, 3.5);
      const midUp = reverseLeading ? midTick * 0.35 : midTick;
      const midDown = reverseLeading ? midTick : midTick * 0.35;
      const densityStep = Math.max(n.fontSize * 0.55 / densityFactor, 8 / zoom);
      ctx.lineWidth = Math.max(1.1 / zoom, 0.8);
      for (let i = 0; i < lines.length; i++) {
        const y = lineY(i);
        // center mid-line tick
        const midX = n.x + n.w / 2;
        ctx.beginPath();
        ctx.moveTo(midX, y - midUp);
        ctx.lineTo(midX, y + midDown);
        ctx.stroke();
        // intermediate density marks (skip if too close to edges or center)
        if (densityStep > 4 / zoom && densityStep < n.w * 0.45) {
          ctx.strokeStyle = phosphorSoft;
          ctx.lineWidth = Math.max(0.7 / zoom, 0.5);
          const shortH = midTick * 0.55;
          const sUp = reverseLeading ? shortH * 0.28 : shortH;
          const sDown = reverseLeading ? shortH : shortH * 0.28;
          for (let x = n.x + densityStep; x < n.x + n.w - densityStep * 0.4; x += densityStep) {
            if (Math.abs(x - midX) < densityStep * 0.35) continue;
            ctx.beginPath();
            ctx.moveTo(x, y - sUp);
            ctx.lineTo(x, y + sDown);
            ctx.stroke();
          }
          ctx.strokeStyle = phosphor;
          ctx.lineWidth = Math.max(1.1 / zoom, 0.8);
        }
      }
    }

    // Leading ghosts: mid-line center tick + density marks spaced by the ghosted line height
    if (ghost.lineHeight != null) {
      const midTick = Math.max(5 / zoom, 3.5);
      const midUp = reverseLeading ? midTick * 0.35 : midTick;
      const midDown = reverseLeading ? midTick : midTick * 0.35;
      const densityStep = Math.max(lineHeight * 0.65 / densityFactor, 10 / zoom);
      ctx.lineWidth = Math.max(1.1 / zoom, 0.8);
      for (let i = 0; i < lines.length; i++) {
        const y = lineY(i);
        const midX = n.x + n.w / 2;
        ctx.beginPath();
        ctx.moveTo(midX, y - midUp);
        ctx.lineTo(midX, y + midDown);
        ctx.stroke();
        if (densityStep > 5 / zoom && densityStep < n.w * 0.45) {
          ctx.strokeStyle = phosphorSoft;
          ctx.lineWidth = Math.max(0.7 / zoom, 0.5);
          const shortH = midTick * 0.55;
          const sUp = reverseLeading ? shortH * 0.28 : shortH;
          const sDown = reverseLeading ? shortH : shortH * 0.28;
          for (let x = n.x + densityStep; x < n.x + n.w - densityStep * 0.4; x += densityStep) {
            if (Math.abs(x - midX) < densityStep * 0.35) continue;
            ctx.beginPath();
            ctx.moveTo(x, y - sUp);
            ctx.lineTo(x, y + sDown);
            ctx.stroke();
          }
          ctx.strokeStyle = phosphor;
          ctx.lineWidth = Math.max(1.1 / zoom, 0.8);
        }
      }
    }

    // Tracking density marks — spaced by the measured average advance of the line content.
    // Shown while scrubbing tracking or weight (weight changes measured advance).
    // Drawn near each baseline so they follow the actual text density more closely than a single top row.
    // Per-glyph advance ticks (aligned to the line’s text-align) are used for short lines by default,
    // or for any line up to 32 glyphs when preferPerGlyph is on, so the rhythm stays precise independent of length.
    // When weightTickThickness is on and weight is being scrubbed, tick thickness and height scale with the ghosted weight.
    if ((ghost.letterSpacing != null || ghost.fontWeight != null) && lines.length) {
      ctx.strokeStyle = phosphorSoft;
      const baseTickW = Math.max(0.75 / zoom, 0.55);
      const baseMid = Math.max(3.2 / zoom, 2.4);
      let wFactor = 1;
      if (weightTickThickness && ghost.fontWeight != null) {
        wFactor = Math.max(0.6, Math.min(2.6, (n.fontWeight || 400) / 400));
      }
      ctx.lineWidth = baseTickW * wFactor;
      const midTick = baseMid * Math.pow(wFactor, 0.55);
      const tUp = reverseLeading ? midTick * 0.28 : midTick;
      const tDown = reverseLeading ? midTick : midTick * 0.28;
      const SHORT = 8;
      const PER_GLYPH_MAX = 32;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] || "";
        if (!line) continue;
        const y = lineY(i);
        const tracking = n.letterSpacing || 0;
        const usePerGlyph = preferPerGlyph ? line.length <= PER_GLYPH_MAX : line.length <= SHORT;

        if (usePerGlyph) {
          // Per-glyph advance ticks
          const lineW = measureTracked(line, measure, tracking);
          let startX = n.x;
          if (n.align === "center") startX = n.x + Math.max(0, (n.w - lineW) / 2);
          else if (n.align === "right") startX = n.x + Math.max(0, n.w - lineW);
          let cum = 0;
          for (let g = 0; g < line.length; g++) {
            const chW = measure(line[g]);
            const tickX = startX + cum + chW * 0.5;
            if (tickX > n.x && tickX < n.x + n.w) {
              ctx.beginPath();
              ctx.moveTo(tickX, y - tUp);
              ctx.lineTo(tickX, y + tDown);
              ctx.stroke();
            }
            cum += chW + (g < line.length - 1 ? tracking : 0);
          }
        } else {
          // Average advance for longer lines
          const sample = line.slice(0, 32) || "A";
          const glyphW = measure(sample);
          const advance = Math.max(
            2 / zoom,
            (glyphW / Math.max(1, sample.length) + tracking) / densityFactor,
          );
          if (advance < 2.2 / zoom) continue;
          const startX = n.x + Math.min(advance * 0.35, 8 / zoom);
          for (let x = startX; x < n.x + n.w - advance * 0.2; x += advance) {
            ctx.beginPath();
            ctx.moveTo(x, y - tUp);
            ctx.lineTo(x, y + tDown);
            ctx.stroke();
          }
        }
      }
    }

    // Optical size ticks — drawn when optical size is locked (not auto). Height scales with opsz / font size and absolute font size.
    // Tick asymmetry responds to type baseline (alphabetic longer upper arm, hanging longer lower, middle balanced) and reverse leading.
    // Aligned to each line's actual text bounds (respecting align, tracking, and measured width) rather than the full box.
    // Subtle center bridge on the text midpoint. Per-line glyph-aware intermediate ticks stay denser on longer/narrower lines and respond to tracking.
    if (n.opticalSize != null && Number.isFinite(n.opticalSize) && n.fontSize > 0) {
      const opszRatio = Math.max(0.45, Math.min(2.2, n.opticalSize / n.fontSize));
      const weightFactor = Math.max(0.68, Math.min(1.72, (n.fontWeight || 400) / 400));
      const weightScale = Math.pow(weightFactor, 0.42);
      const sizeFactor = Math.max(0.76, Math.min(1.48, Math.pow(Math.max(8, n.fontSize) / 40, 0.32)));
      const sizeDensityFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type spaces intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeThicknessFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type thickens intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeOpacityFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type raises intermediate optical tick opacity more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeColorFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type warms intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeLightnessFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type lifts intermediate optical tick lightness more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeSaturationFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type saturates intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeContrastFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type raises intermediate optical tick contrast more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeSharpnessFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type hardens intermediate optical tick edges more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeGlowFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type blooms intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeBlurFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type softens intermediate optical ticks more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const sizeHeightFactor = Math.max(0.55, Math.min(1.85, Math.pow(Math.max(8, n.fontSize) / 40, 0.55))); // deeper: larger type raises intermediate optical tick height more noticeably further (stronger range 0.55–1.85, higher exponent 0.55)
      const tracking = n.letterSpacing || 0;
      const trackNorm = Math.max(-0.35, Math.min(0.55, tracking / Math.max(3.5, n.fontSize * 0.12)));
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
      const opTickH = Math.max(5.2 * opszRatio * weightScale * sizeFactor / zoom, 3.4);
      // Baseline response for optical ticks: alphabetic prefers longer upper arm (flipped by reverse leading),
      // hanging prefers longer lower arm (flipped by reverse), middle stays balanced.
      // Height and thickness also scale with font weight.
      let opUp: number;
      let opDown: number;
      if (typeBaseline === "middle") {
        opUp = opDown = opTickH * 0.62;
      } else {
        const preferLongerUp = typeBaseline === "alphabetic" ? !reverseLeading : reverseLeading;
        opUp = preferLongerUp ? opTickH : opTickH * 0.32;
        opDown = preferLongerUp ? opTickH * 0.32 : opTickH;
      }
      const opticalInset = Math.max(5 / zoom, 3);
      ctx.save();
      ctx.strokeStyle = "rgba(63,198,255,0.62)";
      ctx.lineWidth = Math.max(0.85 / zoom * weightFactor * 0.85, 0.6);
      for (let i = 0; i < lines.length; i++) {
        const y = lineY(i);
        const line = lines[i] || "";
        const tracking = n.letterSpacing || 0;
        const lineW = line ? measureTracked(line, measure, tracking) : 0;
        let leftBound = n.x;
        if (lineW > 0) {
          if (n.align === "center") leftBound = n.x + Math.max(0, (n.w - lineW) / 2);
          else if (n.align === "right") leftBound = n.x + Math.max(0, n.w - lineW);
        }
        const rightBound = leftBound + Math.max(lineW, 1);
        const midX = (leftBound + rightBound) / 2;
        const leftTick = leftBound + opticalInset;
        const rightTick = rightBound - opticalInset;
        if (rightTick - leftTick < 8 / zoom) continue;
        // left optical tick on actual text edge
        ctx.beginPath();
        ctx.moveTo(leftTick, y - opUp);
        ctx.lineTo(leftTick, y + opDown);
        ctx.stroke();
        // right optical tick
        ctx.beginPath();
        ctx.moveTo(rightTick, y - opUp);
        ctx.lineTo(rightTick, y + opDown);
        ctx.stroke();
        // subtle center optical bridge on text midpoint
        ctx.lineWidth = Math.max(0.6 / zoom * weightFactor * 0.8, 0.45);
        ctx.beginPath();
        ctx.moveTo(midX - 4 / zoom, y - opTickH * 0.35);
        ctx.lineTo(midX + 4 / zoom, y - opTickH * 0.35);
        ctx.stroke();
        ctx.lineWidth = Math.max(0.85 / zoom * weightFactor * 0.85, 0.6);

        // Per-line glyph-aware intermediate optical ticks between actual text bounds.
        // Density also responds more deeply to tracking: looser tracking spaces the intermediate marks more noticeably further (stronger trackingDensityFactor with wider range 0.55–1.85 and higher coefficient 0.68; tighter densifies them more).
        // Density also responds more deeply to absolute font size: larger type spaces the intermediate marks more noticeably further (stronger sizeDensityFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Thickness also responds more deeply to absolute font size: larger type thickens the intermediate marks more noticeably further (stronger sizeThicknessFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Opacity also responds more deeply to absolute font size: larger type raises the intermediate marks more noticeably further (stronger sizeOpacityFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Color also responds more deeply to absolute font size: larger type warms the phosphor more noticeably further (stronger sizeColorFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Lightness also responds more deeply to absolute font size: larger type lifts the intermediate marks more noticeably further (stronger sizeLightnessFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Saturation also responds more deeply to absolute font size: larger type saturates the intermediate marks more noticeably (stronger sizeSaturationFactor).
        // Contrast also responds more deeply to absolute font size: larger type raises the intermediate mark contrast more noticeably (stronger sizeContrastFactor).
        // Contrast also responds more deeply to tracking: tighter tracking raises the intermediate mark contrast more noticeably (stronger trackingContrastFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more).
        // Sharpness also responds more deeply to absolute font size (larger type hardens the edge definition more noticeably via a stronger sizeSharpnessFactor) and to tracking (tighter tracking hardens the edges more noticeably via a stronger trackingSharpnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser softens them more).
        // Glow also responds more deeply to absolute font size: larger type blooms the intermediate marks more noticeably further (stronger sizeGlowFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking blooms more noticeably further via stronger trackingGlowFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces it more).
        // Blur also responds more deeply to absolute font size: larger type softens the intermediate marks more noticeably further (stronger sizeBlurFactor with wider range 0.55–1.85 and higher exponent 0.55) and to tracking (tighter tracking softens more noticeably further via stronger trackingBlurFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser reduces blur more).
        // Height also responds more deeply to absolute font size: larger type raises the intermediate marks more noticeably further (stronger sizeHeightFactor with wider range 0.55–1.85 and higher exponent 0.55).
        // Opacity also responds more deeply to tracking: tighter tracking raises the intermediate marks more noticeably further (stronger trackingOpacityFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more).
        // Thickness also responds more deeply to tracking: tighter tracking thickens the intermediate marks more noticeably further (stronger trackingThicknessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser thins them more).
        // Color also responds more deeply to tracking: tighter tracking warms the intermediate marks more noticeably further (stronger trackingColorFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser cools them more).
        // Lightness also responds more deeply to tracking: tighter tracking lifts the intermediate marks more noticeably further (stronger trackingLightnessFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser lowers them more).
        // Saturation also responds more deeply to tracking: tighter tracking saturates the intermediate marks more noticeably further (stronger trackingSaturationFactor with wider range 0.55–1.85 and higher coefficient 0.68; looser desaturates them more).
        // Bloom is multi-layer: a soft outer phosphor halo (larger blur, lower opacity, slight warm shift) under the core tick when size is large enough.
        if (line.length >= 3 && lineW > 20 / zoom) {
          const sample = line.slice(0, 24);
          const glyphW = measure(sample);
          const avgAdvance = Math.max(
            3 / zoom,
            (glyphW / Math.max(1, sample.length) + tracking) * 0.85,
          );
          const density = Math.max(1, Math.min(6, Math.round(line.length / 6)));
          // Tracking response: scale step so negative tracking tightens density and positive tracking loosens it.
          const step = Math.max(avgAdvance * (1.1 - density * 0.08) * trackingDensityFactor * sizeDensityFactor, 8 / zoom);
          if (step > 6 / zoom && step < lineW * 0.45) {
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
            ctx.lineWidth = Math.max(0.55 / zoom * weightFactor * 0.75 * sizeThicknessFactor * trackingThicknessFactor, 0.4);
            ctx.lineCap = combinedSharpness > 1.04 ? "butt" : "round";
            const combinedGlow = sizeGlowFactor * trackingGlowFactor;
            const glowBlur = Math.max(0, (combinedGlow - 1) * 7.2 / zoom) * trackingBlurFactor * sizeBlurFactor; // blur also responds more deeply to tracking (tighter softens more noticeably) and absolute font size (larger softens more); glow bloom amplified for deeper tracking response
            const shortH = opTickH * 0.55 * trackingHeightFactor * sizeHeightFactor;
            let sUp: number;
            let sDown: number;
            if (typeBaseline === "middle") {
              sUp = sDown = shortH * 0.58;
            } else {
              const preferLongerUp = typeBaseline === "alphabetic" ? !reverseLeading : reverseLeading;
              sUp = preferLongerUp ? shortH : shortH * 0.28;
              sDown = preferLongerUp ? shortH * 0.28 : shortH;
            }
            const drawTicks = () => {
              for (let x = leftTick + step * 0.5; x < rightTick - step * 0.35; x += step) {
                if (Math.abs(x - midX) < step * 0.4) continue;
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
              ctx.lineWidth = Math.max(0.55 / zoom * weightFactor * 0.75 * sizeThicknessFactor * trackingThicknessFactor * 1.15, 0.45);
              drawTicks();
            }
            // Core tick with existing glow
            ctx.strokeStyle = `rgba(${r},${g},${b},${finalOpacity.toFixed(2)})`;
            ctx.lineWidth = Math.max(0.55 / zoom * weightFactor * 0.75 * sizeThicknessFactor * trackingThicknessFactor, 0.4);
            if (glowBlur > 0.35) {
              ctx.shadowBlur = glowBlur;
              ctx.shadowColor = `rgba(${r},${g},${b},${(finalOpacity * 0.48).toFixed(2)})`;
            } else {
              ctx.shadowBlur = 0;
            }
            drawTicks();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "rgba(63,198,255,0.62)";
            ctx.lineWidth = Math.max(0.85 / zoom, 0.6);
          }
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
