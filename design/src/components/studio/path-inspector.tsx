import { useState, useEffect } from "react";
import { autoSmoothPoint, smoothPathCorners, mirrorHandle, hasHandle } from "@/lib/design/path-curve";
import { alignSelectedPathPoints, distributeSelectedPathPoints, previewAlignSelectedPathPoints, previewDistributeSelectedPathPoints, clearPathPointAlignPreview, setPathEditHit, equalizeSelectedHandleLengths, deleteSelectedPathPoints, collapseSelectedPathPointsToAverage, spaceSelectedPathPointsEvenlyOnLine, previewSpaceSelectedPathPointsEvenlyOnLine, spaceSelectedPathPointsAlongPath, previewSpaceSelectedPathPointsAlongPath, spaceSelectedPathPointsOnCircle, previewSpaceSelectedPathPointsOnCircle, equalizeSelectedPathPointsRadius, previewEqualizeSelectedPathPointsRadius, equalizeSelectedPathPointsChords, previewEqualizeSelectedPathPointsChords, equalizeSelectedPathPointsSides, previewEqualizeSelectedPathPointsSides, projectSelectedPathPointsToLine, previewProjectSelectedPathPointsToLine, equalizeSelectedPathPointsAngles, previewEqualizeSelectedPathPointsAngles, straightenSelectedPathPoints, previewStraightenSelectedPathPoints, fitSelectedPathPointsToLine, previewFitSelectedPathPointsToLine, fitSelectedPathPointsToCircle, previewFitSelectedPathPointsToCircle, fitSelectedPathPointsToEllipse, previewFitSelectedPathPointsToEllipse, spaceSelectedPathPointsOnEllipse, previewSpaceSelectedPathPointsOnEllipse, equalArcSelectedPathPointsOnEllipse, previewEqualArcSelectedPathPointsOnEllipse, spaceSelectedPathPointsOnRectangle, previewSpaceSelectedPathPointsOnRectangle, fitSelectedPathPointsToDiamond, previewFitSelectedPathPointsToDiamond, spaceSelectedPathPointsOnDiamond, previewSpaceSelectedPathPointsOnDiamond, previewRotateSelectedPathPoints, previewScaleSelectedPathPoints, previewFlipSelectedPathPoints, rotateSelectedPathPointsBy, scaleSelectedPathPointsBy, flipSelectedPathPoints, makeSelectedPathPointsRegularPolygon, previewMakeSelectedPathPointsRegularPolygon, smoothSelectedPathPointsToNeighbors, previewSmoothSelectedPathPointsToNeighbors, fitSelectedPathPointsToRectangle, previewFitSelectedPathPointsToRectangle, fitSelectedPathPointsToSuperellipse, previewFitSelectedPathPointsToSuperellipse, equalizeSelectedPathPointsTurningAngles, previewEqualizeSelectedPathPointsTurningAngles, lockRelativeDistancesSelectedPathPoints, previewLockRelativeDistancesSelectedPathPoints, equalizeCurvatureSelectedPathPoints, previewEqualizeCurvatureSelectedPathPoints, spaceSelectedPathPointsOnSuperellipse, previewSpaceSelectedPathPointsOnSuperellipse, equalArcSelectedPathPointsOnSuperellipse, previewEqualArcSelectedPathPointsOnSuperellipse, equalCurvSelectedPathPointsOnSuperellipse, previewEqualCurvSelectedPathPointsOnSuperellipse, equalizeSelectedPathPointsPolarAngles, previewEqualizeSelectedPathPointsPolarAngles, spaceSelectedPathPointsOnBestFitLine, previewSpaceSelectedPathPointsOnBestFitLine, fitSelectedPathPointsToBezier, previewFitSelectedPathPointsToBezier, fitSelectedPathPointsToQuadratic, previewFitSelectedPathPointsToQuadratic, snapSelectedPathPointsPolarAnglesTo15, previewSnapSelectedPathPointsPolarAnglesTo15, snapSelectedPathPointsPolarAnglesTo, previewSnapSelectedPathPointsPolarAnglesTo, balanceSelectedPathPointHandles, previewBalanceSelectedPathPointHandles, uniformSelectedPathPointHandleLengths, previewUniformSelectedPathPointHandleLengths, handlesToThirdChordSelectedPathPoints, previewHandlesToThirdChordSelectedPathPoints, handlesToQuarterChordSelectedPathPoints, previewHandlesToQuarterChordSelectedPathPoints, handlesToFifthChordSelectedPathPoints, previewHandlesToFifthChordSelectedPathPoints, handlesToTangentSelectedPathPoints, previewHandlesToTangentSelectedPathPoints, handlesByCurvatureSelectedPathPoints, previewHandlesByCurvatureSelectedPathPoints, handlesToBisectorSelectedPathPoints, previewHandlesToBisectorSelectedPathPoints, equalHandleAnglesToTangentSelectedPathPoints, previewEqualHandleAnglesToTangentSelectedPathPoints, handlesAngleByCurvatureSelectedPathPoints, previewHandlesAngleByCurvatureSelectedPathPoints, handlesToSixthChordSelectedPathPoints, previewHandlesToSixthChordSelectedPathPoints, handlesToSeventhChordSelectedPathPoints, previewHandlesToSeventhChordSelectedPathPoints, handlesToEighthChordSelectedPathPoints, previewHandlesToEighthChordSelectedPathPoints, handlesToNinthChordSelectedPathPoints, previewHandlesToNinthChordSelectedPathPoints, handlesToTenthChordSelectedPathPoints, previewHandlesToTenthChordSelectedPathPoints, handlesToEleventhChordSelectedPathPoints, previewHandlesToEleventhChordSelectedPathPoints, handlesToTwelfthChordSelectedPathPoints, previewHandlesToTwelfthChordSelectedPathPoints, handlesToThirteenthChordSelectedPathPoints, previewHandlesToThirteenthChordSelectedPathPoints, handlesToFourteenthChordSelectedPathPoints, previewHandlesToFourteenthChordSelectedPathPoints, handlesToFifteenthChordSelectedPathPoints, previewHandlesToFifteenthChordSelectedPathPoints, handlesToSixteenthChordSelectedPathPoints, previewHandlesToSixteenthChordSelectedPathPoints, handlesToSeventeenthChordSelectedPathPoints, previewHandlesToSeventeenthChordSelectedPathPoints, handlesToEighteenthChordSelectedPathPoints, previewHandlesToEighteenthChordSelectedPathPoints, handlesToNineteenthChordSelectedPathPoints, previewHandlesToNineteenthChordSelectedPathPoints, handlesToTwentiethChordSelectedPathPoints, previewHandlesToTwentiethChordSelectedPathPoints, handlesToTwentyFirstChordSelectedPathPoints, previewHandlesToTwentyFirstChordSelectedPathPoints, handlesToTwentySecondChordSelectedPathPoints, previewHandlesToTwentySecondChordSelectedPathPoints, handlesToTwentyThirdChordSelectedPathPoints, previewHandlesToTwentyThirdChordSelectedPathPoints, handlesToTwentyFourthChordSelectedPathPoints, previewHandlesToTwentyFourthChordSelectedPathPoints, handlesToTwentyFifthChordSelectedPathPoints, previewHandlesToTwentyFifthChordSelectedPathPoints, handlesToTwentySixthChordSelectedPathPoints, previewHandlesToTwentySixthChordSelectedPathPoints, handlesToTwentySeventhChordSelectedPathPoints, previewHandlesToTwentySeventhChordSelectedPathPoints, handlesToTwentyEighthChordSelectedPathPoints, previewHandlesToTwentyEighthChordSelectedPathPoints, handlesToTwentyNinthChordSelectedPathPoints, previewHandlesToTwentyNinthChordSelectedPathPoints, handlesToThirtiethChordSelectedPathPoints, previewHandlesToThirtiethChordSelectedPathPoints, handlesToThirtyFirstChordSelectedPathPoints, previewHandlesToThirtyFirstChordSelectedPathPoints, handlesToThirtySecondChordSelectedPathPoints, previewHandlesToThirtySecondChordSelectedPathPoints, handlesToThirtyThirdChordSelectedPathPoints, previewHandlesToThirtyThirdChordSelectedPathPoints, handlesToThirtyFourthChordSelectedPathPoints, previewHandlesToThirtyFourthChordSelectedPathPoints, handlesToThirtyFifthChordSelectedPathPoints, previewHandlesToThirtyFifthChordSelectedPathPoints, handlesToThirtySixthChordSelectedPathPoints, previewHandlesToThirtySixthChordSelectedPathPoints, handlesToThirtySeventhChordSelectedPathPoints, previewHandlesToThirtySeventhChordSelectedPathPoints, handlesToThirtyEighthChordSelectedPathPoints, previewHandlesToThirtyEighthChordSelectedPathPoints, handlesToThirtyNinthChordSelectedPathPoints, previewHandlesToThirtyNinthChordSelectedPathPoints, handlesToFortiethChordSelectedPathPoints, previewHandlesToFortiethChordSelectedPathPoints, handlesToFortyFirstChordSelectedPathPoints, previewHandlesToFortyFirstChordSelectedPathPoints, handlesToFortySecondChordSelectedPathPoints, previewHandlesToFortySecondChordSelectedPathPoints, handlesToFortyThirdChordSelectedPathPoints, previewHandlesToFortyThirdChordSelectedPathPoints, handlesToFortyFourthChordSelectedPathPoints, previewHandlesToFortyFourthChordSelectedPathPoints, handlesToFortyFifthChordSelectedPathPoints, previewHandlesToFortyFifthChordSelectedPathPoints, handlesToFortySixthChordSelectedPathPoints, previewHandlesToFortySixthChordSelectedPathPoints, handlesToFortySeventhChordSelectedPathPoints, previewHandlesToFortySeventhChordSelectedPathPoints, handlesToFortyEighthChordSelectedPathPoints, previewHandlesToFortyEighthChordSelectedPathPoints, handlesToFortyNinthChordSelectedPathPoints, previewHandlesToFortyNinthChordSelectedPathPoints, handlesToFiftiethChordSelectedPathPoints, previewHandlesToFiftiethChordSelectedPathPoints, handlesToFiftyFirstChordSelectedPathPoints, previewHandlesToFiftyFirstChordSelectedPathPoints, handlesToFiftySecondChordSelectedPathPoints, previewHandlesToFiftySecondChordSelectedPathPoints, handlesToFiftyThirdChordSelectedPathPoints, previewHandlesToFiftyThirdChordSelectedPathPoints, handlesToFiftyFourthChordSelectedPathPoints, previewHandlesToFiftyFourthChordSelectedPathPoints, handlesToFiftyFifthChordSelectedPathPoints, previewHandlesToFiftyFifthChordSelectedPathPoints, handlesToFiftySixthChordSelectedPathPoints, previewHandlesToFiftySixthChordSelectedPathPoints, handlesToFractionChordSelectedPathPoints, previewHandlesToFractionChordSelectedPathPoints, scaleSelectedPathPointHandlesByFactor, previewScaleSelectedPathPointHandlesByFactor, snapSelectedPathPointHandlesToAngle, previewSnapSelectedPathPointHandlesToAngle, setSelectedPathPointHandlesToLength, previewSetSelectedPathPointHandlesToLength, scaleSelectedPathPointsRadiusByFactor, previewScaleSelectedPathPointsRadiusByFactor, setSelectedPathPointsRadiusTo, previewSetSelectedPathPointsRadiusTo, offsetSelectedPathPointsPolarAngleBy, previewOffsetSelectedPathPointsPolarAngleBy, offsetSelectedPathPointsPolarRadiusBy, previewOffsetSelectedPathPointsPolarRadiusBy, setSelectedPathPointsPolarAngleTo, scaleSelectedPathPointsPolarAngleByFactor, previewScaleSelectedPathPointsPolarAngleByFactor, mirrorSelectedPathPointsPolarAngles, previewMirrorSelectedPathPointsPolarAngles, mirrorSelectedPathPointsPolarRadii, previewMirrorSelectedPathPointsPolarRadii, equalizeSelectedPathPointsPolarRadii, previewEqualizeSelectedPathPointsPolarRadii, snapSelectedPathPointsPolarRadiiTo, previewSnapSelectedPathPointsPolarRadiiTo, distributeSelectedPathPointsPolarRadii, previewDistributeSelectedPathPointsPolarRadii, distributeSelectedPathPointsPolarAngles, previewDistributeSelectedPathPointsPolarAngles, previewSetSelectedPathPointsPolarAngleTo, regularizeSelectedPathPointsOnCircle, previewRegularizeSelectedPathPointsOnCircle, spaceSelectedPathPointsPolarAnglesBy, previewSpaceSelectedPathPointsPolarAnglesBy, spaceSelectedPathPointsPolarRadiiBy, previewSpaceSelectedPathPointsPolarRadiiBy, spaceSelectedPathPointsPolarRadiiByFactor, previewSpaceSelectedPathPointsPolarRadiiByFactor, spaceSelectedPathPointsPolarAnglesByFactor, previewSpaceSelectedPathPointsPolarAnglesByFactor, spaceSelectedPathPointsPolarSpiralByFactors, previewSpaceSelectedPathPointsPolarSpiralByFactors, spaceSelectedPathPointsPolarArchimedeanBySteps, previewSpaceSelectedPathPointsPolarArchimedeanBySteps, spaceSelectedPathPointsPolarGoldenSpiral, previewSpaceSelectedPathPointsPolarGoldenSpiral } from "@/lib/design/path-actions";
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

function polarSelectionStats(node: PathNode, pointSel: { index: number; hole?: number | null }[] | null | undefined) {
  if (!pointSel || pointSel.length < 2) return null;
  const holes = new Set(pointSel.map((s) => s.hole ?? -1));
  if (holes.size !== 1) return null;
  const hole = pointSel[0]!.hole;
  const ring = hole == null ? node.points : (node.holes?.[hole] ?? []);
  if (ring.length < 2) return null;
  const coords = pointSel
    .map((s) => {
      const pt = ring[s.index];
      if (!pt) return null;
      return { x: pt.x, y: pt.y };
    })
    .filter((c): c is { x: number; y: number } => c != null);
  if (coords.length < 2) return null;
  const cx = coords.reduce((s, c) => s + c.x, 0) / coords.length;
  const cy = coords.reduce((s, c) => s + c.y, 0) / coords.length;
  const radii = coords.map((c) => Math.hypot(c.x - cx, c.y - cy));
  const angs = coords.map((c) => Math.atan2(c.y - cy, c.x - cx));
  const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;
  const minR = Math.min(...radii);
  const maxR = Math.max(...radii);
  // Circular mean for reference
  const sumSin = angs.reduce((s, a) => s + Math.sin(a), 0);
  const sumCos = angs.reduce((s, a) => s + Math.cos(a), 0);
  const meanAng = Math.atan2(sumSin, sumCos);
  // Angle span: difference between max and min after unwrapping relative to mean
  const rel = angs.map((a) => {
    let d = a - meanAng;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  });
  const minA = Math.min(...rel);
  const maxA = Math.max(...rel);
  const spanDeg = ((maxA - minA) * 180) / Math.PI;
  return {
    n: coords.length,
    meanR: Math.round(meanR),
    minR: Math.round(minR),
    maxR: Math.round(maxR),
    spanDeg: Math.round(spanDeg),
    meanAngDeg: Math.round((meanAng * 180) / Math.PI),
  };
}


export function PathInspector({ node }: { node: PathNode }) {
  const hit = useDesign((s) => s.pathEditHit);
  const pointSel = useDesign((s) => s.pathPointSelection);
  const [transformAngle, setTransformAngle] = useState(0);
  const [transformScale, setTransformScale] = useState(100);
  const [chordDivisor, setChordDivisor] = useState(3);
  const [handleScale, setHandleScale] = useState(() => {
    if (typeof window === "undefined") return 1;
    const v = Number(localStorage.getItem("voice-handle-scale"));
    return Number.isFinite(v) && v >= 0.05 && v <= 8 ? v : 1;
  });
  const [handleLength, setHandleLength] = useState(() => {
    if (typeof window === "undefined") return 20;
    const v = Number(localStorage.getItem("voice-handle-length"));
    return Number.isFinite(v) && v >= 0.5 && v <= 400 ? v : 20;
  });
  const [curvFactor, setCurvFactor] = useState(() => {
    if (typeof window === "undefined") return 1;
    const v = Number(localStorage.getItem("voice-curv-factor"));
    return Number.isFinite(v) && v >= 0.1 && v <= 4 ? v : 1;
  });
  const [angleCurvFactor, setAngleCurvFactor] = useState(() => {
    if (typeof window === "undefined") return 1;
    const v = Number(localStorage.getItem("voice-angle-curv-factor"));
    return Number.isFinite(v) && v >= 0.1 && v <= 4 ? v : 1;
  });
  const [handleSnapAngle, setHandleSnapAngle] = useState(() => {
    if (typeof window === "undefined") return 15;
    const v = Number(localStorage.getItem("voice-handle-snap-angle"));
    return Number.isFinite(v) && v >= 1 && v <= 90 ? v : 15;
  });
  const [polarSnapAngle, setPolarSnapAngle] = useState(() => {
    if (typeof window === "undefined") return 15;
    const v = Number(localStorage.getItem("voice-polar-snap-angle"));
    return Number.isFinite(v) && v >= 1 && v <= 90 ? v : 15;
  });
  const [polarRadiusSnap, setPolarRadiusSnap] = useState(() => {
    if (typeof window === "undefined") return 10;
    const v = Number(localStorage.getItem("voice-polar-radius-snap"));
    return Number.isFinite(v) && v >= 1 && v <= 200 ? v : 10;
  });
  const [polarRadiusScale, setPolarRadiusScale] = useState(() => {
    if (typeof window === "undefined") return 1;
    const v = Number(localStorage.getItem("voice-polar-radius-scale"));
    return Number.isFinite(v) && v >= 0.1 && v <= 4 ? v : 1;
  });
  const [polarRadius, setPolarRadius] = useState(() => {
    if (typeof window === "undefined") return 80;
    const v = Number(localStorage.getItem("voice-polar-radius"));
    return Number.isFinite(v) && v >= 1 && v <= 800 ? v : 80;
  });
  const [polarAngleOffset, setPolarAngleOffset] = useState(() => {
    if (typeof window === "undefined") return 15;
    const v = Number(localStorage.getItem("voice-polar-angle-offset"));
    return Number.isFinite(v) && v >= -180 && v <= 180 ? v : 15;
  });
  const [polarRadiusOffset, setPolarRadiusOffset] = useState(() => {
    if (typeof window === "undefined") return 20;
    const v = Number(localStorage.getItem("voice-polar-radius-offset"));
    return Number.isFinite(v) && v >= -200 && v <= 400 ? v : 20;
  });
  const [polarAngle, setPolarAngle] = useState(() => {
    if (typeof window === "undefined") return 0;
    const v = Number(localStorage.getItem("voice-polar-angle"));
    return Number.isFinite(v) && v >= -180 && v <= 180 ? v : 0;
  });
  const [polarAngleScale, setPolarAngleScale] = useState(() => {
    if (typeof window === "undefined") return 1;
    const v = Number(localStorage.getItem("voice-polar-angle-scale"));
    return Number.isFinite(v) && v >= 0.1 && v <= 4 ? v : 1;
  });
  const [polarAngleStep, setPolarAngleStep] = useState(() => {
    if (typeof window === "undefined") return 30;
    const v = Number(localStorage.getItem("voice-polar-angle-step"));
    return Number.isFinite(v) && v >= 1 && v <= 180 ? v : 30;
  });
  const [polarRadiusStep, setPolarRadiusStep] = useState(() => {
    if (typeof window === "undefined") return 10;
    const v = Number(localStorage.getItem("voice-polar-radius-step"));
    return Number.isFinite(v) && v >= 1 && v <= 200 ? v : 10;
  });
  const [polarRadiusFactor, setPolarRadiusFactor] = useState(() => {
    if (typeof window === "undefined") return 1.2;
    const v = Number(localStorage.getItem("voice-polar-radius-factor"));
    return Number.isFinite(v) && v >= 1.05 && v <= 2.5 ? v : 1.2;
  });
  const [polarAngleFactor, setPolarAngleFactor] = useState(() => {
    if (typeof window === "undefined") return 1.2;
    const v = Number(localStorage.getItem("voice-polar-angle-factor"));
    return Number.isFinite(v) && v >= 1.05 && v <= 2.5 ? v : 1.2;
  });
  const [openEqualize, setOpenEqualize] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("voice-polar-open-equalize") !== "0";
  });
  const [openLinear, setOpenLinear] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("voice-polar-open-linear") !== "0";
  });
  const [openGeometric, setOpenGeometric] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("voice-polar-open-geometric") !== "0";
  });
  const [openSpiral, setOpenSpiral] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("voice-polar-open-spiral") !== "0";
  });
  useEffect(() => {
    localStorage.setItem("voice-handle-scale", String(handleScale));
  }, [handleScale]);
  useEffect(() => {
    localStorage.setItem("voice-handle-length", String(handleLength));
  }, [handleLength]);
  useEffect(() => {
    localStorage.setItem("voice-curv-factor", String(curvFactor));
  }, [curvFactor]);
  useEffect(() => {
    localStorage.setItem("voice-angle-curv-factor", String(angleCurvFactor));
  }, [angleCurvFactor]);
  useEffect(() => {
    localStorage.setItem("voice-handle-snap-angle", String(handleSnapAngle));
  }, [handleSnapAngle]);
  useEffect(() => {
    localStorage.setItem("voice-polar-snap-angle", String(polarSnapAngle));
  }, [polarSnapAngle]);
  useEffect(() => {
    localStorage.setItem("voice-polar-radius-snap", String(polarRadiusSnap));
  }, [polarRadiusSnap]);
  useEffect(() => {
    localStorage.setItem("voice-polar-radius-scale", String(polarRadiusScale));
  }, [polarRadiusScale]);
  useEffect(() => {
    localStorage.setItem("voice-polar-radius", String(polarRadius));
  }, [polarRadius]);
  useEffect(() => {
    localStorage.setItem("voice-polar-angle-offset", String(polarAngleOffset));
  }, [polarAngleOffset]);
  useEffect(() => {
    localStorage.setItem("voice-polar-radius-offset", String(polarRadiusOffset));
  }, [polarRadiusOffset]);
  useEffect(() => {
    localStorage.setItem("voice-polar-angle", String(polarAngle));
  }, [polarAngle]);
  useEffect(() => {
    localStorage.setItem("voice-polar-angle-scale", String(polarAngleScale));
  }, [polarAngleScale]);
  useEffect(() => {
    localStorage.setItem("voice-polar-angle-step", String(polarAngleStep));
  }, [polarAngleStep]);
  useEffect(() => {
    localStorage.setItem("voice-polar-radius-step", String(polarRadiusStep));
  }, [polarRadiusStep]);
  useEffect(() => {
    localStorage.setItem("voice-polar-radius-factor", String(polarRadiusFactor));
  }, [polarRadiusFactor]);
  useEffect(() => {
    localStorage.setItem("voice-polar-angle-factor", String(polarAngleFactor));
  }, [polarAngleFactor]);
  useEffect(() => {
    localStorage.setItem("voice-polar-open-equalize", openEqualize ? "1" : "0");
  }, [openEqualize]);
  useEffect(() => {
    localStorage.setItem("voice-polar-open-linear", openLinear ? "1" : "0");
  }, [openLinear]);
  useEffect(() => {
    localStorage.setItem("voice-polar-open-geometric", openGeometric ? "1" : "0");
  }, [openGeometric]);
  useEffect(() => {
    localStorage.setItem("voice-polar-open-spiral", openSpiral ? "1" : "0");
  }, [openSpiral]);
  const outerActive = hit && hit.hole == null ? hit.index : -1;
  const holes = node.holes ?? [];

  const resetAllPolarControls = () => {
    setPolarSnapAngle(15);
    setPolarRadiusSnap(10);
    setPolarRadiusScale(1);
    setPolarRadius(80);
    setPolarAngleOffset(15);
    setPolarRadiusOffset(20);
    setPolarAngle(0);
    setPolarAngleScale(1);
    setPolarAngleStep(30);
    setPolarRadiusStep(10);
    setPolarRadiusFactor(1.2);
    setPolarAngleFactor(1.2);
    setStudioStatus("Reset all polar controls");
  };

  const expandAllPolarGroups = () => {
    setOpenEqualize(true);
    setOpenLinear(true);
    setOpenGeometric(true);
    setOpenSpiral(true);
    setStudioStatus("Expanded all polar groups");
  };

  const collapseAllPolarGroups = () => {
    setOpenEqualize(false);
    setOpenLinear(false);
    setOpenGeometric(false);
    setOpenSpiral(false);
    setStudioStatus("Collapsed all polar groups");
  };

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
          <>
          <div className="mt-2 flex items-center gap-1">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title="Reset all polar step, factor, scale, offset, snap, and absolute controls to their defaults"
              onClick={resetAllPolarControls}
            >
              Reset all
            </button>
            <button
              type="button"
              className="h-5 w-7 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Expand all polar groups (equalize, linear, geometric, spiral)"
              onClick={expandAllPolarGroups}
            >
              ▼
            </button>
            <button
              type="button"
              className="h-5 w-7 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Collapse all polar groups"
              onClick={collapseAllPolarGroups}
            >
              ▶
            </button>
          </div>
          {(() => {
            const stats = polarSelectionStats(node, pointSel);
            if (!stats) return null;
            return (
              <div
                className="mt-1.5 rounded-[6px] border border-phosphor/40 bg-black/40 px-1.5 py-1 font-mono text-[7px] leading-tight text-phosphor"
                title="Live polar readout for the current selection (same ring). Mean radius, angle span around circular mean, and radius span."
                aria-label="Polar selection readout"
              >
                <div className="tracking-[0.1em] uppercase text-ink-faint/80">Polar · {stats.n} pts</div>
                <div>mean r {stats.meanR}px · ∠ span {stats.spanDeg}° · r {stats.minR}–{stats.maxR}</div>
              </div>
            );
          })()}
          <button
            type="button"
            className="mt-2 mb-0.5 flex w-full items-center gap-1 text-[8px] uppercase tracking-wider text-ink-dim/70 font-mono hover:text-ink"
            onClick={() => setOpenEqualize((o) => !o)}
            aria-expanded={openEqualize}
          >
            <span className="text-[6px]">{openEqualize ? "▼" : "▶"}</span>
            Polar equalize & distribute
          </button>
          {openEqualize && (
          <>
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
          </>
        )}
        {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Equalize polar radii of selected points around their centroid to the mean radius (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the mean radius."
            onMouseEnter={() => previewEqualizeSelectedPathPointsPolarRadii()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); equalizeSelectedPathPointsPolarRadii(); }}
          >
            Equal polar radii
          </button>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarRadiusSnap}
              min={1}
              max={200}
              aria-label="polar radius snap pixels"
              onCommit={(n) => setPolarRadiusSnap(Math.max(1, Math.min(200, Math.round(n) || 10)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar radius snap to 10px"
              onClick={() => setPolarRadiusSnap(10)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Snap polar radii of selected points to nearest ${polarRadiusSnap}px around their centroid (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSnapSelectedPathPointsPolarRadiiTo(polarRadiusSnap)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); snapSelectedPathPointsPolarRadiiTo(polarRadiusSnap); }}
            >
              Snap radii to {polarRadiusSnap}px
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <>
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title="Distribute polar radii of selected points from min to max around their centroid (angles preserved, sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range."
              onMouseEnter={() => previewDistributeSelectedPathPointsPolarRadii(false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); distributeSelectedPathPointsPolarRadii(false); }}
            >
              Distribute polar radii
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Distribute polar radii of selected points from max to min around their centroid (angles preserved, sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range."
              onMouseEnter={() => previewDistributeSelectedPathPointsPolarRadii(true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); distributeSelectedPathPointsPolarRadii(true); }}
            >
              Rev
            </button>
          </div>
          </>
          )}
          <button
            type="button"
            className="mt-2 mb-0.5 flex w-full items-center gap-1 text-[8px] uppercase tracking-wider text-ink-dim/70 font-mono hover:text-ink"
            onClick={() => setOpenLinear((o) => !o)}
            aria-expanded={openLinear}
          >
            <span className="text-[6px]">{openLinear ? "▼" : "▶"}</span>
            Linear polar spacing
          </button>
          {openLinear && (
          <>
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={polarRadiusStep}
              min={1}
              max={200}
              aria-label="polar radius step pixels"
              onCommit={(n) => setPolarRadiusStep(Math.max(1, Math.min(200, Math.round(n) || 10)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar radius step to 10px"
              onClick={() => setPolarRadiusStep(10)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space polar radii of selected points by ${polarRadiusStep}px around their centroid, starting from the current minimum radius (angles preserved, sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarRadiiBy(polarRadiusStep, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarRadiiBy(polarRadiusStep, false); }}
            >
              Space radii by {polarRadiusStep}px
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space polar radii of selected points by ${polarRadiusStep}px in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarRadiiBy(polarRadiusStep, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarRadiiBy(polarRadiusStep, true); }}
            >
              Rev
            </button>
          </div>
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={polarAngleStep}
              min={1}
              max={180}
              aria-label="polar angle step degrees"
              onCommit={(n) => setPolarAngleStep(Math.max(1, Math.min(180, Math.round(n) || 30)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar angle step to 30°"
              onClick={() => setPolarAngleStep(30)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space polar angles of selected points by ${polarAngleStep}° around their centroid, starting from the current minimum angle (radii preserved, sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarAnglesBy(polarAngleStep, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarAnglesBy(polarAngleStep, false); }}
            >
              Space angles by {polarAngleStep}°
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space polar angles of selected points by ${polarAngleStep}° in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarAnglesBy(polarAngleStep, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarAnglesBy(polarAngleStep, true); }}
            >
              Rev
            </button>
          </div>
          </>
          )}
          <button
            type="button"
            className="mt-2 mb-0.5 flex w-full items-center gap-1 text-[8px] uppercase tracking-wider text-ink-dim/70 font-mono hover:text-ink"
            onClick={() => setOpenGeometric((o) => !o)}
            aria-expanded={openGeometric}
          >
            <span className="text-[6px]">{openGeometric ? "▼" : "▶"}</span>
            Geometric polar spacing
          </button>
          {openGeometric && (
          <>
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={polarRadiusFactor}
              min={1.05}
              max={2.5}
              
              aria-label="polar radius geometric factor"
              onCommit={(n) => setPolarRadiusFactor(Math.max(1.05, Math.min(2.5, Math.round(n * 100) / 100 || 1.2)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar radius factor to ×1.2"
              onClick={() => setPolarRadiusFactor(1.2)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space polar radii of selected points by ×${polarRadiusFactor.toFixed(2)} around their centroid (angles preserved, sorted by angle, geometric). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarRadiiByFactor(polarRadiusFactor, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarRadiiByFactor(polarRadiusFactor, false); }}
            >
              Space radii ×{polarRadiusFactor.toFixed(2)}
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space polar radii of selected points by ×${polarRadiusFactor.toFixed(2)} in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarRadiiByFactor(polarRadiusFactor, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarRadiiByFactor(polarRadiusFactor, true); }}
            >
              Rev
            </button>
          </div>
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={polarAngleFactor}
              min={1.05}
              max={2.5}
              aria-label="polar angle geometric factor"
              onCommit={(n) => setPolarAngleFactor(Math.max(1.05, Math.min(2.5, Math.round(n * 100) / 100 || 1.2)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar angle factor to ×1.2"
              onClick={() => setPolarAngleFactor(1.2)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space polar angles of selected points by ×${polarAngleFactor.toFixed(2)} around their centroid (radii preserved, sorted by angle, geometric). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarAnglesByFactor(polarAngleFactor, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarAnglesByFactor(polarAngleFactor, false); }}
            >
              Space angles ×{polarAngleFactor.toFixed(2)}
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space polar angles of selected points by ×${polarAngleFactor.toFixed(2)} in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarAnglesByFactor(polarAngleFactor, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarAnglesByFactor(polarAngleFactor, true); }}
            >
              Rev
            </button>
          </div>
          </>
          )}
          <button
            type="button"
            className="mt-2 mb-0.5 flex w-full items-center gap-1 text-[8px] uppercase tracking-wider text-ink-dim/70 font-mono hover:text-ink"
            onClick={() => setOpenSpiral((o) => !o)}
            aria-expanded={openSpiral}
          >
            <span className="text-[6px]">{openSpiral ? "▼" : "▶"}</span>
            Spiral spacing
          </button>
          {openSpiral && (
          <>
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space selected points on a logarithmic spiral by ×${polarAngleFactor.toFixed(2)} angles and ×${polarRadiusFactor.toFixed(2)} radii around their centroid (sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports angle/radius ranges.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarSpiralByFactors(polarAngleFactor, polarRadiusFactor, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarSpiralByFactors(polarAngleFactor, polarRadiusFactor, false); }}
            >
              Log spiral ×{polarAngleFactor.toFixed(2)}/×{polarRadiusFactor.toFixed(2)}
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space selected points on a logarithmic spiral by ×${polarAngleFactor.toFixed(2)}/×${polarRadiusFactor.toFixed(2)} in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarSpiralByFactors(polarAngleFactor, polarRadiusFactor, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarSpiralByFactors(polarAngleFactor, polarRadiusFactor, true); }}
            >
              Rev
            </button>
          </div>

          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space selected points on an Archimedean spiral by +${polarAngleStep}° angles and +${polarRadiusStep}px radii around their centroid (sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports angle/radius ranges.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarArchimedeanBySteps(polarAngleStep, polarRadiusStep, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarArchimedeanBySteps(polarAngleStep, polarRadiusStep, false); }}
            >
              Arch spiral +{polarAngleStep}°/+{polarRadiusStep}px
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space selected points on an Archimedean spiral by +${polarAngleStep}°/+${polarRadiusStep}px in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarArchimedeanBySteps(polarAngleStep, polarRadiusStep, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarArchimedeanBySteps(polarAngleStep, polarRadiusStep, true); }}
            >
              Rev
            </button>
          </div>
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Space selected points on a golden spiral by +${polarAngleStep}° angles and ×φ≈1.618 radii around their centroid (sorted by angle, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports angle/radius ranges.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarGoldenSpiral(polarAngleStep, false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarGoldenSpiral(polarAngleStep, false); }}
            >
              Golden spiral +{polarAngleStep}°/×φ≈1.618
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title={`Space selected points on a golden spiral by +${polarAngleStep}°/×φ≈1.618 in reverse around their centroid. Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSpaceSelectedPathPointsPolarGoldenSpiral(polarAngleStep, true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); spaceSelectedPathPointsPolarGoldenSpiral(polarAngleStep, true); }}
            >
              Rev
            </button>
          </div>
          </>
          )}

          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title="Distribute polar angles of selected points from min to max around their centroid (radii preserved, sorted by radius, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range."
              onMouseEnter={() => previewDistributeSelectedPathPointsPolarAngles(false)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); distributeSelectedPathPointsPolarAngles(false); }}
            >
              Distribute polar angles
            </button>
            <button
              type="button"
              className="h-5 w-8 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Distribute polar angles of selected points from max to min around their centroid (radii preserved, sorted by radius, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the range."
              onMouseEnter={() => previewDistributeSelectedPathPointsPolarAngles(true)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); distributeSelectedPathPointsPolarAngles(true); }}
            >
              Rev
            </button>
          </div>

          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Regularize selected points to a perfect circle: mean radius + evenly spaced angles over 360° around their centroid (same ring). Relative handles travel with anchors. Hover shows phosphor ghosts and reports the radius."
            onMouseEnter={() => previewRegularizeSelectedPathPointsOnCircle()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); regularizeSelectedPathPointsOnCircle(); }}
          >
            Regularize on circle
          </button>
          </>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={polarSnapAngle}
              min={1}
              max={90}
              aria-label="polar snap angle degrees"
              onCommit={(n) => setPolarSnapAngle(Math.max(1, Math.min(90, Math.round(n) || 15)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar snap angle to 15°"
              onClick={() => setPolarSnapAngle(15)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Snap polar angles of selected points to nearest ${polarSnapAngle}° around their centroid, preserving individual radii (same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSnapSelectedPathPointsPolarAnglesTo(polarSnapAngle)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); snapSelectedPathPointsPolarAnglesTo(polarSnapAngle); }}
            >
              Snap polar to {polarSnapAngle}°
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarRadiusScale}
              min={0.1}
              max={4}
              aria-label="polar radius scale factor"
              onCommit={(n) => setPolarRadiusScale(Math.max(0.1, Math.min(4, Number(n) || 1)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar radius scale to ×1.00"
              onClick={() => setPolarRadiusScale(1)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Scale polar radii of selected points around their centroid by ×${polarRadiusScale.toFixed(2)} (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewScaleSelectedPathPointsRadiusByFactor(polarRadiusScale)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); scaleSelectedPathPointsRadiusByFactor(polarRadiusScale); }}
            >
              Polar radius ×{polarRadiusScale.toFixed(2)}
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarAngleScale}
              min={0.1}
              max={4}
              aria-label="polar angle scale factor"
              onCommit={(n) => setPolarAngleScale(Math.max(0.1, Math.min(4, Number(n) || 1)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar angle scale to ×1.00"
              onClick={() => setPolarAngleScale(1)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Scale polar angles of selected points around their centroid by ×${polarAngleScale.toFixed(2)} (relative to mean angle, radii preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewScaleSelectedPathPointsPolarAngleByFactor(polarAngleScale)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); scaleSelectedPathPointsPolarAngleByFactor(polarAngleScale); }}
            >
              Polar angle ×{polarAngleScale.toFixed(2)}
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Mirror polar angles of selected points around their centroid across the circular mean angle (radii preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts."
            onMouseEnter={() => previewMirrorSelectedPathPointsPolarAngles()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); mirrorSelectedPathPointsPolarAngles(); }}
          >
            Mirror polar angles
          </button>
        )}
        {pointSel.length >= 2 && (
          <button
            type="button"
            className="mt-1 h-5 w-full rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
            title="Mirror polar radii of selected points around their centroid across the mean radius (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts."
            onMouseEnter={() => previewMirrorSelectedPathPointsPolarRadii()}
            onMouseLeave={() => clearPathPointAlignPreview()}
            onClick={() => { clearPathPointAlignPreview(); mirrorSelectedPathPointsPolarRadii(); }}
          >
            Mirror polar radii
          </button>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarRadius}
              min={1}
              max={800}
              aria-label="polar radius pixels"
              onCommit={(n) => setPolarRadius(Math.max(1, Math.min(800, Number(n) || 80)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar radius to 80px"
              onClick={() => setPolarRadius(80)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Set polar radii of selected points around their centroid to ${polarRadius.toFixed(1)}px (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSetSelectedPathPointsRadiusTo(polarRadius)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); setSelectedPathPointsRadiusTo(polarRadius); }}
            >
              Polar radius {polarRadius.toFixed(0)}px
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarAngleOffset}
              min={-180}
              max={180}
              aria-label="polar angle offset degrees"
              onCommit={(n) => setPolarAngleOffset(Math.max(-180, Math.min(180, Number(n) || 15)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar angle offset to 15°"
              onClick={() => setPolarAngleOffset(15)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Offset polar angles of selected points around their centroid by ${polarAngleOffset > 0 ? "+" : ""}${polarAngleOffset.toFixed(1)}° (radii preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewOffsetSelectedPathPointsPolarAngleBy(polarAngleOffset)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); offsetSelectedPathPointsPolarAngleBy(polarAngleOffset); }}
            >
              Polar angle {polarAngleOffset > 0 ? "+" : ""}{polarAngleOffset.toFixed(0)}°
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarRadiusOffset}
              min={-200}
              max={400}
              aria-label="polar radius offset pixels"
              onCommit={(n) => setPolarRadiusOffset(Math.max(-200, Math.min(400, Number(n) || 20)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar radius offset to +20px"
              onClick={() => setPolarRadiusOffset(20)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Offset polar radii of selected points around their centroid by ${polarRadiusOffset > 0 ? "+" : ""}${polarRadiusOffset.toFixed(1)}px (angles preserved, same ring). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewOffsetSelectedPathPointsPolarRadiusBy(polarRadiusOffset)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); offsetSelectedPathPointsPolarRadiusBy(polarRadiusOffset); }}
            >
              Polar radius {polarRadiusOffset > 0 ? "+" : ""}{polarRadiusOffset.toFixed(0)}px
            </button>
          </div>
        )}
        {pointSel.length >= 2 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={polarAngle}
              min={-180}
              max={180}
              aria-label="polar angle degrees"
              onCommit={(n) => setPolarAngle(Math.max(-180, Math.min(180, Number(n) || 0)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset polar angle to 0°"
              onClick={() => setPolarAngle(0)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Set polar angles of selected points around their centroid to ${polarAngle > 0 ? "+" : ""}${polarAngle.toFixed(1)}° (radii preserved, same ray). Relative handles travel with anchors. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSetSelectedPathPointsPolarAngleTo(polarAngle)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); setSelectedPathPointsPolarAngleTo(polarAngle); }}
            >
              Polar angle {polarAngle > 0 ? "+" : ""}{polarAngle.toFixed(0)}°
            </button>
          </div>
        )}
        {pointSel.length >= 1 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={handleSnapAngle}
              min={1}
              max={90}
              aria-label="handle snap angle degrees"
              onCommit={(n) => setHandleSnapAngle(Math.max(1, Math.min(90, Math.round(n) || 15)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset handle snap angle to 15°"
              onClick={() => setHandleSnapAngle(15)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Snap angles of in/out handles of selected points to nearest ${handleSnapAngle}° (absolute direction), preserving lengths. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSnapSelectedPathPointHandlesToAngle(handleSnapAngle)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); snapSelectedPathPointHandlesToAngle(handleSnapAngle); }}
            >
              Snap handles to {handleSnapAngle}°
            </button>
          </div>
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
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-10"
              value={chordDivisor}
              min={1}
              max={200}
              aria-label="chord fraction divisor"
              onCommit={(n) => setChordDivisor(Math.max(1, Math.min(200, Math.round(n))))}
            />
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Set in/out handles of selected points to 1/${chordDivisor} the length of the adjacent chord (preserving directions). Creates handles in chord direction if missing. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewHandlesToFractionChordSelectedPathPoints(chordDivisor)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); handlesToFractionChordSelectedPathPoints(chordDivisor); }}
            >
              Handles to 1/{chordDivisor} chord
            </button>
          </div>
        )}
        {pointSel.length >= 1 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={handleScale}
              min={0.05}
              max={8}
              aria-label="handle scale factor"
              onCommit={(n) => setHandleScale(Math.max(0.05, Math.min(8, Number(n) || 1)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset handle scale to ×1.00"
              onClick={() => setHandleScale(1)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Scale in/out handle lengths of selected points by ×${handleScale.toFixed(2)} (directions preserved). Only existing handles are scaled. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewScaleSelectedPathPointHandlesByFactor(handleScale)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); scaleSelectedPathPointHandlesByFactor(handleScale); }}
            >
              Scale handles ×{handleScale.toFixed(2)}
            </button>
          </div>
        )}
        {pointSel.length >= 1 && (
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={handleLength}
              min={0.5}
              max={400}
              aria-label="handle absolute length"
              onCommit={(n) => setHandleLength(Math.max(0.5, Math.min(400, Number(n) || 20)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset absolute handle length to 20px"
              onClick={() => setHandleLength(20)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Set in/out handle lengths of selected points to ${handleLength.toFixed(1)}px (directions preserved). Only existing handles are resized. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewSetSelectedPathPointHandlesToLength(handleLength)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); setSelectedPathPointHandlesToLength(handleLength); }}
            >
              Handles to {handleLength.toFixed(1)}px
            </button>
          </div>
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
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={curvFactor}
              min={0.1}
              max={4}
              aria-label="curvature strength"
              onCommit={(n) => setCurvFactor(Math.max(0.1, Math.min(4, Number(n) || 1)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset curvature strength to ×1.00"
              onClick={() => setCurvFactor(1)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Set in/out handle lengths of selected points relative to local curvature ×${curvFactor.toFixed(2)} (sharper turns get shorter handles). Directions preserved when present. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewHandlesByCurvatureSelectedPathPoints(curvFactor)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); handlesByCurvatureSelectedPathPoints(curvFactor); }}
            >
              Handles by curvature ×{curvFactor.toFixed(2)}
            </button>
          </div>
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
          <div className="mt-1 flex items-center gap-1">
            <NumField
              className="field font-mono text-[8px] w-12"
              value={angleCurvFactor}
              min={0.1}
              max={4}
              aria-label="angle curvature strength"
              onCommit={(n) => setAngleCurvFactor(Math.max(0.1, Math.min(4, Number(n) || 1)))}
            />
            <button
              type="button"
              className="h-5 w-5 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink shrink-0"
              title="Reset angle-by-curvature strength to ×1.00"
              onClick={() => setAngleCurvFactor(1)}
            >
              ×
            </button>
            <button
              type="button"
              className="h-5 flex-1 rounded-[6px] border border-border text-[7px] text-ink-dim hover:border-phosphor hover:text-ink"
              title={`Blend in/out handle directions of selected points towards the local chord bisector with strength from local curvature ×${angleCurvFactor.toFixed(2)} (sharper turns pull harder). Lengths preserved when present. Smooth points re-mirror preferring the out arm. Hover shows phosphor ghosts.`}
              onMouseEnter={() => previewHandlesAngleByCurvatureSelectedPathPoints(angleCurvFactor)}
              onMouseLeave={() => clearPathPointAlignPreview()}
              onClick={() => { clearPathPointAlignPreview(); handlesAngleByCurvatureSelectedPathPoints(angleCurvFactor); }}
            >
              Angle by curvature ×{angleCurvFactor.toFixed(2)}
            </button>
          </div>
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
