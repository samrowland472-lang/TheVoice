# The Voice Design — Improvement Loop

## Done
- Density-aware intermediate ticks on type size, leading, and tracking hover plates (canvas ghosts).
- Density-aware intermediate ticks on ital, GRAD, and SOFT axis plates (canvas ghosts).
- Fractional step presets for type axes (opsz, wdth, slnt, ital, GRAD, SOFT, WONK, weight, leading, tracking, size).
- Per-glyph wonk canvas ghosts.
- Many prior type, path, layer, export, and inspector depth slices.

## Iteration
**2026-12-16 00:15 UTC** — Added density-aware intermediate ticks to the type size, leading, and tracking hover plates (canvas ghost). Tick count responds to the respective step (typeSizeStep, typeLeadStep, typeTrackStep); tick height scales lightly with the current value. Matches the visual language of the weight and variable-axis plates.

## Next recommended
- Or a small layers-panel polish (e.g. group collapse animation or better multi-select affordance).
- Or export: optional PDF crop marks toggle already exists; consider bleed preview fidelity.
- Present mode keyboard map overlay.

## Backlog
- Present mode keyboard map overlay.
- Path point multi-select better visual grouping.
- Brand palette quick-apply from inspector.
- Safe-area overlay density polish.