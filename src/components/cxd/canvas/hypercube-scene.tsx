"use client";

// The cube itself: everything that changes on each frame of rotation, and
// nothing else. It subscribes to the rotation store so a turning cube never
// re-renders the Map view around it.

import React, { useMemo, useSyncExternalStore } from "react";
import type { FaceIntensity } from "@/utils/diagnostic-engine";
import {
  CUBE_EDGE_CORNERS,
  CUBE_FACES,
  EDGE_ADJACENT_FACES,
  EDGE_COLOR,
  FACE_CORNER_INDICES,
  FACE_NORMALS,
  INNER_SIZE,
  OUTER_SIZE,
  STRUT_COLOR,
  getFrontFaceFromRotation,
  projectCorners,
  splitLabelTwoLines,
  type EdgeResonance,
  type RotationStore,
} from "./hypercube-geometry";

export interface FaceVisual extends FaceIntensity {
  glowIntensity: number;
  glowPattern: "stable" | "pulsing" | "fractured";
}

/** How a scored face glows. Purely presentational; the score comes from the engine. */
export function toFaceVisual(intensity: FaceIntensity, faceId: string): FaceVisual {
  const { completion, coherence } = intensity;
  const glowIntensity =
    completion === 0
      ? 0.1
      : completion < 0.5
        ? 0.2 + completion * 0.3
        : coherence > 0.7
          ? 0.5 + completion * 0.3
          : 0.3 + completion * 0.2;
  // More than four reality planes is overload, not progress.
  const overloaded = faceId === "realityPlanes" && completion > 4 / 7 && coherence < 0.7;
  return {
    ...intensity,
    glowIntensity,
    glowPattern: overloaded ? "fractured" : intensity.state === "emerging" ? "pulsing" : "stable",
  };
}

interface HypercubeSceneProps {
  rotationStore: RotationStore;
  position: { scale: number; x: string; y: string };
  dockMs: number;
  interactionMode: "default" | "explore";
  previewFace: number | null;
  focusedFaceIndex: number | null;
  isCoreSelected: boolean;
  selectedEdgeIndex: number | null;
  resonance: { edges: EdgeResonance[]; maxCount: number };
  faceVisuals: Record<string, FaceVisual>;
  /** Faces a pending proposal would change: outlined until it is applied or discarded. */
  litFaces: string[];
  /** The 3D layer is there: an open face's glass is clear so what is inside shows. */
  glass: boolean;
  onSelectEdge: (index: number) => void;
}

export const HypercubeScene = React.memo(function HypercubeScene({
  rotationStore,
  position: cubePosition,
  dockMs,
  interactionMode,
  previewFace,
  focusedFaceIndex,
  isCoreSelected,
  selectedEdgeIndex,
  resonance,
  faceVisuals,
  litFaces,
  glass,
  onSelectEdge: selectEdge,
}: HypercubeSceneProps) {
  const rotation = useSyncExternalStore(rotationStore.subscribe, rotationStore.get, rotationStore.get);
  const outerCorners = useMemo(() => projectCorners(OUTER_SIZE, rotation), [rotation]);
  const innerCorners = useMemo(() => projectCorners(INNER_SIZE, rotation), [rotation]);

  // Compute which face is actually facing front based on current rotation
  const currentFrontFaceIndex = useMemo(() => {
    const frontIndex = getFrontFaceFromRotation(rotation.x, rotation.y);
    return frontIndex;
  }, [rotation.x, rotation.y]);
  // Looking straight into that world: the frame inside the cube steps back.
  const lookingIn =
    glass &&
    (focusedFaceIndex === currentFrontFaceIndex || litFaces.includes(CUBE_FACES[currentFrontFaceIndex].id));

  // v3: perspective face labels drawn AS IF written on each cube face (not flat
  // billboards). For each face we derive an affine transform mapping the label's
  // local rect onto the face's projected quad (from the already-projected
  // corners), and fade the label out as the face normal turns away from the
  // camera (same normal-z convention as getFrontFaceFromRotation). Memoized per
  // frame here rather than inline so the six transforms are computed once.
  const perspectiveFaceLabels = useMemo(() => {
    if (interactionMode !== "explore" && previewFace === null) return [];
    const rx = (rotation.x * Math.PI) / 180;
    const ry = (rotation.y * Math.PI) / 180;
    const sinRx = Math.sin(rx), cosRx = Math.cos(rx);
    const sinRy = Math.sin(ry), cosRy = Math.cos(ry);

    return CUBE_FACES.map((face, faceIndex) => {
      // Face normal turned into camera space; NEGATIVE z2 points at the viewer.
      const [nx, ny, nz] = FACE_NORMALS[faceIndex];
      const z2 = -nx * sinRy + (ny * sinRx + nz * cosRx) * cosRy;
      const facing = -z2; // 1 = squarely facing the camera, <=0 = turned away
      // Fade from the edge of visibility; hide (and skip the mirrored text) once
      // the face has turned past the camera plane.
      const opacity = facing <= 0.12 ? 0 : Math.min(1, (facing - 0.12) / 0.55);
      if (opacity <= 0.02) {
        return { faceIndex, opacity: 0, transform: "", lines: ["", ""] as [string, string] };
      }

      const corners = FACE_CORNER_INDICES[faceIndex].map((i) => outerCorners[i]);
      const cx = (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4;
      const cy = (corners[0].y + corners[1].y + corners[2].y + corners[3].y) / 4;
      // The two in-plane axes of the projected quad, in screen space (each the
      // average of its two opposite edges so perspective skew stays centred):
      //   uH runs along the face's "width" edges, uV along its "height" edges.
      const uHx = (corners[1].x - corners[0].x + corners[2].x - corners[3].x) / 2;
      const uHy = (corners[1].y - corners[0].y + corners[2].y - corners[3].y) / 2;
      const uVx = (corners[3].x - corners[0].x + corners[2].x - corners[1].x) / 2;
      const uVy = (corners[3].y - corners[0].y + corners[2].y - corners[1].y) / 2;

      // Readability guarantee. Choose the label's local axes from the quad so the
      // text ALWAYS reads left-to-right, upright-ish, foreshortened with the face,
      // but never mirrored and never vertical:
      //  (a) baseline = whichever quad edge axis is closest to SCREEN-horizontal;
      //      if it points left, negate it so text advances rightward.
      const horizness = (vx: number, vy: number) =>
        Math.abs(vx) / (Math.hypot(vx, vy) || 1);
      let baseX: number, baseY: number, downX: number, downY: number;
      if (horizness(uHx, uHy) >= horizness(uVx, uVy)) {
        baseX = uHx; baseY = uHy; downX = uVx; downY = uVy;
      } else {
        baseX = uVx; baseY = uVy; downX = uHx; downY = uHy;
      }
      if (baseX < 0) { baseX = -baseX; baseY = -baseY; }
      //  (b) down = the OTHER axis; point it down the screen (positive y). Then, if
      //      the resulting basis is mirrored (negative determinant), negate down so
      //      the transform is a proper (non-reflected) frame.
      if (downY < 0) { downX = -downX; downY = -downY; }
      if (baseX * downY - baseY * downX < 0) { downX = -downX; downY = -downY; }

      // matrix(a b c d e f): local (x,y) -> (a·x + c·y + e, b·x + d·y + f). Dividing
      // both axes by OUTER_SIZE makes local units track the face's own (unprojected)
      // extent, so the label foreshortens exactly with the plane.
      const a = baseX / OUTER_SIZE;
      const b = baseY / OUTER_SIZE;
      const c = downX / OUTER_SIZE;
      const d = downY / OUTER_SIZE;
      const transform = `matrix(${a} ${b} ${c} ${d} ${cx} ${cy})`;
      return {
        faceIndex,
        opacity,
        transform,
        lines: splitLabelTwoLines(face.label),
      };
    })
      .filter((l) => l.opacity > 0.02)
      // Hover preview labels only the face being previewed.
      .filter((l) => interactionMode === "explore" || l.faceIndex === previewFace);
  }, [interactionMode, previewFace, outerCorners, rotation.x, rotation.y]);

  return (
    <svg
      className="absolute"
      style={{
        left: cubePosition.x,
        top: cubePosition.y,
        transform: `translate(-50%, -50%) scale(${cubePosition.scale})`,
        // Premium easeOutQuint dock — fast to settle, no jarring stop
        transition:
          ["left", "top", "transform"]
            .map((prop) => `${prop} ${dockMs}ms cubic-bezier(0.55,0,0.2,1)`)
            .join(", "),
        width: "800px",
        height: "800px",
        // Filter halos (edge glow, vertex sparks) extend past the 800×800
        // box; without this the glow gets a hard clipped seam at the bounds.
        overflow: "visible",
      }}
      viewBox="0 0 800 800"
    >
      <defs>
        {/* Glow filters for different states */}
        <filter id="glow-stable">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="glow-pulsing">
          <feGaussianBlur stdDeviation="3" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="glow-fractured">
          {/* Simplified - no noise texture, just a slightly stronger glow */}
          <feGaussianBlur stdDeviation="3.5" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Layered bloom — soft halo + tight core. Kept deliberately gentle:
            the v1 halo (stdDeviation 10) read as overpowering in playtests. */}
        <filter id="glow-bloom" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" result="halo" />
          <feGaussianBlur stdDeviation="2" result="core" />
          <feMerge>
            <feMergeNode in="halo" />
            <feMergeNode in="core" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* The corner sparks are a few pixels wide, so a halo that size needs far
            more room than the bloom above or it is cut off as a square. */}
        <filter id="glow-vertex" x="-300%" y="-300%" width="700%" height="700%">
          <feGaussianBlur stdDeviation="5" result="halo" />
          <feGaussianBlur stdDeviation="2" result="core" />
          <feMerge>
            <feMergeNode in="halo" />
            <feMergeNode in="core" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Per-face glass gradients — light falls from the top, deepening toward the base */}
        {CUBE_FACES.map((face, i) => {
          const { hue, satBase, lightBase } = face.tint;
          return (
            <linearGradient key={`fg-${i}`} id={`faceGrad-${i}`} x1="0" y1="0" x2="0.15" y2="1">
              <stop offset="0%" stopColor={`hsl(${hue} ${satBase + 18}% ${lightBase + 24}%)`} stopOpacity="0.95" />
              <stop offset="52%" stopColor={`hsl(${hue} ${satBase + 6}% ${lightBase}%)`} stopOpacity="0.82" />
              <stop offset="100%" stopColor={`hsl(${hue} ${satBase}% ${Math.max(6, lightBase - 14)}%)`} stopOpacity="0.92" />
            </linearGradient>
          );
        })}

        {/* Geometric Resonance: per-edge gradients that blend the two
            adjacent faces' tints along the edge (userSpaceOnUse follows the
            projected endpoints, so the blend rotates with the cube). */}
        {interactionMode === "explore" &&
          resonance.edges.map((edge, idx) => {
            if (edge.count <= 0) return null;
            const [ci, cj] = CUBE_EDGE_CORNERS[idx];
            const a = CUBE_FACES[edge.faceA].tint;
            const b = CUBE_FACES[edge.faceB].tint;
            return (
              <linearGradient
                key={`edgeGrad-${idx}`}
                id={`edgeGrad-${idx}`}
                gradientUnits="userSpaceOnUse"
                x1={outerCorners[ci].x}
                y1={outerCorners[ci].y}
                x2={outerCorners[cj].x}
                y2={outerCorners[cj].y}
              >
                <stop offset="0%" stopColor={`hsl(${a.hue} ${a.satBase + 30}% ${a.lightBase + 38}%)`} />
                <stop offset="100%" stopColor={`hsl(${b.hue} ${b.satBase + 30}% ${b.lightBase + 38}%)`} />
              </linearGradient>
            );
          })}

        {/* Specular sheen — a soft top-left highlight that reads as glass */}
        <radialGradient id="specular-glass" cx="30%" cy="20%" r="75%">
          <stop offset="0%" stopColor="hsl(0 0% 100%)" stopOpacity="0.30" />
          <stop offset="42%" stopColor="hsl(0 0% 100%)" stopOpacity="0.06" />
          <stop offset="100%" stopColor="hsl(0 0% 100%)" stopOpacity="0" />
        </radialGradient>

        {/* Vertex spark gradient */}
        <radialGradient id="vertex-spark" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="hsl(280 90% 92%)" stopOpacity="1" />
          <stop offset="60%" stopColor="hsl(275 80% 72%)" stopOpacity="0.5" />
          <stop offset="100%" stopColor="hsl(270 70% 60%)" stopOpacity="0" />
        </radialGradient>

        {/* Animation for pulsing glow */}
        <style>
          {`
          @keyframes pulse-glow {
            0%, 100% { opacity: 0.6; }
            50% { opacity: 1; }
          }
          .glow-pulsing {
            animation: pulse-glow 2.5s ease-in-out infinite;
          }
          @keyframes vertex-twinkle {
            0%, 100% { opacity: 0.55; }
            50% { opacity: 0.95; }
          }
          .vertex-twinkle {
            animation: vertex-twinkle 3.4s ease-in-out infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .glow-pulsing, .vertex-twinkle { animation: none; }
          }
        `}
        </style>
      </defs>

      {/* Outer cube edges */}
      {CUBE_EDGE_CORNERS.map(([i, j], idx) => {
        // Calculate face color based on edge orientation
        const midPoint = {
          x: (outerCorners[i].x + outerCorners[j].x) / 2,
          y: (outerCorners[i].y + outerCorners[j].y) / 2,
          z: (outerCorners[i].z + outerCorners[j].z) / 2,
        };

        // Determine which face this edge belongs to (approximate)
        let faceHue = 270; // Default purple
        if (midPoint.z > 50)
          faceHue = 280; // Front face - Reality Planes
        else if (midPoint.z < -50)
          faceHue = 160; // Back face - State Mapping
        else if (midPoint.x > 50)
          faceHue = 45; // Right face - Sensory Domains
        else if (midPoint.x < -50)
          faceHue = 260; // Left face - Trait Mapping
        else if (midPoint.y < -50)
          faceHue = 320; // Top face - Meaning Architecture
        else if (midPoint.y > 50) faceHue = 195; // Bottom face - Presence

        // ── Geometric Resonance overlay (Explore mode only) ──
        // The edge's stroke encodes the relationship between its two faces:
        //  • resonance > 0 → glows in the blended tint, thicker/brighter with count
        //  • resonance = 0 but both faces populated → faint dashed "unexamined
        //    relationship" hint
        //  • either face empty → plain wireframe (unchanged)
        const exploring = interactionMode === "explore";
        const edge = resonance.edges[idx];
        const isSelectedEdge = exploring && selectedEdgeIndex === idx;

        // Defaults preserve the original wireframe appearance.
        let stroke = `hsl(${faceHue} 30% 50%)`;
        let strokeWidth = 2.5;
        let dash: string | undefined = undefined;
        let filterId = "glow-stable";
        // An edge is as present as the more developed of its two faces.
        const developed = Math.max(
          ...EDGE_ADJACENT_FACES[idx].map((f) => faceVisuals[CUBE_FACES[f].id].completion),
        );
        let opacity =
          exploring && focusedFaceIndex !== null ? 0.4 : developed === 0 ? 0.28 : 0.5 + developed * 0.4;
        if (!exploring && developed === 0) {
          strokeWidth = 1.5;
          dash = "4 8";
        }

        if (exploring && edge) {
          if (edge.count > 0) {
            const ratio =
              resonance.maxCount > 0 ? edge.count / resonance.maxCount : 0;
            stroke = `url(#edgeGrad-${idx})`;
            // Restrained ramp — v1 (3 + 4.5·ratio at 0.95 opacity) bloomed
            // too hard; the edge should read, not shout.
            strokeWidth = 2.5 + ratio * 3;
            opacity = 0.45 + ratio * 0.3;
            filterId = "glow-bloom";
          } else if (edge.bothNonEmpty) {
            stroke = `hsl(${Math.round(edge.hue)} 55% 62%)`;
            strokeWidth = 2;
            dash = "3 7";
            opacity = 0.32;
          }
        }
        if (isSelectedEdge) {
          opacity = 1;
          strokeWidth += 2;
          filterId = "glow-bloom";
        }

        return (
          <g key={`outer-${idx}`}>
            <line
              x1={outerCorners[i].x}
              y1={outerCorners[i].y}
              x2={outerCorners[j].x}
              y2={outerCorners[j].y}
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeDasharray={dash}
              strokeLinecap="round"
              filter={`url(#${filterId})`}
              opacity={opacity}
              style={{
                transition:
                  "opacity 0.5s ease, stroke-width 0.3s ease",
              }}
            />
            {exploring && (
              // Invisible fat hit-target so the thin edge is easy to click.
              <line
                x1={outerCorners[i].x}
                y1={outerCorners[i].y}
                x2={outerCorners[j].x}
                y2={outerCorners[j].y}
                stroke="transparent"
                strokeWidth={16}
                strokeLinecap="round"
                style={{ cursor: "pointer", pointerEvents: "stroke" }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectEdge(idx);
                }}
              />
            )}
          </g>
        );
      })}

      {/* Inner cube edges - always visible, glow electric purple when Core is selected, cyan when face is selected */}
      {CUBE_EDGE_CORNERS.map(([i, j], idx) => {
        const midPoint = {
          x: (innerCorners[i].x + innerCorners[j].x) / 2,
          y: (innerCorners[i].y + innerCorners[j].y) / 2,
          z: (innerCorners[i].z + innerCorners[j].z) / 2,
        };

        // When Core is selected, the inner cube carries a soft white glow
        // (the ONLY highlight in that state — no icon, no outer lighting).
        // When a face is selected, inner cube glows cyan (like the selection indicator)
        const hasFaceSelected = focusedFaceIndex !== null;
        const glowColor = isCoreSelected
          ? "hsl(0 0% 96%)"
          : hasFaceSelected
            ? "hsl(185 70% 55%)" // Cyan glow when any face is selected
            : undefined;

        let faceHue = 270;
        if (midPoint.z > 20) faceHue = 280;
        else if (midPoint.z < -20) faceHue = 160;
        else if (midPoint.x > 20) faceHue = 45;
        else if (midPoint.x < -20) faceHue = 260;
        else if (midPoint.y < -20) faceHue = 320;
        else if (midPoint.y > 20) faceHue = 195;

        // Make inner cube more visible in minimap mode or when face is selected
        const isMinimapMode =
          (focusedFaceIndex !== null || isCoreSelected) &&
          interactionMode === "default";

        // Enhanced visibility when a face is selected (shows inner cube outline)
        const isHighlighted = isCoreSelected || hasFaceSelected;

        return (
          <line
            key={`inner-${idx}`}
            x1={innerCorners[i].x}
            y1={innerCorners[i].y}
            x2={innerCorners[j].x}
            y2={innerCorners[j].y}
            stroke={glowColor || `hsl(${faceHue} 30% 50%)`}
            strokeWidth={isHighlighted ? "3" : "2.5"}
            strokeLinecap="round"
            filter={
              isCoreSelected ? "url(#glow-pulsing)" : "url(#glow-stable)"
            }
            // What meets at the core is drawn there, so its frame gives way to it.
            opacity={lookingIn ? 0.3 : glass && isCoreSelected ? 0.32 : isHighlighted ? 0.9 : isMinimapMode ? 0.8 : 0.7}
            style={{
              transition:
                "stroke 0.4s ease, stroke-width 0.4s ease, opacity 0.4s ease, filter 0.4s ease",
              filter: isHighlighted
                ? isCoreSelected
                  ? "drop-shadow(0 0 6px hsl(0 0% 100% / 0.55))"
                  : "drop-shadow(0 0 6px hsl(185 70% 50%))"
                : undefined,
            }}
          />
        );
      })}

      {/* Diagonal struts */}
      {outerCorners.map((outer, i) => (
        <line
          key={`strut-${i}`}
          x1={innerCorners[i].x}
          y1={innerCorners[i].y}
          x2={outer.x}
          y2={outer.y}
          stroke={STRUT_COLOR}
          strokeWidth="1.5"
          strokeLinecap="round"
          filter="url(#glow-stable)"
          opacity={
            interactionMode === "explore" && focusedFaceIndex !== null
              ? 0.3
              : lookingIn
                ? 0.16
                : 0.6
          }
          style={{ transition: "opacity 0.5s ease" }}
        />
      ))}

      {/* Glowing vertices — outer corners spark, nearer ones brighter */}
      {outerCorners.map((c, i) => {
        // Nearer corners (smaller z) read brighter; scale radius + opacity by depth
        const depth = Math.max(0, Math.min(1, 1 - (c.z + 200) / 400));
        const dim =
          interactionMode === "explore" && focusedFaceIndex !== null ? 0.45 : 1;
        return (
          <circle
            key={`vertex-${i}`}
            cx={c.x}
            cy={c.y}
            r={2 + depth * 2.4}
            fill="url(#vertex-spark)"
            opacity={(0.45 + depth * 0.5) * dim}
            filter="url(#glow-vertex)"
            className="vertex-twinkle"
            style={{ transition: "opacity 0.5s ease" }}
          />
        );
      })}

      {/* Core selection renders NO center glyph/dot — the soft white glow
          on the inner cube (above) is the whole highlight. */}

      {/* Face Planes with Identity System — depth-sorted (far first) for correct occlusion */}
      {FACE_CORNER_INDICES
        .map((idxs, faceIndex) => ({
          faceIndex,
          avgZ: idxs.reduce((s, i) => s + outerCorners[i].z, 0) / 4,
        }))
        .sort((a, b) => b.avgZ - a.avgZ)
        .map(({ faceIndex }) => {
          const face = CUBE_FACES[faceIndex];
          const intensity = faceVisuals[face.id];
          const { hue, satBase, lightBase } = face.tint;
          const isEmpty = intensity.completion === 0;
          const saturation = satBase + intensity.completion * 20;
          const lightness = lightBase + intensity.glowIntensity * 15;

          // A face is "front" if it's the one actually facing the camera
          const isFrontFace = currentFrontFaceIndex === faceIndex;
          // A face is "focused" if it's selected in the UI
          const isFocused = focusedFaceIndex === faceIndex;
          // Edge Resonance: both faces adjacent to the selected edge get a
          // subtle fill tint so the "opened book" reads as one relationship.
          const isEdgeAdjacent =
            interactionMode === "explore" &&
            selectedEdgeIndex !== null &&
            (EDGE_ADJACENT_FACES[selectedEdgeIndex][0] === faceIndex ||
              EDGE_ADJACENT_FACES[selectedEdgeIndex][1] === faceIndex);
          // Dim non-front faces when we have a focused face
          const isPreview = previewFace === faceIndex;
          const isLit = litFaces.includes(face.id);
          const isDimmed =
            (focusedFaceIndex !== null && !isFocused && !isFrontFace) ||
            (previewFace !== null && !isPreview && !isFrontFace);
          // In default mode with selection, only highlight the front-facing face
          // When Core is selected, no faces should be active/highlighted
          const isActive =
            !isCoreSelected && focusedFaceIndex !== null
              ? isFrontFace
              : isPreview && isFrontFace;

          // Corner indices for this face (shared with the depth sort above)
          const faceCorners = FACE_CORNER_INDICES[faceIndex].map((i) => outerCorners[i]);

          // Calculate face center
          const centerX = faceCorners.reduce((sum, c) => sum + c.x, 0) / 4;
          const centerY = faceCorners.reduce((sum, c) => sum + c.y, 0) / 4;
          const centerZ = faceCorners.reduce((sum, c) => sum + c.z, 0) / 4;

          // Create SVG path for face polygon
          const pathData =
            `M ${faceCorners[0].x} ${faceCorners[0].y} ` +
            faceCorners
              .slice(1)
              .map((c) => `L ${c.x} ${c.y}`)
              .join(" ") +
            " Z";

          const glowColor = `hsl(${hue} ${saturation + 10}% ${lightness + 15}%)`;

          // Glow filter based on pattern
          const filterUrl =
            intensity.glowPattern === "stable"
              ? "url(#glow-stable)"
              : intensity.glowPattern === "pulsing"
                ? "url(#glow-pulsing)"
                : "url(#glow-fractured)";

          // Depth: near faces (small centerZ) read solid & glassy, far faces fade.
          const depthFactor = Math.max(0.28, 1 - (centerZ + 200) / 400);
          const isGlass = glass && interactionMode === "default" && (isFocused || isLit);
          const faceOpacity = isGlass
            ? 0.12
            : isActive
            ? 0.52 // Active/front face — strongest
            : isLit
              ? 0.42 // Would change if the proposal is applied
            : isEdgeAdjacent
              ? 0.44 // Both faces of the selected edge — subtle shared tint
              : isCoreSelected
                ? 0.08 // Very dim when Core is selected — inner cube is the focus
                : isDimmed
                  ? 0.13 // Non-active when something is focused
                  : isEmpty
                    ? 0.03 // Nothing here yet: an outline waiting to be filled
                    : (0.16 + depthFactor * 0.3) * (0.7 + intensity.completion * 0.9);
          // Glass sheen needs glass: an empty face has none.
          // Specular sheen strength — CONTINUOUS (no thresholds) so nothing
          // pops on/off as the cube rotates. 0 on dim/core faces.
          const facingStrength = isCoreSelected || isDimmed || isGlass || (isEmpty && !isActive) ? 0 : Math.max(0, depthFactor - 0.45);
          const specularOpacity = facingStrength * 1.15;

          return (
            <g key={`face-${faceIndex}`}>
              {/* Glass gradient plane. Filter only toggles on the SELECTED face
                (a deliberate, one-off state change) — never on rotation, to
                avoid the flicker a per-frame threshold would cause. */}
              <path
                d={pathData}
                fill={`url(#faceGrad-${faceIndex})`}
                fillOpacity={faceOpacity}
                stroke={glowColor}
                strokeWidth={isLit ? "4" : isActive ? "3" : isEdgeAdjacent ? "2" : "1.25"}
                strokeOpacity={isActive || isLit ? 1 : isEdgeAdjacent ? 0.85 : isEmpty ? 0.15 : 0.6}
                // Dashed: proposed, not yet part of the design.
                strokeDasharray={isLit ? "14 8" : undefined}
                strokeLinejoin="round"
                filter={isLit ? "url(#glow-pulsing)" : isActive ? filterUrl : undefined}
                className={
                  isLit || (intensity.glowPattern === "pulsing" && isActive)
                    ? "glow-pulsing"
                    : ""
                }
                style={{
                  // Only transition selection-driven props. NOT fill-opacity —
                  // it updates every rotation frame; a transition there makes it
                  // lag/smear behind the turn. Let it track rotation exactly.
                  transition:
                    "stroke 0.4s ease, stroke-width 0.4s ease, stroke-opacity 0.4s ease",
                  pointerEvents: "none",
                }}
              />
              {/* Specular sheen — ALWAYS rendered (opacity may be 0) so it never
                mounts/unmounts mid-rotation. Sells the glass on front planes. */}
              <path
                d={pathData}
                fill="url(#specular-glass)"
                fillOpacity={specularOpacity}
                style={{ pointerEvents: "none", mixBlendMode: "screen" }}
              />
            </g>
          );
        })}

      {/* Explore mode: re-draw the FULL hypercube frame ON TOP of the
          (translucent) face planes so nothing gets occluded by the near
          face at any angle. Two parts, each covering every element so none
          can silently drop out:
            • all 12 inner-cube edges — including the 4 vertical connectors
              that otherwise wash out against the bright near-face center
            • all 8 inner→outer connecting struts, so the hypercube reads
              as one nested figure while the perspective labels are shown. */}
      {(interactionMode === "explore" || previewFace !== null || (litFaces.length > 0 && focusedFaceIndex === null && !lookingIn)) && (
        <g style={{ pointerEvents: "none" }}>
          {/* One filter on the group, not per line: a perfectly horizontal or
              vertical line (a face turned straight on) has a zero-size bounding
              box, which makes a per-line SVG filter drop it entirely. */}
          <g filter="url(#glow-stable)">
          {CUBE_EDGE_CORNERS.map(([i, j], idx) => (
            <line
              key={`inner-explore-${idx}`}
              x1={innerCorners[i].x}
              y1={innerCorners[i].y}
              x2={innerCorners[j].x}
              y2={innerCorners[j].y}
              stroke={EDGE_COLOR}
              strokeWidth={1.75}
              strokeLinecap="round"
              opacity={0.75}
            />
          ))}
          </g>
          {outerCorners.map((outer, i) => (
            <line
              key={`strut-explore-${i}`}
              x1={innerCorners[i].x}
              y1={innerCorners[i].y}
              x2={outer.x}
              y2={outer.y}
              stroke={STRUT_COLOR}
              strokeWidth={1.25}
              strokeLinecap="round"
              opacity={0.5}
              filter="url(#glow-stable)"
            />
          ))}
        </g>
      )}

      {/* v3 perspective face labels — the face name written ON each face
          (affine-mapped onto the projected quad), regular weight, no stroke,
          wrapped onto two lines, fading as the face turns from the camera. */}
      {perspectiveFaceLabels.map(({ faceIndex, opacity, transform, lines }) => {
        const face = CUBE_FACES[faceIndex];
        return (
          <text
            key={`face-label-${faceIndex}`}
            transform={transform}
            textAnchor="middle"
            fontSize={19}
            fontWeight={400}
            letterSpacing="0.01em"
            fill={`hsl(${face.tint.hue} 60% 90%)`}
            opacity={opacity}
            style={{
              pointerEvents: "none",
              userSelect: "none",
              fontFamily:
                "var(--font-poppins), 'Inter', system-ui, -apple-system, sans-serif",
            }}
          >
            <tspan x="0" dy="-0.1em">{lines[0]}</tspan>
            {lines[1] && (
              <tspan x="0" dy="1.05em">{lines[1]}</tspan>
            )}
          </text>
        );
      })}
    </svg>
  );
});
