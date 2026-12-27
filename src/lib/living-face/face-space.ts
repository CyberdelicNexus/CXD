// Where the insides of the six faces are, in the same space and through the
// same lens as the drawn cube, so the 3D layer lines up with it at every angle.

import { FACE_NORMALS, getRotationForFace, type CubeRotation } from "@/components/cxd/canvas/hypercube-geometry";

/** Distance from the eye to the cube's centre, as in projectPoint. */
export const EYE = 600;
/** Half the outer cube: the glass is this far from the centre. */
export const GLASS = 100;
/** How much of the glass stars use, leaving a margin inside the frame. */
const SPREAD = 90;

export type Vec3 = [number, number, number];

/** A place on a face: u right and v down as it is seen when opened, -1..1; d is how far behind the glass, 0..1. */
export interface FacePlace {
  /** Index in CUBE_FACES; -1 is the core. */
  face: number;
  u: number;
  v: number;
  d: number;
}

/** Row-major 4×4 from cube space to camera space (x right, y up, z towards the eye). */
export function cameraMatrix({ x, y }: CubeRotation): number[] {
  const rx = (x * Math.PI) / 180;
  const ry = (y * Math.PI) / 180;
  const [sx, cx, sy, cy] = [Math.sin(rx), Math.cos(rx), Math.sin(ry), Math.cos(ry)];
  return [cy, sx * sy, cx * sy, 0, 0, -cx, sx, 0, sy, -sx * cy, -cx * cy, 0, 0, 0, 0, 1];
}

/** Each face's own right, down and outward directions, as they read when it is opened. */
const BASES = FACE_NORMALS.map((_, i) => {
  const m = cameraMatrix(getRotationForFace(i)).map((n) => Math.round(n));
  return {
    right: [m[0], m[1], m[2]] as Vec3,
    down: [-m[4], -m[5], -m[6]] as Vec3,
    out: [m[8], m[9], m[10]] as Vec3,
  };
});

/**
 * A place on a face in cube space. Closed, the face is a shallow case between
 * the glass and the core. Open, it is a window: things go far back, and spread
 * as they do so each stays where it was seen from the front.
 */
export function starPosition({ face, u, v, d }: FacePlace, open: number): Vec3 {
  if (face < 0) return [0, 0, 0];
  const depth = 6 + d * (44 + open * 190);
  const spread = SPREAD * (1 + (open * depth) / (EYE - GLASS));
  const { right, down, out } = BASES[face];
  return [0, 1, 2].map((i) => right[i] * u * spread + down[i] * v * spread + out[i] * (GLASS - depth)) as Vec3;
}

/** 1 when a face looks straight at the eye, 0 or less when turned away. */
export function faceFacing(face: number, rotation: CubeRotation): number {
  const m = cameraMatrix(rotation);
  const { out } = BASES[face];
  return m[8] * out[0] + m[9] * out[1] + m[10] * out[2];
}

/**
 * Where, on the frame of an open face, the way to another face is. Neighbours
 * sit on the edge the two really share; the opposite face takes a corner.
 */
export function wayTo(from: number, to: number): { u: number; v: number } {
  const n = FACE_NORMALS[to];
  const along = (axis: Vec3) => axis[0] * n[0] + axis[1] * n[1] + axis[2] * n[2];
  const [u, v] = [along(BASES[from].right), along(BASES[from].down)];
  return u === 0 && v === 0 ? { u: 0.92, v: -0.92 } : { u: u * 0.98, v: v * 0.98 };
}
