# The Voice Design — Improvement Loop

## Done
- Added Expand all / Collapse all buttons to the Layers panel header. Visible only when the document contains groups. Commits the change so undo works. Phosphor-on-ground styling matching existing layer controls.
- Added a persistent Lock aspect toggle in the Transform section of the inspector (single selection). Shift still forces aspect lock during live resize. Preference persists in localStorage. Status strip notes when locked. Opposite edge stays fixed; side handles centre the free axis.
- Added Copy SVG action in the Export menu. Copies the full artboard SVG string (same markup as the SVG download) to the system clipboard. Toast confirms success. Falls back with an error toast if clipboard is unavailable.
- Added Shift+L keyboard shortcut to toggle the aspect-lock preference. Listed in the command-palette shortcuts, noted on the inspector button, and announces in the status strip.
- Added Shift+B keyboard shortcut to cycle type baseline (hanging → alphabetic → middle). Listed in command-palette shortcuts under Type, noted on the inspector baseline buttons, and announces in the status strip. Clicking a baseline button also announces.
- Polished type optical alignment with per-glyph metrics in SVG wrap estimates (narrow/wide character classes) so line breaks stay closer to canvas when optical size is off auto. Added Shift+O to toggle selected type between optical-auto and locked-to-size. Listed in command-palette shortcuts under Type, noted on the Auto from size button, and announces in the status strip.

## Iteration
2026-12-08 03:05 UTC — Per-glyph optical metrics + Shift+O toggle.

## Next recommended
Deepen selection SVG copy with per-node or selection-only export. Or add more transform keyboard shortcuts (e.g. Shift+R for rotation snap). Or polish type rhythm preview with optical size ticks.
