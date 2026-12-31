import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, GripVertical, Link2, Lock, Search, Unlock, X } from "lucide-react";
import { useDesign } from "@/lib/design/store";
import { flattenLayers, descendantsOf, layerDropLegal, type LayerDrop } from "@/lib/design/groups";
import { isGroup, isText, isPath, type DesignNode } from "@/lib/design/types";
import { CANVAS_FONTS } from "@/lib/design/fonts";
import { cn } from "@/lib/utils";
import { NumField } from "./num-field";
import { nextFromRangeKey } from "./range-keys";
import {
  alignCommitLayerFadeLine,
  alignCommitSolidLead,
  alignEdgeChipLabel,
  alignPreviewMoverIds,
  getAlignCommitEcho,
  getAlignPreview,
  subscribeAlignCommitEcho,
  subscribeAlignPreview,
} from "@/lib/design/align-preview";
import { releaseStudioStatus, setStudioStatus } from "@/lib/design/studio-status";

type DropHint = LayerDrop;

function nodeMatchesQuery(n: DesignNode, needle: string, caseSensitive = false): boolean {
  if (!needle) return false;
  const prep = (s: string) => (caseSensitive ? s : s.toLowerCase());
  const name = prep(n.name || "");
  const kind = prep(n.kind || "");
  const nNeedle = caseSensitive ? needle : needle.toLowerCase();
  if (name.includes(nNeedle) || kind.includes(nNeedle)) return true;
  if (isText(n) && prep(n.text).includes(nNeedle)) return true;
  if (isPath(n)) {
    // Match path points by coordinate fragments (e.g. "12" or "12,34")
    const coords = n.points
      .map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)
      .join(" ");
    if (prep(coords).includes(nNeedle)) return true;
  }
  return false;
}

/** Split text on needle and wrap every match in a phosphor mark. Case-sensitive when requested. */
function highlightMatch(text: string, needle: string, caseSensitive = false): React.ReactNode {
  if (!needle || !text) return text;
  const src = caseSensitive ? text : text.toLowerCase();
  const nSrc = caseSensitive ? needle : needle.toLowerCase();
  const nLen = nSrc.length;
  if (nLen === 0) return text;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let guard = 0;
  while (cursor < text.length && guard < 64) {
    const idx = src.indexOf(nSrc, cursor);
    if (idx === -1) break;
    if (idx > cursor) parts.push(text.slice(cursor, idx));
    parts.push(
      <mark key={`${idx}-${guard}`} className="rounded-sm bg-phosphor/35 px-px text-phosphor-ink">
        {text.slice(idx, idx + nLen)}
      </mark>,
    );
    cursor = idx + nLen;
    guard += 1;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  if (parts.length === 0) return text;
  return <>{parts}</>;
}

/** Where the needle matched for a layer (name / kind / text / points). */
function matchSource(n: DesignNode, needle: string, caseSensitive = false): "name" | "kind" | "text" | "points" | null {
  if (!needle) return null;
  const prep = (s: string) => (caseSensitive ? s : s.toLowerCase());
  const nNeedle = caseSensitive ? needle : needle.toLowerCase();
  const name = prep(n.name || "");
  const kind = prep(n.kind || "");
  if (name.includes(nNeedle)) return "name";
  if (kind.includes(nNeedle)) return "kind";
  if (isText(n) && prep(n.text).includes(nNeedle)) return "text";
  if (isPath(n)) {
    const coords = n.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ");
    if (prep(coords).includes(nNeedle)) return "points";
  }
  return null;
}


type KindFilter = "all" | "text" | "shape" | "path" | "group" | "image" | "paint";

function matchesKind(n: DesignNode, filter: KindFilter): boolean {
  if (filter === "all") return true;
  if (filter === "shape") {
    return n.kind === "rect" || n.kind === "ellipse" || n.kind === "line" || n.kind === "polygon" || n.kind === "star" || n.kind === "arrow";
  }
  return n.kind === filter;
}

function matchesStatus(n: DesignNode, locked: boolean, hidden: boolean, translucent: boolean): boolean {
  if (locked && !n.locked) return false;
  if (hidden && n.visible) return false;
  if (translucent && (n.opacity ?? 1) >= 0.999) return false;
  return true;
}

function LayerThumb({
  node,
  active,
  isKey,
  selectionCount,
}: {
  node: DesignNode;
  active: boolean;
  isKey: boolean;
  selectionCount: number;
}) {
  const density = Math.max(1, selectionCount);
  // Density-aware: smaller plates when many layers are selected so the row / ghost stack stays legible
  const size = density > 16 ? 7 : density > 10 ? 8 : density > 6 ? 10 : density > 3 ? 12 : 15;
  const fillColor =
    typeof node.fill === "string"
      ? node.fill
      : node.fill && typeof node.fill === "object" && "stops" in node.fill && node.fill.stops?.[0]
        ? node.fill.stops[0].color
        : "var(--color-phosphor)";
  const solid = typeof node.fill === "string";
  const ringClass =
    isKey && density > 1
      ? "ring-2 ring-phosphor shadow-[0_0_5px_1px_var(--color-phosphor)]"
      : active
        ? "ring-1 ring-phosphor/55"
        : "ring-1 ring-ink-faint/25";
  const style: CSSProperties = {
    width: size,
    height: size,
    background: solid ? fillColor : fillColor,
  };
  const cls = cn(
    "grid shrink-0 place-items-center rounded-[3px] border border-phosphor/35",
    ringClass,
  );

  if (node.kind === "group") {
    return (
      <span className={cn(cls, "bg-surface-alt")} style={style} title="Group" aria-hidden>
        <span className="size-[5px] rounded-[1px] border border-phosphor/80" />
      </span>
    );
  }
  if (node.kind === "text") {
    return (
      <span className={cn(cls, "bg-surface")} style={{ ...style, background: "transparent" }} title="Text" aria-hidden>
        <span className="font-serif text-[7px] font-bold leading-none text-phosphor">T</span>
      </span>
    );
  }
  if (node.kind === "image") {
    return (
      <span className={cn(cls, "bg-surface")} style={style} title="Image" aria-hidden>
        <span className="size-[6px] rounded-[1px] bg-phosphor/50" />
      </span>
    );
  }
  if (node.kind === "ellipse") {
    return <span className={cn(cls, "rounded-full")} style={style} title="Ellipse" aria-hidden />;
  }
  if (node.kind === "path" || node.kind === "paint") {
    return (
      <span className={cn(cls)} style={style} title={node.kind} aria-hidden>
        <svg width={Math.max(6, size * 0.65)} height={Math.max(6, size * 0.65)} viewBox="0 0 10 10" className="text-phosphor">
          <path d="M1.2 8.2 Q5 1.5 8.8 8.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (node.kind === "line" || node.kind === "arrow") {
    return (
      <span className={cn(cls, "bg-transparent")} style={style} title={node.kind} aria-hidden>
        <span className="h-[1.5px] w-2/3 rounded-full bg-current" style={{ background: fillColor }} />
      </span>
    );
  }
  // rect, polygon, star, etc.
  return <span className={cls} style={style} title={node.kind} aria-hidden />;
}


export function LayersPanel() {
  const doc = useDesign((s) => s.doc);
  const selection = useDesign((s) => s.selection);
  const alignEcho = useSyncExternalStore(subscribeAlignCommitEcho, getAlignCommitEcho, getAlignCommitEcho);
  const alignPill = alignEcho?.fadePill ?? null;
  const alignSolid = alignEcho ? alignCommitSolidLead(alignEcho.chipLabel, alignEcho.moveCount) : null;
  const alignFade = alignEcho && alignPill
    ? alignCommitLayerFadeLine(alignEcho.chipLabel, alignPill, alignEcho.moveCount)
    : null;
  const alignPreview = useSyncExternalStore(subscribeAlignPreview, getAlignPreview, getAlignPreview);
  const previewChip = alignPreview ? alignEdgeChipLabel(alignPreview) : null;
  const previewMovers = alignPreview ? alignPreviewMoverIds(alignPreview) : [];
  const select = useDesign((s) => s.select);
  const updateNodes = useDesign((s) => s.updateNodes);
  const setOpacityScrubId = useDesign((s) => s.setOpacityScrubId);
  const toggleIsolate = useDesign((s) => s.toggleIsolate);
  const isolateSnapshot = useDesign((s) => s.isolateSnapshot);
  const reorder = useDesign((s) => s.reorder);
  const dropLayers = useDesign((s) => s.dropLayers);
  const groupSelection = useDesign((s) => s.groupSelection);
  const ungroupSelection = useDesign((s) => s.ungroupSelection);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const matchIndexRef = useRef(0);
  const dragIdsRef = useRef<string[] | null>(null);
  const dwellRef = useRef<number | null>(null);
  const [dragIds, setDragIds] = useState<string[] | null>(null);
  const [dropHint, setDropHint] = useState<DropHint | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [editingOpacityId, setEditingOpacityId] = useState<string | null>(null);
  const [opacityDraft, setOpacityDraft] = useState("");
  const [editingSizeId, setEditingSizeId] = useState<string | null>(null);
  const [sizeDraft, setSizeDraft] = useState("");
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [trackDraft, setTrackDraft] = useState("");
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [leadDraft, setLeadDraft] = useState("");
  const [editingWeightId, setEditingWeightId] = useState<string | null>(null);
  const [weightDraft, setWeightDraft] = useState("");
  const [editingFamilyId, setEditingFamilyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [lockedFilter, setLockedFilter] = useState(false);
  const [hiddenFilter, setHiddenFilter] = useState(false);
  const [opacityFilter, setOpacityFilter] = useState(false);

  // Cmd/Ctrl+F focuses the layer filter. Arrow keys / Enter jump among matches.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (!(meta && e.key.toLowerCase() === "f" && !e.shiftKey && !e.altKey)) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) {
        if (t === searchRef.current) return; // already there
        // Allow override only if not already in a field? Prefer always focus layers search.
      }
      e.preventDefault();
      e.stopPropagation();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  // Shift+Arrow extends the layer selection along the visible list; plain Arrow moves the primary.
  // Only while focus is inside the layers panel so canvas path-point arrows stay free.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable) return;
      const panel = t.closest("[data-layers-panel]");
      if (!panel) return;

      const live = useDesign.getState();
      const liveDoc = live.doc;
      if (!liveDoc) return;

      const raw = query.trim();
      const filteringNow = raw.length > 0;
      const full = flattenLayers(liveDoc.nodes, true);
      const matched = full.filter(({ node }) => {
        const kindHit = matchesKind(node, kindFilter) || (kindFilter !== "all" && descendantsOf(liveDoc.nodes, node.id).some((d) => matchesKind(d, kindFilter)));
        if (!kindHit) return false;
        const statusHit = matchesStatus(node, lockedFilter, hiddenFilter, opacityFilter) ||
          descendantsOf(liveDoc.nodes, node.id).some((d) => matchesStatus(d, lockedFilter, hiddenFilter, opacityFilter));
        if (!statusHit) return false;
        if (!filteringNow) return true;
        return nodeMatchesQuery(node, raw, caseSensitive) ||
          descendantsOf(liveDoc.nodes, node.id).some((d) => nodeMatchesQuery(d, raw, caseSensitive));
      });
      const byId = new Map<string, DesignNode>(liveDoc.nodes.map((n) => [n.id, n]));
      const underCollapsed = (node: DesignNode) => {
        let pid = node.parentId;
        while (pid) {
          const parent = byId.get(pid);
          if (!parent || !isGroup(parent)) break;
          if (parent.collapsed) return true;
          pid = parent.parentId;
        }
        return false;
      };
      const visibleIds = matched
        .filter(({ node }) => filteringNow || !underCollapsed(node))
        .map(({ node }) => node.id);
      if (visibleIds.length === 0) return;

      e.preventDefault();
      e.stopPropagation();

      const sel = live.selection;
      const dir = e.key === "ArrowDown" ? 1 : -1;
      const primary = sel[sel.length - 1];
      let idx = primary ? visibleIds.indexOf(primary) : -1;
      if (idx < 0) idx = dir > 0 ? -1 : visibleIds.length;
      const nextIdx = Math.max(0, Math.min(visibleIds.length - 1, idx + dir));
      if (nextIdx === idx) return;
      const nextId = visibleIds[nextIdx];
      if (!nextId) return;

      if (!e.shiftKey) {
        live.select([nextId]);
      } else {
        const cur = new Set(sel);
        if (cur.has(nextId) && sel.length > 1 && nextId !== primary) {
          // Shrink: drop the old primary, make the neighbour the new primary.
          const rest = sel.filter((id) => id !== primary && id !== nextId);
          live.select([...rest, nextId]);
        } else if (!cur.has(nextId)) {
          // Extend: append the neighbour as the new primary.
          live.select([...sel.filter((id) => id !== nextId), nextId]);
        }
      }

      const count = useDesign.getState().selection.length;
      setStudioStatus(e.shiftKey ? `Layers · ${count} selected` : "Layer selected");
      requestAnimationFrame(() => {
        listRef.current?.querySelector(`[data-layer-id="${nextId}"]`)?.scrollIntoView({ block: "nearest" });
      });
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [query, caseSensitive, kindFilter, lockedFilter, hiddenFilter, opacityFilter]);

  if (!doc) return null;
  const rawNeedle = query.trim();
  const needle = caseSensitive ? rawNeedle : rawNeedle.toLowerCase();
  const filtering = needle.length > 0;
  const fullTree = flattenLayers(doc.nodes, true);
  const layers = fullTree.filter(({ node }) => {
    const kindHit = matchesKind(node, kindFilter) || (kindFilter !== "all" && descendantsOf(doc.nodes, node.id).some((d) => matchesKind(d, kindFilter)));
    if (!kindHit) return false;
    const statusHit = matchesStatus(node, lockedFilter, hiddenFilter, opacityFilter) ||
      descendantsOf(doc.nodes, node.id).some((d) => matchesStatus(d, lockedFilter, hiddenFilter, opacityFilter));
    if (!statusHit) return false;
    if (!filtering) return true;
    return nodeMatchesQuery(node, rawNeedle, caseSensitive) ||
      descendantsOf(doc.nodes, node.id).some((d) => nodeMatchesQuery(d, rawNeedle, caseSensitive));
  });
  const nodeById = new Map<string, DesignNode>(doc.nodes.map((n) => [n.id, n]));
  const isUnderCollapsed = (node: DesignNode) => {
    let pid = node.parentId;
    while (pid) {
      const p = nodeById.get(pid);
      if (!p || !isGroup(p)) break;
      if (p.collapsed) return true;
      pid = p.parentId;
    }
    return false;
  };
  const visibleIds = layers
    .filter(({ node }) => filtering || !isUnderCollapsed(node))
    .map(({ node }) => node.id);
  // Keep jump index in range when the filter result set changes.
  if (filtering && layers.length > 0 && matchIndex >= layers.length) {
    matchIndexRef.current = 0;
    // state update is deferred; UI will show 1 of N next render
  }
  const draggingSet = dragIds ? new Set(dragIds) : null;
  const canGroup = selection.length >= 2;

  const hintFromY = (clientY: number): DropHint | null => {
    const items = listRef.current?.querySelectorAll<HTMLElement>("[data-layer-id]");
    if (!items?.length) return null;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      const r = item.getBoundingClientRect();
      if (r.height < 2) continue; // skip collapsed rows
      const id = item.dataset.layerId;
      if (!id) continue;
      if (clientY < r.top) return { mode: "before", anchorId: id };
      if (clientY <= r.bottom) {
        const y = (clientY - r.top) / Math.max(1, r.height);
        if (item.dataset.layerKind === "group" && y > 0.28 && y < 0.72) return { mode: "into", groupId: id };
        return y < 0.5 ? { mode: "before", anchorId: id } : { mode: "after", anchorId: id };
      }
    }
    // fall back to last visible row
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (!item) continue;
      const r = item.getBoundingClientRect();
      if (r.height >= 2) {
        const id = item.dataset.layerId;
        return id ? { mode: "after", anchorId: id } : null;
      }
    }
    return null;
  };

  const autoScroll = (clientY: number) => {
    const list = listRef.current;
    if (!list || list.scrollHeight <= list.clientHeight + 1) return;
    const r = list.getBoundingClientRect();
    if (clientY < r.top || clientY > r.bottom) return;
    const edge = 16;
    if (clientY < r.top + edge) list.scrollTop -= 8;
    else if (clientY > r.bottom - edge) list.scrollTop += 8;
  };

  const clearDwell = () => {
    if (dwellRef.current != null) {
      window.clearTimeout(dwellRef.current);
      dwellRef.current = null;
    }
  };

  const armDwell = (hint: DropHint | null) => {
    clearDwell();
    if (hint?.mode !== "into") return;
    const group = doc.nodes.find((n) => n.id === hint.groupId);
    if (!group || !isGroup(group) || !group.collapsed) return;
    const id = group.id;
    dwellRef.current = window.setTimeout(() => {
      dwellRef.current = null;
      updateNodes([id], { collapsed: false }, true);
    }, 420);
  };

  const finish = (clientY: number) => {
    const ids = dragIdsRef.current;
    const hint = hintFromY(clientY);
    const live = useDesign.getState().doc;
    if (ids?.length && hint && live && layerDropLegal(live.nodes, ids, hint)) dropLayers(ids, hint);
    clearDwell();
    dragIdsRef.current = null;
    setDragIds(null);
    setDropHint(null);
    setDragPos(null);
    releaseStudioStatus();
  };

  return (
    <div data-layers-panel className="flex min-h-0 flex-col">
      <div className="flex items-baseline justify-between px-2.5 py-1.5">
        <div className="font-mono text-[8px] tracking-[0.2em] text-ink-faint uppercase">Layers</div>
        <div className="font-mono text-[8px] tracking-wide text-ink-faint">
          {doc.nodes.length}
          {selection.length > 0 ? ` · ${selection.length} selected` : ""}
          {selection.length > 0 ? (
            <span className="ml-1 text-ink-faint/70" title="Arrow moves · Shift+Arrow extends · Shift+click ranges">
              · Shift+↑↓ / drag multi
            </span>
          ) : null}
        </div>
      </div>
      <div className="px-2 pb-2">
        <label className="relative flex h-6 items-center">
          <Search className="pointer-events-none absolute left-2 size-3 text-ink-faint" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              matchIndexRef.current = 0;
              setMatchIndex(0);
            }}
            onKeyDown={(e) => {
              if (!filtering) return;
              const matches = layers.map((l) => l.node.id);
              if (matches.length === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                matchIndexRef.current = (matchIndexRef.current + 1) % matches.length;
                setMatchIndex(matchIndexRef.current);
                const id = matches[matchIndexRef.current];
                select([id]);
                requestAnimationFrame(() => {
                  listRef.current?.querySelector(`[data-layer-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
                });
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                matchIndexRef.current = (matchIndexRef.current - 1 + matches.length) % matches.length;
                setMatchIndex(matchIndexRef.current);
                const id = matches[matchIndexRef.current];
                select([id]);
                requestAnimationFrame(() => {
                  listRef.current?.querySelector(`[data-layer-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
                });
              } else if (e.key === "Enter") {
                e.preventDefault();
                const id = matches[matchIndexRef.current] || matches[0];
                select([id]);
                requestAnimationFrame(() => {
                  listRef.current?.querySelector(`[data-layer-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
                });
                // Keep focus so user can continue jumping, or blur to canvas.
                searchRef.current?.blur();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setQuery("");
                searchRef.current?.blur();
              }
            }}
            placeholder="Filter layers" title="Cmd/Ctrl+F to focus · ↑↓ jump matches"
            aria-label="Filter layers"
            className="field h-5 w-full pl-6 pr-12 text-[8px]"
          />
          <button
            type="button"
            className={`absolute right-6 grid size-5 place-items-center rounded-[6px] font-mono text-[8px] tracking-tight ${
              caseSensitive
                ? "bg-phosphor/20 text-phosphor ring-1 ring-phosphor/60"
                : "text-ink-faint hover:text-ink"
            }`}
            aria-label={caseSensitive ? "Case-sensitive filter on" : "Case-sensitive filter off"}
            aria-pressed={caseSensitive}
            title={caseSensitive ? "Case-sensitive (Aa)" : "Case-insensitive (click for Aa)"}
            onClick={() => setCaseSensitive((v) => !v)}
          >
            Aa
          </button>
          {query && (
            <button
              type="button"
              className="absolute right-1 grid size-4 place-items-center rounded-[6px] text-ink-faint hover:text-ink"
              aria-label="Clear filter"
              onClick={() => setQuery("")}
            >
              <X className="size-3" />
            </button>
          )}
        </label>
        <div className="mt-1 flex flex-wrap gap-0.5" role="group" aria-label="Layer kind filter">
          {(
            [
              ["all", "All"],
              ["text", "Text"],
              ["shape", "Shape"],
              ["path", "Path"],
              ["group", "Group"],
              ["image", "Image"],
              ["paint", "Paint"],
            ] as const
          ).map(([id, label]) => {
            const active = kindFilter === id;
            return (
              <button
                key={id}
                type="button"
                className={`h-5 rounded-[6px] border px-1.5 font-mono text-[7px] tracking-[0.12em] uppercase ${
                  active
                    ? "border-phosphor bg-phosphor/15 text-phosphor-ink"
                    : "border-border text-ink-dim hover:border-phosphor hover:text-ink"
                }`}
                aria-pressed={active}
                onClick={() => {
                  setKindFilter(id);
                  matchIndexRef.current = 0;
                  setMatchIndex(0);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex flex-wrap gap-0.5" role="group" aria-label="Layer status filter">
          {(
            [
              ["locked", "Locked", lockedFilter, setLockedFilter, "Show locked layers"],
              ["hidden", "Hidden", hiddenFilter, setHiddenFilter, "Show hidden layers"],
              ["opacity", "Opacity <100%", opacityFilter, setOpacityFilter, "Show layers below full opacity"],
            ] as const
          ).map(([id, label, active, setter, title]) => (
            <button
              key={id}
              type="button"
              className={`h-5 rounded-[6px] border px-1.5 font-mono text-[7px] tracking-[0.12em] uppercase ${
                active
                  ? "border-phosphor bg-phosphor/15 text-phosphor-ink"
                  : "border-border text-ink-dim hover:border-phosphor hover:text-ink"
              }`}
              aria-pressed={active}
              title={title}
              onClick={() => {
                setter((v: boolean) => !v);
                matchIndexRef.current = 0;
                setMatchIndex(0);
              }}
            >
              {label}
            </button>
          ))}
          {(lockedFilter || hiddenFilter || opacityFilter) && (
            <button
              type="button"
              className="h-5 rounded-[6px] border border-border px-1.5 font-mono text-[7px] tracking-[0.12em] uppercase text-ink-dim hover:border-phosphor hover:text-ink"
              onClick={() => {
                setLockedFilter(false);
                setHiddenFilter(false);
                setOpacityFilter(false);
                matchIndexRef.current = 0;
                setMatchIndex(0);
              }}
            >
              Clear
            </button>
          )}
        </div>
        {(filtering || kindFilter !== "all" || lockedFilter || hiddenFilter || opacityFilter) && layers.length > 0 && (
          <div className="mt-0.5 flex gap-0.5">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-phosphor/40 bg-phosphor/10 font-mono text-[7px] tracking-[0.14em] text-phosphor uppercase hover:bg-phosphor/20"
              title={`Select all ${layers.length} matching layer${layers.length === 1 ? "" : "s"}`}
              onClick={() => {
                const ids = layers.map((l) => l.node.id);
                select(ids);
                setStudioStatus(`Selected ${ids.length} matching layer${ids.length === 1 ? "" : "s"}`);
              }}
            >
              Select matches · {layers.length}
            </button>
          </div>
        )}
        <div className="mt-1 flex gap-0.5">
          <button
            type="button"
            className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink disabled:opacity-30"
            disabled={!canGroup}
            onClick={() => groupSelection()}
          >
            Group
          </button>
          <button
            type="button"
            className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink"
            onClick={() => ungroupSelection()}
          >
            Ungroup
          </button>
          <button
            type="button"
            className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink disabled:opacity-30"
            disabled={!selection.length}
            onClick={() => useDesign.getState().duplicateSelected()}
            title="Duplicate selection (Cmd+D)"
          >
            Duplicate
          </button>
          <button
            type="button"
            className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink disabled:opacity-30"
            disabled={!selection.length}
            onClick={() => useDesign.getState().selectSimilar()}
            title="Select layers of the same kind and fill (Cmd+Shift+S)"
          >
            Similar
          </button>
          {selection.length >= 2 && (
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink"
              onClick={() => useDesign.getState().reverseStacking()}
              title="Reverse stacking order of selected layers (within each parent)"
            >
              Rev
            </button>
          )}
        </div>
        {doc.nodes.some((n) => isGroup(n)) && (
          <div className="mt-0.5 flex gap-0.5">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink"
              onClick={() => {
                const ids = doc.nodes.filter((n) => isGroup(n)).map((n) => n.id);
                if (ids.length) updateNodes(ids, { collapsed: false }, true);
              }}
              title="Expand every group"
            >
              Expand all
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border font-mono text-[7px] tracking-[0.14em] text-ink-dim uppercase hover:border-phosphor hover:text-ink"
              onClick={() => {
                const ids = doc.nodes.filter((n) => isGroup(n)).map((n) => n.id);
                if (ids.length) updateNodes(ids, { collapsed: true }, true);
              }}
              title="Collapse every group"
            >
              Collapse all
            </button>
          </div>
        )}
        {isolateSnapshot ? (
          <div className="mt-1 flex flex-col gap-1 rounded-[6px] bg-phosphor/10 px-2 py-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[7px] tracking-[0.16em] text-phosphor uppercase">
                Isolating
              </span>
              <button
                type="button"
                className="h-4 rounded-[4px] bg-phosphor/20 px-1.5 font-mono text-[7px] tracking-[0.14em] text-phosphor uppercase hover:bg-phosphor/30"
                onClick={() => toggleIsolate([])}
              >
                Show all
              </button>
            </div>
            <p className="font-mono text-[8px] leading-tight text-ink-dim">
              {(() => {
                const kept = doc.nodes.filter((n) => n.visible);
                const groupRoots = kept.filter((n) => isGroup(n) && (!n.parentId || !kept.some((k) => k.id === n.parentId)));
                if (groupRoots.length === 1) return `Group “${groupRoots[0].name}” and its contents`;
                if (groupRoots.length > 1) return `${groupRoots.length} groups and their contents`;
                return `${kept.length} layer${kept.length === 1 ? "" : "s"}`;
              })()}
            </p>
          </div>
        ) : null}
        <OpacityQuickStrip />
        <TypeQuickStrip />
        {filtering && (
          <p className="mt-1 px-1 font-mono text-[8px] tracking-wide text-ink-faint" title="↑↓ jump · Enter select · Esc clear">
            {layers.length === 0
              ? "No matches"
              : `${matchIndex + 1} of ${layers.length} match${layers.length === 1 ? "" : "es"}${caseSensitive ? " · Aa" : ""} · ↑↓ jump`}
          </p>
        )}
        {dragIds && !filtering && (
          <p className="mt-1 px-1 font-mono text-[8px] tracking-wide text-ink-faint">
            Centre nests into group. Edge before/after (dashes denser deeper).
          </p>
        )}
      </div>
      <ul
        ref={listRef}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto px-2 pb-2 scrollbar-thin outline-none focus-visible:outline-none"
        title="Arrow moves selection · Shift+Arrow extends · Shift+click ranges"
      >
        {layers.map(({ node: n, depth }, layerIdx) => {
          const active = selection.includes(n.id);
          const isCurrentMatch = filtering && layerIdx === matchIndex;
          const isKey = selection.length >= 2 && selection[selection.length - 1] === n.id;
          const dragging = draggingSet?.has(n.id) ?? false;
          const into = dropHint?.mode === "into" && dropHint.groupId === n.id;
          const before = dropHint?.mode === "before" && dropHint.anchorId === n.id;
          const after = dropHint?.mode === "after" && dropHint.anchorId === n.id;
          const group = isGroup(n);
          const blocked =
            !!dropHint && !!dragIds && (into || before || after) && !layerDropLegal(doc.nodes, dragIds, dropHint);
          const barLeft = 8 + depth * 12;
          const hidden = !filtering && isUnderCollapsed(n);
          return (
            <li
              key={n.id}
              data-layer-id={n.id}
              data-layer-kind={n.kind}
              className={cn(
                "relative overflow-hidden transition-[max-height,opacity] duration-200 ease-out",
                hidden ? "max-h-0 opacity-0 pointer-events-none" : "max-h-7 opacity-100",
                isCurrentMatch && "ring-1 ring-phosphor/60 rounded-[4px]",
              )}
              onMouseDown={() => {
                // Keep the list focused so Arrow / Shift+Arrow can move or extend selection.
                if (document.activeElement !== listRef.current) listRef.current?.focus();
              }}
            >
              {before && (
                <span
                  className={cn(
                    "pointer-events-none absolute -top-px z-10 h-[2px]",
                    blocked ? "bg-ink-faint" : "",
                  )}
                  style={{
                    left: barLeft,
                    right: 8,
                    backgroundImage: blocked
                      ? undefined
                      : `repeating-linear-gradient(90deg, var(--color-phosphor) 0 3px, transparent 3px ${Math.max(5, 9 - depth)}px)`,
                    boxShadow: blocked ? undefined : "0 0 6px 1px var(--color-phosphor)",
                  }}
                />
              )}
              {after && (
                <span
                  className={cn(
                    "pointer-events-none absolute -bottom-px z-10 h-[2px]",
                    blocked ? "bg-ink-faint" : "",
                  )}
                  style={{
                    left: barLeft,
                    right: 8,
                    backgroundImage: blocked
                      ? undefined
                      : `repeating-linear-gradient(90deg, var(--color-phosphor) 0 3px, transparent 3px ${Math.max(5, 9 - depth)}px)`,
                    boxShadow: blocked ? undefined : "0 0 6px 1px var(--color-phosphor)",
                  }}
                />
              )}
              {into && !blocked && (
                <span
                  className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 z-10 w-[3px] rounded-full bg-phosphor shadow-[0_0_8px_2px_var(--color-phosphor)]"
                  style={{ left: barLeft + 4 }}
                  aria-hidden
                />
              )}
              <div
                className={cn(
                  "group relative flex h-7 items-center gap-0.5 rounded-[6px] px-0.5 text-[8px]",
                  active ? "bg-phosphor/10 text-ink" : "text-ink-dim hover:bg-surface-alt",
                  dragging && (dragIds && dragIds.length > 1 ? "opacity-30 ring-1 ring-phosphor/40" : "opacity-40"),
                  into && !blocked && "ring-2 ring-phosphor shadow-[0_0_12px_2px_color-mix(in_srgb,var(--color-phosphor)_70%,transparent)]",
                  into && blocked && "ring-1 ring-ink-faint",
                )}
                style={{ paddingLeft: depth * 12 }}
              >
                {into && !blocked && (
                  <span className="pointer-events-none absolute right-1 top-0.5 z-10 rounded-[3px] bg-phosphor/90 px-1 font-mono text-[6px] font-bold tracking-wide text-phosphor-ink">
                    NEST
                  </span>
                )}
                {active && (
                  <span
                    className={cn(
                      "pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-[2px] rounded-full bg-phosphor",
                      isKey && selection.length > 1 && "w-[3px] shadow-[0_0_8px_2px_var(--color-phosphor)]",
                    )}
                    aria-hidden
                  />
                )}
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center text-ink-faint touch-none select-none",
                    filtering ? "cursor-default opacity-40" : "cursor-grab active:cursor-grabbing",
                  )}
                  aria-label="Reorder layer"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || filtering) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const sel = useDesign.getState().selection;
                    const groupIds = sel.includes(n.id) && sel.length > 1 ? sel : [n.id];
                    dragIdsRef.current = groupIds;
                    setDragIds(groupIds);
                    setDropHint({ mode: "before", anchorId: n.id });
                    setDragPos({ x: e.clientX, y: e.clientY });
                    setStudioStatus(groupIds.length > 1 ? `Reordering ${groupIds.length} layers` : "Reordering layer");
                    if (!sel.includes(n.id)) select([n.id]);
                  }}
                  onPointerMove={(e) => {
                    if (!dragIdsRef.current) return;
                    autoScroll(e.clientY);
                    const hint = hintFromY(e.clientY);
                    setDropHint(hint);
                    setDragPos({ x: e.clientX, y: e.clientY });
                    armDwell(hint);
                    const ids = dragIdsRef.current;
                    if (hint && ids) {
                      const legal = layerDropLegal(doc.nodes, ids, hint);
                      let label = ids.length > 1 ? `Reordering ${ids.length} layers` : "Reordering layer";
                      if (hint.mode === "into") {
                        const g = doc.nodes.find((x) => x.id === hint.groupId);
                        label = legal ? `Nest into ${g?.name || "group"}` : "Cannot nest";
                      } else if (hint.anchorId) {
                        const a = doc.nodes.find((x) => x.id === hint.anchorId);
                        const verb = hint.mode === "before" ? "Place before" : "Place after";
                        label = legal ? `${verb} ${a?.name || "layer"}` : "Invalid drop";
                      }
                      setStudioStatus(label);
                    } else {
                      setStudioStatus(ids && ids.length > 1 ? `Reordering ${ids.length} layers` : "Reordering layer");
                    }
                  }}
                  onPointerUp={(e) => {
                    if (!dragIdsRef.current) return;
                    finish(e.clientY);
                  }}
                  onPointerCancel={() => {
                    clearDwell();
                    dragIdsRef.current = null;
                    setDragIds(null);
                    setDropHint(null);
                    setDragPos(null);
                    releaseStudioStatus();
                  }}
                >
                  <GripVertical className="size-3" />
                </span>
                <LayerThumb node={n} active={active} isKey={isKey} selectionCount={selection.length} />
                {group ? (
                  <button
                    type="button"
                    className="grid size-5 shrink-0 place-items-center rounded-[6px] text-ink-faint hover:text-ink"
                    aria-label={n.collapsed ? "Expand group" : "Collapse group"}
                    onClick={() => updateNodes([n.id], { collapsed: !n.collapsed }, true)}
                  >
                    <ChevronRight className={cn("size-3 transition-transform duration-200 ease-out", !n.collapsed && "rotate-90")} />
                  </button>
                ) : null}
                {editingId === n.id ? (
                  <input
                    className="field mx-1 h-5 min-w-0 flex-1 px-1.5 font-sans text-[8px]"
                    value={draftName}
                    autoFocus
                    aria-label="Layer name"
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => {
                      const next = draftName.trim();
                      if (next && next !== n.name) updateNodes([n.id], { name: next }, true);
                      setEditingId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setDraftName(n.name);
                        setEditingId(null);
                      }
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate px-1 text-left"
                    onClick={(e) => {
                      if (e.shiftKey && selection.length > 0) {
                        const primary = selection[selection.length - 1];
                        const from = visibleIds.indexOf(primary);
                        const to = visibleIds.indexOf(n.id);
                        if (from >= 0 && to >= 0 && from !== to) {
                          const start = Math.min(from, to);
                          const end = Math.max(from, to);
                          const range = visibleIds.slice(start, end + 1);
                          const others = range.filter((id) => id !== n.id);
                          select([...others, n.id]);
                        } else {
                          select([n.id], true);
                        }
                      } else {
                        select([n.id], e.shiftKey);
                      }
                      listRef.current?.focus();
                    }}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      select([n.id]);
                      setDraftName(n.name || n.kind);
                      setEditingId(n.id);
                    }}
                  >
                    {n.linkId && <Link2 className="mr-1 inline size-3 text-phosphor" />}
                    {filtering ? highlightMatch(n.name || n.kind, rawNeedle, caseSensitive) : (n.name || n.kind)}
                    {selection.length > 1 && active && (
                      <span
                        className={cn(
                          "ml-1 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-[3px] bg-phosphor/20 px-0.5 font-mono text-[6px] tracking-tight text-phosphor",
                          isKey && "bg-phosphor text-phosphor-ink",
                        )}
                        title={isKey ? "Primary selection" : `Selection ${selection.indexOf(n.id) + 1} of ${selection.length}`}
                      >
                        {selection.indexOf(n.id) + 1}
                      </span>
                    )}
                    {filtering && matchSource(n, rawNeedle, caseSensitive) === "text" && isText(n) && (
                      <span className="ml-1.5 inline-block max-w-[8rem] truncate rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint" title={n.text}>
                        text: {highlightMatch(n.text.slice(0, 24), rawNeedle, caseSensitive)}
                      </span>
                    )}
                    {filtering && matchSource(n, rawNeedle, caseSensitive) === "points" && isPath(n) && (() => {
                      const coords = n.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ");
                      const idx = coords.toLowerCase().indexOf(needle);
                      const snippet = idx >= 0 ? coords.slice(Math.max(0, idx - 4), idx + needle.length + 6) : "pts";
                      return (
                        <span className="ml-1.5 inline-block max-w-[7rem] truncate rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint" title={`Path points: ${coords}`}>
                          {highlightMatch(snippet, rawNeedle, caseSensitive)}
                        </span>
                      );
                    })()}
                    {n.opacity < 0.999 && (
                      <button
                        type="button"
                        className={cn(
                        "ml-1.5 inline-block rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor",
                        active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                        title="Edit opacity · Alt+0–9 tenths · Alt+Arrow 1% · Alt+Shift+0 full"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selection.includes(n.id)) select([n.id]);
                          requestAnimationFrame(() => {
                            const el = (document.querySelector("[data-opacity-range='inspector']") ||
                              document.querySelector("[data-opacity-range]")) as HTMLInputElement | null;
                            el?.focus();
                          });
                        }}
                      >
                        {Math.round(n.opacity * 100)}%
                      </button>
                    )}
                    {isText(n) && editingSizeId !== n.id && (
                      <button
                        type="button"
                        className={cn(
                        "ml-1.5 inline-block rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor",
                        active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                        title="Click to edit type size"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selection.includes(n.id)) select([n.id]);
                          setSizeDraft(String(Math.round(n.fontSize)));
                          setEditingSizeId(n.id);
                        }}
                      >
                        {Math.round(n.fontSize)}
                      </button>
                    )}
                    {isText(n) && editingSizeId === n.id && (
                      <input
                        type="number"
                        min={6}
                        max={400}
                        step={1}
                        value={sizeDraft}
                        autoFocus
                        aria-label={`${n.name || n.kind} type size`}
                        className="ml-1.5 inline-block h-5 w-9 rounded-[4px] border border-phosphor bg-surface px-1 font-mono text-[7px] text-right text-ink"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setSizeDraft(e.target.value)}
                        onBlur={() => {
                          const next = Math.max(6, Math.min(400, Number(sizeDraft) || n.fontSize));
                          updateNodes([n.id], { fontSize: next } as Partial<DesignNode>, true);
                          setEditingSizeId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const next = Math.max(6, Math.min(400, Number(sizeDraft) || n.fontSize));
                            updateNodes([n.id], { fontSize: next } as Partial<DesignNode>, true);
                            setEditingSizeId(null);
                          } else if (e.key === "Escape") {
                            setEditingSizeId(null);
                          }
                        }}
                      />
                    )}
                    {isText(n) && editingTrackId !== n.id && (
                      <button
                        type="button"
                        className={cn(
                        "ml-1.5 inline-block rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor",
                        active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                        title="Click to edit tracking"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selection.includes(n.id)) select([n.id]);
                          setTrackDraft(String(n.letterSpacing));
                          setEditingTrackId(n.id);
                        }}
                      >
                        {Number.isInteger(n.letterSpacing) ? n.letterSpacing : Number(n.letterSpacing.toFixed(2))}
                      </button>
                    )}
                    {isText(n) && editingTrackId === n.id && (
                      <input
                        type="number"
                        min={-8}
                        max={40}
                        step={0.25}
                        value={trackDraft}
                        autoFocus
                        aria-label={`${n.name || n.kind} tracking`}
                        className="ml-1.5 inline-block h-5 w-9 rounded-[4px] border border-phosphor bg-surface px-1 font-mono text-[7px] text-right text-ink"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setTrackDraft(e.target.value)}
                        onBlur={() => {
                          const next = Math.max(-8, Math.min(40, Number(trackDraft) || n.letterSpacing));
                          updateNodes([n.id], { letterSpacing: next } as Partial<DesignNode>, true);
                          setEditingTrackId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const next = Math.max(-8, Math.min(40, Number(trackDraft) || n.letterSpacing));
                            updateNodes([n.id], { letterSpacing: next } as Partial<DesignNode>, true);
                            setEditingTrackId(null);
                          } else if (e.key === "Escape") {
                            setEditingTrackId(null);
                          }
                        }}
                      />
                    )}
                    {isText(n) && editingLeadId !== n.id && (
                      <button
                        type="button"
                        className={cn(
                        "ml-1.5 inline-block rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor",
                        active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                        title="Click to edit leading"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selection.includes(n.id)) select([n.id]);
                          setLeadDraft(n.lineHeight.toFixed(2));
                          setEditingLeadId(n.id);
                        }}
                      >
                        {n.lineHeight.toFixed(2)}
                      </button>
                    )}
                    {isText(n) && editingLeadId === n.id && (
                      <input
                        type="number"
                        min={0.7}
                        max={2}
                        step={0.02}
                        value={leadDraft}
                        autoFocus
                        aria-label={`${n.name || n.kind} leading`}
                        className="ml-1.5 inline-block h-5 w-9 rounded-[4px] border border-phosphor bg-surface px-1 font-mono text-[7px] text-right text-ink"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setLeadDraft(e.target.value)}
                        onBlur={() => {
                          const next = Math.max(0.7, Math.min(2, Number(leadDraft) || n.lineHeight));
                          updateNodes([n.id], { lineHeight: next } as Partial<DesignNode>, true);
                          setEditingLeadId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const next = Math.max(0.7, Math.min(2, Number(leadDraft) || n.lineHeight));
                            updateNodes([n.id], { lineHeight: next } as Partial<DesignNode>, true);
                            setEditingLeadId(null);
                          } else if (e.key === "Escape") {
                            setEditingLeadId(null);
                          }
                        }}
                      />
                    )}
                    {isText(n) && editingWeightId !== n.id && (
                      <button
                        type="button"
                        className={cn(
                        "ml-1.5 inline-block rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor",
                        active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                        title="Click to edit weight"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selection.includes(n.id)) select([n.id]);
                          setWeightDraft(String(Math.round(n.fontWeight)));
                          setEditingWeightId(n.id);
                        }}
                      >
                        {Math.round(n.fontWeight)}
                      </button>
                    )}
                    {isText(n) && editingWeightId === n.id && (
                      <input
                        type="number"
                        min={100}
                        max={900}
                        step={100}
                        value={weightDraft}
                        autoFocus
                        aria-label={`${n.name || n.kind} weight`}
                        className="ml-1.5 inline-block h-5 w-9 rounded-[4px] border border-phosphor bg-surface px-1 font-mono text-[7px] text-right text-ink"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setWeightDraft(e.target.value)}
                        onBlur={() => {
                          const next = Math.max(100, Math.min(900, Math.round(Number(weightDraft) || n.fontWeight)));
                          updateNodes([n.id], { fontWeight: next } as Partial<DesignNode>, true);
                          setEditingWeightId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const next = Math.max(100, Math.min(900, Math.round(Number(weightDraft) || n.fontWeight)));
                            updateNodes([n.id], { fontWeight: next } as Partial<DesignNode>, true);
                            setEditingWeightId(null);
                          } else if (e.key === "Escape") {
                            setEditingWeightId(null);
                          }
                        }}
                      />
                    )}
                    {isText(n) && editingFamilyId !== n.id && (
                      <button
                        type="button"
                        className={cn(
                        "ml-1.5 inline-block max-w-[5.5rem] truncate rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor",
                        active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                        title={`Click to change font family · ${n.fontFamily}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selection.includes(n.id)) select([n.id]);
                          setEditingFamilyId(n.id);
                        }}
                      >
                        {n.fontFamily.split(" ")[0] || n.fontFamily}
                      </button>
                    )}
                    {isText(n) && editingFamilyId === n.id && (
                      <select
                        className="ml-1.5 inline-block h-5 max-w-[7rem] rounded-[4px] border border-phosphor bg-surface px-0.5 font-mono text-[7px] text-ink"
                        value={n.fontFamily}
                        autoFocus
                        aria-label={`${n.name || n.kind} font family`}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          updateNodes([n.id], { fontFamily: e.target.value } as Partial<DesignNode>, true);
                          setEditingFamilyId(null);
                        }}
                        onBlur={() => setEditingFamilyId(null)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingFamilyId(null);
                        }}
                      >
                        {CANVAS_FONTS.map((f) => (
                          <option key={f.id} value={f.family}>{f.family}</option>
                        ))}
                      </select>
                    )}
                    {isKey && (
                      <span className="ml-1.5 inline-block rounded-[4px] bg-phosphor/20 px-1 py-px font-mono text-[7px] tracking-[0.14em] text-phosphor uppercase">
                        Key
                      </span>
                    )}
                    {previewChip && previewMovers.includes(n.id) && (
                      <span
                        className="ml-1.5 inline-block rounded-[4px] bg-phosphor/15 px-1 py-px font-mono text-[7px] tracking-[0.04em] text-phosphor"
                        data-layer-align-preview={previewChip}
                        data-layer-align-preview-mover=""
                        title="Edge chip while align preview is armed"
                      >
                        {previewChip}
                      </span>
                    )}
                    {alignSolid && !alignFade && alignEcho?.moverIds.includes(n.id) && (
                      <span
                        className="ml-1.5 inline-block rounded-[4px] bg-phosphor/15 px-1 py-px font-mono text-[7px] tracking-[0.04em] text-phosphor"
                        data-layer-align-solid={alignSolid}
                        data-layer-align-mover=""
                        title="Same truncated chip and move count as the inspector solid beat"
                      >
                        {alignSolid}
                      </span>
                    )}
                    {alignFade && alignEcho?.moverIds.includes(n.id) && (
                      <span
                        className="ml-1.5 inline-block max-w-[16rem] truncate rounded-[4px] bg-phosphor/15 px-1 py-px align-bottom font-mono text-[7px] tracking-[0.04em] text-phosphor"
                        data-layer-align-fade={alignFade}
                        data-layer-align-solid={alignSolid ?? ""}
                        data-layer-align-pill={alignPill ?? ""}
                        data-layer-align-mover=""
                        title={alignFade}
                      >
                        {alignFade}
                      </span>
                    )}
                    {into && (
                      <span
                        className={cn(
                          "ml-1.5 font-mono text-[7px] tracking-[0.14em] uppercase",
                          blocked ? "text-ink-faint" : "text-phosphor",
                        )}
                      >
                        {blocked ? "No" : "Into"}
                      </span>
                    )}
                  </button>
                )}
                <div className={cn(
                  "flex items-center gap-1 px-1 -mx-1 transition-opacity duration-150",
                  active ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                )}>
                  {editingOpacityId === n.id ? (
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={opacityDraft}
                      autoFocus
                      aria-label={`${n.name || n.kind} opacity percent`}
                      className="field h-5 w-9 px-1 font-mono text-[7px] text-right"
                      onChange={(e) => setOpacityDraft(e.target.value)}
                      onBlur={() => {
                        const pct = Math.max(0, Math.min(100, Number(opacityDraft) || 0));
                        updateNodes([n.id], { opacity: pct / 100 }, true);
                        setEditingOpacityId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const pct = Math.max(0, Math.min(100, Number(opacityDraft) || 0));
                          updateNodes([n.id], { opacity: pct / 100 }, true);
                          setEditingOpacityId(null);
                        } else if (e.key === "Escape") {
                          setEditingOpacityId(null);
                        }
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <button
                      type="button"
                      className="min-w-[2.25rem] rounded-[4px] bg-surface-alt px-1 py-px font-mono text-[7px] tracking-wide text-ink-faint hover:bg-phosphor/15 hover:text-phosphor"
                      title="Click to type opacity percent · Alt+0–9 tenths · Alt+Arrow 1% · Alt+Shift+0 full"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!selection.includes(n.id)) select([n.id]);
                        setOpacityDraft(String(Math.round(n.opacity * 100)));
                        setEditingOpacityId(n.id);
                      }}
                    >
                      {Math.round(n.opacity * 100)}%
                    </button>
                  )}
                  <input
                    type="range"
                    className="range-phosphor h-5 w-16 shrink-0"
                    min={0}
                    max={1}
                    step={0.01}
                    value={n.opacity}
                    aria-label={`${n.name || n.kind} opacity`}
                    data-opacity-range="row"
                    style={{ "--fill-opacity": String(n.opacity) } as CSSProperties}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      updateNodes([n.id], { opacity: next });
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setOpacityScrubId(n.id);
                    }}
                    onPointerUp={() => {
                      setOpacityScrubId(null);
                      useDesign.getState().commit();
                    }}
                    onPointerCancel={() => setOpacityScrubId(null)}
                    onLostPointerCapture={() => setOpacityScrubId(null)}
                    title="Scrub layer opacity"
                  />
                </div>
                <button
                  type="button"
                  className="size-7 rounded-[6px] hover:bg-ground"
                  title="Alt-click isolates this layer"
                  onClick={(e) => {
                    if (e.altKey) {
                      const sel = useDesign.getState().selection;
                      const keep = sel.includes(n.id) && sel.length > 1 ? sel : [n.id];
                      toggleIsolate(keep);
                      return;
                    }
                    updateNodes([n.id], { visible: !n.visible }, true);
                  }}
                  aria-label={n.visible ? "Hide" : "Show"}
                >
                  {n.visible ? <Eye className="mx-auto size-3" /> : <EyeOff className="mx-auto size-3" />}
                </button>
                <button
                  type="button"
                  className="size-7 rounded-[6px] hover:bg-ground"
                  onClick={() => updateNodes([n.id], { locked: !n.locked }, true)}
                  aria-label={n.locked ? "Unlock" : "Lock"}
                >
                  {n.locked ? <Lock className="mx-auto size-3" /> : <Unlock className="mx-auto size-3" />}
                </button>
                <button
                  type="button"
                  className="grid size-7 place-items-center rounded-[6px] text-ink-faint hover:text-ink"
                  onClick={() => reorder(n.id, "up")}
                  aria-label="Bring forward"
                >
                  <ChevronUp className="size-3" />
                </button>
                <button
                  type="button"
                  className="grid size-7 place-items-center rounded-[6px] text-ink-faint hover:text-ink"
                  onClick={() => reorder(n.id, "down")}
                  aria-label="Send back"
                >
                  <ChevronDown className="size-3" />
                </button>
              </div>
            </li>
          );
        })}
        {layers.length === 0 && (
          <li className="px-2 py-6 text-center text-[8px] text-ink-faint">
            {filtering
              ? `No layers match “${needle}”`
              : "Empty artboard — pick a tool and draw"}
          </li>
        )}
      </ul>
      <HistoryList />
      {dragIds && dragPos && (
        <div
          className="pointer-events-none fixed z-50 min-w-[7rem] rounded-[8px] border border-phosphor/70 bg-surface/95 px-2 py-1.5 font-mono text-[8px] tracking-wide text-phosphor shadow-[0_0_16px_2px_color-mix(in_srgb,var(--color-phosphor)_65%,transparent)]"
          style={{ left: dragPos.x + 16, top: dragPos.y - 28 }}
        >
          <div className="flex items-center gap-1.5">
            <GripVertical className="size-3 shrink-0" />
            {dragIds.length === 1 ? (
              (() => {
                const nn = doc.nodes.find((n) => n.id === dragIds[0]);
                return nn ? <LayerThumb node={nn} active isKey selectionCount={1} /> : null;
              })()
            ) : (
              (() => {
                const dens = Math.max(1, dragIds.length);
                const overlap = dens > 12 ? -0.25 : dens > 8 ? -0.5 : dens > 5 ? -1 : -1.5;
                const show = dens > 10 ? 3 : dens > 6 ? 4 : 5;
                return (
                  <span
                    className="relative flex items-center"
                    style={{ marginLeft: dens > 6 ? 2 : 0 }}
                  >
                    <span
                      className="pointer-events-none absolute -inset-0.5 rounded-[5px] border border-phosphor/40 bg-phosphor/8 shadow-[0_0_8px_1px_color-mix(in_srgb,var(--color-phosphor)_45%,transparent)]"
                      aria-hidden
                    />
                    <span className="relative flex" style={{ gap: `${overlap * 4}px` }}>
                      {dragIds.slice(0, show).map((id, i) => {
                        const nn = doc.nodes.find((x) => x.id === id);
                        if (!nn) return null;
                        const primary = i === 0;
                        return (
                          <span
                            key={id}
                            className="relative"
                            style={{
                              zIndex: 20 - i,
                              transform: primary ? "scale(1.08)" : "scale(1)",
                              filter: primary
                                ? "drop-shadow(0 0 3px var(--color-phosphor)) drop-shadow(0 0 6px color-mix(in srgb, var(--color-phosphor) 70%, transparent))"
                                : undefined,
                            }}
                          >
                            <LayerThumb node={nn} active isKey={primary} selectionCount={dens} />
                          </span>
                        );
                      })}
                      {dragIds.length > show && (
                        <span className="grid size-3 place-items-center rounded-[3px] bg-phosphor/40 font-mono text-[5px] text-phosphor-ink">
                          +{dragIds.length - show}
                        </span>
                      )}
                    </span>
                  </span>
                );
              })()
            )}
            <span className={cn("font-medium", dragIds.length > 8 && "text-[7px]")}>
              {dragIds.length === 1
                ? (doc.nodes.find((n) => n.id === dragIds[0])?.name || "Layer")
                : `${dragIds.length} layers`}
            </span>
            {dragIds.length > 1 && (
              <span className={cn(
                "ml-auto flex items-center justify-center rounded-[3px] bg-phosphor font-bold text-phosphor-ink",
                dragIds.length > 12 ? "h-3 min-w-3 text-[5px] px-0.5" : dragIds.length > 6 ? "h-3.5 min-w-3.5 text-[6px] px-0.5" : "h-4 min-w-4 text-[6px] px-1",
              )}>
                {dragIds.length}
              </span>
            )}
          </div>
          {dropHint && (
            <div className="mt-1 border-t border-phosphor/20 pt-0.5 text-[6px] text-phosphor/70">
              {dropHint.mode === "into"
                ? "→ nest"
                : dropHint.mode === "before"
                  ? "↑ before"
                  : "↓ after"}
            </div>
          )}
          {dragIds.length > 1 && (
            <div className={cn("mt-1 border-t border-phosphor/20 pt-1", dragIds.length > 8 ? "space-y-0" : "space-y-0.5")}>
              {dragIds.slice(0, dragIds.length > 10 ? 2 : 3).map((id, i) => {
                const nn = doc.nodes.find((x) => x.id === id);
                const name = nn?.name || nn?.kind || "Layer";
                const primary = i === 0;
                return (
                  <div
                    key={id}
                    className={cn(
                      "truncate",
                      primary ? "text-phosphor font-medium" : "text-phosphor/75",
                      dragIds.length > 8 ? "text-[6px]" : "text-[7px]",
                    )}
                  >
                    {primary && <span className="mr-0.5 text-phosphor">★</span>}
                    {name}
                  </div>
                );
              })}
              {dragIds.length > (dragIds.length > 10 ? 2 : 3) && (
                <div className="text-[5.5px] text-phosphor/50">+{dragIds.length - (dragIds.length > 10 ? 2 : 3)} more</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


const TYPE_LAST_USED_KEY = "voice-design-type-last-used";

type TypeLastUsed = {
  size: number | null;
  weight: number | null;
  track: number | null;
  lead: number | null;
  family: string | null;
};

function loadTypeLastUsed(): TypeLastUsed {
  const empty: TypeLastUsed = { size: null, weight: null, track: null, lead: null, family: null };
  try {
    const raw = localStorage.getItem(TYPE_LAST_USED_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<TypeLastUsed>;
    return {
      size: typeof parsed.size === "number" ? parsed.size : null,
      weight: typeof parsed.weight === "number" ? parsed.weight : null,
      track: typeof parsed.track === "number" ? parsed.track : null,
      lead: typeof parsed.lead === "number" ? parsed.lead : null,
      family: typeof parsed.family === "string" ? parsed.family : null,
    };
  } catch {
    return empty;
  }
}

function saveTypeLastUsed(next: TypeLastUsed) {
  try {
    localStorage.setItem(TYPE_LAST_USED_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota / private mode */
  }
}

const TYPE_STRIP_COLLAPSED_KEY = "voice-design-type-strip-collapsed";

function loadTypeStripCollapsed(): boolean {
  try {
    return localStorage.getItem(TYPE_STRIP_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveTypeStripCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(TYPE_STRIP_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    /* ignore quota / private mode */
  }
}

function TypeQuickStrip() {
  const selection = useDesign((s) => s.selection);
  const doc = useDesign((s) => s.doc);
  const updateNodes = useDesign((s) => s.updateNodes);
  const [editingWeight, setEditingWeight] = useState(false);
  const [weightDraft, setWeightDraft] = useState("");
  const [editingFamily, setEditingFamily] = useState(false);
  const [editingSize, setEditingSize] = useState(false);
  const [sizeDraft, setSizeDraft] = useState("");
  const [editingTrack, setEditingTrack] = useState(false);
  const [trackDraft, setTrackDraft] = useState("");
  const [editingLead, setEditingLead] = useState(false);
  const [leadDraft, setLeadDraft] = useState("");
  const [lastUsed, setLastUsed] = useState<TypeLastUsed>(loadTypeLastUsed);
  const [flashProp, setFlashProp] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(loadTypeStripCollapsed);
  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      saveTypeStripCollapsed(next);
      return next;
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.shiftKey && e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey && !e.altKey)) return;
      const t = e.target as HTMLElement | null;
      if (!t || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return;
      if (!t.closest("[data-layers-panel]")) return;
      e.preventDefault();
      toggleCollapsed();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  const cycleFocusRef = useRef<(reverse?: boolean) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === "t")) return;
      const t = e.target as HTMLElement | null;
      if (!t || !t.closest("[data-layers-panel]")) return;
      if ((t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) && !t.closest("[data-type-strip]")) return;
      e.preventDefault();
      cycleFocusRef.current(e.shiftKey);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const triggerFlash = (prop: string) => {
    setFlashProp(prop);
    window.setTimeout(() => setFlashProp(null), 700);
  };
  const remember = (prop: "size" | "weight" | "track" | "lead" | "family", val: number | string) => {
    setLastUsed((prev) => {
      const next = { ...prev, [prop]: val };
      saveTypeLastUsed(next);
      return next;
    });
  };
  cycleFocusRef.current = () => {};
  if (!doc || selection.length === 0) return null;
  const textNodes = selection
    .map((id) => doc.nodes.find((n) => n.id === id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n) && isText(n));
  if (textNodes.length === 0) return null;
  const sizeMixed = new Set(textNodes.map((n) => Math.round(n.fontSize))).size > 1;
  const trackMixed = new Set(textNodes.map((n) => Math.round(n.letterSpacing * 4) / 4)).size > 1;
  const leadMixed = new Set(textNodes.map((n) => Math.round(n.lineHeight * 50) / 50)).size > 1;
  const weightMixed = new Set(textNodes.map((n) => Math.round(n.fontWeight))).size > 1;
  const familyMixed = new Set(textNodes.map((n) => n.fontFamily)).size > 1;
  const size = sizeMixed ? textNodes[textNodes.length - 1].fontSize : textNodes[0].fontSize;
  const tracking = trackMixed ? textNodes[textNodes.length - 1].letterSpacing : textNodes[0].letterSpacing;
  const leading = leadMixed ? textNodes[textNodes.length - 1].lineHeight : textNodes[0].lineHeight;
  const weight = weightMixed ? textNodes[textNodes.length - 1].fontWeight : textNodes[0].fontWeight;
  const family = familyMixed ? textNodes[textNodes.length - 1].fontFamily : textNodes[0].fontFamily;
  const ids = textNodes.map((n) => n.id);
  const clearGhost = () => {
    const s = useDesign.getState();
    if (s.typeGhost) {
      s.setTypeGhost(null);
      s.commit();
    }
  };

  cycleFocusRef.current = (reverse = false) => {
    const order = ["size", "weight", "track", "lead", "family"] as const;
    let current = -1;
    if (editingSize) current = 0;
    else if (editingWeight) current = 1;
    else if (editingTrack) current = 2;
    else if (editingLead) current = 3;
    else if (editingFamily) current = 4;
    const delta = reverse ? -1 : 1;
    const next = order[(current + delta + order.length) % order.length];

    if (editingSize) {
      const n = Math.max(8, Math.min(160, Math.round(Number(sizeDraft) || size)));
      updateNodes(ids, { fontSize: n } as Partial<DesignNode>, true);
      remember("size", n);
    } else if (editingWeight) {
      const n = Math.max(100, Math.min(900, Math.round(Number(weightDraft) || weight)));
      updateNodes(ids, { fontWeight: n } as Partial<DesignNode>, true);
      remember("weight", n);
    } else if (editingTrack) {
      const n = Math.max(-8, Math.min(40, Number(trackDraft) || tracking));
      updateNodes(ids, { letterSpacing: n } as Partial<DesignNode>, true);
      remember("track", n);
    } else if (editingLead) {
      const n = Math.max(0.7, Math.min(2, Number(leadDraft) || leading));
      updateNodes(ids, { lineHeight: n } as Partial<DesignNode>, true);
      remember("lead", n);
    }
    // family commits on select change; cycling away just closes it

    setEditingSize(false);
    setEditingWeight(false);
    setEditingTrack(false);
    setEditingLead(false);
    setEditingFamily(false);

    if (next === "size") {
      const start = lastUsed.size ?? Math.round(size);
      setSizeDraft(String(start));
      setEditingSize(true);
      if (lastUsed.size != null) triggerFlash("size");
    } else if (next === "weight") {
      const start = lastUsed.weight ?? Math.round(weight);
      setWeightDraft(String(start));
      setEditingWeight(true);
      if (lastUsed.weight != null) triggerFlash("weight");
    } else if (next === "track") {
      const start = lastUsed.track ?? Math.round(tracking * 4) / 4;
      setTrackDraft(String(start));
      setEditingTrack(true);
      if (lastUsed.track != null) triggerFlash("track");
    } else if (next === "lead") {
      const start = lastUsed.lead ?? Math.round(leading * 50) / 50;
      setLeadDraft(String(start));
      setEditingLead(true);
      if (lastUsed.lead != null) triggerFlash("lead");
    } else if (next === "family") {
      setEditingFamily(true);
      if (familyMixed && lastUsed.family) triggerFlash("family");
    }
  };

  return (
    <div data-type-strip className={cn("group/strip mt-2 rounded-[8px] border border-border bg-surface px-2 transition-colors", collapsed ? "py-1" : "py-1.5")}>
      <div className={cn("flex items-center justify-between font-mono text-[8px] tracking-[0.14em] text-ink-faint uppercase", !collapsed && "mb-1")}>
        <button
          type="button"
          className="flex items-center gap-1 hover:text-phosphor"
          aria-label={collapsed ? "Expand type strip" : "Collapse type strip"}
          aria-expanded={!collapsed}
          title="Shift+T collapse · Alt+T cycle focus (size → weight → tracking → leading → family) · Shift+Alt+T reverse"
          onClick={toggleCollapsed}
        >
          <ChevronRight className={cn("size-3 transition-transform", !collapsed && "rotate-90")} />
          <span>Type</span>
        </button>
        <div className={cn(
          "flex items-center gap-0.5 text-[9px] transition-opacity",
          collapsed
            ? "opacity-0 pointer-events-none group-hover/strip:opacity-100 group-hover/strip:pointer-events-auto group-focus-within/strip:opacity-100 group-focus-within/strip:pointer-events-auto"
            : "opacity-100",
        )}>
          {!editingSize ? (
            <button
              type="button"
              className={`rounded-[3px] bg-surface-alt px-1 py-px tracking-wide hover:bg-phosphor/15 hover:text-phosphor ${sizeMixed ? "text-phosphor" : "text-ink-faint"} ${flashProp === "size" ? "animate-phosphor-flash" : ""}`}
              title={sizeMixed ? "Mixed size — click to set all" : "Click to edit size"}
              onClick={() => {
                const start = lastUsed.size ?? Math.round(size);
                setSizeDraft(String(start));
                setEditingSize(true);
                if (lastUsed.size != null) triggerFlash("size");
              }}
            >
              {sizeMixed ? "Mixed" : Math.round(size)}
            </button>
          ) : (
            <input
              type="number"
              min={8}
              max={160}
              step={1}
              value={sizeDraft}
              autoFocus
              aria-label="Type size"
              className="h-4 w-9 rounded-[3px] border border-phosphor bg-surface px-0.5 text-ink"
              onChange={(e) => setSizeDraft(e.target.value)}
              onBlur={() => {
                const next = Math.max(8, Math.min(160, Math.round(Number(sizeDraft) || size)));
                updateNodes(ids, { fontSize: next } as Partial<DesignNode>, true);
                remember("size", next);
                setEditingSize(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const next = Math.max(8, Math.min(160, Math.round(Number(sizeDraft) || size)));
                  updateNodes(ids, { fontSize: next } as Partial<DesignNode>, true);
                  remember("size", next);
                  setEditingSize(false);
                } else if (e.key === "Escape") {
                  setEditingSize(false);
                }
              }}
            />
          )}
          <span className="text-ink-faint">/</span>
          {!editingWeight ? (
            <button
              type="button"
              className={`rounded-[3px] bg-surface-alt px-1 py-px tracking-wide hover:bg-phosphor/15 hover:text-phosphor ${weightMixed ? "text-phosphor" : "text-ink-faint"} ${flashProp === "weight" ? "animate-phosphor-flash" : ""}`}
              title={weightMixed ? "Mixed weight — click to set all" : "Click to edit weight"}
              onClick={() => {
                const start = lastUsed.weight ?? Math.round(weight);
                setWeightDraft(String(start));
                setEditingWeight(true);
                if (lastUsed.weight != null) triggerFlash("weight");
              }}
            >
              {weightMixed ? "Mixed" : Math.round(weight)}
            </button>
          ) : (
            <input
              type="number"
              min={100}
              max={900}
              step={100}
              value={weightDraft}
              autoFocus
              aria-label="Type weight"
              className="h-4 w-9 rounded-[3px] border border-phosphor bg-surface px-0.5 text-ink"
              onChange={(e) => setWeightDraft(e.target.value)}
              onBlur={() => {
                const next = Math.max(100, Math.min(900, Math.round(Number(weightDraft) || weight)));
                updateNodes(ids, { fontWeight: next } as Partial<DesignNode>, true);
                remember("weight", next);
                setEditingWeight(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const next = Math.max(100, Math.min(900, Math.round(Number(weightDraft) || weight)));
                  updateNodes(ids, { fontWeight: next } as Partial<DesignNode>, true);
                  remember("weight", next);
                  setEditingWeight(false);
                } else if (e.key === "Escape") {
                  setEditingWeight(false);
                }
              }}
            />
          )}
          <span className="text-ink-faint">/</span>
          {!editingTrack ? (
            <button
              type="button"
              className={`rounded-[3px] bg-surface-alt px-1 py-px tracking-wide hover:bg-phosphor/15 hover:text-phosphor ${trackMixed ? "text-phosphor" : "text-ink-faint"} ${flashProp === "track" ? "animate-phosphor-flash" : ""}`}
              title={trackMixed ? "Mixed tracking — click to set all" : "Click to edit tracking"}
              onClick={() => {
                const start = lastUsed.track ?? tracking;
                setTrackDraft(String(start));
                setEditingTrack(true);
                if (lastUsed.track != null) triggerFlash("track");
              }}
            >
              {trackMixed ? "Mixed" : tracking}
            </button>
          ) : (
            <input
              type="number"
              min={-8}
              max={40}
              step={0.25}
              value={trackDraft}
              autoFocus
              aria-label="Type tracking"
              className="h-4 w-9 rounded-[3px] border border-phosphor bg-surface px-0.5 text-ink"
              onChange={(e) => setTrackDraft(e.target.value)}
              onBlur={() => {
                const next = Math.max(-8, Math.min(40, Number(trackDraft) || tracking));
                updateNodes(ids, { letterSpacing: next } as Partial<DesignNode>, true);
                remember("track", next);
                setEditingTrack(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const next = Math.max(-8, Math.min(40, Number(trackDraft) || tracking));
                  updateNodes(ids, { letterSpacing: next } as Partial<DesignNode>, true);
                  remember("track", next);
                  setEditingTrack(false);
                } else if (e.key === "Escape") {
                  setEditingTrack(false);
                }
              }}
            />
          )}
          <span className="text-ink-faint">/</span>
          {!editingLead ? (
            <button
              type="button"
              className={`rounded-[3px] bg-surface-alt px-1 py-px tracking-wide hover:bg-phosphor/15 hover:text-phosphor ${leadMixed ? "text-phosphor" : "text-ink-faint"} ${flashProp === "lead" ? "animate-phosphor-flash" : ""}`}
              title={leadMixed ? "Mixed leading — click to set all" : "Click to edit leading"}
              onClick={() => {
                const start = lastUsed.lead ?? leading;
                setLeadDraft(start.toFixed(2));
                setEditingLead(true);
                if (lastUsed.lead != null) triggerFlash("lead");
              }}
            >
              {leadMixed ? "Mixed" : leading.toFixed(2)}
            </button>
          ) : (
            <input
              type="number"
              min={0.7}
              max={2}
              step={0.02}
              value={leadDraft}
              autoFocus
              aria-label="Type leading"
              className="h-4 w-9 rounded-[3px] border border-phosphor bg-surface px-0.5 text-ink"
              onChange={(e) => setLeadDraft(e.target.value)}
              onBlur={() => {
                const next = Math.max(0.7, Math.min(2, Number(leadDraft) || leading));
                updateNodes(ids, { lineHeight: next } as Partial<DesignNode>, true);
                remember("lead", next);
                setEditingLead(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const next = Math.max(0.7, Math.min(2, Number(leadDraft) || leading));
                  updateNodes(ids, { lineHeight: next } as Partial<DesignNode>, true);
                  remember("lead", next);
                  setEditingLead(false);
                } else if (e.key === "Escape") {
                  setEditingLead(false);
                }
              }}
            />
          )}
          <span className="mx-0.5 text-ink-faint">·</span>
          {!editingFamily ? (
            <button
              type="button"
              className={`max-w-[3.8rem] truncate rounded-[3px] bg-surface-alt px-1 py-px tracking-wide hover:bg-phosphor/15 hover:text-phosphor ${familyMixed ? "text-phosphor" : "text-ink-faint"} ${flashProp === "family" ? "animate-phosphor-flash" : ""}`}
              title={familyMixed ? `Mixed family — click to set all · ${family}` : `Click to change font family · ${family}`}
              onClick={() => {
                setEditingFamily(true);
                if (familyMixed && lastUsed.family) triggerFlash("family");
              }}
            >
              {familyMixed ? "Mixed" : (family.split(" ")[0] || family)}
            </button>
          ) : (
            <select
              className="h-4 max-w-[5.5rem] rounded-[3px] border border-phosphor bg-surface px-0.5 text-ink"
              value={(familyMixed && lastUsed.family) ? lastUsed.family : family}
              autoFocus
              aria-label="Type family"
              onChange={(e) => {
                const next = e.target.value;
                updateNodes(ids, { fontFamily: next } as Partial<DesignNode>, true);
                remember("family", next);
                setEditingFamily(false);
              }}
              onBlur={() => setEditingFamily(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditingFamily(false);
              }}
            >
              {familyMixed && <option value={family}>Mixed</option>}
              {CANVAS_FONTS.map((f) => (
                <option key={f.id} value={f.family}>{f.family}</option>
              ))}
            </select>
          )}
        </div>
      </div>
      {!collapsed && (
      <>
      <div className="mb-1.5 flex items-center gap-1">
        <span className="w-8 shrink-0 font-mono text-[8px] text-ink-faint">Size</span>
        <input
          type="range"
          className="range-phosphor h-1 min-w-0 flex-1"
          min={8}
          max={160}
          step={1}
          value={size}
          aria-label="Type size"
          data-type-range="size"
          style={{ "--fill-percent": String(Math.max(0, Math.min(1, (size - 8) / (160 - 8)))) } as CSSProperties}
          onChange={(e) => {
            const next = Number(e.target.value);
            useDesign.getState().setTypeGhost({ fontSize: next });
            updateNodes(ids, { fontSize: next } as Partial<DesignNode>);
          }}
          onPointerUp={clearGhost}
          onKeyUp={clearGhost}
          onBlur={clearGhost}
          onKeyDown={(e) => {
            const next = nextFromRangeKey(e, size, 8, 160, 1);
            if (next != null) {
              useDesign.getState().setTypeGhost({ fontSize: next });
              updateNodes(ids, { fontSize: next } as Partial<DesignNode>);
            }
          }}
        />
        <NumField
          aria-label="Type size"
          mixed={sizeMixed}
          value={Math.round(size)}
          min={8}
          max={160}
          className="h-5 w-9 shrink-0 rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[7px] text-right text-ink"
          onCommit={(n) => {
            updateNodes(ids, { fontSize: n } as Partial<DesignNode>);
            remember("size", n);
            useDesign.getState().commit();
          }}
        />
      </div>
      <div className="flex items-center gap-1">
        <span className="w-8 shrink-0 font-mono text-[8px] text-ink-faint">Track</span>
        <input
          type="range"
          className="range-phosphor h-1 min-w-0 flex-1"
          min={-8}
          max={40}
          step={0.25}
          value={tracking}
          aria-label="Type tracking"
          data-type-range="tracking"
          style={{ "--fill-percent": String(Math.max(0, Math.min(1, (tracking - (-8)) / (40 - (-8))))) } as CSSProperties}
          onChange={(e) => {
            const next = Number(e.target.value);
            useDesign.getState().setTypeGhost({ letterSpacing: next });
            updateNodes(ids, { letterSpacing: next } as Partial<DesignNode>);
          }}
          onPointerUp={clearGhost}
          onKeyUp={clearGhost}
          onBlur={clearGhost}
          onKeyDown={(e) => {
            const next = nextFromRangeKey(e, tracking, -8, 40, 0.25);
            if (next != null) {
              useDesign.getState().setTypeGhost({ letterSpacing: next });
              updateNodes(ids, { letterSpacing: next } as Partial<DesignNode>);
            }
          }}
        />
        <NumField
          aria-label="Type tracking"
          mixed={trackMixed}
          value={tracking}
          min={-8}
          max={40}
          className="h-5 w-9 shrink-0 rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[7px] text-right text-ink"
          onCommit={(n) => {
            updateNodes(ids, { letterSpacing: n } as Partial<DesignNode>);
            remember("track", n);
            useDesign.getState().commit();
          }}
        />
      </div>
      <div className="mt-1.5 flex items-center gap-1">
        <span className="w-8 shrink-0 font-mono text-[8px] text-ink-faint">Lead</span>
        <input
          type="range"
          className="range-phosphor h-1 min-w-0 flex-1"
          min={0.7}
          max={2}
          step={0.02}
          value={leading}
          aria-label="Type leading"
          data-type-range="leading"
          style={{ "--fill-percent": String(Math.max(0, Math.min(1, (leading - 0.7) / (2 - 0.7)))) } as CSSProperties}
          onChange={(e) => {
            const next = Number(e.target.value);
            useDesign.getState().setTypeGhost({ lineHeight: next });
            updateNodes(ids, { lineHeight: next } as Partial<DesignNode>);
          }}
          onPointerUp={clearGhost}
          onKeyUp={clearGhost}
          onBlur={clearGhost}
          onKeyDown={(e) => {
            const next = nextFromRangeKey(e, leading, 0.7, 2, 0.02);
            if (next != null) {
              useDesign.getState().setTypeGhost({ lineHeight: next });
              updateNodes(ids, { lineHeight: next } as Partial<DesignNode>);
            }
          }}
        />
        <NumField
          aria-label="Type leading"
          mixed={leadMixed}
          value={Number(leading.toFixed(2))}
          min={0.7}
          max={2}
          className="h-5 w-9 shrink-0 rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[7px] text-right text-ink"
          onCommit={(n) => {
            updateNodes(ids, { lineHeight: n } as Partial<DesignNode>);
            remember("lead", n);
            useDesign.getState().commit();
          }}
        />
      </div>
      <div className="mt-1.5 flex items-center gap-1">
        <span className="w-8 shrink-0 font-mono text-[8px] text-ink-faint">Weight</span>
        <input
          type="range"
          className="range-phosphor h-1 min-w-0 flex-1"
          min={100}
          max={900}
          step={100}
          value={weight}
          aria-label="Type weight"
          data-type-range="weight"
          style={{ "--fill-percent": String(Math.max(0, Math.min(1, (weight - 100) / (900 - 100)))) } as CSSProperties}
          onChange={(e) => {
            const next = Number(e.target.value);
            useDesign.getState().setTypeGhost({ fontWeight: next });
            updateNodes(ids, { fontWeight: next } as Partial<DesignNode>);
          }}
          onPointerUp={clearGhost}
          onKeyUp={clearGhost}
          onBlur={clearGhost}
          onKeyDown={(e) => {
            const next = nextFromRangeKey(e, weight, 100, 900, 100);
            if (next != null) {
              useDesign.getState().setTypeGhost({ fontWeight: next });
              updateNodes(ids, { fontWeight: next } as Partial<DesignNode>);
            }
          }}
        />
        <NumField
          aria-label="Type weight"
          mixed={weightMixed}
          value={Math.round(weight)}
          min={100}
          max={900}
          className="h-5 w-9 shrink-0 rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[7px] text-right text-ink"
          onCommit={(n) => {
            updateNodes(ids, { fontWeight: n } as Partial<DesignNode>);
            remember("weight", n);
            useDesign.getState().commit();
          }}
        />
      </div>
      <div className="mt-1.5 flex items-center gap-1">
        <span className="w-8 shrink-0 font-mono text-[8px] text-ink-faint">Family</span>
        <select
          className="h-5 min-w-0 flex-1 rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[8px] text-ink"
          value={family}
          aria-label="Type family"
          onChange={(e) => {
            const next = e.target.value;
            updateNodes(ids, { fontFamily: next } as Partial<DesignNode>, true);
            remember("family", next);
          }}
        >
          {familyMixed && <option value={family}>Mixed</option>}
          {CANVAS_FONTS.map((f) => (
            <option key={f.id} value={f.family}>{f.family}</option>
          ))}
        </select>
      </div>
      </>
      )}
    </div>
  );
}

function OpacityQuickStrip() {
  const selection = useDesign((s) => s.selection);
  const doc = useDesign((s) => s.doc);
  const updateNodes = useDesign((s) => s.updateNodes);
  const setOpacityScrubId = useDesign((s) => s.setOpacityScrubId);
  if (!doc || selection.length === 0) return null;
  const nodes = selection
    .map((id) => doc.nodes.find((n) => n.id === id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));
  if (nodes.length === 0) return null;
  const mixed = new Set(nodes.map((n) => Math.round(n.opacity * 100))).size > 1;
  const value = mixed ? nodes[nodes.length - 1].opacity : nodes[0].opacity;
  const scrubTarget = nodes[0]?.id ?? null;
  return (
    <div className="mt-2 rounded-[8px] border border-border bg-surface px-2 py-1.5">
      <div className="mb-1 flex items-center justify-between font-mono text-[8px] tracking-[0.14em] text-ink-faint uppercase">
        <span>Opacity</span>
        <span className={mixed ? "text-phosphor" : "text-ink-dim"}>{mixed ? "Mixed" : `${Math.round(value * 100)}%`}</span>
      </div>
      <div className="flex items-center gap-1">
        <input
          type="range"
          className="range-phosphor h-1 min-w-0 flex-1"
          min={0}
          max={1}
          step={0.01}
          value={value}
          aria-label="Layer opacity"
          data-opacity-range="layers"
          style={{ "--fill-opacity": String(value) } as CSSProperties}
          onChange={(e) => {
            const next = Number(e.target.value);
            updateNodes(selection, { opacity: next });
          }}
          onPointerDown={() => setOpacityScrubId(scrubTarget)}
          onPointerUp={() => {
            setOpacityScrubId(null);
            useDesign.getState().commit();
          }}
          onPointerCancel={() => setOpacityScrubId(null)}
          onLostPointerCapture={() => setOpacityScrubId(null)}
        />
        <NumField
          aria-label="Layer opacity percent"
          mixed={mixed}
          value={Math.round(value * 100)}
          min={0}
          max={100}
          className="h-5 w-9 shrink-0 rounded-[6px] border border-border bg-surface-alt px-1 font-mono text-[7px] text-right text-ink"
          onCommit={(pct) => {
            const opacity = Math.max(0, Math.min(1, pct / 100));
            updateNodes(selection, { opacity });
            useDesign.getState().commit();
          }}
        />
        <span className="shrink-0 font-mono text-[9px] text-ink-faint">%</span>
        <button
          type="button"
          className="h-5 shrink-0 rounded-[6px] border border-border px-1 font-mono text-[7px] tracking-wide text-ink-dim hover:border-phosphor hover:text-ink"
          title="Set opacity to 100% · Alt+Shift+0 · Alt+Arrow 1% steps"
          onClick={() => {
            updateNodes(selection, { opacity: 1 });
            useDesign.getState().commit();
          }}
        >
          100%
        </button>
      </div>
    </div>
  );
}

function HistoryList() {
  const past = useDesign((s) => s.past);
  const future = useDesign((s) => s.future);
  const doc = useDesign((s) => s.doc);
  const restoreHistory = useDesign((s) => s.restoreHistory);
  const undo = useDesign((s) => s.undo);
  const redo = useDesign((s) => s.redo);

  const nodeCount = (snap: any) => (Array.isArray(snap?.nodes) ? snap.nodes.length : 0);
  const currentCount = nodeCount(doc);

  const delta = (from: number, to: number) => {
    const d = to - from;
    if (d > 0) return `+${d}`;
    if (d < 0) return `${d}`;
    return "·";
  };

  // Visual timeline: show up to 12 most recent past + future for the dots
  const pastDots = past.slice(-8);
  const futureDots = future.slice(0, 8);

  return (
    <div className="shrink-0 border-t border-border">
      <div className="flex items-center justify-between px-3 py-1.5">
        <div className="font-mono text-[8px] tracking-[0.2em] text-ink-faint uppercase">History</div>
        <div className="font-mono text-[7px] text-ink-faint tabular-nums">
          {past.length}/{past.length + future.length}
        </div>
      </div>

      {/* Visual timeline dots */}
      {(past.length > 0 || future.length > 0) && (
        <div className="flex items-center gap-0.5 px-3 pb-1.5">
          {pastDots.map((_, i) => {
            const realIdx = past.length - pastDots.length + i;
            const isRecent = realIdx === past.length - 1;
            return (
              <button
                key={`pd${realIdx}`}
                type="button"
                title={`Jump to ${past[realIdx].label || "past"} · ${nodeCount(past[realIdx].doc)} nodes`}
                onClick={() => restoreHistory("past", realIdx)}
                className={`size-1.5 rounded-full transition-all hover:scale-150 ${isRecent ? "bg-phosphor/50 hover:bg-phosphor" : "bg-ink-faint/40 hover:bg-phosphor/70"}`}
              />
            );
          })}
          <span className="mx-0.5 size-2.5 rounded-full bg-phosphor shadow-[0_0_8px_2px_color-mix(in_srgb,var(--color-phosphor)_70%,transparent)]" title="Current" />
          {futureDots.map((_, i) => (
            <button
              key={`fd${i}`}
              type="button"
              title={`Jump to ${future[i].label || "redo"} · ${nodeCount(future[i].doc)} nodes`}
              onClick={() => restoreHistory("future", i)}
              className="size-1.5 rounded-full bg-ink-faint/25 hover:bg-phosphor/50 transition-all hover:scale-150"
            />
          ))}
        </div>
      )}

      <ul className="max-h-32 overflow-auto px-2 pb-2 scrollbar-thin">
        {future
          .map((_, i) => i)
          .reverse()
          .map((idx) => (
            <li key={`f${idx}`}>
              <button
                type="button"
                className="group flex h-6 w-full items-center gap-1.5 rounded-[6px] px-2 text-left text-[9px] text-ink-faint hover:bg-surface-alt hover:text-ink"
                onClick={() => restoreHistory("future", idx)}
                title={`Restore redo ${idx + 1}`}
              >
                <span className="size-1 rounded-full bg-ink-faint/40 group-hover:bg-phosphor/60" />
                <span className="truncate max-w-[8rem]">{future[idx].label || `Redo ${idx + 1}`}</span>
                <span className="ml-auto font-mono text-[7px] text-ink-faint/70">
                  {nodeCount(future[idx].doc)}
                  <span className="ml-1 text-phosphor/60">{delta(idx === 0 ? currentCount : nodeCount(future[idx - 1].doc), nodeCount(future[idx].doc))}</span>
                </span>
              </button>
            </li>
          ))}
        <li>
          <span className="flex h-6 items-center gap-1.5 rounded-[6px] bg-phosphor/10 px-2 text-[9px] text-phosphor">
            <span className="size-1.5 rounded-full bg-phosphor shadow-[0_0_4px_color-mix(in_srgb,var(--color-phosphor)_80%,transparent)]" />
            Now
            <span className="ml-auto font-mono text-[7px] text-phosphor/80 tabular-nums">{currentCount}</span>
          </span>
        </li>
        {past
          .map((_, i) => i)
          .reverse()
          .map((idx) => (
            <li key={`p${idx}`}>
              <button
                type="button"
                className="group flex h-6 w-full items-center gap-1.5 rounded-[6px] px-2 text-left text-[9px] text-ink-dim hover:bg-surface-alt hover:text-ink"
                onClick={() => restoreHistory("past", idx)}
                title={`Restore ${past[idx].label || "past state"}`}
              >
                <span className="size-1 rounded-full bg-ink-dim/50 group-hover:bg-phosphor/70" />
                <span className="truncate max-w-[8rem]">{past[idx].label || `State ${idx + 1}`}</span>
                <span className="ml-auto font-mono text-[7px] text-ink-faint/70">
                  {nodeCount(past[idx].doc)}
                  <span className="ml-1 text-phosphor/60">{delta(nodeCount(past[idx].doc), idx + 1 < past.length ? nodeCount(past[idx + 1].doc) : currentCount)}</span>
                </span>
              </button>
            </li>
          ))}
        {past.length === 0 && future.length === 0 && (
          <li className="px-2 py-3 text-center text-[8px] text-ink-faint">Undo stack is empty</li>
        )}
      </ul>
      {(past.length > 0 || future.length > 0) && (
        <div className="flex gap-1 px-2 pb-2">
          <button
            type="button"
            className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink disabled:opacity-30"
            disabled={!past.length}
            onClick={undo}
          >
            Undo
          </button>
          <button
            type="button"
            className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink disabled:opacity-30"
            disabled={!future.length}
            onClick={redo}
          >
            Redo
          </button>
        </div>
      )}
    </div>
  );
}
