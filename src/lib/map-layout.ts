// Where things sit on the Map, worked out from the space there is. The stages
// run along the top. With something open, the panel docks right and the
// insights drawer left; the cube takes what is between, with room to breathe.

/** The insights drawer is w-80, and the face rail stands beside it. */
const DRAWER_WIDTH = 320;
const RAIL_WIDTH = 64;
const EDGE = 16;
/** On-screen width of the 800px drawing's cube at scale 1, turned to face the camera. */
export const CUBE_SIZE = 240;
/** The same cube at any other angle never reaches further than this from its centre. */
export const CUBE_REACH = 160;
/** The row of stages along the top. */
export const OVER_CUBE = 76;
/** The named ways to the neighbouring faces, beside and above the open cube. */
const WAY_WIDTH = 74;
const WAY_HEIGHT = 40;
/** Under the open cube: its name and the row of buttons. */
const UNDER_CUBE = 124;
const PHONE = 768;

const round = (n: number) => Math.round(n * 100) / 100;
const between = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const panelWidth = (width: number) => between(Math.round(width * 0.32), 360, 480);

export interface WorkLayout {
  /** false when there is no room left for the cube beside the panel. */
  roomy: boolean;
  chatWidth: number;
  railLeft: number;
  /** Free strip between the rail and the panel. */
  left: number;
  right: number;
  cube: { scale: number; x: string; y: string };
}

/** A face, the core or the assistant is open. */
export function workLayout(width: number, height: number, insightsOpen: boolean): WorkLayout {
  const railLeft = insightsOpen ? DRAWER_WIDTH + EDGE : 12;
  const left = railLeft + RAIL_WIDTH;
  const phone = width < PHONE;
  const chatWidth = phone ? Math.max(width - (12 + RAIL_WIDTH) - EDGE, 240) : panelWidth(width);
  const right = width - chatWidth - EDGE * 2;
  const freeWidth = right - left;
  const freeHeight = Math.max(height - OVER_CUBE - UNDER_CUBE, 0);
  const fit = Math.min(freeWidth - WAY_WIDTH * 2, freeHeight - WAY_HEIGHT * 2);
  return {
    roomy: !phone && freeWidth >= 240,
    chatWidth,
    railLeft,
    left,
    right,
    cube: {
      scale: round(between(fit / CUBE_SIZE, 0.4, 2)),
      x: `${Math.round((left + right) / 2)}px`,
      y: `${Math.round(OVER_CUBE + freeHeight / 2)}px`,
    },
  };
}

/** Under the cube at home: suggestions and the box to ask in. */
const HELP_HEIGHT = 128;
/** On a phone the suggestions stack. */
const HELP_HEIGHT_PHONE = 176;
const PILL_WIDTH = 184;
const ICON_WIDTH = 48;
/** Air kept round the cube, on every side that has something in it. */
const AIR = 44;
const MAX_HOME_SCALE = 1.9;
/** How much of the height the cube may take. */
const HOME_SHARE = 0.74;

export interface HomeLayout {
  phone: boolean;
  /** Face pills show only their icons. */
  compact: boolean;
  railLeft: number;
  panelWidth: number;
  /** Width left of the panel when one is open. */
  free: number;
  cube: { scale: number; x: string; y: string };
  /** Beside the cube, for what a face or a stage has to say; null when it would not fit. */
  aside: { left: number; width: number } | null;
}

/** Nothing open but, perhaps, the panel about two faces. */
export function homeLayout(width: number, height: number, panelOpen: boolean): HomeLayout {
  const phone = width < PHONE;
  const panel = phone ? width - EDGE * 2 : panelWidth(width);
  const free = panelOpen && !phone ? width - panel - EDGE * 2 : width;
  const compact = free < 760;
  const rail = compact ? ICON_WIDTH : PILL_WIDTH;
  const freeHeight = height - OVER_CUBE - (phone ? HELP_HEIGHT_PHONE : HELP_HEIGHT);
  const scale = round(between(
    Math.min((freeHeight * HOME_SHARE) / (CUBE_REACH * 2), (free - EDGE * 2 - rail - AIR * 2) / (CUBE_REACH * 2)),
    0.5,
    MAX_HOME_SCALE,
  ));
  const half = CUBE_REACH * scale;
  // In the middle, unless the pills need it to move over.
  const x = Math.round(Math.max(free / 2, Math.min(EDGE + rail + AIR + half, free - half - 8)));
  const railLeft = Math.round(Math.max(phone ? 8 : EDGE, Math.min(x - half - AIR * 2.5 - rail, free * 0.16)));
  const asideLeft = Math.round(x + half + AIR);
  const asideWidth = Math.min(300, free - asideLeft - EDGE);
  return {
    phone,
    compact,
    railLeft,
    panelWidth: panel,
    free,
    cube: { scale, x: `${x}px`, y: `${Math.round(OVER_CUBE + freeHeight / 2)}px` },
    aside: asideWidth >= 220 ? { left: asideLeft, width: asideWidth } : null,
  };
}
