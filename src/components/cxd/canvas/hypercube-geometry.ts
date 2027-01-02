import type { CXDSectionId } from "@/types/cxd-schema";

// Visual constants
export const EDGE_COLOR = "#c8c8dc";
export const STRUT_COLOR = "#ffa03c";

// Face Identity System - Domain Tints
// Each face has a unique persistent tint that communicates domain identity
// Hue is domain-specific and never reused
export interface FaceIdentity {
  id: CXDSectionId;
  label: string;
  shortLabel: string;
  index: number;
  rotationToFront: { x: number; y: number };
  shortcut: string;
  // Identity properties
  tint: {
    hue: number; // Primary domain color (0-360)
    satBase: number; // Base saturation
    lightBase: number; // Base lightness
  };
  glyph: string; // SVG path data for symbolic icon
  semanticRole: string; // What this domain does
}

// Glyph definitions - simple symbolic shapes
export const GLYPHS = {
  // Reality Planes - Layered squares (stacked realities)
  reality: "M15,8 L25,8 L25,18 L15,18 Z M18,11 L28,11 L28,21 L18,21 Z",
  // Sensory Domains - Wave pattern (sensory input)
  sensory: "M10,20 Q15,15 20,20 T30,20 M10,24 Q15,19 20,24 T30,24",
  // Presence - Eye shape (awareness/being)
  presence:
    "M20,15 Q12,20 20,25 Q28,20 20,15 M20,20 m-2,0 a2,2 0 1,0 4,0 a2,2 0 1,0 -4,0",
  // State Mapping - Filled circle (momentary state)
  state: "M20,20 m-8,0 a8,8 0 1,0 16,0 a8,8 0 1,0 -16,0",
  // Trait Mapping - Diamond lattice (enduring structure)
  trait: "M20,12 L28,20 L20,28 L12,20 Z M16,20 L20,16 L24,20 L20,24 Z",
  // Meaning Architecture - Spiral (narrative/meaning)
  meaning: "M20,20 Q20,15 23,15 Q26,15 26,18 Q26,22 22,22 Q17,22 17,18",
  // Core - Concentric circles (center/essence)
  core: "M20,20 m-3,0 a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0 M20,20 m-6,0 a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0",
};

// Face configuration with identity system
export interface CubeFace extends FaceIdentity { }

export const CUBE_FACES: CubeFace[] = [
  {
    id: "realityPlanes" as CXDSectionId,
    label: "Reality Planes",
    shortLabel: "Reality",
    index: 0,
    rotationToFront: { x: 0, y: 180 },
    shortcut: "1",
    tint: { hue: 280, satBase: 35, lightBase: 28 }, // Purple - technical/digital
    glyph: GLYPHS.reality,
    semanticRole: "Technical substrate",
  },
  {
    id: "sensoryDomains" as CXDSectionId,
    label: "Sensory Domains",
    shortLabel: "Sensory",
    index: 1,
    rotationToFront: { x: 0, y: 90 },
    shortcut: "2",
    tint: { hue: 45, satBase: 40, lightBase: 30 }, // Amber - warm/physical
    glyph: GLYPHS.sensory,
    semanticRole: "Embodied input",
  },
  {
    id: "presence" as CXDSectionId,
    label: "Presence Types",
    shortLabel: "Presence",
    index: 2,
    rotationToFront: { x: 0, y: 0 },
    shortcut: "3",
    tint: { hue: 195, satBase: 45, lightBase: 32 }, // Cyan - awareness
    glyph: GLYPHS.presence,
    semanticRole: "Quality of being",
  },
  {
    id: "stateMapping" as CXDSectionId,
    label: "State Mapping",
    shortLabel: "States",
    index: 3,
    rotationToFront: { x: 0, y: -90 },
    shortcut: "4",
    tint: { hue: 160, satBase: 40, lightBase: 28 }, // Teal - transient
    glyph: GLYPHS.state,
    semanticRole: "Momentary condition",
  },
  {
    id: "traitMapping" as CXDSectionId,
    label: "Trait Mapping",
    shortLabel: "Traits",
    index: 4,
    rotationToFront: { x: 90, y: 0 },
    shortcut: "5",
    tint: { hue: 260, satBase: 38, lightBase: 30 }, // Violet - enduring
    glyph: GLYPHS.trait,
    semanticRole: "Lasting structure",
  },
  {
    id: "contextAndMeaning" as CXDSectionId,
    label: "Meaning Architecture",
    shortLabel: "Meaning",
    index: 5,
    rotationToFront: { x: -90, y: 0 },
    shortcut: "6",
    tint: { hue: 320, satBase: 42, lightBase: 32 }, // Magenta - narrative
    glyph: GLYPHS.meaning,
    semanticRole: "Story & context",
  },
];

// Split a two-word face label so it wraps onto two lines when drawn on a face
// ("State Mapping" -> ["State", "Mapping"]). Longer labels split near the middle.
export function splitLabelTwoLines(label: string): [string, string] {
  const words = label.trim().split(/\s+/);
  if (words.length <= 1) return [label, ""];
  if (words.length === 2) return [words[0], words[1]];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

export function normalizeAngle(angle: number): number {
  while (angle > 180) angle -= 360;
  while (angle < -180) angle += 360;
  return angle;
}

export function clampRotationX(x: number): number {
  return Math.max(-85, Math.min(85, x));
}

// Outward unit normals per CUBE_FACES index, in the cube's local space.
// 0 Reality (Z+), 1 Sensory (X+), 2 Presence (Z-), 3 States (X-), 4 Traits (Y-), 5 Meaning (Y+)
export const FACE_NORMALS: [number, number, number][] = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 0, -1],
  [-1, 0, 0],
  [0, -1, 0],
  [0, 1, 0],
];

// Which face is nearest the camera at this rotation?
// Derived from project3D: z2 = -x·sin(ry) + (y·sin(rx) + z·cos(rx))·cos(ry),
// and NEGATIVE z2 is toward the viewer (scale = p/(p+z2)). The front face is
// therefore the one whose rotated normal has the most negative z2 — computed
// from the same math as the projection, so it can never drift out of sync.
export function getFrontFaceFromRotation(rotX: number, rotY: number): number {
  const rx = (rotX * Math.PI) / 180;
  const ry = (rotY * Math.PI) / 180;
  let best = 0;
  let bestZ = Infinity;
  for (let i = 0; i < FACE_NORMALS.length; i++) {
    const [x, y, z] = FACE_NORMALS[i];
    const z2 = -x * Math.sin(ry) + (y * Math.sin(rx) + z * Math.cos(rx)) * Math.cos(ry);
    if (z2 < bestZ) {
      bestZ = z2;
      best = i;
    }
  }
  return best;
}

// Rotation that brings a face NEAREST the camera (its normal to z2 = -1).
// NOTE: the previous table was inverted relative to the projection (it sent
// the chosen face to the BACK) — invisible with the old symmetric wireframe,
// obvious once faces got depth-correct shading.
export function getRotationForFace(faceIndex: number): { x: number; y: number } {
  switch (faceIndex) {
    case 0:
      return { x: 0, y: 180 }; // Reality (Z+) — turn around to face viewer
    case 1:
      return { x: 0, y: 90 }; // Sensory (X+)
    case 2:
      return { x: 0, y: 0 }; // Presence (Z-) — already toward viewer at rest
    case 3:
      return { x: 0, y: -90 }; // States (X-)
    case 4:
      return { x: 90, y: 0 }; // Traits (Y-)
    case 5:
      return { x: -90, y: 0 }; // Meaning (Y+)
    default:
      return { x: 0, y: 0 };
  }
}

// Outer-corner indices for each cube face, indexed by CUBE_FACES order.
// Single source of truth for both depth-sorting and polygon construction.
// Corners: 0-3 back (z-), 4-7 front (z+); see outerCorners definition.
export const FACE_CORNER_INDICES: number[][] = [
  [4, 5, 6, 7], // 0 Reality Planes — Front  (Z+)
  [1, 5, 6, 2], // 1 Sensory Domains — Right (X+)
  [0, 1, 2, 3], // 2 Presence — Back        (Z-)
  [0, 3, 7, 4], // 3 States — Left          (X-)
  [0, 1, 5, 4], // 4 Traits — Top           (Y-)
  [3, 2, 6, 7], // 5 Meaning — Bottom       (Y+)
];

// ─── Geometric Resonance ────────────────────────────────────────────────
// The 12 cube edges as outer-corner index pairs. This is the single source of
// truth the render loop maps over, so edge idx aligns with EDGE_ADJACENT_FACES.
export const CUBE_EDGE_CORNERS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0], // back face (Z-)
  [4, 5], [5, 6], [6, 7], [7, 4], // front face (Z+)
  [0, 4], [1, 5], [2, 6], [3, 7], // connecting edges
];

// Each edge IS the relationship between its two adjacent faces. Derived from
// FACE_CORNER_INDICES (the two faces whose quad contains BOTH endpoints) so it
// can never drift from the geometry. Values are CUBE_FACES indices.
export const EDGE_ADJACENT_FACES: [number, number][] = CUBE_EDGE_CORNERS.map(([a, b]) => {
  const faces = FACE_CORNER_INDICES.reduce<number[]>((acc, corners, faceIndex) => {
    if (corners.includes(a) && corners.includes(b)) acc.push(faceIndex);
    return acc;
  }, []);
  return [faces[0], faces[1]] as [number, number];
});

// Rotation that centers an EDGE toward the camera: the bisector of its two
// faces' normals is sent to z2 = -1 (the same "toward viewer" convention as
// getFrontFaceFromRotation), so both adjacent faces angle toward the camera
// like an opened book. Solved from project3D's rotation order (X then Y):
//   y1 = y·cos(rx) - z·sin(rx)
//   z2 = -x·sin(ry) + (y·sin(rx) + z·cos(rx))·cos(ry)
// Every edge bisector has exactly two non-zero components, giving three cases.
// Where two solutions exist we pick the one that keeps the cube upright
// (|pitch| <= 90) and, when the geometry allows, the edge vertical on screen.
export function getRotationForEdge(edgeIndex: number): { x: number; y: number } {
  const [fa, fb] = EDGE_ADJACENT_FACES[edgeIndex];
  const na = FACE_NORMALS[fa];
  const nb = FACE_NORMALS[fb];
  let bx = na[0] + nb[0];
  let by = na[1] + nb[1];
  let bz = na[2] + nb[2];
  const len = Math.hypot(bx, by, bz) || 1;
  bx /= len;
  by /= len;
  bz /= len;
  const EPS = 1e-6;
  const deg = (r: number) => (r * 180) / Math.PI;

  if (Math.abs(by) < EPS) {
    // Edge runs along Y (already vertical): pure yaw centers it front.
    return { x: 0, y: 90 + deg(Math.atan2(bz, bx)) };
  }
  if (Math.abs(bz) < EPS) {
    // Edge runs along Z: pitching to ±90 stands it vertical, then yaw centers it.
    const rx = by < 0 ? 90 : -90;
    const z1 = by * Math.sin((rx * Math.PI) / 180); // rotated bisector z before yaw
    return { x: rx, y: 90 + deg(Math.atan2(z1, bx)) };
  }
  // Edge runs along X (stays horizontal): pure pitch brings it front. If that
  // pitch exceeds 90 the cube would read upside down, so take the equivalent
  // solution pitched back inside ±90 with a 180 yaw.
  const rx = deg(Math.atan2(-by, -bz));
  if (Math.abs(rx) <= 90 + EPS) return { x: rx, y: 0 };
  return { x: normalizeAngle(rx - 180), y: 180 };
}

// Circular mean of two hues (degrees) — a blended tint that doesn't wrap ugly
// across the 360→0 seam (e.g. amber 45 + magenta 320 blends through red, not cyan).
export function blendHue(a: number, b: number): number {
  const ra = (a * Math.PI) / 180;
  const rb = (b * Math.PI) / 180;
  const x = Math.cos(ra) + Math.cos(rb);
  const y = Math.sin(ra) + Math.sin(rb);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

// ─── Rotation store ─────────────────────────────────────────────────────
// Rotation changes on every animation frame, so it lives outside React state:
// only the scene subscribes. Putting it in the Map view's state re-rendered the
// chat, rails and panels 60 times a second.
export interface CubeRotation { x: number; y: number }

export interface RotationStore {
  get: () => CubeRotation;
  set: (next: CubeRotation) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createRotationStore(initial: CubeRotation): RotationStore {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (next) => {
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// The cube's resting tilt when nothing is selected.
export const REST_ROTATION: CubeRotation = { x: -25, y: -35 };

export const OUTER_SIZE = 200;
export const INNER_SIZE = 80;

export interface ProjectedPoint { x: number; y: number; z: number }

/** Project a cube-space point to the 800×800 SVG. Rotates about X, then Y. */
export function projectPoint([x, y, z]: number[], rotation: CubeRotation): ProjectedPoint {
  const rx = (rotation.x * Math.PI) / 180;
  const ry = (rotation.y * Math.PI) / 180;
  const y1 = y * Math.cos(rx) - z * Math.sin(rx);
  const z1 = y * Math.sin(rx) + z * Math.cos(rx);
  const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
  const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
  const perspective = 600;
  const scale = perspective / (perspective + z2);
  return { x: 400 + x2 * scale, y: 400 + y1 * scale, z: z2 };
}

export function projectCorners(size: number, rotation: CubeRotation): ProjectedPoint[] {
  const half = size / 2;
  return [
    [-half, -half, -half],
    [half, -half, -half],
    [half, half, -half],
    [-half, half, -half],
    [-half, -half, half],
    [half, -half, half],
    [half, half, half],
    [-half, half, half],
  ].map((point) => projectPoint(point, rotation));
}

/** Is a face turned towards the eye, which stands 600 in front of the cube's centre? */
function facesEye(faceIndex: number, rotation: CubeRotation): boolean {
  const { z } = projectPoint(FACE_NORMALS[faceIndex], rotation);
  return -600 * z > OUTER_SIZE / 2;
}

export type CubeHit = { kind: "face"; face: number } | { kind: "edge"; edge: number };

/** What is under a point of the 800×800 drawing: an edge within `reach`, else a face, else nothing. */
export function hitCube(rotation: CubeRotation, x: number, y: number, reach: number): CubeHit | null {
  const corners = projectCorners(OUTER_SIZE, rotation);
  const towards = CUBE_FACES.map((_, i) => facesEye(i, rotation));
  let edge = -1;
  let nearest = reach;
  CUBE_EDGE_CORNERS.forEach(([i, j], idx) => {
    if (!EDGE_ADJACENT_FACES[idx].some((f) => towards[f])) return;
    const [a, b] = [corners[i], corners[j]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const length = dx * dx + dy * dy;
    const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length));
    const distance = Math.hypot(a.x + along * dx - x, a.y + along * dy - y);
    if (distance < nearest) {
      nearest = distance;
      edge = idx;
    }
  });
  if (edge !== -1) return { kind: "edge", edge };
  // Faces turned to the eye never overlap, so the first to hold the point is the one.
  const face = CUBE_FACES.findIndex((_, f) => {
    if (!towards[f]) return false;
    const quad = FACE_CORNER_INDICES[f].map((i) => corners[i]);
    const sides = quad.map((a, i) => {
      const b = quad[(i + 1) % 4];
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    });
    return sides.every((s) => s >= 0) || sides.every((s) => s <= 0);
  });
  return face === -1 ? null : { kind: "face", face };
}

/** An edge of the cube read as the relationship between its two faces. */
export interface EdgeResonance {
  faceA: number;
  faceB: number;
  count: number;
  hue: number;
}
