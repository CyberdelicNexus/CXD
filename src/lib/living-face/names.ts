// Where each star's name goes, so that names never sit on each other.

export type NameSide = "below" | "above" | "right" | "left";

export interface NameBox {
  id: string;
  /** The star, from the middle of the cube, in screen pixels. */
  x: number;
  y: number;
  /** Size of the name. */
  w: number;
  h: number;
  /** Room to leave around the star itself. */
  gap: number;
}

interface Box { l: number; t: number; r: number; b: number }

const SIDES: NameSide[] = ["below", "above", "right", "left"];
/** Below is where names are looked for; the sides are for when it is crowded. */
const LIKING: Record<NameSide, number> = { below: 0, above: 60, right: 240, left: 240 };
/** Moving costs something, so a name doesn't jump about while stars drift. */
const STAY = 160;

export function nameOffset(side: NameSide, { w, h, gap }: Pick<NameBox, "w" | "h" | "gap">): { x: number; y: number } {
  if (side === "below") return { x: 0, y: gap + h / 2 };
  if (side === "above") return { x: 0, y: -gap - h / 2 };
  return { x: (side === "right" ? 1 : -1) * (gap + w / 2), y: 0 };
}

const boxAt = (n: NameBox, side: NameSide): Box => {
  const o = nameOffset(side, n);
  return { l: n.x + o.x - n.w / 2, r: n.x + o.x + n.w / 2, t: n.y + o.y - n.h / 2, b: n.y + o.y + n.h / 2 };
};
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

/**
 * A side for each name. Earlier names choose first; `before` holds the sides
 * they have now, and `half` is how far from the middle a name may reach.
 */
export function placeNames(names: NameBox[], half: number, before?: ReadonlyMap<string, NameSide>): Map<string, NameSide> {
  const placed = new Map<string, NameSide>();
  const taken = new Map<string, Box>();
  const dots = names.map((n) => ({ id: n.id, l: n.x - 8, r: n.x + 8, t: n.y - 8, b: n.y + 8 }));
  // Going round again lets an early name make room for a later one.
  for (let round = 0; round < 3; round++) {
    for (const n of names) {
      taken.delete(n.id);
      let best: NameSide = "below";
      let least = Infinity;
      for (const side of SIDES) {
        const box = boxAt(n, side);
        const over = Math.max(0, -half - box.l) + Math.max(0, box.r - half) + Math.max(0, -half - box.t) + Math.max(0, box.b - half);
        let cost = LIKING[side] + over * 40;
        if (before?.has(n.id) && before.get(n.id) !== side) cost += STAY;
        taken.forEach((t) => { cost += shared(t, box) * 8; });
        dots.forEach((d) => { if (d.id !== n.id) cost += shared(d, box) * 3; });
        if (cost < least) [best, least] = [side, cost];
      }
      placed.set(n.id, best);
      taken.set(n.id, boxAt(n, best));
    }
  }
  return placed;
}
