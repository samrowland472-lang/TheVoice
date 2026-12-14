## Done
- Expanded fractional step support to type tracking cycle and scrub controls, matching type size. Added typeTrackStep state (localStorage, cycle presets 0.25/0.5/1/1.5/2/3/4/6, set/cycle actions, max 8). Tracking range keydown uses the step; numeric step field; cycle button steps by current typeTrackStep. On-canvas tracking hover chips and plates show precise values (e.g. “Track 2.5 · step 0.5”). Cycle logic preserves fractions. Phosphor-on-ground styling matching existing marks.
- Added fractional step support for stroke-width cycle and scrub controls, matching dash-offset and miter-limit. Cycle presets include halves (0.5 / 1 / 1.5 / 2 / 3 / 4 / 6 / 8); numeric step field accepts tenths; range accepts 0.5. On-canvas scrub chips and plates show precise values (e.g. “Width 2.5 · step 0.5”) with density-aware ticks on the plate. Cycle logic preserves fractions. Phosphor-on-ground styling matching existing marks.
- Expanded fractional step support to dash pattern scrub and cycle, matching stroke-width. Added dashStep state (localStorage, cycle presets 0.5/1/1.5/2/3/4/6/8, set/cycle actions). Dash range accepts 0.5; numeric step field; cycle button steps by current dashStep. On-canvas dash scrub chips and plates show precise values (e.g. “Dash 4.5 · step 1.5”) with density-aware ticks. Cycle logic preserves fractions. Phosphor-on-ground styling.
- Expanded fractional step support to type size cycle and scrub controls. Added typeSizeStep state (localStorage, cycle presets 0.5/1/1.5/2/3/4/6/8, set/cycle actions, max 16). Size range accepts 0.5; numeric step field; cycle button steps by current typeSizeStep. On-canvas type size hover chips and plates show precise values (e.g. “Size 24.5 · step 0.5”). Cycle logic preserves fractions. Phosphor-on-ground styling matching existing marks. Mixed size keydown also respects the step.

## Iteration
2026-12-14 23:07 UTC — Fractional step presets for type tracking cycle and scrub controls.

## Next recommended
Polish type optical intermediate tick remaining size or tracking responses if any are still shallow, or expand fractional step support to type leading cycle controls. Or add more per-glyph optical awareness.
