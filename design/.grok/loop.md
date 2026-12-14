## Done
- Added fractional step support for stroke-width cycle and scrub controls, matching dash-offset and miter-limit. Cycle presets include halves (0.5 / 1 / 1.5 / 2 / 3 / 4 / 6 / 8); numeric step field accepts tenths; range accepts 0.5. On-canvas scrub chips and plates show precise values (e.g. “Width 2.5 · step 0.5”) with density-aware ticks on the plate. Cycle logic preserves fractions. Phosphor-on-ground styling matching existing marks.
- Expanded fractional step support to dash pattern scrub and cycle, matching stroke-width. Added dashStep state (localStorage, cycle presets 0.5/1/1.5/2/3/4/6/8, set/cycle actions). Dash range accepts 0.5; numeric step field; cycle button steps by current dashStep. On-canvas dash scrub chips and plates show precise values (e.g. “Dash 4.5 · step 1.5”) with density-aware ticks. Cycle logic preserves fractions. Phosphor-on-ground styling.

## Iteration
2026-12-14 15:20 UTC — Fractional step presets for dash pattern scrub and cycle controls.

## Next recommended
Polish type optical intermediate tick remaining size or tracking responses if any are still shallow, or add on-canvas step indicator for remaining stroke cycle controls if any. Or add more per-glyph optical awareness. Or expand fractional step support to other remaining stroke cycle controls if any.
