# The Voice Design — Improvement Loop

## Done
- Added a persistent rotation snap step preference (5° / 15° / 45° / 90°). Cycles from the inspector Transform section (phosphor cycle button next to the snap control). Shift+R and the snap button use the current step; holding Shift during live rotate also snaps to it. Preference persists in localStorage. Status strip announces the new step. Command palette notes “Snap rotation to step”.
- Polished canvas type rhythm ghosts with optical size ticks. When type properties are scrubbed and a text layer has optical size locked, the canvas draws inset phosphor ticks on each baseline whose height scales with the opsz / font-size ratio, plus a subtle center optical bridge. Respects reverse leading and zoom. Wired the previously unused drawTypeRhythmGhosts into both canvas draw loops so the guides appear while scrubbing. Phosphor-on-ground styling matching the inspector rhythm strip.
- Added Shift+V keyboard shortcut to copy the full artboard SVG to the clipboard. Matches the Export menu Copy SVG action: success/error toasts, status-strip announcement of the layer count. Listed in the command-palette shortcuts under Edit. Button title notes the shortcut. Phosphor-on-ground styling matching existing export controls.
- Added Shift+R keyboard shortcut to snap selected layers’ rotation to the nearest 15°. Skips locked layers. Announces in the status strip. Listed in the command-palette shortcuts under Path. Inspector rotate range title and a 15° snap button note the shortcut. Phosphor-on-ground styling matching existing controls.
- Polished type rhythm preview with optical size ticks. When optical size is locked (not auto), the rhythm strip draws inset ticks whose height scales with the opsz / font-size ratio, plus a subtle center bridge. Rhythm label title notes the behavior. Phosphor-on-ground styling matching existing ticks.
- Added Shift+C keyboard shortcut to copy the selection (including group descendants) as SVG to the clipboard. Matches the Export menu action: success/error toasts, status-strip announcement of the layer count. Listed in the command-palette shortcuts under Edit. Button title notes the shortcut. Phosphor-on-ground styling matching existing export controls.
- Selection SVG now includes descendants of selected groups so group contents export correctly. Added Copy Selection SVG in the Export menu: copies the selection-only SVG (same markup as Selection SVG download) to the clipboard, with success/error toasts and a status-strip announcement of the layer count. Phosphor-on-ground styling matching existing export controls.
- Added Expand all / Collapse all buttons to the Layers panel header. Visible only when the document contains groups. Commits the change so undo works. Phosphor-on-ground styling matching existing layer controls.
- Added a persistent Lock aspect toggle in the Transform section of the inspector (single selection). Shift still forces aspect lock during live resize. Preference persists in localStorage. Status strip notes when locked. Opposite edge stays fixed; side handles centre the free axis.
- Added Copy SVG action in the Export menu. Copies the full artboard SVG string (same markup as the SVG download) to the system clipboard. Toast confirms success. Falls back with an error toast if clipboard is unavailable.
- Added Shift+L keyboard shortcut to toggle the aspect-lock preference. Listed in the command-palette shortcuts, noted on the inspector button, and announces in the status strip.
- Added Shift+B keyboard shortcut to cycle type baseline (hanging → alphabetic → middle). Listed in command-palette shortcuts under Type, noted on the inspector baseline buttons, and announces in the status strip. Clicking a baseline button also announces.
- Polished type optical alignment with per-glyph metrics in SVG wrap estimates (narrow/wide character classes) so line breaks stay closer to canvas when optical size is off auto. Added Shift+O to toggle selected type between optical-auto and locked-to-size. Listed in command-palette shortcuts under Type, noted on the Auto from size button, and announces in the status strip.

## Iteration
2026-12-08 12:05 UTC — Rotation snap step preference.

## Next recommended
Expand inspector path dash controls. Or polish optical tick density with per-line glyph awareness. Or add a numeric snap step field.
