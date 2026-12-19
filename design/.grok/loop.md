# The Voice Design — Improvement Loop

## Done
- Initial clone and workspace setup from TheVoice design/ on main.
- Typecheck, build, and browser-smoke pass. Server on 0.0.0.0:8080.
- Added text case transforms (Upper, Lower, Title, Sentence) to the type inspector for selected text nodes. Phosphor-on-ground styling. No auth/DB changes.
- Text-on-path vertical slice: attach selected text to a path via type inspector. Characters follow the path with tangent rotation. Offset control. Detach. Path sampling via cubic segments. No auth/DB.

## Iteration
- 2026-12-19 10:15 — Text on path. Select a path, select text, Attach in type inspector. Text rides the curve. Offset and Detach available.

## Backlog
- Better brush pressure simulation
- Layer search / filter improvements
- Export presets polish
- Ruler improvements
- Group isolation mode depth
- Undo stack visualizer
- Text-on-path polish (side offset, start/end handles, live preview while dragging)

## Next recommended
Polish text-on-path (perpendicular offset, better wrapping) or improve layer search/filter.
