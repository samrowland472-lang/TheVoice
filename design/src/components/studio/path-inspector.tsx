import { useState } from "react";
import { autoSmoothPoint, smoothPathCorners, mirrorHandle, hasHandle } from "@/lib/design/path-curve";
import { alignSelectedPathPoints, distributeSelectedPathPoints, previewAlignSelectedPathPoints, previewDistributeSelectedPathPoints, clearPathPointAlignPreview, setPathEditHit, equalizeSelectedHandleLengths, deleteSelectedPathPoints, collapseSelectedPathPointsToAverage, spaceSelectedPathPointsEvenlyOnLine, previewSpaceSelectedPathPointsEvenlyOnLine, spaceSelectedPathPointsAlongPath, previewSpaceSelectedPathPointsAlongPath, spaceSelectedPathPointsOnCircle, previewSpaceSelectedPathPointsOnCircle, equalizeSelectedPathPointsRadius, previewEqualizeSelectedPathPointsRadius, equalizeSelectedPathPointsChords, previewEqualizeSelectedPathPointsChords, equalizeSelectedPathPointsSides, previewEqualizeSelectedPathPointsSides, projectSelectedPathPointsToLine, previewProjectSelectedPathPointsToLine, equalizeSelectedPathPointsAngles, previewEqualizeSelectedPathPointsAngles, straightenSelectedPathPoints, previewStraightenSelectedPathPoints, fitSelectedPathPointsToLine, previewFitSelectedPathPointsToLine, fitSelectedPathPointsToCircle, previewFitSelectedPathPointsToCircle, fitSelectedPathPointsToEllipse, previewFitSelectedPathPointsToEllipse, spaceSelectedPathPointsOnEllipse, previewSpaceSelectedPathPointsOnEllipse, equalArcSelectedPathPointsOnEllipse, previewEqualArcSelectedPathPointsOnEllipse, spaceSelectedPathPointsOnRectangle, previewSpaceSelectedPathPointsOnRectangle, fitSelectedPathPointsToDiamond, previewFitSelectedPathPointsToDiamond, spaceSelectedPathPointsOnDiamond, previewSpaceSelectedPathPointsOnDiamond, previewRotateSelectedPathPoints, previewScaleSelectedPathPoints, previewFlipSelectedPathPoints, rotateSelectedPathPointsBy, scaleSelectedPathPointsBy, flipSelectedPathPoints, makeSelectedPathPointsRegularPolygon, previewMakeSelectedPathPointsRegularPolygon, smoothSelectedPathPointsToNeighbors, previewSmoothSelectedPathPointsToNeighbors, fitSelectedPathPointsToRectangle, previewFitSelectedPathPointsToRectangle, fitSelectedPathPointsToSuperellipse, previewFitSelectedPathPointsToSuperellipse, equalizeSelectedPathPointsTurningAngles, previewEqualizeSelectedPathPointsTurningAngles, lockRelativeDistancesSelectedPathPoints, previewLockRelativeDistancesSelectedPathPoints, equalizeCurvatureSelectedPathPoints, previewEqualizeCurvatureSelectedPathPoints, spaceSelectedPathPointsOnSuperellipse, previewSpaceSelectedPathPointsOnSuperellipse, equalArcSelectedPathPointsOnSuperellipse, previewEqualArcSelectedPathPointsOnSuperellipse, equalCurvSelectedPathPointsOnSuperellipse, previewEqualCurvSelectedPathPointsOnSuperellipse, equalizeSelectedPathPointsPolarAngles, previewEqualizeSelectedPathPointsPolarAngles, spaceSelectedPathPointsOnBestFitLine, previewSpaceSelectedPathPointsOnBestFitLine, fitSelectedPathPointsToBezier, previewFitSelectedPathPointsToBezier, fitSelectedPathPointsToQuadratic, previewFitSelectedPathPointsToQuadratic, snapSelectedPathPointsPolarAnglesTo15, previewSnapSelectedPathPointsPolarAnglesTo15, snapSelectedPathPointHandlesTo15, previewSnapSelectedPathPointHandlesTo15, snapSelectedPathPointHandlesTo45, previewSnapSelectedPathPointHandlesTo45, balanceSelectedPathPointHandles, previewBalanceSelectedPathPointHandles, uniformSelectedPathPointHandleLengths, previewUniformSelectedPathPointHandleLengths, handlesToThirdChordSelectedPathPoints, previewHandlesToThirdChordSelectedPathPoints, handlesToQuarterChordSelectedPathPoints, previewHandlesToQuarterChordSelectedPathPoints, handlesToFifthChordSelectedPathPoints, previewHandlesToFifthChordSelectedPathPoints, handlesToTangentSelectedPathPoints, previewHandlesToTangentSelectedPathPoints, handlesByCurvatureSelectedPathPoints, previewHandlesByCurvatureSelectedPathPoints, handlesToBisectorSelectedPathPoints, previewHandlesToBisectorSelectedPathPoints, equalHandleAnglesToTangentSelectedPathPoints, previewEqualHandleAnglesToTangentSelectedPathPoints, handlesAngleByCurvatureSelectedPathPoints, previewHandlesAngleByCurvatureSelectedPathPoints, handlesToSixthChordSelectedPathPoints, previewHandlesToSixthChordSelectedPathPoints, handlesToSeventhChordSelectedPathPoints, previewHandlesToSeventhChordSelectedPathPoints, handlesToEighthChordSelectedPathPoints, previewHandlesToEighthChordSelectedPathPoints, handlesToNinthChordSelectedPathPoints, previewHandlesToNinthChordSelectedPathPoints, handlesToTenthChordSelectedPathPoints, previewHandlesToTenthChordSelectedPathPoints, handlesToEleventhChordSelectedPathPoints, previewHandlesToEleventhChordSelectedPathPoints, handlesToTwelfthChordSelectedPathPoints, previewHandlesToTwelfthChordSelectedPathPoints, handlesToThirteenthChordSelectedPathPoints, previewHandlesToThirteenthChordSelectedPathPoints, handlesToFourteenthChordSelectedPathPoints, previewHandlesToFourteenthChordSelectedPathPoints, handlesToFifteenthChordSelectedPathPoints, previewHandlesToFifteenthChordSelectedPathPoints, handlesToSixteenthChordSelectedPathPoints, previewHandlesToSixteenthChordSelectedPathPoints, handlesToSeventeenthChordSelectedPathPoints, previewHandlesToSeventeenthChordSelectedPathPoints, handlesToEighteenthChordSelectedPathPoints, previewHandlesToEighteenthChordSelectedPathPoints, handlesToNineteenthChordSelectedPathPoints, previewHandlesToNineteenthChordSelectedPathPoints, handlesToTwentiethChordSelectedPathPoints, previewHandlesToTwentiethChordSelectedPathPoints, handlesToTwentyFirstChordSelectedPathPoints, previewHandlesToTwentyFirstChordSelectedPathPoints, handlesToTwentySecondChordSelectedPathPoints, previewHandlesToTwentySecondChordSelectedPathPoints, handlesToTwentyThirdChordSelectedPathPoints, previewHandlesToTwentyThirdChordSelectedPathPoints, handlesToTwentyFourthChordSelectedPathPoints, previewHandlesToTwentyFourthChordSelectedPathPoints, handlesToTwentyFifthChordSelectedPathPoints, previewHandlesToTwentyFifthChordSelectedPathPoints, handlesToTwentySixthChordSelectedPathPoints, previewHandlesToTwentySixthChordSelectedPathPoints, handlesToTwentySeventhChordSelectedPathPoints, previewHandlesToTwentySeventhChordSelectedPathPoints, handlesToTwentyEighthChordSelectedPathPoints, previewHandlesToTwentyEighthChordSelectedPathPoints, handlesToTwentyNinthChordSelectedPathPoints, previewHandlesToTwentyNinthChordSelectedPathPoints, handlesToThirtiethChordSelectedPathPoints, previewHandlesToThirtiethChordSelectedPathPoints, handlesToThirtyFirstChordSelectedPathPoints, previewHandlesToThirtyFirstChordSelectedPathPoints, handlesToThirtySecondChordSelectedPathPoints, previewHandlesToThirtySecondChordSelectedPathPoints, handlesToThirtyThirdChordSelectedPathPoints, previewHandlesToThirtyThirdChordSelectedPathPoints, handlesToThirtyFourthChordSelectedPathPoints, previewHandlesToThirtyFourthChordSelectedPathPoints, handlesToThirtyFifthChordSelectedPathPoints, previewHandlesToThirtyFifthChordSelectedPathPoints, handlesToThirtySixthChordSelectedPathPoints, previewHandlesToThirtySixthChordSelectedPathPoints, handlesToThirtySeventhChordSelectedPathPoints, previewHandlesToThirtySeventhChordSelectedPathPoints, handlesToThirtyEighthChordSelectedPathPoints, previewHandlesToThirtyEighthChordSelectedPathPoints, handlesToThirtyNinthChordSelectedPathPoints, previewHandlesToThirtyNinthChordSelectedPathPoints, handlesToFortiethChordSelectedPathPoints, previewHandlesToFortiethChordSelectedPathPoints, handlesToFortyFirstChordSelectedPathPoints, previewHandlesToFortyFirstChordSelectedPathPoints, handlesToFortySecondChordSelectedPathPoints, previewHandlesToFortySecondChordSelectedPathPoints, handlesToFortyThirdChordSelectedPathPoints, previewHandlesToFortyThirdChordSelectedPathPoints, handlesToFortyFourthChordSelectedPathPoints, previewHandlesToFortyFourthChordSelectedPathPoints, handlesToFortyFifthChordSelectedPathPoints, previewHandlesToFortyFifthChordSelectedPathPoints, handlesToFortySixthChordSelectedPathPoints, previewHandlesToFortySixthChordSelectedPathPoints, handlesToFortySeventhChordSelectedPathPoints, previewHandlesToFortySeventhChordSelectedPathPoints, handlesToFortyEighthChordSelectedPathPoints, previewHandlesToFortyEighthChordSelectedPathPoints, handlesToFortyNinthChordSelectedPathPoints, previewHandlesToFortyNinthChordSelectedPathPoints, handlesToFiftiethChordSelectedPathPoints, previewHandlesToFiftiethChordSelectedPathPoints, handlesToFiftyFirstChordSelectedPathPoints, previewHandlesToFiftyFirstChordSelectedPathPoints, handlesToFiftySecondChordSelectedPathPoints, previewHandlesToFiftySecondChordSelectedPathPoints, handlesToFiftyThirdChordSelectedPathPoints, previewHandlesToFiftyThirdChordSelectedPathPoints, handlesToFiftyFourthChordSelectedPathPoints, previewHandlesToFiftyFourthChordSelectedPathPoints, handlesToFiftyFifthChordSelectedPathPoints, previewHandlesToFiftyFifthChordSelectedPathPoints, handlesToFiftySixthChordSelectedPathPoints, previewHandlesToFiftySixthChordSelectedPathPoints } from "@/lib/design/path-actions";
import { dropHole, holeFillRule, pathFillRule, setHoleFillRule, type PathFillRule } from "@/lib/design/fill-rule";
import { useDesign } from "@/lib/design/store";
import { setStudioStatus } from "@/lib/design/studio-status";
import type { PathNode, PathPoint } from "@/lib/design/types";
import { cn } from "@/lib/utils";
import { Field, Section } from "./inspector-parts";
import { NumField } from "./num-field";

function writeNode(node: PathNode, next: PathNode) {
  useDesign.getState().replaceNode(node.id, next, true);
}

function writePoints(node: PathNode, points: PathPoint[], extra: Partial<PathNode> = {}) {
  writeNode(node, { ...node, points, ...extra });
}

function ringBounds(points: PathPoint[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (!Number.isFinite(minX)) return { cx: 0, cy: 0, w: 40, h: 40 };
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: Math.max(8, maxX - minX), h: Math.max(8, maxY - minY) };
}

export function PathInspector({ node }: { node: PathNode }) {
  const hit = useDesign((s) => s.pathEditHit);
  const pointSel = useDesign((s) => s.pathPointSelection);
  const [transformAngle, setTransformAngle] = useState(0);
  const [transformScale, setTransformScale] = useState(100);
  const outerActive = hit && hit.hole == null ? hit.index : -1;
  const holes = node.holes ?? [];

  const setClosed = (closed: boolean) => {
    if (closed && node.points.length < 3) return;
    writePoints(node, node.points, { closed });
  };

  const smoothAll = () => {
    writePoints(node, smoothPathCorners(node.points, node.closed));
  };

  const cornerAll = () => {
    writePoints(
      node,
      node.points.map((p) => ({ ...p, in: null, out: null, smooth: false })),
    );
  };

  const forceMirrorPoint = (pt: PathPoint): PathPoint => {
    const out = pt.out;
    const inn = pt.in;
    const hasOut = hasHandle(out);
    const hasIn = hasHandle(inn);
    if (!hasOut && !hasIn) return { ...pt, smooth: true };
    if (hasOut && hasIn) {
      const outLen = Math.hypot(out!.x, out!.y);
      const inLen = Math.hypot(inn!.x, inn!.y);
      const avg = (outLen + inLen) / 2;
      const dir =
        outLen > 0.2
          ? { x: out!.x / outLen, y: out!.y / outLen }
          : { x: -inn!.x / inLen, y: -inn!.y / inLen };
      const newOut = { x: dir.x * avg, y: dir.y * avg };
      return { ...pt, out: newOut, in: mirrorHandle(newOut), smooth: true };
    }
    if (hasOut) return { ...pt, out, in: mirrorHandle(out!), smooth: true };
    return { ...pt, in: inn, out: mirrorHandle(inn!), smooth: true };
  };

  const mirrorSelected = () => {
    const outerIdx = (pointSel ?? []).filter((s) => s.hole == null).map((s) => s.index);
    if (outerIdx.length === 0) return;
    const nextPoints = node.points.map((pt, i) =>
      outerIdx.includes(i) ? forceMirrorPoint(pt) : pt,
    );
    writePoints(node, nextPoints);
    setStudioStatus(`Mirrored ${outerIdx.length} point${outerIdx.length === 1 ? "" : "s"}`);
  };

  const reversePath = () => {
    const reverseRing = (pts: PathPoint[]): PathPoint[] =>
      [...pts].reverse().map((p) => ({
        ...p,
        in: p.out ?? null,
        out: p.in ?? null,
      }));
    const nextPoints = reverseRing(node.points);
    const nextHoles = node.holes?.map(reverseRing);
    writeNode(node, { ...node, points: nextPoints, holes: nextHoles });
    setStudioStatus("Path reversed");
  };

  const patchPoint = (index: number, next: PathPoint) => {
    writePoints(
      node,
      node.points.map((p, i) => (i === index ? next : p)),
    );
  };

  const deletePoint = (index: number) => {
    if (node.points.length <= 1) {
      useDesign.getState().removeSelected();
      return;
    }
    const points = node.points.filter((_, i) => i !== index);
    const closed = points.length >= 3 ? node.closed : false;
    writePoints(node, points, { closed });
    setPathEditHit(null);
  };

  const toggleSmooth = (index: number) => {
    const p = node.points[index];
    if (!p) return;
    if (p.smooth !== false && (p.in || p.out)) {
      patchPoint(index, { ...p, in: null, out: null, smooth: false });
      return;
    }
    patchPoint(index, autoSmoothPoint(node.points, index, node.closed));
  };

  const addHole = () => {
    const b = ringBounds(node.points);
    const hw = Math.max(12, b.w * 0.25);
    const hh = Math.max(12, b.h * 0.25);
    const cx = b.cx;
    const cy = b.cy;
    const ring: PathPoint[] = [
      { x: cx - hw, y: cy - hh, smooth: false },
      { x: cx + hw, y: cy - hh, smooth: false },
      { x: cx + hw, y: cy + hh, smooth: false },
      { x: cx - hw, y: cy + hh, smooth: false },
    ];
    const nextHoles = [...holes, ring];
    const nextRules = [...(node.holeFillRules ?? [])];
    while (nextRules.length < nextHoles.length) nextRules.push(pathFillRule(node));
    writeNode(node, { ...node, holes: nextHoles, holeFillRules: nextRules, closed: true });
    setPathEditHit({ index: 0, arm: "anchor", hole: nextHoles.length - 1 });
  };

  const removeHole = (index: number) => {
    writeNode(node, dropHole(node, index));
    setPathEditHit(null);
  };

  const setHoleRule = (index: number, rule: PathFillRule) => {
    writeNode(node, setHoleFillRule(node, index, rule));
  };

  const patchHolePoint = (h: number, index: number, next: PathPoint) => {
    const nextHoles = holes.map((ring, i) =>
      i === h ? ring.map((p, j) => (j === index ? next : p)) : ring,
    );
    writeNode(node, { ...node, holes: nextHoles });
  };

  const deleteHolePoint = (h: number, index: number) => {
    const ring = holes[h];
    if (!ring) return;
    if (ring.length <= 3) {
      removeHole(h);
      return;
    }
    const nextRing = ring.filter((_, i) => i !== index);
    const nextHoles = holes.map((r, i) => (i === h ? nextRing : r));
    writeNode(node, { ...node, holes: nextHoles });
    setPathEditHit(null);
  };

  const toggleHoleSmooth = (h: number, index: number) => {
    const ring = holes[h];
    const p = ring?.[index];
    if (!ring || !p) return;
    if (p.smooth !== false && (p.in || p.out)) {
      patchHolePoint(h, index, { ...p, in: null, out: null, smooth: false });
      return;
    }
    patchHolePoint(h, index, autoSmoothPoint(ring, index, true));
  };

  return (
    <Section title="Path">
      <div data-path-inspector className="space-y-1">
        <div className="flex items-center justify-between text-[8px] text-ink-dim">
          <span>
            {node.points.length} point{node.points.length === 1 ? "" : "s"}
            {holes.length ? ` · ${holes.length} hole${holes.length === 1 ? "" : "s"}` : ""}
          </span>
          <span className="font-mono text-[8px]">{node.closed ? "closed" : "open"}</span>
        </div>
        <div className="grid grid-cols-2 gap-0.5">
          <button
            type="button"
            disabled={node.points.length < 3}
            className={cn(
              "h-5 rounded-[6px] text-[7px]",
              node.closed ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
              node.points.length < 3 && "opacity-40",
            )}
            onClick={() => setClosed(!node.closed)}
          >
            {node.closed ? "Open" : "Close"}
          </button>
          <button
            type="button"
            className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            onClick={smoothAll}
          >
            Smooth
          </button>
          <button
            type="button"
            className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            onClick={cornerAll}
          >
            Corner
          </button>
          <button
            type="button"
            className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            onClick={() => useDesign.getState().popLastPathPoint()}
          >
            Drop last
          </button>
          <button
            type="button"
            className="col-span-2 h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            onClick={reversePath}
            title="Reverse point order (swaps in/out handles)"
          >
            Reverse
          </button>
        </div>
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Delete all selected points (outer and holes)"
            onClick={() => deleteSelectedPathPoints()}
          >
            Delete selected
          </button>
        )}
        {pointSel.length >= 2 && (
          <div className="space-y-1">
            <div className="text-[8px] text-ink-dim">
              {pointSel.length} points selected · align / distribute
            </div>
            <div className="grid grid-cols-3 gap-0.5" onMouseLeave={() => clearPathPointAlignPreview()}>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); alignSelectedPathPoints("left"); }} onMouseEnter={() => previewAlignSelectedPathPoints("left")} title="Align selected points left">L</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); alignSelectedPathPoints("center"); }} onMouseEnter={() => previewAlignSelectedPathPoints("center")} title="Align selected points center">C</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); alignSelectedPathPoints("right"); }} onMouseEnter={() => previewAlignSelectedPathPoints("right")} title="Align selected points right">R</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); alignSelectedPathPoints("top"); }} onMouseEnter={() => previewAlignSelectedPathPoints("top")} title="Align selected points top">T</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); alignSelectedPathPoints("middle"); }} onMouseEnter={() => previewAlignSelectedPathPoints("middle")} title="Align selected points middle">M</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); alignSelectedPathPoints("bottom"); }} onMouseEnter={() => previewAlignSelectedPathPoints("bottom")} title="Align selected points bottom">B</button>
            </div>
            {pointSel.length >= 3 && (
              <div className="grid grid-cols-2 gap-0.5" onMouseLeave={() => clearPathPointAlignPreview()}>
                <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); distributeSelectedPathPoints("h"); }} onMouseEnter={() => previewDistributeSelectedPathPoints("h")} title="Distribute selected points horizontally">Dist H</button>
                <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); distributeSelectedPathPoints("v"); }} onMouseEnter={() => previewDistributeSelectedPathPoints("v")} title="Distribute selected points vertically">Dist V</button>
              </div>
            )}
            <div className="text-[8px] text-ink-dim pt-0.5">Transform · hover to preview</div>
            <div className="grid grid-cols-4 gap-0.5" onMouseLeave={() => clearPathPointAlignPreview()}>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); rotateSelectedPathPointsBy(-15); }} onMouseEnter={() => previewRotateSelectedPathPoints(-15)} title="Rotate selected points −15°">−15°</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); rotateSelectedPathPointsBy(15); }} onMouseEnter={() => previewRotateSelectedPathPoints(15)} title="Rotate selected points +15°">+15°</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); scaleSelectedPathPointsBy(0.9); }} onMouseEnter={() => previewScaleSelectedPathPoints(0.9)} title="Scale selected points to 90%">90%</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); scaleSelectedPathPointsBy(1.1); }} onMouseEnter={() => previewScaleSelectedPathPoints(1.1)} title="Scale selected points to 110%">110%</button>
            </div>
            <div className="grid grid-cols-2 gap-0.5" onMouseLeave={() => clearPathPointAlignPreview()}>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); flipSelectedPathPoints("x"); }} onMouseEnter={() => previewFlipSelectedPathPoints("x")} title="Flip selected points horizontally">Flip H</button>
              <button type="button" className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink" onClick={() => { clearPathPointAlignPreview(); flipSelectedPathPoints("y"); }} onMouseEnter={() => previewFlipSelectedPathPoints("y")} title="Flip selected points vertically">Flip V</button>
            </div>
            <div className="mt-1 space-y-1" onMouseLeave={() => clearPathPointAlignPreview()}>
              <div className="text-[8px] text-ink-dim">Numeric · type to preview · Enter to apply</div>
              <div className="grid grid-cols-2 gap-1">
                <div className="space-y-0.5">
                  <div className="text-[7px] text-ink-dim">Angle °</div>
                  <NumField
                    value={transformAngle}
                    onDraft={(n) => {
                      if (n == null || Math.abs(n) < 0.01) {
                        clearPathPointAlignPreview();
                        return;
                      }
                      previewRotateSelectedPathPoints(n);
                    }}
                    onCommit={(n) => {
                      clearPathPointAlignPreview();
                      if (Math.abs(n) >= 0.01) {
                        rotateSelectedPathPointsBy(n);
                      }
                      setTransformAngle(0);
                    }}
                    className="field font-mono h-5 text-[8px] px-1"
                    aria-label="Rotate selected points by degrees"
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="text-[7px] text-ink-dim">Scale %</div>
                  <NumField
                    value={transformScale}
                    min={1}
                    max={1000}
                    onDraft={(n) => {
                      if (n == null || Math.abs(n - 100) < 0.1) {
                        clearPathPointAlignPreview();
                        return;
                      }
                      previewScaleSelectedPathPoints(n / 100);
                    }}
                    onCommit={(n) => {
                      clearPathPointAlignPreview();
                      const factor = n / 100;
                      if (Math.abs(factor - 1) >= 0.001) {
                        scaleSelectedPathPointsBy(factor);
                      }
                      setTransformScale(100);
                    }}
                    className="field font-mono h-5 text-[8px] px-1"
                    aria-label="Scale selected points by percent"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
                {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set all selected handles to the average length (directions preserved)"
            onClick={() => equalizeSelectedHandleLengths()}
          >
            Equalize lengths
          </button>
        )}
        {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Move all selected points to their average position"
            onClick={() => collapseSelectedPathPointsToAverage()}
          >
            Collapse to average
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly along the line of their two farthest points"
            onMouseEnter={() => previewSpaceSelectedPathPointsEvenlyOnLine()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsEvenlyOnLine(); }}
          >
            Space on line
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly along the current path arc (same ring)"
            onMouseEnter={() => previewSpaceSelectedPathPointsAlongPath()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsAlongPath(); }}
          >
            Space on path
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly by angle on the circle of their centroid"
            onMouseEnter={() => previewSpaceSelectedPathPointsOnCircle()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsOnCircle(); }}
          >
            Space on circle
          </button>
        )}
        {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Move selected points to equal radius around their centroid (keep angles)"
            onMouseEnter={() => previewEqualizeSelectedPathPointsRadius()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsRadius(); }}
          >
            Equal radius
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Make consecutive chord lengths equal for selected points (same ring, sorted by index)"
            onMouseEnter={() => previewEqualizeSelectedPathPointsChords()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsChords(); }}
          >
            Equal chords
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize consecutive side lengths of selected points (same ring, first fixed, directions preserved)"
            onMouseEnter={() => previewEqualizeSelectedPathPointsSides()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsSides(); }}
          >
            Equal sides
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Make selected points into a regular polygon (equal radius and equal angles around centroid)"
            onMouseEnter={() => previewMakeSelectedPathPointsRegularPolygon()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); makeSelectedPathPointsRegularPolygon(); }}
          >
            Regular polygon
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Move selected points toward the average of their previous and next neighbors on the same ring (original positions). Relative handles travel with anchors."
            onMouseEnter={() => previewSmoothSelectedPathPointsToNeighbors()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); smoothSelectedPathPointsToNeighbors(); }}
          >
            Smooth to neighbors
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Project selected points onto the line of their two farthest points (become collinear, keep relative spacing)"
            onMouseEnter={() => previewProjectSelectedPathPointsToLine()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); projectSelectedPathPointsToLine(); }}
          >
            Project to line
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize angular spacing of selected points around their centroid while keeping each point’s radius (same ring)"
            onMouseEnter={() => previewEqualizeSelectedPathPointsAngles()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsAngles(); }}
          >
            Equal angles
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Straighten selected points onto the line between the first and last by index (same ring, keep relative spacing)"
            onMouseEnter={() => previewStraightenSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); straightenSelectedPathPoints(); }}
          >
            Straighten
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to the least-squares best-fit line through their centroid (same ring, keep relative spacing)"
            onMouseEnter={() => previewFitSelectedPathPointsToLine()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToLine(); }}
          >
            Fit to line
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to the circle of their centroid and average radius (same ring, radial projection)"
            onMouseEnter={() => previewFitSelectedPathPointsToCircle()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToCircle(); }}
          >
            Fit to circle
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to the ellipse of their centroid and average |dx| |dy| (same ring, angle-preserving)"
            onMouseEnter={() => previewFitSelectedPathPointsToEllipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToEllipse(); }}
          >
            Fit to ellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly by angle on the ellipse of their centroid and average |dx| |dy| (same ring)"
            onMouseEnter={() => previewSpaceSelectedPathPointsOnEllipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsOnEllipse(); }}
          >
            Space on ellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points by equal arc length on the ellipse of their centroid and average |dx| |dy| (same ring)"
            onMouseEnter={() => previewEqualArcSelectedPathPointsOnEllipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalArcSelectedPathPointsOnEllipse(); }}
          >
            Equal arc on ellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly by perimeter on their axis-aligned bounding box (same ring)"
            onMouseEnter={() => previewSpaceSelectedPathPointsOnRectangle()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsOnRectangle(); }}
          >
            Space on rectangle
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to their axis-aligned bounding rectangle (same ring, angle-preserving from centroid). Relative handles travel with anchors."
            onMouseEnter={() => previewFitSelectedPathPointsToRectangle()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToRectangle(); }}
          >
            Fit to rectangle
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to a superellipse (squircle, n=4) of their axis-aligned bounding box (same ring, angle-preserving from centroid). Relative handles travel with anchors."
            onMouseEnter={() => previewFitSelectedPathPointsToSuperellipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToSuperellipse(); }}
          >
            Fit to superellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize turning angles of selected points (same ring). Fixes the first side and equalizes subsequent interior turning angles to their average while preserving original side lengths. Relative handles travel with anchors."
            onMouseEnter={() => previewEqualizeSelectedPathPointsTurningAngles()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsTurningAngles(); }}
          >
            Equal turning angles
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Lock relative distances of selected points (same ring). Places them on the line from first to last, with consecutive distances proportional to the original ratios. Relative handles travel with anchors."
            onMouseEnter={() => previewLockRelativeDistancesSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); lockRelativeDistancesSelectedPathPoints(); }}
          >
            Lock relative distances
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize discrete curvature of selected points (same ring). Adjusts positions so turning-angle / average-chord is uniform, preserving first side and chord lengths. Relative handles travel with anchors."
            onMouseEnter={() => previewEqualizeCurvatureSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeCurvatureSelectedPathPoints(); }}
          >
            Equalize curvature
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly by angle on the superellipse (squircle, n=4) of their axis-aligned bounding box (same ring). Relative handles travel with anchors."
            onMouseEnter={() => previewSpaceSelectedPathPointsOnSuperellipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsOnSuperellipse(); }}
          >
            Space on superellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points by equal arc length on the superellipse (squircle, n=4) of their axis-aligned bounding box (same ring). Relative handles travel with anchors."
            onMouseEnter={() => previewEqualArcSelectedPathPointsOnSuperellipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalArcSelectedPathPointsOnSuperellipse(); }}
          >
            Equal arc on superellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equal curvature spacing of selected points on the superellipse (squircle, n=4) of their AABB. Places by equal arc length and sets smooth tangent handles approximating local curvature. Relative handles travel with anchors."
            onMouseEnter={() => previewEqualCurvSelectedPathPointsOnSuperellipse()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalCurvSelectedPathPointsOnSuperellipse(); }}
          >
            Equal curv on superellipse
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize polar angles of selected points around their centroid while preserving individual radii (same ring). Relative handles travel with anchors."
            onMouseEnter={() => previewEqualizeSelectedPathPointsPolarAngles()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsPolarAngles(); }}
          >
            Equal polar angles
          </button>
        )}
        {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Snap polar angles of selected points to nearest 15° around their centroid, preserving individual radii (same ring). Relative handles travel with anchors."
            onMouseEnter={() => previewSnapSelectedPathPointsPolarAnglesTo15()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); snapSelectedPathPointsPolarAnglesTo15(); }}
          >
            Snap angles to 15°
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Snap angles of in/out handles of selected points to nearest 15° (absolute direction), preserving lengths. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewSnapSelectedPathPointHandlesTo15()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); snapSelectedPathPointHandlesTo15(); }}
          >
            Snap handles to 15°
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Snap angles of in/out handles of selected points to nearest 45° (absolute direction), preserving lengths. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewSnapSelectedPathPointHandlesTo45()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); snapSelectedPathPointHandlesTo45(); }}
          >
            Snap handles to 45°
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Balance lengths of in/out handles of selected points to their average (preserving directions). Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewBalanceSelectedPathPointHandles()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); balanceSelectedPathPointHandles(); }}
          >
            Balance handles
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set all in/out handles of selected points to the average length of all existing handles among them (preserving directions). Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewUniformSelectedPathPointHandleLengths()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); uniformSelectedPathPointHandleLengths(); }}
          >
            Uniform handle lengths
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/3 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToThirdChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirdChordSelectedPathPoints(); }}
          >
            Handles to ⅓ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/4 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToQuarterChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToQuarterChordSelectedPathPoints(); }}
          >
            Handles to ¼ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/5 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToFifthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFifthChordSelectedPathPoints(); }}
          >
            Handles to ⅕ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/6 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToSixthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToSixthChordSelectedPathPoints(); }}
          >
            Handles to ⅙ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/7 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToSeventhChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToSeventhChordSelectedPathPoints(); }}
          >
            Handles to ⅐ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/8 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToEighthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToEighthChordSelectedPathPoints(); }}
          >
            Handles to ⅛ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/9 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToNinthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToNinthChordSelectedPathPoints(); }}
          >
            Handles to ⅑ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/10 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToTenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTenthChordSelectedPathPoints(); }}
          >
            Handles to ⅒ chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/11 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToEleventhChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToEleventhChordSelectedPathPoints(); }}
          >
            Handles to 1/11 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/12 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToTwelfthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwelfthChordSelectedPathPoints(); }}
          >
            Handles to 1/12 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/13 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover previews phosphor ghosts."
            onMouseEnter={() => previewHandlesToThirteenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirteenthChordSelectedPathPoints(); }}
          >
            Handles to 1/13 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/14 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover previews phosphor ghosts."
            onMouseEnter={() => previewHandlesToFourteenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFourteenthChordSelectedPathPoints(); }}
          >
            Handles to 1/14 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/15 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover previews phosphor ghosts."
            onMouseEnter={() => previewHandlesToFifteenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFifteenthChordSelectedPathPoints(); }}
          >
            Handles to 1/15 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/16 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover previews phosphor ghosts."
            onMouseEnter={() => previewHandlesToSixteenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToSixteenthChordSelectedPathPoints(); }}
          >
            Handles to 1/16 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/17 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover previews phosphor ghosts."
            onMouseEnter={() => previewHandlesToSeventeenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToSeventeenthChordSelectedPathPoints(); }}
          >
            Handles to 1/17 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/18 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover previews phosphor ghosts."
            onMouseEnter={() => previewHandlesToEighteenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToEighteenthChordSelectedPathPoints(); }}
          >
            Handles to 1/18 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/19 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToNineteenthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToNineteenthChordSelectedPathPoints(); }}
          >
            Handles to 1/19 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/20 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentiethChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentiethChordSelectedPathPoints(); }}
          >
            Handles to 1/20 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/21 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentyFirstChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentyFirstChordSelectedPathPoints(); }}
          >
            Handles to 1/21 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/22 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentySecondChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentySecondChordSelectedPathPoints(); }}
          >
            Handles to 1/22 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/23 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentyThirdChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentyThirdChordSelectedPathPoints(); }}
          >
            Handles to 1/23 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/24 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentyFourthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentyFourthChordSelectedPathPoints(); }}
          >
            Handles to 1/24 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/25 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentyFifthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentyFifthChordSelectedPathPoints(); }}
          >
            Handles to 1/25 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/26 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentySixthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentySixthChordSelectedPathPoints(); }}
          >
            Handles to 1/26 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/27 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentySeventhChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentySeventhChordSelectedPathPoints(); }}
          >
            Handles to 1/27 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/28 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentyEighthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentyEighthChordSelectedPathPoints(); }}
          >
            Handles to 1/28 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/29 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToTwentyNinthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTwentyNinthChordSelectedPathPoints(); }}
          >
            Handles to 1/29 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/30 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtiethChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtiethChordSelectedPathPoints(); }}
          >
            Handles to 1/30 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/31 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtyFirstChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtyFirstChordSelectedPathPoints(); }}
          >
            Handles to 1/31 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/32 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtySecondChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtySecondChordSelectedPathPoints(); }}
          >
            Handles to 1/32 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/33 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtyThirdChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtyThirdChordSelectedPathPoints(); }}
          >
            Handles to 1/33 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/34 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtyFourthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtyFourthChordSelectedPathPoints(); }}
          >
            Handles to 1/34 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/35 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtyFifthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtyFifthChordSelectedPathPoints(); }}
          >
            Handles to 1/35 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/36 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtySixthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtySixthChordSelectedPathPoints(); }}
          >
            Handles to 1/36 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/37 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtySeventhChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtySeventhChordSelectedPathPoints(); }}
          >
            Handles to 1/37 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/38 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtyEighthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtyEighthChordSelectedPathPoints(); }}
          >
            Handles to 1/38 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/39 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToThirtyNinthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToThirtyNinthChordSelectedPathPoints(); }}
          >
            Handles to 1/39 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/40 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortiethChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortiethChordSelectedPathPoints(); }}
          >
            Handles to 1/40 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/41 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortyFirstChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortyFirstChordSelectedPathPoints(); }}
          >
            Handles to 1/41 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/42 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortySecondChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortySecondChordSelectedPathPoints(); }}
          >
            Handles to 1/42 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/43 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortyThirdChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortyThirdChordSelectedPathPoints(); }}
          >
            Handles to 1/43 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/44 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortyFourthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortyFourthChordSelectedPathPoints(); }}
          >
            Handles to 1/44 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/45 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortyFifthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortyFifthChordSelectedPathPoints(); }}
          >
            Handles to 1/45 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/46 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortySixthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortySixthChordSelectedPathPoints(); }}
          >
            Handles to 1/46 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/47 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortySeventhChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortySeventhChordSelectedPathPoints(); }}
          >
            Handles to 1/47 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/48 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortyEighthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortyEighthChordSelectedPathPoints(); }}
          >
            Handles to 1/48 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/49 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFortyNinthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFortyNinthChordSelectedPathPoints(); }}
          >
            Handles to 1/49 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/50 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftiethChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftiethChordSelectedPathPoints(); }}
          >
            Handles to 1/50 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/51 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftyFirstChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftyFirstChordSelectedPathPoints(); }}
          >
            Handles to 1/51 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/52 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftySecondChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftySecondChordSelectedPathPoints(); }}
          >
            Handles to 1/52 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/53 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftyThirdChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftyThirdChordSelectedPathPoints(); }}
          >
            Handles to 1/53 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/54 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftyFourthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftyFourthChordSelectedPathPoints(); }}
          >
            Handles to 1/54 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/55 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftyFifthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftyFifthChordSelectedPathPoints(); }}
          >
            Handles to 1/55 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handles of selected points to 1/56 the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts + fraction plate."
            onMouseEnter={() => previewHandlesToFiftySixthChordSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToFiftySixthChordSelectedPathPoints(); }}
          >
            Handles to 1/56 chord
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Align in/out handle directions of selected points to the adjacent chord tangents (preserving lengths). Creates short handles in tangent direction if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToTangentSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToTangentSelectedPathPoints(); }}
          >
            Handles to tangent
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handle lengths of selected points relative to local curvature (sharper turns get shorter handles). Directions preserved when present. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesByCurvatureSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesByCurvatureSelectedPathPoints(); }}
          >
            Handles by curvature
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Align in/out handle directions of selected points to the angle bisector of the adjacent chords (preserving lengths). Creates short handles if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesToBisectorSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesToBisectorSelectedPathPoints(); }}
          >
            Handles to bisector
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize the angles of in/out handles of selected points relative to the local tangent (average absolute deviation), preserving lengths. Creates short handles if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewEqualHandleAnglesToTangentSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalHandleAnglesToTangentSelectedPathPoints(); }}
          >
            Equal handle angles
          </button>
        )}
        {pointSel.length >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Set in/out handle angles of selected points relative to the local tangent proportional to local turning angle (curvature). Sharper turns get larger angular offset toward the inside of the curve, preserving lengths. Creates short handles if missing. Smooth points re-mirror preferring the out arm."
            onMouseEnter={() => previewHandlesAngleByCurvatureSelectedPathPoints()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); handlesAngleByCurvatureSelectedPathPoints(); }}
          >
            Handles angle by curvature
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly along their line of best fit (same ring). Relative handles travel with anchors."
            onMouseEnter={() => previewSpaceSelectedPathPointsOnBestFitLine()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsOnBestFitLine(); }}
          >
            Space on best-fit line
          </button>
        )}
        {pointSel.length >= 4 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to a cubic Bezier (same ring, endpoints fixed, controls least-squares). Points placed at uniform parameter. Relative handles travel with anchors."
            onMouseEnter={() => previewFitSelectedPathPointsToBezier()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToBezier(); }}
          >
            Fit to Bezier
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to a quadratic Bezier (same ring, endpoints fixed, control least-squares). Points placed at uniform parameter. Relative handles travel with anchors."
            onMouseEnter={() => previewFitSelectedPathPointsToQuadratic()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToQuadratic(); }}
          >
            Fit to Quadratic
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Fit selected points to the diamond of their centroid and average |dx| |dy| (same ring, angle-preserving)"
            onMouseEnter={() => previewFitSelectedPathPointsToDiamond()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); fitSelectedPathPointsToDiamond(); }}
          >
            Fit to diamond
          </button>
        )}
        {pointSel.length >= 3 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Space selected points evenly by perimeter on the diamond of their centroid and average |dx| |dy| (same ring)"
            onMouseEnter={() => previewSpaceSelectedPathPointsOnDiamond()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsOnDiamond(); }}
          >
            Space on diamond
          </button>
        )}
{pointSel.length >= 2 && (() => {
          const outerIdx = pointSel.filter((s) => s.hole == null).map((s) => s.index);
          if (outerIdx.length < 2) return null;
          const smoothCount = outerIdx.filter((i) => {
            const pt = node.points[i];
            return pt && pt.smooth !== false;
          }).length;
          const fullSmooth = smoothCount === outerIdx.length;
          const partialSmooth = smoothCount > 0 && smoothCount < outerIdx.length;
          const fullCorner = smoothCount === 0;
          const applySmooth = (smooth: boolean) => {
            const nextPoints = node.points.map((pt, i) =>
              outerIdx.includes(i)
                ? smooth
                  ? autoSmoothPoint(node.points, i, node.closed)
                  : { ...pt, in: null, out: null, smooth: false }
                : pt,
            );
            writePoints(node, nextPoints);
            setStudioStatus(smooth ? `Smoothed ${outerIdx.length} points` : `Cornered ${outerIdx.length} points`);
          };
          return (
            <div className="mt-1 flex gap-0.5">
              <button
                type="button"
                className={cn(
                  "h-5 flex-1 rounded-[6px] text-[7px] transition-[box-shadow,background-color]",
                  fullSmooth && "bg-phosphor/15 text-phosphor shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_28%,transparent),0_0_0_2px_color-mix(in_srgb,var(--color-phosphor)_12%,transparent)]",
                  partialSmooth && "bg-phosphor/10 text-phosphor/80 shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_20%,transparent)] [box-shadow:0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_40%,transparent),0_0_0_3px_color-mix(in_srgb,var(--color-phosphor)_15%,transparent)]",
                  !fullSmooth && !partialSmooth && "border border-border text-ink-dim",
                )}
                title={
                  partialSmooth
                    ? `${smoothCount} of ${outerIdx.length} selected points are smooth. Click to smooth all.`
                    : fullSmooth
                      ? "All selected points are smooth"
                      : "Smooth all selected points"
                }
                aria-pressed={fullSmooth ? true : partialSmooth ? "mixed" : false}
                onClick={() => applySmooth(true)}
              >
                Smooth selected
              </button>
              <button
                type="button"
                className={cn(
                  "h-5 flex-1 rounded-[6px] text-[7px] transition-[box-shadow,background-color]",
                  fullCorner && "bg-phosphor/15 text-phosphor shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_28%,transparent),0_0_0_2px_color-mix(in_srgb,var(--color-phosphor)_12%,transparent)]",
                  partialSmooth && "bg-phosphor/10 text-phosphor/80 [box-shadow:0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_40%,transparent),0_0_0_3px_color-mix(in_srgb,var(--color-phosphor)_15%,transparent)]",
                  !fullCorner && !partialSmooth && "border border-border text-ink-dim",
                )}
                title={
                  partialSmooth
                    ? `${outerIdx.length - smoothCount} of ${outerIdx.length} selected points are corners. Click to corner all.`
                    : fullCorner
                      ? "All selected points are corners"
                      : "Corner all selected points"
                }
                aria-pressed={fullCorner ? true : partialSmooth ? "mixed" : false}
                onClick={() => applySmooth(false)}
              >
                Corner selected
              </button>
            </div>
          );
        })()}
        {(pointSel?.length ?? 0) >= 1 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Force selected handles to mirror (averages lengths when both exist; sets smooth)"
            onClick={mirrorSelected}
          >
            Mirror selected
          </button>
        )}
        <Field label="Points">
          <ul className="max-h-56 space-y-1 overflow-auto scrollbar-thin">
            {node.points.map((pt, i) => {
              const inMulti = pointSel.some((s) => s.hole == null && s.index === i);
              const selected = outerActive === i || inMulti;
              return (
                <li
                  key={i}
                  data-point={`path-${i}`}
                  className={cn(
                    "rounded-[6px] border px-1.5 py-1 transition-[box-shadow,border-color,background-color]",
                    selected
                      ? "border-phosphor/70 bg-phosphor/12 shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_32%,transparent),0_0_0_3px_color-mix(in_srgb,var(--color-phosphor)_16%,transparent)]"
                      : "border-border",
                  )}
                >
                  <button
                    type="button"
                    className="mb-1 flex w-full items-center justify-between text-left text-[8px] text-ink-dim"
                    onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                    onClick={() => setPathEditHit({ index: i, arm: "anchor" })}
                  >
                    <span className={cn("font-mono", selected ? "text-phosphor" : "text-ink")}>{String(i + 1).padStart(2, "0")}</span>
                    <span className={selected ? "text-phosphor/80" : ""}>{pt.smooth !== false ? "smooth" : "corner"}</span>
                  </button>
                  <div className="grid grid-cols-2 gap-0.5">
                    <NumField
                      className="field font-mono text-[8px]"
                      value={Math.round(pt.x)}
                      aria-label={`point ${i + 1} x`}
                      data-path-axis="x"
                      onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                      onCommit={(n) => patchPoint(i, { ...pt, x: n })}
                    />
                    <NumField
                      className="field font-mono text-[8px]"
                      value={Math.round(pt.y)}
                      aria-label={`point ${i + 1} y`}
                      data-path-axis="y"
                      onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                      onCommit={(n) => patchPoint(i, { ...pt, y: n })}
                    />
                  </div>
                  {(pt.smooth !== false || pt.in || pt.out) && (
                    <div className="mt-1 space-y-1 border-t border-border/50 pt-1">
                      <div className="flex items-center justify-between text-[7px] text-ink-dim">
                        <span>Handles</span>
                        <button
                          type="button"
                          className="rounded px-1 text-[7px] text-ink-dim hover:text-phosphor"
                          onClick={() => patchPoint(i, { ...pt, in: null, out: null, smooth: false })}
                        >
                          Clear
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-0.5 text-[7px]">
                        <span className="col-span-1 self-center text-ink-dim">In</span>
                        <NumField
                          className="field font-mono text-[8px]"
                          value={Math.round(pt.in?.x ?? 0)}
                          aria-label={`point ${i + 1} in x`}
                          onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                          onCommit={(n) => {
                            const h = pt.in ?? { x: 0, y: 0 };
                            patchPoint(i, { ...pt, in: { ...h, x: n } });
                          }}
                        />
                        <NumField
                          className="field font-mono text-[8px]"
                          value={Math.round(pt.in?.y ?? 0)}
                          aria-label={`point ${i + 1} in y`}
                          onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                          onCommit={(n) => {
                            const h = pt.in ?? { x: 0, y: 0 };
                            patchPoint(i, { ...pt, in: { ...h, y: n } });
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-0.5 text-[7px]">
                        <span className="col-span-1 self-center text-ink-dim">Out</span>
                        <NumField
                          className="field font-mono text-[8px]"
                          value={Math.round(pt.out?.x ?? 0)}
                          aria-label={`point ${i + 1} out x`}
                          onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                          onCommit={(n) => {
                            const h = pt.out ?? { x: 0, y: 0 };
                            patchPoint(i, { ...pt, out: { ...h, x: n } });
                          }}
                        />
                        <NumField
                          className="field font-mono text-[8px]"
                          value={Math.round(pt.out?.y ?? 0)}
                          aria-label={`point ${i + 1} out y`}
                          onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                          onCommit={(n) => {
                            const h = pt.out ?? { x: 0, y: 0 };
                            patchPoint(i, { ...pt, out: { ...h, y: n } });
                          }}
                        />
                      </div>
                    </div>
                  )}
                  <div className="mt-1 grid grid-cols-2 gap-0.5">
                    <button
                      type="button"
                      className={cn(
                        "h-5 rounded-[6px] text-[7px] transition-[box-shadow,background-color]",
                        pt.smooth !== false
                          ? "bg-phosphor/15 text-phosphor shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_28%,transparent),0_0_0_2px_color-mix(in_srgb,var(--color-phosphor)_12%,transparent)]"
                          : "border border-border text-ink-dim",
                      )}
                      onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                      onClick={() => toggleSmooth(i)}
                    >
                      {pt.smooth !== false ? "Corner" : "Smooth"}
                    </button>
                    <button
                      type="button"
                      className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                      onFocus={() => setPathEditHit({ index: i, arm: "anchor" })}
                      onClick={() => deletePoint(i)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Field>

        <Field label="Holes">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[8px] text-ink-dim">
              {holes.length ? `${holes.length} cutout${holes.length === 1 ? "" : "s"}` : "none"}
            </span>
            <button
              type="button"
              className="h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              onClick={addHole}
            >
              Add hole
            </button>
          </div>
          {holes.length === 0 ? null : (
            <ul className="max-h-64 space-y-1 overflow-auto scrollbar-thin">
              {holes.map((ring, h) => {
                const rule = holeFillRule(node, h);
                const holeHit = hit && hit.hole === h ? hit.index : -1;
                return (
                  <li key={h} className="rounded-[6px] border border-border p-1">
                    <div
                      data-select-hole={h}
                      data-hole={h}
                      className="mb-1 flex items-center justify-between gap-0.5"
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center justify-between text-left text-[8px] text-ink-dim"
                        onFocus={() => setPathEditHit({ index: 0, arm: "anchor", hole: h })}
                        onClick={() => setPathEditHit({ index: 0, arm: "anchor", hole: h })}
                      >
                        <span className="font-mono text-ink">Hole {String(h + 1).padStart(2, "0")}</span>
                        <span>{ring.length} pts</span>
                      </button>
                      <button
                        type="button"
                        data-delete-hole
                        className="h-5 rounded-[6px] border border-border px-1.5 text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                        onClick={() => removeHole(h)}
                      >
                        Delete
                      </button>
                    </div>
                    <div data-hole-fill className="mb-1 grid grid-cols-2 gap-0.5">
                      <button
                        type="button"
                        className={cn(
                          "h-5 rounded-[6px] text-[7px]",
                          rule === "evenodd" ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
                        )}
                        onClick={() => setHoleRule(h, "evenodd")}
                      >
                        Even-odd
                      </button>
                      <button
                        type="button"
                        className={cn(
                          "h-5 rounded-[6px] text-[7px]",
                          rule === "nonzero" ? "bg-phosphor/15 text-phosphor" : "border border-border text-ink-dim",
                        )}
                        onClick={() => setHoleRule(h, "nonzero")}
                      >
                        Nonzero
                      </button>
                    </div>
                    <ul className="space-y-1">
                      {ring.map((pt, i) => {
                        const inMulti = pointSel.some((s) => s.hole === h && s.index === i);
                        const selected = holeHit === i || inMulti;
                        return (
                          <li
                            key={i}
                            data-point={`hole-${h}-${i}`}
                            className={cn(
                              "rounded-[6px] border px-1.5 py-1 transition-[box-shadow,border-color,background-color]",
                              selected
                                ? "border-phosphor/70 bg-phosphor/12 shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_32%,transparent),0_0_0_3px_color-mix(in_srgb,var(--color-phosphor)_16%,transparent)]"
                                : "border-border/70",
                            )}
                          >
                            <div className="mb-0.5 flex items-center justify-between text-[7px] text-ink-dim">
                              <span className={cn("font-mono", selected ? "text-phosphor" : "")}>{String(i + 1).padStart(2, "0")}</span>
                              <span className={selected ? "text-phosphor/80" : ""}>{pt.smooth !== false ? "smooth" : "corner"}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-0.5">
                              <NumField
                                className="field font-mono text-[8px]"
                                value={Math.round(pt.x)}
                                aria-label={`hole ${h + 1} point ${i + 1} x`}
                                data-path-axis="x"
                                onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                onCommit={(n) => patchHolePoint(h, i, { ...pt, x: n })}
                              />
                              <NumField
                                className="field font-mono text-[8px]"
                                value={Math.round(pt.y)}
                                aria-label={`hole ${h + 1} point ${i + 1} y`}
                                data-path-axis="y"
                                onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                onCommit={(n) => patchHolePoint(h, i, { ...pt, y: n })}
                              />
                            </div>
                            {(pt.smooth !== false || pt.in || pt.out) && (
                              <div className="mt-1 space-y-1 border-t border-border/50 pt-1">
                                <div className="flex items-center justify-between text-[8px] text-ink-dim">
                                  <span>Handles</span>
                                  <button
                                    type="button"
                                    className="rounded px-1 text-[8px] text-ink-dim hover:text-phosphor"
                                    onClick={() => patchHolePoint(h, i, { ...pt, in: null, out: null, smooth: false })}
                                  >
                                    Clear
                                  </button>
                                </div>
                                <div className="grid grid-cols-4 gap-0.5">
                                  <span className="self-center text-[8px] text-ink-dim">In</span>
                                  <NumField
                                    className="field font-mono text-[7px]"
                                    value={Math.round(pt.in?.x ?? 0)}
                                    aria-label={`hole ${h + 1} point ${i + 1} in x`}
                                    onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                    onCommit={(n) => {
                                      const hh = pt.in ?? { x: 0, y: 0 };
                                      patchHolePoint(h, i, { ...pt, in: { ...hh, x: n } });
                                    }}
                                  />
                                  <NumField
                                    className="field font-mono text-[7px]"
                                    value={Math.round(pt.in?.y ?? 0)}
                                    aria-label={`hole ${h + 1} point ${i + 1} in y`}
                                    onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                    onCommit={(n) => {
                                      const hh = pt.in ?? { x: 0, y: 0 };
                                      patchHolePoint(h, i, { ...pt, in: { ...hh, y: n } });
                                    }}
                                  />
                                </div>
                                <div className="grid grid-cols-4 gap-0.5">
                                  <span className="self-center text-[8px] text-ink-dim">Out</span>
                                  <NumField
                                    className="field font-mono text-[7px]"
                                    value={Math.round(pt.out?.x ?? 0)}
                                    aria-label={`hole ${h + 1} point ${i + 1} out x`}
                                    onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                    onCommit={(n) => {
                                      const hh = pt.out ?? { x: 0, y: 0 };
                                      patchHolePoint(h, i, { ...pt, out: { ...hh, x: n } });
                                    }}
                                  />
                                  <NumField
                                    className="field font-mono text-[7px]"
                                    value={Math.round(pt.out?.y ?? 0)}
                                    aria-label={`hole ${h + 1} point ${i + 1} out y`}
                                    onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                    onCommit={(n) => {
                                      const hh = pt.out ?? { x: 0, y: 0 };
                                      patchHolePoint(h, i, { ...pt, out: { ...hh, y: n } });
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                            <div className="mt-0.5 grid grid-cols-2 gap-0.5">
                              <button
                                type="button"
                                className={cn(
                                  "h-5 rounded-[6px] text-[7px] transition-[box-shadow,background-color]",
                                  pt.smooth !== false
                                    ? "bg-phosphor/15 text-phosphor shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-phosphor)_28%,transparent),0_0_0_2px_color-mix(in_srgb,var(--color-phosphor)_12%,transparent)]"
                                    : "border border-border text-ink-dim",
                                )}
                                onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                onClick={() => toggleHoleSmooth(h, i)}
                              >
                                {pt.smooth !== false ? "Corner" : "Smooth"}
                              </button>
                              <button
                                type="button"
                                className="h-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
                                onFocus={() => setPathEditHit({ index: i, arm: "anchor", hole: h })}
                                onClick={() => deleteHolePoint(h, i)}
                              >
                                Delete
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </Field>
      </div>
    </Section>
  );
}
