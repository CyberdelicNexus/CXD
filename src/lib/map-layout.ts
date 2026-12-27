// Where things sit on the Map, worked out from the space there is. The chat
// docks right and the insights drawer left; the cube takes what is between.

/** The insights drawer is w-80, and the face rail stands beside it. */
const DRAWER_WIDTH = 320;
const RAIL_WIDTH = 64;
const EDGE = 16;
/** On-screen width of the 800px drawing's cube at scale 1, turned to face the camera. */
export const CUBE_SIZE = 240;
/** Room the turn arrows need on each side of the cube. */
const ARROW_ROOM = 48;
/** Under the cube: its name, the tagged elements row and the stage bar. */
const UNDER_CUBE = 168;

export interface WorkLayout {
  /** false when there is no room left for the cube beside the chat. */
  roomy: boolean;
  chatWidth: number;
  railLeft: number;
  /** Free strip between the rail and the chat. */
  left: number;
  right: number;
  cube: { scale: number; x: string; y: string };
}

/** A face, the core or the assistant is open. */
export function workLayout(width: number, height: number, insightsOpen: boolean): WorkLayout {
  const railLeft = insightsOpen ? DRAWER_WIDTH + EDGE : 12;
  const left = railLeft + RAIL_WIDTH;
  const phone = width < 768;
  const chatWidth = phone
    ? Math.max(width - (12 + RAIL_WIDTH) - EDGE, 240)
    : Math.min(Math.max(Math.round(width * 0.32), 360), 480);
  const right = width - chatWidth - EDGE * 2;
  const freeWidth = right - left;
  const freeHeight = height - UNDER_CUBE - EDGE;
  const fit = Math.min(freeWidth, freeHeight) - ARROW_ROOM * 2;
  const roomy = !phone && freeWidth >= 220;
  return {
    roomy,
    chatWidth,
    railLeft,
    left,
    right,
    cube: {
      scale: Math.round(Math.min(Math.max(fit / CUBE_SIZE, 0.45), 2.2) * 100) / 100,
      x: `${Math.round((left + right) / 2)}px`,
      y: `${Math.round(EDGE + Math.max(freeHeight, 0) / 2)}px`,
    },
  };
}

/** Nothing open: the cube is as large as the space between the buttons above and the next step below allows. */
export function defaultCubeScale(height: number): number {
  return Math.round(Math.min(Math.max((height - 220) / 300, 0.7), 1.6) * 100) / 100;
}
