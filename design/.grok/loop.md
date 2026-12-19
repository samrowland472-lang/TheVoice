# The Voice Design — Improvement Loop

## Done
- Initial clone and workspace setup from TheVoice design/ on main.
- Typecheck, build, and browser-smoke pass. Server on 0.0.0.0:8080.
- Added text case transforms (Upper, Lower, Title, Sentence) to the type inspector for selected text nodes. Phosphor-on-ground styling. No auth/DB changes.
- Text-on-path vertical slice: attach selected text to a path via type inspector. Characters follow the path with tangent rotation. Offset control. Detach. Path sampling via cubic segments. No auth/DB.
- Text-on-path polish: added perpendicular Side offset control in type inspector. Characters shift normal to the path. Detach clears it. Phosphor styling. No auth/DB.
- Wired brush/eraser tools to the paint engine. Drag on the artboard paints (or erases) with live dabs. Velocity-based pressure simulation for mouse: faster strokes land lighter and smaller. Stylus pressure and tilt still respected. Phosphor-on-ground. No auth/DB.

## Iteration
- 2026-12-19 14:12 — Brush painting + velocity pressure. Select Brush (B), drag on the artboard. Fast mouse strokes thin out; slow strokes stay full. Eraser (E) works the same.

## Backlog
- Layer search / filter improvements
- Export presets polish
- Ruler improvements
- Group isolation mode depth
- Undo stack visualizer
- Text-on-path polish (start/end handles, live preview while dragging)

## Next recommended
Layer search/filter improvements, or further text-on-path (start/end handles).
