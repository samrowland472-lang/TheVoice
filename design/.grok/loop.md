# The Voice Design — Improvement Loop

## Done
- Layers panel multi-select affordance: left phosphor accent bar on every selected row (thicker + glow on the primary/key item) plus a small numbered badge (1-based index in the selection; primary filled solid). Chevron collapse/expand now has a smooth 200 ms rotate.
- Safe-area overlay now fully wired: top-bar Scan button and command palette toggle the density-aware title-safe overlay (persisted in localStorage). Corner L-ticks scale to a comfortable screen size across zoom.
- Present mode keyboard map overlay (? / Map button). Lists navigation, notes, fullscreen, exit, and Shift peek. Esc or click outside dismisses. Chrome button and ? key toggle; Esc prioritizes closing the map.
- Density-aware intermediate ticks on type size, leading, and tracking hover plates (canvas ghosts).
- Density-aware intermediate ticks on ital, GRAD, and SOFT axis plates (canvas ghosts).
- Fractional step presets for type axes (opsz, wdth, slnt, ital, GRAD, SOFT, WONK, weight, leading, tracking, size).
- Per-glyph wonk canvas ghosts.
- Many prior type, path, layer, export, and inspector depth slices.
- Path point multi-select better visual grouping: dashed phosphor connectors between selected points in path order (per ring).
- Brand palette quick-apply from inspector: Fill/Stroke mode + one-click brand colour swatches applied to the current selection.
- Safe-area overlay density polish: zoom-adaptive dash length plus density-aware intermediate edge ticks (target ~58 screen px spacing) on all four sides of the title-safe rect.

## Iteration
**2026-12-16 11:10 UTC** — Layers panel multi-select polish shipped. Selected rows now show a left phosphor bar (key item thicker + glow). Multi-select rows display a compact numbered badge (primary solid). Group chevrons rotate smoothly. Auth/DB remain off; localStorage only.

## Next recommended
- Path-point multi-select polish (e.g. connector weight or closed-ring indication).
- Or further safe-area format-specific inset polish.
- Or layers group collapse height animation.

## Backlog
- Path-point multi-select polish (connector weight or closed-ring indication).
- Further safe-area format-specific inset polish.
- Layers group collapse height animation.