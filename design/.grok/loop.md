# The Voice Design — Improvement Loop

## Done
- Inspector multi-select bulk shadow / stroke density polish: mixed shadow blur/X/Y/spread/colour/inset and stroke dash/offset/cap/join/miter/rhythm chips now use density-aware gap, primary (key) highlight, Unify-to-key, and Cycle from key. Auth/DB remain off; localStorage only.
- Path handle multi-select hover length preview: when Len mode is on, primary and hot (hovered/active) handles in a multi-selection now draw density-scaled phosphor length badges (same plate style as single-point lengths), with stronger glow on primary/hot. Arms and diamonds already density-scale. Auth/DB remain off; localStorage only.
- Path handle density / hover affordance: multi-selected path handles now scale diamond size and arm thickness with selection density (slightly smaller for denser point sets so handles stay distinct). Primary handles gain a stronger density-aware outer glow ring; secondary handles get a lighter ring when density is high. Auth/DB remain off; localStorage only.
- Inspector multi-select bulk blend / filter density polish: mixed blend now shows the key (primary/most recent) on the select, with Unify-to-key and Cycle buttons plus per-layer phosphor chips (primary highlighted, density-aware gap). Mixed photo filters use the key photo’s values on sliders, add Unify/Cycle per channel, densify full-stack chips with primary highlight, and Match key stamps the primary. Auth/DB remain off; localStorage only.
- Inspector multi-select bulk opacity density polish: mixed opacity now shows the key (primary/most recent) on the slider, Unify-to-key and Cycle (+0.05) buttons, plus per-layer phosphor chips (primary highlighted). Chip spacing tightens with selection size (density factor). Geometry chips for mixed rotation/radius also tighten gap and padding on larger selections. Auth/DB remain off; localStorage only.
- Inspector multi-select bulk axis/leading/tracking controls: mixed tracking, leading and font axes now show Unify-to-key buttons (with value count in title) plus Cycle buttons that step from the key using the current step size. Description updated. Auth/DB remain off; localStorage only.
- Path density polish: multi-select phosphor connectors now scale dash length with selection size (finer dashes for denser point sets, coarser for sparse ones) while remaining zoom-invariant in screen space. Primary and closed-gap indicators inherit the same density factor. Auth/DB remain off; localStorage only.
- Layers panel drop-hint density / multi-group nesting affordance: before/after bars now use depth-aware phosphor dashes (tighter gaps deeper in the tree); into-group targets gain a stronger ring, left nest marker, and NEST badge; drag ghost shows the current drop mode. Auth/DB remain off; localStorage only.
- Path-point multi-select handle polish: selected points now draw brighter phosphor arms and filled diamonds for in/out handles (primary even stronger/thicker). Auth/DB remain off; localStorage only.
- Layers panel multi-select drag polish: multi-item reorder ghost now shows a phosphor count badge plus the first three layer names (truncated) with “+N more”; dragging rows get a subtle ring; status reports the count. Auth/DB remain off; localStorage only.
- Layers panel Shift+click range select: Shift+click on a layer now selects the contiguous visible range from the primary (most recent) selection to the clicked row (collapsed groups skipped unless filtering). Clicked row becomes the new primary. Plain click or no selection still toggles/selects single. Matches keyboard extend behaviour. Auth/DB remain off; localStorage only.
- Path-point selection visual connectors now follow the shorter wrap arc on closed rings (largest exterior gap left as faint closed-loop indicator; primary-incident segments brighter). Auth/DB remain off; localStorage only.
- Layers panel multi-select keyboard extend: ArrowUp/Down (focus in the panel) moves the primary selection; Shift+Arrow extends or shrinks the contiguous range along the visible list (collapsed groups skipped unless filtering). List focuses on row click. Auth/DB remain off; localStorage only.
- Path point multi-select range wrap-around: Shift+click on a closed ring (outer closed path or any hole) now selects the shorter arc between primary and clicked point, wrapping around when that is the shorter distance. Open paths stay linear. Primary (clicked) stays last in the selection. Auth/DB remain off; localStorage only.
- Path point multi-select keyboard extend: Shift+click now range-selects contiguous points from the primary to the clicked anchor on the same ring (preserves other rings); Arrow keys (with Shift to extend/shrink) nudge the primary along the ring and update the selection. Auth/DB remain off; localStorage only.
- Layers panel search expands matching collapsed groups: filter results now walk the full tree (includeCollapsed) so matching nodes and their ancestor groups appear even when the group is collapsed. Non-matching siblings stay hidden. Auth/DB remain off; localStorage only.
- Extreme-aspect safe-area density polish: very wide (LinkedIn-style) or very tall (Story/TikTok) artboards now densify intermediate ticks on the long edges, tighten the dash pattern slightly, and scale corner L-ticks down so the short dimension stays readable. Auth/DB remain off; localStorage only.
- Layers group collapse height animation: group children now slide shut/open with a 200 ms max-height + opacity transition (phosphor-matched timing with the chevron). Collapsed rows stay in the DOM for the transition but are clipped, non-interactive, and skipped by drop hit-testing. Auth/DB remain off; localStorage only.
- Format-specific title-safe insets: Stories/TikTok heavier top/bottom for UI and captions; Instagram posts/portraits balanced; YouTube thumbs protect bottom text zone; LinkedIn banners use larger relative vertical inset for the short height; print formats scale proportionally; logos tighter; album/podcast covers and presentations refined. Auth/DB remain off; localStorage only.
- Path-point multi-select primary emphasis: connectors incident to the primary (most recently selected) point are brighter, thicker, and use a denser dash so the key vertex reads immediately in a multi-selection.
- Path-point multi-select polish: sequential connectors now thicker/more opaque phosphor dashes; closed rings (outer or holes) draw a fainter dotted wrap-around from last selected point back to first, indicating the closed loop.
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
**2026-12-17 17:07 UTC** — Inspector multi-select bulk shadow / stroke density polish (density-scaled chips, primary highlight, Unify/Cycle on mixed shadow and stroke). Auth/DB remain off; localStorage only.

## Next recommended
- Path point selection connector density refinements.
- Or further inspector multi-select bulk filter density polish.

## Backlog
- Path-point selection visual connectors that follow the shorter wrap arc. (shipped)
- Layers panel Shift+click range select (match the keyboard extend). (shipped)
- Layers panel search result expansion of matching collapsed groups. (shipped)