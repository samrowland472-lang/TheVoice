# The Voice Design — Improvement Loop

## Done
- Text-on-path optical spacing strength: when Optical spacing is on, a Strength field (0–3, default 1) multiplies the pair adjustments. Expanded pair table (more common tight pairs). Live in rendering; total length and alignment account for scaled extras. Detach and toggle-off clear strength. Status reports the factor. Phosphor-on-ground. No auth/DB.
- Text-on-path optical spacing: type inspector gains an Optical spacing toggle when text is attached to a path. When on, common tight pairs (AV, TA, WA, etc.) receive a small negative advance adjustment (fraction of font size). Live in rendering; total length and alignment account for the extras. Detach clears it. Status reports on/off. Phosphor-on-ground. No auth/DB.
- Text-on-path leading: type inspector gains a Leading field when text is attached to a path. Value adds a fixed extra advance (px) between characters after density scaling. Live in rendering; combines with letter-spacing, Density, Fit/range. Detach clears it. Status reports the value. Phosphor-on-ground. No auth/DB.
- Text-on-path density scale: type inspector gains a Density field when text is attached to a path. Value multiplies computed letter spacing (1 = natural; range 0.2–4). Live in rendering; combines with Fit/range and letter-spacing. Detach clears it. Status reports the factor. Phosphor-on-ground. No auth/DB.
- Text-on-path vertical align: type inspector gains Top / Middle / Bottom buttons when text is attached to a path. Positions characters relative to the path using font metrics (ascent/descent). Live in rendering; combines with Side and Baseline. Detach clears it. Status reports the mode. Phosphor-on-ground. No auth/DB.
- Text-on-path alignment: type inspector gains Start / Center / End buttons when text is attached to a path. Positions the text block within the active range (or natural length on the full path). Live in rendering; does not alter stored Offset/End. Detach clears it. Status reports the mode. Phosphor-on-ground. No auth/DB.
- Text-on-path character rotation: type inspector gains a Rotate field when text is attached to a path. Value adds extra clockwise degrees to each character's path-aligned angle. Combines with reverse. Detach clears it. Status reports the angle. Phosphor-on-ground. No auth/DB.
- Text-on-path baseline shift: type inspector gains a Baseline field when text is attached to a path. Value shifts characters along the path normal (positive = same side as Side offset). Combined with Side in rendering. Detach clears it. Status reports the shift. Phosphor-on-ground. No auth/DB.
- Path point single-drag Shift axis constraint: when dragging a single path point anchor, hold Shift to lock the move to the dominant axis (horizontal or vertical). Status reports · H or · V. Multi-point, handle, and other drags unchanged. Phosphor-on-ground. No auth/DB.
- Path point multi-drag live move: when 2+ path points are selected, dragging any selected anchor moves all of them by the same delta. History commits “Move points”. Status reports count and delta. Single-point and handle drags unchanged. Phosphor-on-ground. No auth/DB.
- Path point move/handle history labels: dragging a path point or handle (or nudging selected points) now commits specific history entries (“Move point”, “Move points”, “Edit in-handle”, “Edit out-handle”, “Nudge point”, “Nudge points”, “Edit in-handle length”…). Phosphor-on-ground. No auth/DB.
- Path point flip/align history labels: multi-select Flip H/V and Align L/C/R/T/M/B now commit specific history entries (“Flip points H”, “Align points Left”, etc.) instead of generic Edit. Flip action now commits inside the function so canvas-drag and inspector buttons are consistent. Phosphor-on-ground. No auth/DB.
- Path point numeric transforms: when 2+ points are selected, the inspector gains Angle ° and Scale % fields. Typing drafts a live phosphor preview (ghost targets + status). Enter or blur applies the relative rotation or uniform scale from the selection center, commits history, and resets the fields. Phosphor-on-ground. No auth/DB.
- Multi-select path point transform live previews: inspector gains −15° / +15°, 90% / 110%, Flip H / Flip V buttons when 2+ points are selected. Hover shows phosphor ghost targets and dashed lines from current positions. Click applies and commits history. Status reports the preview or the action. Phosphor-on-ground. No auth/DB.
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
- Text-on-path start/end handles: phosphor start and end handles appear on the path for selected text-on-path nodes. Drag the start handle to slide the offset live; drag the end handle to set a fit range (letter-spacing adjusts to fill). End offset control in type inspector. Detach clears both. Live preview while dragging. Phosphor-on-ground. No auth/DB.
- Text-on-path handle refinement: start handle is a filled circle with directional tick and "S" label; end handle is a rounded square with tick and "E" label. Active range is highlighted along the path. Dragging snaps to nearest path anchor point within threshold. Status reports snaps. Phosphor-on-ground. No auth/DB.

- History action labels: past and future entries are now {doc, label}. Commit(label) records the action. History panel shows action names (Add, Delete, Group, Ungroup, Paste, Isolate, Reorder…) instead of generic State N, with node-count deltas still present. Phosphor-on-ground. No auth/DB.
- Path point insert-on-segment + handle constraints: with the Pen tool, click a segment of any selected path (open or closed, including holes) to insert a new anchor, splitting the cubic and preserving handles. Shift while dragging a Bézier handle snaps direction to 45° increments. Status reports both. Phosphor-on-ground. No auth/DB.

- Path point handle length lock + equalize: Ctrl/⌘ while dragging a Bézier handle locks length to the value at drag start (direction free; combines with Shift 45°). Status reports both. Multi-select path inspector gains an Equalize lengths button that sets selected handles to the average length (directions preserved). Phosphor-on-ground. No auth/DB.

- Text-on-path reverse direction polish: larger filled phosphor arrow on the path midpoint shows reverse flow. Start and end handle ticks now follow the text flow direction (flipped when reverse). Button remains phosphor when active. Detach clears it. Phosphor-on-ground. No auth/DB.

- Text-on-path Fit + range readout: when text is attached to a path, the type inspector shows Range X / total and a Fit button. Fit measures the natural text length (with letter-spacing) and sets the end offset so the characters fill that span, clamped to the path. Status reports the fitted length. Phosphor-on-ground. No auth/DB.
- Text-on-path Bake tracking: when a fit range is active, the type inspector shows the effective Tracking value and a Bake button. Bake writes that spacing into letter-spacing, clears the end offset (range becomes auto), and commits history. Status reports the baked value. Phosphor-on-ground. No auth/DB.

## Iteration
- 2026-12-21 12:04 — Text-on-path optical spacing strength (Strength field scales pair adjustments; expanded pairs; live; clears on detach/toggle).

## Backlog
- (none — pick a new real improvement next)

## Next recommended
Deepen layer/inspector polish, path point constraints, or export presets. Or more text-on-path controls (e.g. custom kerning table, per-character scale, optical pair preview).
