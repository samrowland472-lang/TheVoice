export interface Format {
  id: string;
  label: string;
  group: string;
  width: number;
  height: number;
}

export const FORMATS: Format[] = [
  { id: "ig-post", label: "Instagram Post", group: "Social", width: 1080, height: 1080 },
  { id: "ig-portrait", label: "Instagram Portrait", group: "Social", width: 1080, height: 1350 },
  { id: "ig-story", label: "Instagram Story", group: "Social", width: 1080, height: 1920 },
  { id: "x-post", label: "X Post", group: "Social", width: 1600, height: 900 },
  { id: "yt-thumb", label: "YouTube Thumb", group: "Social", width: 1280, height: 720 },
  { id: "linkedin", label: "LinkedIn Banner", group: "Social", width: 1584, height: 396 },
  { id: "tiktok", label: "TikTok / Reel", group: "Social", width: 1080, height: 1920 },
  { id: "album", label: "Album Cover", group: "Music", width: 1400, height: 1400 },
  { id: "podcast", label: "Podcast Cover", group: "Music", width: 1400, height: 1400 },
  { id: "poster", label: "Concert Poster", group: "Print", width: 1275, height: 1875 },
  { id: "flyer", label: "Flyer", group: "Print", width: 1275, height: 1650 },
  { id: "card", label: "Business Card", group: "Print", width: 1050, height: 600 },
  { id: "logo", label: "Logo Mark", group: "Brand", width: 1080, height: 1080 },
  { id: "wide", label: "Presentation 16:9", group: "Brand", width: 1920, height: 1080 },
  { id: "a4", label: "A4 Page", group: "Print", width: 1240, height: 1754 },
  { id: "square", label: "Square 1:1", group: "Custom", width: 1080, height: 1080 },
];

export function formatById(id: string): Format {
  return FORMATS.find((f) => f.id === id) ?? FORMATS[0]!;
}

export const FORMAT_GROUPS = [...new Set(FORMATS.map((f) => f.group))];

/** Format-aware title-safe insets in artboard pixels.
 * Tuned to common UI overlays, print margins, and aspect ratios. */
export function safeInsets(formatId: string, w: number, h: number) {
  const minSide = Math.min(w, h);
  switch (formatId) {
    case "ig-story":
    case "tiktok":
      // Tall vertical: heavier top for status/UI, heavier bottom for captions/nav
      return {
        t: Math.round(h * 0.14),
        b: Math.round(h * 0.20),
        l: Math.round(w * 0.06),
        r: Math.round(w * 0.06),
      };
    case "ig-post":
    case "square":
      return {
        t: Math.round(h * 0.06),
        b: Math.round(h * 0.07),
        l: Math.round(w * 0.05),
        r: Math.round(w * 0.05),
      };
    case "ig-portrait":
      return {
        t: Math.round(h * 0.07),
        b: Math.round(h * 0.09),
        l: Math.round(w * 0.05),
        r: Math.round(w * 0.05),
      };
    case "yt-thumb":
      // Common bottom text overlays
      return {
        t: Math.round(h * 0.07),
        b: Math.round(h * 0.12),
        l: Math.round(w * 0.06),
        r: Math.round(w * 0.06),
      };
    case "linkedin":
      // Very short banner: larger relative vertical inset so content stays readable
      return {
        t: Math.round(h * 0.22),
        b: Math.round(h * 0.22),
        l: Math.round(w * 0.04),
        r: Math.round(w * 0.04),
      };
    case "x-post":
      return {
        t: Math.round(h * 0.07),
        b: Math.round(h * 0.07),
        l: Math.round(w * 0.05),
        r: Math.round(w * 0.05),
      };
    case "album":
    case "podcast":
      return {
        t: Math.round(h * 0.04),
        b: Math.round(h * 0.04),
        l: Math.round(w * 0.04),
        r: Math.round(w * 0.04),
      };
    case "poster":
    case "flyer":
    case "a4":
      // Proportional print margins that scale with size
      return {
        t: Math.round(Math.max(36, h * 0.035)),
        b: Math.round(Math.max(36, h * 0.035)),
        l: Math.round(Math.max(36, w * 0.04)),
        r: Math.round(Math.max(36, w * 0.04)),
      };
    case "card":
      return {
        t: Math.round(h * 0.09),
        b: Math.round(h * 0.09),
        l: Math.round(w * 0.07),
        r: Math.round(w * 0.07),
      };
    case "logo":
      // Tight mark-safe
      const logo = Math.round(minSide * 0.035);
      return { t: logo, b: logo, l: logo, r: logo };
    case "wide":
      return {
        t: Math.round(h * 0.055),
        b: Math.round(h * 0.055),
        l: Math.round(w * 0.04),
        r: Math.round(w * 0.04),
      };
    default:
      const m = Math.max(32, Math.round(minSide * 0.05));
      return { t: m, b: m, l: m, r: m };
  }
}
