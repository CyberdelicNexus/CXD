// Where the inside of the Meaning face is, in the same space and through the
// same lens as the drawn cube, so the 3D layer lines up with it at every angle.

import type { CubeRotation } from "@/components/cxd/canvas/hypercube-geometry";

/** Distance from the eye to the cube's centre, as in projectPoint. */
export const EYE = 600;
/** Half the outer cube: the glass is this far from the centre. */
export const GLASS = 100;
/** How much of the glass stars use, leaving a margin inside the frame. */
const SPREAD = 90;

/** Row-major 4×4 from cube space to camera space (x right, y up, z towards the eye). */
export function cameraMatrix({ x, y }: CubeRotation): number[] {
  const rx = (x * Math.PI) / 180;
  const ry = (y * Math.PI) / 180;
  const [sx, cx, sy, cy] = [Math.sin(rx), Math.cos(rx), Math.sin(ry), Math.cos(ry)];
  return [cy, sx * sy, cx * sy, 0, 0, -cx, sx, 0, sy, -sx * cy, -cx * cy, 0, 0, 0, 0, 1];
}

/**
 * A place on the Meaning face (Y+) in cube space. Closed, the face is a shallow
 * case between the glass and the core. Open, it is a window: things go far back,
 * and spread as they do so each stays where it was seen from the front.
 */
export function starPosition({ u, v, d }: { u: number; v: number; d: number }, open: number): [number, number, number] {
  const depth = 6 + d * (44 + open * 190);
  const spread = SPREAD * (1 + (open * depth) / (EYE - GLASS));
  return [u * spread, GLASS - depth, v * spread];
}

/** 1 when the Meaning face looks straight at the eye, 0 or less when turned away. */
export function meaningFacing({ x, y }: CubeRotation): number {
  return -Math.sin((x * Math.PI) / 180) * Math.cos((y * Math.PI) / 180);
}
