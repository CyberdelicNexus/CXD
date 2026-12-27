// Meaning Architecture as a constellation. Every light stands for something in
// the project: World, Story and Magic are the three anchor stars, each tagged
// element is a star, and a line is a real connector or a real container. Pure:
// no drawing here, so what the face shows can be checked without a screen.

import { elementMatchesFace, type CanvasElement, type HypercubeFaceTag } from "@/types/canvas-elements";
import type { ContextAndMeaning, CXDProject } from "@/types/cxd-schema";
import { getElementTitle } from "@/utils/ai-context-aggregator";

const MEANING_TAG: HypercubeFaceTag = "Meaning Architecture";
/** More than this reads as noise at the size the face is drawn. */
export const MAX_ELEMENT_STARS = 48;
/** An anchor is fully lit once it says about this much. */
const ANCHOR_WORDS = 20;
const ELEMENT_WORDS = 40;

export type AnchorField = keyof ContextAndMeaning;

/** solid: in the design. ghost: proposed. changing: proposed to be rewritten. leaving: proposed for removal. */
export type StarPhase = "solid" | "ghost" | "changing" | "leaving";

export interface Star {
  id: string;
  kind: "anchor" | "element";
  field?: AnchorField;
  label: string;
  /** 0 = nothing written yet, 1 = fully formed. */
  weight: number;
  phase: StarPhase;
  /** Place on the face: u right, v down, both -1..1; d is how far behind the glass, 0..1. */
  u: number;
  v: number;
  d: number;
}

export interface StarLink {
  from: string;
  to: string;
  phase: StarPhase;
}

export interface Constellation {
  stars: Star[];
  links: StarLink[];
  /** Elements on the face that are not drawn. */
  hidden: number;
}

const ANCHORS: { field: AnchorField; label: string; u: number; v: number; d: number }[] = [
  { field: "story", label: "Story", u: 0, v: -0.52, d: 0.2 },
  { field: "world", label: "World", u: -0.52, v: 0.4, d: 0.4 },
  { field: "magic", label: "Magic", u: 0.52, v: 0.4, d: 0.3 },
];
export const anchorId = (field: AnchorField) => `anchor:${field}`;

const words = (text: unknown): number =>
  typeof text === "string" ? text.replace(/<[^>]*>/g, " ").trim().split(/\s+/).filter(Boolean).length : 0;

/** Repeatable numbers from an id, so a star is always in the same place. */
function seeded(id: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

type Place = { u: number; v: number; d: number };
const EDGE = 0.84;
const CANDIDATES = 24;

/** The roomiest of a few seeded spots. Elements placed earlier never move for later ones. */
function place(id: string, taken: Place[], near?: Place): Place {
  const next = seeded(id);
  let best: Place = { u: 0, v: 0, d: 0.5 };
  let bestGap = -1;
  for (let i = 0; i < CANDIDATES; i++) {
    let u: number;
    let v: number;
    if (near) {
      const angle = next() * Math.PI * 2;
      const reach = 0.16 + next() * 0.2;
      u = near.u + Math.cos(angle) * reach;
      v = near.v + Math.sin(angle) * reach;
    } else {
      u = (next() * 2 - 1) * EDGE;
      v = (next() * 2 - 1) * EDGE;
    }
    const d = 0.05 + next() * 0.9;
    if (Math.abs(u) > EDGE || Math.abs(v) > EDGE) continue;
    // The frame counts as a neighbour too, or the first few would all take corners.
    const wall = EDGE - Math.max(Math.abs(u), Math.abs(v)) + 0.1;
    const gap = taken.reduce((min, t) => Math.min(min, Math.hypot(t.u - u, t.v - v)), wall);
    if (gap > bestGap) {
      bestGap = gap;
      best = { u, v, d };
    }
  }
  return best;
}

interface FaceContent {
  elements: Map<string, CanvasElement>;
  links: Map<string, { from: string; to: string }>;
}

function readFace(project: CXDProject): FaceContent {
  const all = project.canvasLayout?.elements || [];
  const byId = new Map(all.map((el) => [el.id, el] as [string, CanvasElement]));
  const elements = new Map(
    all.filter((el) => elementMatchesFace(el, MEANING_TAG, byId)).map((el) => [el.id, el] as [string, CanvasElement]),
  );
  const links = new Map<string, { from: string; to: string }>();
  const join = (from: string, to: string) => {
    if (from !== to && elements.has(from) && elements.has(to)) links.set([from, to].sort().join("|"), { from, to });
  };
  for (const edge of project.canvasLayout?.edges || []) join(edge.fromNodeId, edge.toNodeId);
  elements.forEach((el) => el.containerId && join(el.containerId, el.id));
  return { elements, links };
}

/** What a reader would notice changing about an element. */
function gist(el: CanvasElement): string {
  const { content, noteTitle, noteBody, label, title } = el as unknown as Record<string, unknown>;
  return JSON.stringify([content, noteTitle, noteBody, label, title]);
}

const elementWeight = (el: CanvasElement): number => {
  const { content, noteTitle, noteBody, label } = el as unknown as Record<string, unknown>;
  return Math.min(1, 0.3 + (0.7 * (words(content) + words(noteTitle) + words(noteBody) + words(label))) / ELEMENT_WORDS);
};

/** The face as it is and, when a proposal is waiting, what applying it would do. */
export function buildConstellation(project: CXDProject, proposed?: CXDProject | null): Constellation {
  const now = readFace(project);
  const next = proposed ? readFace(proposed) : now;

  const stars: Star[] = ANCHORS.map(({ field, label, u, v, d }) => {
    const before = project.contextAndMeaning?.[field] || "";
    const after = proposed ? proposed.contextAndMeaning?.[field] || "" : before;
    return {
      id: anchorId(field),
      kind: "anchor",
      field,
      label,
      weight: Math.min(1, words(after) / ANCHOR_WORDS),
      phase: before === after ? "solid" : "changing",
      u,
      v,
      d,
    };
  });

  // What is proposed is why the designer is looking, so it is never the part left out.
  const added = Array.from(next.elements.values()).filter((el) => !now.elements.has(el.id)).slice(0, MAX_ELEMENT_STARS);
  const existing = Array.from(now.elements.values()).slice(0, MAX_ELEMENT_STARS - added.length);
  const placed = new Map<string, Place>();
  // Each anchor's name is written just under it; keep that strip free as well.
  const taken: Place[] = [
    ...stars,
    ...stars.flatMap((s) => [-0.32, 0, 0.32].map((aside) => ({ u: s.u + aside, v: s.v + 0.17, d: s.d }))),
  ];
  const queue = new Map([...existing, ...added].map((el) => [el.id, el] as [string, CanvasElement]));
  const settle = (el: CanvasElement) => {
    // Out of the queue first, so containers that hold each other can't loop.
    if (!queue.delete(el.id)) return;
    // A container goes before what it holds, which gathers round it. Otherwise
    // the project's own order: new elements join at the end and move nothing.
    const holder = el.containerId ? queue.get(el.containerId) : undefined;
    if (holder) settle(holder);
    const spot = place(el.id, taken, el.containerId ? placed.get(el.containerId) : undefined);
    placed.set(el.id, spot);
    taken.push(spot);
    const after = next.elements.get(el.id);
    const before = now.elements.get(el.id);
    const shown = after ?? el;
    stars.push({
      id: el.id,
      kind: "element",
      label: getElementTitle(shown),
      weight: elementWeight(shown),
      phase: !after ? "leaving" : !before ? "ghost" : gist(before) !== gist(after) ? "changing" : "solid",
      ...spot,
    });
  };
  Array.from(queue.values()).forEach(settle);

  const links: StarLink[] = [];
  const written = stars.filter((s) => s.kind === "anchor" && s.weight > 0);
  written.forEach((a, i) =>
    written.slice(i + 1).forEach((b) =>
      links.push({ from: a.id, to: b.id, phase: a.phase === "solid" && b.phase === "solid" ? "solid" : "ghost" }),
    ),
  );
  const drawn = new Set(placed.keys());
  new Map([...Array.from(now.links), ...Array.from(next.links)]).forEach((link, key) => {
    if (!drawn.has(link.from) || !drawn.has(link.to)) return;
    links.push({ ...link, phase: !next.links.has(key) ? "leaving" : !now.links.has(key) ? "ghost" : "solid" });
  });

  const total = new Set([...Array.from(now.elements.keys()), ...Array.from(next.elements.keys())]).size;
  return { stars, links, hidden: total - drawn.size };
}

/**
 * Which of these stars should carry their name above instead of below, so that
 * names shown together don't land on each other.
 */
export function namesAbove(named: Pick<Star, "id" | "u" | "v" | "kind">[]): Set<string> {
  const above = new Set<string>();
  const used: { u: number; v: number }[] = [];
  // Anchors keep their names underneath; the others fit in around them.
  for (const s of [...named].sort((a, b) => Number(b.kind === "anchor") - Number(a.kind === "anchor"))) {
    const crowding = (v: number) =>
      used.reduce((sum, o) => sum + Math.max(0, 1 - Math.abs(o.u - s.u) / 0.65) * Math.max(0, 1 - Math.abs(o.v - v) / 0.24), 0);
    const [below, over] = [s.v + 0.17, s.v - 0.17];
    const up = s.kind !== "anchor" && crowding(over) < crowding(below);
    if (up) above.add(s.id);
    used.push({ u: s.u, v: up ? over : below }, { u: s.u, v: s.v });
  }
  return above;
}

/** How brightly the core burns: the project's intention, 0..1. */
export function coreWeight(project: CXDProject): number {
  const { mainConcept, coreMessage } = (project.intentionCore || {}) as { mainConcept?: string; coreMessage?: string };
  return Math.min(1, (words(mainConcept) + words(coreMessage)) / ANCHOR_WORDS);
}
