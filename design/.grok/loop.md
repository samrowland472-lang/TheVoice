# The Voice Design — Improvement Loop

## Done
- Initial clone and workspace setup from TheVoice design/ on main.
- Typecheck, build, and browser-smoke pass. Server on 0.0.0.0:8080.
- Added text case transforms (Upper, Lower, Title, Sentence) to the type inspector for selected text nodes. Phosphor-on-ground styling. No auth/DB changes.
- Text-on-path vertical slice: attach selected text to a path via type inspector. Characters follow the path with tangent rotation. Offset control. Detach. Path sampling via cubic segments. No auth/DB.
- Text-on-path polish: added perpendicular Side offset control in type inspector. Characters shift normal to the path. Detach clears it. Phosphor styling. No auth/DB.
- Wired brush/eraser tools to the paint engine. Drag on the artboard paints (or erases) with live dabs. Velocity-based pressure simulation for mouse: faster strokes land lighter and smaller. Stylus pressure and tilt still respected. Phosphor-on-ground. No auth/DB.
- Layer kind filter chips under the search bar (All / Text / Shape / Path / Group / Image / Paint). Combines with text query and case-sensitive toggle. Matching parents stay visible when a descendant hits. Phosphor active state. No auth/DB.
- Layer status filters: Locked / Hidden / Opacity <100% chips under kind filters. Independent toggles that AND with kind and text search. Parents stay if a descendant matches. Clear button when any active. Phosphor styling. No auth/DB.
- Export presets polish: full group chips (All / Social / Print / Music / Brand / Custom), density-aware badges with aspect mini-rects for every preset, dual Export PNG + Apply board actions, localStorage persistence of last preset and group. Phosphor-on-ground. No auth/DB.
- Ruler improvements: live cursor position readout (phosphor markers + labels on both rulers), unit switcher (px / mm / in) cycled by clicking the corner badge, unit-aware tick spacing and labels, toggleRulers now persists and reports status. Phosphor-on-ground. No auth/DB.
- Ruler origin polish: drag from the corner badge to set a custom origin (live phosphor crosshair). Zero ticks and cursor readouts become relative to the origin. Double-click the corner resets to 0,0. Origin persists in localStorage. Corner badge brightens when custom. No auth/DB.
- Group isolation mode depth: isolating a group (or selection containing groups) automatically keeps every descendant visible. Layers panel shows a phosphor isolation banner naming the isolated group(s). Inspector Group section has an Isolate group button. Show all exits. No auth/DB.
- Undo stack visualizer: history panel in Layers now shows a phosphor timeline of clickable dots (recent past / now / future), node counts on each state, and cleaner State / Redo labels. Jump by clicking a step or a dot. Phosphor-on-ground. No auth/DB.
- History visualizer polish: node-count deltas (+N / −N) next to each State and Redo entry, current count on Now, brighter recent-past dots with hover scale. Phosphor-on-ground. No auth/DB.

## Iteration
- 2026-12-20 03:05 — History visualizer polish. Deltas + current count + hover-scale dots.

## Backlog
- Text-on-path polish (start/end handles, live preview while dragging)

## Next recommended
Text-on-path handles, or further history polish (action labels if store grows them).
