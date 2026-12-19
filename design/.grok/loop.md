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

## Iteration
- 2026-12-19 22:04 — Export presets polish. Open Export, filter by group, pick a badge or select, Export PNG at that size or Apply board to magic-resize the artboard.

## Backlog
- Ruler improvements
- Group isolation mode depth
- Undo stack visualizer
- Text-on-path polish (start/end handles, live preview while dragging)

## Next recommended
Ruler improvements, or group isolation mode depth.
