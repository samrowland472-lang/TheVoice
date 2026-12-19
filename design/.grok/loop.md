# The Voice Design — Improvement Loop

## Done
- Initial clone and workspace setup from TheVoice design/ on main.
- Typecheck, build, and browser-smoke pass. Server on 0.0.0.0:8080.
- Added text case transforms (Upper, Lower, Title, Sentence) to the type inspector for selected text nodes. Phosphor-on-ground styling. No auth/DB changes.
- Text-on-path vertical slice: attach selected text to a path via type inspector. Characters follow the path with tangent rotation. Offset control. Detach. Path sampling via cubic segments. No auth/DB.
- Text-on-path polish: added perpendicular Side offset control in type inspector. Characters shift normal to the path. Detach clears it. Phosphor styling. No auth/DB.
- Wired brush/eraser tools to the paint engine. Drag on the artboard paints (or erases) with live dabs. Velocity-based pressure simulation for mouse: faster strokes land lighter and smaller. Stylus pressure and tilt still respected. Phosphor-on-ground. No auth/DB.
- Layer kind filter chips under the search bar (All / Text / Shape / Path / Group / Image / Paint). Combines with text query and case-sensitive toggle. Matching parents stay visible when a descendant hits. Phosphor active state. No auth/DB.

## Iteration
- 2026-12-19 19:52 — Layer kind filters. Open Layers, click Text / Shape / Path / Group / Image / Paint chips to narrow the list. Search still works on top. Aa toggles case.

## Backlog
- Export presets polish
- Ruler improvements
- Group isolation mode depth
- Undo stack visualizer
- Text-on-path polish (start/end handles, live preview while dragging)
- Layer search: locked / hidden / opacity filters

## Next recommended
Export presets polish, or locked/hidden layer filters.
