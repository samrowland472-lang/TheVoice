## Iteration
2026-12-31 09:05 — Polished Distribute polar radii: added reverse (max→min by angle) button alongside the existing min→max. Status and preview now report direction. Relative handles still travel with anchors. Hover shows phosphor ghosts and the range.

## Iteration
2026-12-31 08:15 — Distribute polar radii: button distributes polar radii of selected path points (2+) around their centroid from the current min to max (angles preserved, sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range and count. Complements equal polar radii, snap polar radii, polar mirrors, and scale/offset/absolute controls.

## Iteration
2026-12-31 07:05 — Snap polar radii: NumField (1–200, default 10) snaps polar radii of selected path points (2+) around their centroid to the nearest step (angles preserved, same ring). Relative handles travel with anchors. Preferred step persists via localStorage (voice-polar-radius-snap). Reset (×) restores 10px. Hover shows phosphor ghosts; status reports the step and count. Complements equal polar radii, polar mirrors, and scale/offset/absolute controls.

## Iteration
2026-12-31 05:05 — Equal polar radii polish: preview status now reports the mean radius and point count (matching the apply status). Button title clarifies the hover report. Complements the existing equal polar radii action, ghosts, and other polar controls.

## Iteration
2026-12-31 04:15 — Equal polar radii: button equalizes polar radii of selected path points (2+) around their centroid to the mean radius (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts; status reports the mean radius and count. Complements existing equal polar angles, polar radius mirror, and scale/offset/absolute controls.

## Iteration
2026-12-31 03:05 — Polar radius mirror: button mirrors polar radii of selected path points (2+) around their centroid across the mean radius (angles preserved, same ring). Hover shows phosphor ghosts; status reports the action. Complements existing polar angle mirror and radius scale/offset/absolute controls.

## Iteration
2026-12-31 02:05 — Polar angle mirror: button mirrors polar angles of selected path points (2+) around their centroid across the circular mean angle (radii preserved, same ring). Hover shows phosphor ghosts; status reports the action. Complements existing polar scale/offset/absolute controls.

## Iteration
2026-12-31 01:05 — Polar angle scale: flexible NumField (0.1–4, default 1) scales polar angles of selected path points around their centroid relative to the circular mean angle (radii preserved, same ring). Preferred value persists via localStorage (voice-polar-angle-scale). Reset (×) restores ×1.00. Hover shows phosphor ghosts; status reports the chosen factor.

## Iteration
2026-12-31 00:05 — Layer filter polish: when any filter is active (text query, kind, locked/hidden/opacity), a phosphor “Select matches · N” button appears. It selects every currently matching layer and reports the count in status. Complements existing arrow navigation and kind/status chips.

2026-12-30 22:05 — Text-on-path depth: added Fit natural and Center buttons in the On path inspector. Fit natural sets pathEndOffset so the current text fits at natural width from the start offset (no stretch). Center places the natural text length in the middle of the full path. Status reports the result. Hover/status pattern matches existing path controls.

2026-12-30 16:10 — Polar angle absolute: flexible NumField (-180–180, default 0) sets polar angles of selected path points around their centroid to an absolute degrees value (radii preserved, same ray). Preferred value persists via localStorage (voice-polar-angle). Reset (×) restores 0°. Hover shows phosphor ghosts; status reports the chosen angle.

2026-12-30 15:05 — Polar radius offset: flexible NumField (-200–400, default 20) offsets polar radii of selected path points around their centroid by a fixed px delta (angles preserved, same ring). Preferred value persists via localStorage (voice-polar-radius-offset). Reset (×) restores +20px. Hover shows phosphor ghosts; status reports the chosen offset.

2026-12-30 14:05 — Polar angle offset: flexible NumField (-180–180, default 15) offsets polar angles of selected path points around their centroid by a fixed degrees (radii preserved, same ring). Preferred value persists via localStorage (voice-polar-angle-offset). Reset (×) restores 15°. Hover shows phosphor ghosts; status reports the chosen offset.

2026-12-30 12:05 — Polar radius absolute: flexible NumField (1–800, default 80) sets polar radii of selected path points around their centroid to an absolute px value (angles preserved, same ring). Preferred value persists via localStorage (voice-polar-radius). Reset (×) restores 80px. Hover shows phosphor ghosts; status reports the chosen radius.

2026-12-30 10:05 — Polar radius scale: flexible NumField (0.1–4, default 1) scales polar radii of selected path points around their centroid (angles preserved, same ring). Preferred value persists via localStorage (voice-polar-radius-scale). Reset (×) restores ×1.00. Hover shows phosphor ghosts; status reports the chosen factor.

2026-12-30 09:04 — Inspector polish: added one-click reset (×) buttons next to each persisted preferred value field (handle scale, absolute length, curvature factors, handle snap angle, polar snap angle). Clicking restores the documented default and updates localStorage. Hover phosphor ghosts and status unchanged.

2026-12-30 08:15 — Inspector polish: preferred handle scale, absolute length, handle snap angle, and polar snap angle now persist across sessions via localStorage (voice-handle-scale, voice-handle-length, voice-handle-snap-angle, voice-polar-snap-angle). Values restore on reload alongside the existing curvature factors. Hover phosphor ghosts and status unchanged.

2026-12-30 07:10 — Polished Handles angle by curvature and by curvature: curvature strength factors now persist across sessions via localStorage (voice-curv-factor, voice-angle-curv-factor). Preferred values restore on reload. Hover phosphor ghosts and status unchanged.

2026-12-30 06:15 — Flexible angle-by-curvature factor for Handles angle by curvature: NumField (0.1–4, default 1) scales the curvature-derived angular offset of selected path point handles toward the inside of the turn. Sharper turns still get larger offsets; factor multiplies the result. Lengths preserved; smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts; status reports the chosen factor.

2026-12-30 05:05 — Flexible curvature strength for Handles by curvature: NumField (0.1–4, default 1) scales the curvature-derived handle lengths. Sharper turns still get shorter handles; factor multiplies the result. Directions preserved when present. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts; status reports the chosen factor.

2026-12-30 04:10 — Absolute handle length control: flexible NumField + button to set selected path point in/out handle lengths to any absolute value (0.5–400 px). Directions preserved; only existing handles are resized. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts; status reports the chosen length.

2026-12-30 03:05 — Path point polar angle snap: flexible NumField + button to snap selected point polar angles to nearest N° (1–90) around their centroid. Replaces the fixed 15° button. Radii preserved; relative handles travel with anchors. Hover shows phosphor ghosts; status reports the chosen angle.

2026-12-30 00:05 — Path point handle angle snap: flexible NumField + button to snap selected in/out handle angles to nearest N° (1–90). Replaces the fixed 15°/45° buttons. Directions snap, lengths preserved; smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts; status reports the chosen angle.

2026-12-29 16:05 — Path point handle scale control: flexible NumField + button to scale selected in/out handle lengths by any factor 0.05–8 (directions preserved, phosphor ghosts on hover, status). Complements the 1/N chord control.

2026-12-29 14:06 — Consolidated path point handle-to-chord controls into a single flexible "Handles to 1/N" field + button (any divisor 1–200). Replaces the previous wall of 46 fixed-fraction buttons. Hover still shows phosphor ghosts; status reports the chosen fraction.

2026-12-29 13:07 — Handles to 1/56 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 12:04 — Handles to 1/55 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 09:03 — Handles to 1/54 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 08:04 — Handles to 1/53 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 07:04 — Handles to 1/52 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 06:04 — Handles to 1/51 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 05:02 — Handles to 1/50 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 04:02 — Handles to 1/49 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 02:05 — Handles to 1/48 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 01:05 — Handles to 1/47 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 00:05 — Handles to 1/46 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 23:04 — Handles to 1/45 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 17:08 — Handles to 1/44 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 16:18 — Handles to 1/43 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 14:12 — Handles to 1/42 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 13:08 — Handles to 1/41 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 12:05 — Handles to 1/40 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 09:05 — Handles to 1/39 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status). Fixed missing close on 1/36 button.

2026-12-28 08:05 — Handles to 1/38 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 09:03 — Handles to 1/54 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 08:04 — Handles to 1/53 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 07:04 — Handles to 1/52 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 06:04 — Handles to 1/51 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 05:02 — Handles to 1/50 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 04:02 — Handles to 1/49 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 02:05 — Handles to 1/48 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 01:05 — Handles to 1/47 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-29 00:05 — Handles to 1/46 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 23:04 — Handles to 1/45 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 17:08 — Handles to 1/44 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 16:18 — Handles to 1/43 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 14:12 — Handles to 1/42 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 13:08 — Handles to 1/41 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 12:05 — Handles to 1/40 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 09:05 — Handles to 1/39 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status). Fixed missing close on 1/36 button.

2026-12-28 08:05 — Handles to 1/38 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 07:10 — Handles to 1/37 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 06:15 — Handles to 1/36 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 05:05 — Handles to 1/35 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 04:03 — Handles to 1/34 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 03:04 — Handles to 1/33 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-28 02:05 — Handles to 1/32 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-27 23:04 — Handles to 1/31 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-27 17:05 — Handles to 1/30 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-27 16:10 — Handles to 1/29 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-27 14:07 — Handles to 1/28 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).

2026-12-27 13:06 — Handles to 1/27 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 12:04 — Handles to 1/26 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 11:04 — Handles to 1/25 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 09:05 — Handles to 1/24 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 08:05 — Handles to 1/23 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 07:03 — Handles to 1/22 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 06:04 — Handles to 1/21 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 05:05 — Handles to 1/20 chord shipped and verified (inspector button, hover phosphor ghosts + fraction plate, status).
2026-12-27 04:03 — Polished Handles to 1/19 chord (clearer status, button title mentions plate, hover phosphor ghosts + fraction plate).
2026-12-27 03:15 — Handles to 1/19 chord shipped and verified (inspector button, hover phosphor ghosts + plate, status).
2026-12-27 02:03 — Handles to 1/18 chord shipped and verified (inspector button, hover phosphor ghosts + plate, status).
2026-12-26 23:10 — Handles to 1/17 chord shipped and verified (inspector button, hover phosphor ghosts + plate, status).

## Backlog
- (none — pick a new real improvement next)

## Next recommended
Deepen inspector polish, export preset polish, or remaining path actions. Reverse polar radii distribute available alongside the forward distribute, equal/snap polar radii, polar mirrors, and scale/offset/absolute controls.

## Iteration
2026-12-31 10:15 — Distribute polar angles: buttons distribute polar angles of selected path points (2+) around their centroid from the current min to max (radii preserved, sorted by radius, same ring). Reverse (max→min) available. Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range in degrees. Complements polar radii distribute, equal/snap polar radii, polar mirrors, and scale/offset/absolute controls.

## Done
Polar angle distribute (forward + reverse) shipped and verified (inspector buttons, hover phosphor ghosts + status range, typecheck/build/smoke).

## Next recommended
Deepen inspector polish, export preset polish, or remaining path actions. Polar angle distribute available alongside polar radii distribute (with reverse), equal/snap polar radii, polar mirrors, and scale/offset/absolute controls.


## Iteration
2026-12-31 13:10 — Regularize on circle: button fits selected path points (3+) to a perfect circle around their centroid (mean radius + evenly spaced angles over 360°). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the radius. Complements equal/snap/distribute polar, mirrors, and scale/offset/absolute controls.

## Done
Regularize on circle shipped and verified (inspector button, hover phosphor ghosts + status, typecheck/build/smoke).

## Next recommended
Deepen inspector polish, export preset polish, or remaining path actions. Regularize on circle available alongside polar distribute (radii/angles with reverse), equal/snap polar, mirrors, and scale/offset/absolute controls.

