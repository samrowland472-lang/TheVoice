# The Voice Design — Improvement Loop

## Done
- Added Expand all / Collapse all buttons to the Layers panel header. Visible only when the document contains groups. Commits the change so undo works. Phosphor-on-ground styling matching existing layer controls.
- Added a persistent Lock aspect toggle in the Transform section of the inspector (single selection). Shift still forces aspect lock during live resize. Preference persists in localStorage. Status strip notes when locked. Opposite edge stays fixed; side handles centre the free axis.
- Added Copy SVG action in the Export menu. Copies the full artboard SVG string (same markup as the SVG download) to the system clipboard. Toast confirms success. Falls back with an error toast if clipboard is unavailable.

## Iteration
2026-12-07 15:10 UTC — Copy SVG to clipboard in export menu.

## Next recommended
Polish type optical alignment or add a keyboard shortcut for the aspect-lock toggle. Or deepen selection SVG copy.