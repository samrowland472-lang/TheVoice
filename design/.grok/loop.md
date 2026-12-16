# The Voice Design — Improvement Loop

## Done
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
**2026-12-16 08:15 UTC** — Safe-area overlay now keeps visual density comfortable across zoom. Dashed phosphor stroke dash/gap scales with zoom; short perpendicular intermediate ticks appear along each edge at density-aware intervals so the overlay stays readable when zoomed in or out.

## Next recommended
- Layers-panel polish (group collapse animation or better multi-select affordance).
- Or path-point multi-select polish (e.g. connector weight or closed-ring indication).
- Or further safe-area corner-tick density marks.

## Backlog
- Layers-panel polish (group collapse animation or better multi-select affordance).
- Path-point multi-select polish (connector weight or closed-ring indication).
- Further safe-area corner density marks or format-specific inset polish.
