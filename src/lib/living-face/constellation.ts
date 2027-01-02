// The Hypercube as a constellation, in two layers so it never becomes a tangle:
// closed, the six faces and their core concepts around the core; open, one
// face with the canvas elements tagged to it. Every light stands for something
// in the project and every line for a relationship that is really there.
// Pure: no drawing here, so what the Map shows can be checked without a screen.

import {
  SECTION_TO_FACE_TAG, getEffectiveHypercubeTags, isFaceWindow,
  type CanvasElement, type HypercubeFaceTag,
} from "@/types/canvas-elements";
import { PRESENCE_TYPES, REALITY_PLANES, SENSORY_DOMAINS, STATE_QUADRANTS, TRAIT_QUADRANTS, type CXDProject } from "@/types/cxd-schema";
import { readFramingValue } from "@/lib/framing/framing-fields";
import { elementTypeName } from "@/lib/ai/assistant-tags";
import { getElementBody } from "@/utils/ai-context-aggregator";
import { CUBE_FACES } from "@/components/cxd/canvas/hypercube-geometry";
import { coreMoved, coreText } from "./core-link";
import { elementName } from "./element-says";
import { pairKey } from "./face-pairs";
import { wayTo, type FacePlace } from "./face-space";

/** Past this many, what a container holds is folded into it. */
export const FOLD_AT = 28;
/** Still more than this reads as noise at the size the face is drawn. */
export const MAX_ELEMENT_STARS = 40;
/** A written answer is fully lit once it says about this much. */
const CONCEPT_WORDS = 20;
const ELEMENT_WORDS = 40;

export const CORE_ID = "core";
export const conceptId = (path: string) => `concept:${path}`;
export const faceId = (face: number) => `face:${face}`;

/** solid: in the design. ghost: proposed. changing: proposed to be rewritten. leaving: proposed for removal. */
export type StarPhase = "solid" | "ghost" | "changing" | "leaving";

/** concept: a Framing answer. element: on the canvas. face: one of the six. */
export type StarKind = "core" | "face" | "concept" | "element";

/**
 * How an element stands to the core. none: nothing leads there. linked: a tag,
 * connector or container does. held: the designer has said why. moved: they had,
 * and the core has changed since.
 */
export type Bond = "none" | "linked" | "held" | "moved";

export interface Star extends FacePlace {
  id: string;
  kind: StarKind;
  label: string;
  /** What it is, in a word: "Card", "Text", "Face". */
  type: string;
  /** What it says, shortened. */
  excerpt: string;
  /** 0 = nothing there yet, 1 = fully formed. */
  weight: number;
  phase: StarPhase;
  /** Concepts: where the answer lives in Framing. */
  path?: string;
  /** Faces: which one this stands for. */
  toFace?: number;
  /** Elements: the other faces it is tagged to. */
  faces: number[];
  /** Elements: steps along connectors and containers to the core; 0 when it is part of it, null when nothing leads there. */
  reach: number | null;
  /** Elements: names of what the way to the core runs through. */
  via: string[];
  /** Elements: how it stands to the core, why in the designer's words, and what it owes that to when it isn't its own. */
  bond: Bond;
  why: string;
  coveredBy: string;
  /** Elements folded into this container. */
  holds: { id: string; label: string }[];
  /** Faces and the core: how many elements, and how many of them are held. */
  total: number;
  held: number;
}

/**
 * connector: drawn on the canvas. holds: a container or board and what is in it.
 * names: an element titled after a concept. core: serves the core. face: also
 * belongs to another face. bridge: two faces with elements in common.
 */
export type LinkKind = "connector" | "holds" | "names" | "core" | "face" | "bridge";

export interface StarLink {
  id: string;
  from: string;
  to: string;
  kind: LinkKind;
  phase: StarPhase;
  /** What the connector says on the canvas. */
  label?: string;
  /** Lines from an element or a face to the core: how much of it is held, 0..1. */
  held?: number;
  /** Faces: the elements this line stands for. */
  through: { id: string; label: string }[];
}

export interface Constellation {
  /** The open face, or null for the whole cube. */
  face: number | null;
  stars: Star[];
  links: StarLink[];
  /** Elements on the face that are not drawn. */
  hidden: number;
  /** Elements in view, and how many are held. */
  total: number;
  held: number;
  /** An open face: what is worth reflecting on, first things first. */
  toReflect: { id: string; label: string }[];
}

interface Concept {
  path: string;
  label: string;
  /** Other whole words that name it in a title. */
  aliases: string[];
  u: number;
  v: number;
  d: number;
}

/** Round the middle, which belongs to the core. */
const ring = (items: { path: string; label: string; aliases?: string[] }[]): Concept[] =>
  items.map(({ path, label, aliases = [] }, i) => {
    const turn = (i / items.length) * Math.PI * 2 - Math.PI / 2 + (items.length === 4 ? -Math.PI / 4 : 0);
    const wide = items.length === 4 ? 0.74 : 0.58;
    return { path, label, aliases, u: Math.cos(turn) * wide, v: Math.sin(turn) * (wide - 0.04), d: 0.18 + ((i * 0.37) % 1) * 0.25 };
  });

const coded = (section: string, list: readonly { code: string; label: string }[], codeNames = false) =>
  ring(list.map(({ code, label }) => ({ path: `${section}.${code}`, label, aliases: codeNames ? [code] : [] })));

const CONCEPTS: Record<string, Concept[]> = {
  contextAndMeaning: [
    { path: "contextAndMeaning.story", label: "Story", aliases: [], u: 0, v: -0.56, d: 0.2 },
    { path: "contextAndMeaning.world", label: "World", aliases: [], u: -0.54, v: 0.42, d: 0.4 },
    { path: "contextAndMeaning.magic", label: "Magic", aliases: [], u: 0.54, v: 0.42, d: 0.3 },
  ],
  sensoryDomains: coded("sensoryDomains", SENSORY_DOMAINS),
  presence: coded("presenceTypes", PRESENCE_TYPES),
  realityPlanes: coded("realityPlanes", REALITY_PLANES, true),
  stateMapping: coded("stateMapping", STATE_QUADRANTS),
  traitMapping: coded("traitMapping", TRAIT_QUADRANTS),
};
const conceptsOf = (face: number): Concept[] => CONCEPTS[CUBE_FACES[face].id];

const FACE_OF_TAG = new Map(CUBE_FACES.map((f, i) => [SECTION_TO_FACE_TAG[f.id], i] as [HypercubeFaceTag, number]));

const plain = (text: unknown): string => (typeof text === "string" ? text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "");
const words = (text: unknown): number => plain(text).split(" ").filter(Boolean).length;
const shorten = (text: string, max = 180): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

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
  let best: Place = { u: 0, v: 0.2, d: 0.5 };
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

interface Relation {
  id: string;
  from: string;
  to: string;
  kind: "connector" | "holds";
  label?: string;
}

/** The whole project as it bears on the cube: who is on which face, what is joined, what leads to the core. */
interface Web {
  byId: Map<string, CanvasElement>;
  faces: Map<string, number[]>;
  /** Faces a connector to it leads to: a face window is on none, but opens onto one. */
  touches: Map<string, number[]>;
  bonds: Map<string, { bond: Bond; why: string; coveredBy: string }>;
  relations: Relation[];
  holder: Map<string, string>;
  reach: Map<string, { steps: number; next: string | null }>;
}

function readWeb(project: CXDProject): Web {
  const all = project.canvasLayout?.elements || [];
  const byId = new Map(all.map((el) => [el.id, el] as [string, CanvasElement]));
  const boards = new Map(all.flatMap((el) => (el.type === "board" ? [[el.childBoardId, el.id] as [string, string]] : [])));

  const faces = new Map<string, number[]>();
  const touches = new Map<string, number[]>();
  const reach: Web["reach"] = new Map();
  for (const el of all) {
    const tags = getEffectiveHypercubeTags(el, byId);
    faces.set(el.id, tags.flatMap((t) => FACE_OF_TAG.get(t) ?? []));
    const window = el.type === "experienceBlock" ? CUBE_FACES.findIndex((f) => f.id === (el.componentKey === "presenceTypes" ? "presence" : el.componentKey)) : -1;
    touches.set(el.id, window === -1 ? faces.get(el.id)! : [window]);
    if (tags.includes("Core") || (el.type === "experienceBlock" && el.componentKey === "intentionCore")) reach.set(el.id, { steps: 0, next: null });
  }

  const relations: Relation[] = [];
  const holder = new Map<string, string>();
  for (const e of project.canvasLayout?.edges || []) {
    if (e.fromNodeId !== e.toNodeId && byId.has(e.fromNodeId) && byId.has(e.toNodeId)) {
      relations.push({ id: e.id, from: e.fromNodeId, to: e.toNodeId, kind: "connector", label: plain(e.label?.text) || undefined });
    }
  }
  for (const el of all) {
    const inside = (el.containerId && byId.has(el.containerId) ? el.containerId : undefined) ?? (el.boardId ? boards.get(el.boardId) : undefined);
    if (!inside || inside === el.id) continue;
    holder.set(el.id, inside);
    relations.push({ id: `holds:${el.id}`, from: inside, to: el.id, kind: "holds" });
  }

  const joined = new Map<string, string[]>();
  const join = (a: string, b: string) => joined.set(a, [...(joined.get(a) ?? []), b]);
  relations.forEach(({ from, to }) => {
    join(from, to);
    join(to, from);
  });
  // Outwards from the core, so each element learns its shortest way in.
  const queue = Array.from(reach.keys());
  for (let i = 0; i < queue.length; i++) {
    const here = reach.get(queue[i])!;
    for (const other of joined.get(queue[i]) ?? []) {
      if (reach.has(other)) continue;
      reach.set(other, { steps: here.steps + 1, next: queue[i] });
      queue.push(other);
    }
  }

  // What a container is for, it is for with everything in it.
  const core = coreText(project);
  const bonds: Web["bonds"] = new Map();
  for (const el of all) {
    const seen = new Set<string>();
    let by: CanvasElement | undefined = el;
    while (by && !by.coreLink?.why && !seen.has(by.id)) {
      seen.add(by.id);
      by = byId.get(holder.get(by.id) ?? "");
    }
    const link = by?.coreLink;
    bonds.set(el.id, link?.why
      ? { bond: coreMoved(link.core, core) ? "moved" : "held", why: link.why, coveredBy: by === el ? "" : elementName(by!) }
      : { bond: reach.has(el.id) ? "linked" : "none", why: "", coveredBy: "" });
  }
  return { byId, faces, touches, bonds, relations, holder, reach };
}

function wayIn(web: Web, id: string): string[] {
  const via: string[] = [];
  let at = web.reach.get(id)?.next ?? null;
  while (at && via.length < 4) {
    via.push(elementName(web.byId.get(at)!));
    at = web.reach.get(at)?.next ?? null;
  }
  return via;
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

/** How brightly the core burns: the project's intention, 0..1. */
export function coreWeight(project: CXDProject): number {
  return Math.min(1, (words(project.intentionCore?.mainConcept) + words(project.intentionCore?.coreMessage)) / CONCEPT_WORDS);
}

const STAGE_SECTIONS: Record<string, string> = { sensoryDomains: "sensory", presenceTypes: "presence", realityPlanes: "reality" };

/** At one stage, when the question is asked per stage. */
const atStage = (path: string, stageId?: string | null): string => {
  const [section, code] = path.split(".");
  return stageId && STAGE_SECTIONS[section] ? `stages.${stageId}.${STAGE_SECTIONS[section]}.${code}` : path;
};

/** An answer as it stands. */
function readConcept(project: CXDProject, path: string, stageId?: string | null): { weight: number; excerpt: string } {
  const section = path.split(".")[0];
  const value = readFramingValue(project, atStage(path, stageId));
  if (section === "realityPlanes") {
    if (!value) return { weight: 0, excerpt: "Not used" };
    const how = plain(readFramingValue(project, `${path}.interface`));
    return { weight: how ? 1 : 0.6, excerpt: how ? shorten(how) : "In use, with no interface described yet" };
  }
  if (typeof value === "number") return { weight: Math.min(1, value / 100), excerpt: value > 0 ? `${value}%` : "Not used" };
  const text = plain(value);
  return { weight: Math.min(1, words(text) / CONCEPT_WORDS), excerpt: text ? shorten(text) : "Not written yet" };
}

const BARE = { faces: [] as number[], reach: null, via: [] as string[], bond: "none" as Bond, why: "", coveredBy: "", holds: [] as Star["holds"], total: 0, held: 0 };

function conceptStars(face: number, project: CXDProject, proposed: CXDProject | null, stageId?: string | null): Star[] {
  return conceptsOf(face).map(({ path, label, u, v, d }) => {
    const said = (p: CXDProject) => [readFramingValue(p, atStage(path, stageId)), path.startsWith("realityPlanes") && readFramingValue(p, `${path}.interface`)].join("|");
    return {
      ...BARE, id: conceptId(path), kind: "concept", type: CUBE_FACES[face].label, label, path, face, u, v, d,
      ...readConcept(proposed ?? project, path, stageId),
      phase: !proposed || said(project) === said(proposed) ? "solid" : "changing",
    };
  });
}

function coreStar(project: CXDProject, proposed: CXDProject | null, total: number, held: number): Star {
  const shown = proposed ?? project;
  const said = (p: CXDProject) => plain(p.intentionCore?.mainConcept) || plain(p.intentionCore?.coreMessage);
  return {
    ...BARE, id: CORE_ID, kind: "core", type: "Your intention", label: "Core", face: -1, u: 0, v: 0, d: 1, total, held,
    weight: coreWeight(shown),
    excerpt: shorten(said(shown)) || "Not written yet",
    phase: said(project) === said(shown) && project.intentionCore?.coreMessage === shown.intentionCore?.coreMessage ? "solid" : "changing",
  };
}

/** What is on each face, and what any two of them have in common, by pairKey. */
function readFaces(web: Web): { on: string[][]; shared: Map<string, Star["holds"]> } {
  const on = CUBE_FACES.map(() => [] as string[]);
  const shared = new Map<string, Star["holds"]>();
  const share = (a: number, b: number, id: string) => {
    if (a === b) return;
    const key = pairKey(a, b);
    const list = shared.get(key) ?? [];
    if (!list.some((s) => s.id === id)) list.push({ id, label: elementName(web.byId.get(id)!) });
    shared.set(key, list);
  };
  web.faces.forEach((faces, id) => {
    faces.forEach((a, i) => {
      on[a].push(id);
      faces.slice(i + 1).forEach((b) => share(a, b, id));
    });
  });
  // A connector between two faces ties them together just as a shared element does.
  web.relations.filter((r) => r.kind === "connector").forEach(({ from, to }) => {
    const by = [from, to].find((id) => !isFaceWindow(web.byId.get(id)!));
    if (by) web.touches.get(from)!.forEach((a) => web.touches.get(to)!.forEach((b) => share(a, b, by)));
  });
  return { on, shared };
}

export interface CoreSupport {
  /** By face: how many elements, and how many of them say how they serve the core. */
  faces: { total: number; held: number }[];
  total: number;
  held: number;
  /** Every reason the designer has written, newest first. */
  reasons: { id: string; label: string; why: string; faces: number[]; moved: boolean }[];
  /** What two faces have in common, by pairKey. */
  shared: Map<string, Star["holds"]>;
  /** How each element on the cube stands to the core. */
  standing: Map<string, { faces: number[]; bond: Bond; why: string; coveredBy: string }>;
  /** What has no reason yet, first things first, across every face. */
  toReflect: { id: string; face: number }[];
}

const FIRST: Bond[] = ["moved", "linked", "none"];

/** What holds the core up, across the whole project. */
export function readSupport(project: CXDProject): CoreSupport {
  const web = readWeb(project);
  const { on, shared } = readFaces(web);
  const isHeld = (id: string) => web.bonds.get(id)!.bond === "held";
  const placed = Array.from(new Set(on.flat()));
  return {
    faces: on.map((ids) => ({ total: ids.length, held: ids.filter(isHeld).length })),
    total: placed.length,
    held: placed.filter(isHeld).length,
    reasons: placed
      .map((id) => web.byId.get(id)!)
      .filter((el) => el.coreLink?.why)
      .sort((a, b) => b.coreLink!.at.localeCompare(a.coreLink!.at))
      .map((el) => ({ id: el.id, label: elementName(el), why: el.coreLink!.why, faces: web.faces.get(el.id)!, moved: web.bonds.get(el.id)!.bond === "moved" })),
    shared,
    standing: new Map(placed.map((id) => [id, { faces: web.faces.get(id)!, ...web.bonds.get(id)! }])),
    // Asked of a container rather than of each thing in it.
    toReflect: placed
      .filter((id) => !isHeld(id) && !placed.includes(web.holder.get(id) ?? ""))
      .sort((a, b) => FIRST.indexOf(web.bonds.get(a)!.bond) - FIRST.indexOf(web.bonds.get(b)!.bond) || elementWeight(web.byId.get(b)!) - elementWeight(web.byId.get(a)!))
      .map((id) => ({ id, face: web.faces.get(id)![0] })),
  };
}

/** The whole cube: the core, the six faces with their concepts, and what the faces share. No single elements. */
function wholeCube(project: CXDProject, proposed: CXDProject | null, stageId?: string | null): Constellation {
  const web = readWeb(proposed ?? project);
  const { on, shared } = readFaces(web);
  const isHeld = (id: string) => web.bonds.get(id)!.bond === "held";
  const concepts = CUBE_FACES.flatMap((_, i) => conceptStars(i, project, proposed, stageId));
  const hubs: Star[] = CUBE_FACES.map((f, i) => {
    const own = concepts.filter((c) => c.face === i);
    return {
      ...BARE, id: faceId(i), kind: "face", type: "Face", label: f.label, toFace: i, face: i, u: 0, v: 0, d: 0.02,
      weight: Math.min(1, own.reduce((sum, c) => sum + c.weight, 0) / own.length + Math.min(on[i].length, 10) / 20),
      excerpt: f.semanticRole, phase: own.some((c) => c.phase !== "solid") ? "changing" : "solid", total: on[i].length, held: on[i].filter(isHeld).length,
    };
  });
  const placed = new Set(on.flat());
  const held = Array.from(placed).filter(isHeld).length;

  const links: StarLink[] = [];
  hubs.forEach((h, i) => {
    if (h.total === 0) return;
    links.push({
      id: `core|${h.id}`, from: h.id, to: CORE_ID, kind: "core", phase: "solid", held: h.held / h.total,
      through: on[i].filter(isHeld).map((id) => ({ id, label: elementName(web.byId.get(id)!) })),
    });
  });
  shared.forEach((through, key) => {
    const [a, b] = key.split("|").map(Number);
    links.push({ id: `bridge|${key}`, from: faceId(a), to: faceId(b), kind: "bridge", phase: "solid", through });
  });
  return { face: null, stars: [coreStar(project, proposed, placed.size, held), ...hubs, ...concepts], links, hidden: 0, total: placed.size, held, toReflect: [] };
}

/** Does this title name the concept, as a whole word? "Haptic floor" names Haptic; "Storyboard" does not name Story. */
function namesConcept(title: string, { label, aliases }: Concept): boolean {
  const has = (text: string, flags: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${text}($|[^\\p{L}\\p{N}])`, `u${flags}`).test(title);
  // Codes such as VR or CR only count as written; "or br" is not a plane.
  return has(label, "i") || aliases.some((a) => has(a, ""));
}

interface FaceContent {
  elements: Map<string, CanvasElement>;
  /** Folded elements, by what they are folded into. */
  folded: Map<string, string>;
}

function readFace(web: Web, face: number, fold: boolean, keep: Set<string>): FaceContent {
  const here = new Map(Array.from(web.byId).filter(([id]) => web.faces.get(id)!.includes(face)));
  const folded = new Map<string, string>();
  if (fold) {
    here.forEach((_, id) => {
      if (keep.has(id)) return;
      const seen = new Set([id]);
      let top = id;
      for (let up = web.holder.get(top); up && here.has(up) && !seen.has(up); up = web.holder.get(top)) {
        seen.add(up);
        top = up;
      }
      if (top !== id) folded.set(id, top);
    });
    folded.forEach((_, id) => here.delete(id));
  }
  return { elements: here, folded };
}

/** One face from the inside: its concepts, its elements, and the ways to the core and to other faces. */
function openFace(face: number, project: CXDProject, proposed: CXDProject | null, stageId?: string | null): Constellation {
  const nowWeb = readWeb(project);
  const nextWeb = proposed ? readWeb(proposed) : nowWeb;
  const count = (web: Web) => Array.from(web.faces.values()).filter((f) => f.includes(face)).length;
  const fold = Math.max(count(nowWeb), count(nextWeb)) > FOLD_AT;
  // What is proposed is why the designer is looking, so it is never the part left out.
  const fresh = new Set(Array.from(nextWeb.byId.keys()).filter((id) => !nowWeb.byId.has(id)));
  const now = readFace(nowWeb, face, fold, fresh);
  const next = proposed ? readFace(nextWeb, face, fold, fresh) : now;

  const concepts = conceptStars(face, project, proposed, stageId);
  const drawn = (id: string, folded: Map<string, string>) => folded.get(id) ?? id;

  const added = Array.from(next.elements.values()).filter((el) => !now.elements.has(el.id)).slice(0, MAX_ELEMENT_STARS);
  const existing = Array.from(now.elements.values()).slice(0, MAX_ELEMENT_STARS - added.length);
  const placed = new Map<string, Place>();
  const taken: Place[] = [
    { u: 0, v: 0, d: 1 },
    ...concepts,
    // Each concept's name is written just under it; keep that strip free as well.
    ...concepts.flatMap((s) => [-0.32, 0, 0.32].map((aside) => ({ u: s.u + aside, v: s.v + 0.17, d: s.d }))),
  ];
  const elementStars: Star[] = [];
  const queue = new Map([...existing, ...added].map((el) => [el.id, el] as [string, CanvasElement]));
  const settle = (el: CanvasElement) => {
    // Out of the queue first, so containers that hold each other can't loop.
    if (!queue.delete(el.id)) return;
    const web = nextWeb.byId.has(el.id) ? nextWeb : nowWeb;
    // A container goes before what it holds, which gathers round it. Otherwise
    // the project's own order: new elements join at the end and move nothing.
    const inside = web.holder.get(el.id);
    const holder = inside ? queue.get(inside) : undefined;
    if (holder) settle(holder);
    const after = next.elements.get(el.id);
    const before = now.elements.get(el.id);
    const shown = after ?? el;
    const title = elementName(shown);
    const named = conceptsOf(face).find((c) => namesConcept(title, c));
    const spot = place(el.id, taken, (inside ? placed.get(inside) : undefined) ?? named);
    placed.set(el.id, spot);
    taken.push(spot);
    const content = after ? next : now;
    elementStars.push({
      ...BARE, ...spot, id: el.id, kind: "element", face, label: title, type: elementTypeName(shown),
      excerpt: shorten(plain(getElementBody(shown))),
      weight: elementWeight(shown),
      phase: !after ? "leaving" : !before ? "ghost" : gist(before) !== gist(after) ? "changing" : "solid",
      faces: web.faces.get(el.id)!.filter((f) => f !== face),
      reach: web.reach.get(el.id)?.steps ?? null,
      via: wayIn(web, el.id),
      ...web.bonds.get(el.id)!,
      holds: Array.from(content.folded).filter(([, top]) => top === el.id).map(([id]) => ({ id, label: elementName(web.byId.get(id)!) })),
    });
  };
  Array.from(queue.values()).forEach(settle);

  /** Every line in one version of the project. */
  const linksIn = (web: Web, content: FaceContent, source: CXDProject): Map<string, StarLink> => {
    const links = new Map<string, StarLink>();
    const add = (link: Omit<StarLink, "phase" | "through"> & { through?: StarLink["through"] }) => {
      if (!links.has(link.id)) links.set(link.id, { through: [], ...link, phase: "solid" });
    };
    const has = (id: string) => placed.has(id) && content.elements.has(id);
    const outward = (id: string, to: number, through: Star["holds"][number]) => {
      const key = `${id}|${faceId(to)}`;
      const line = links.get(key);
      if (!line) add({ id: key, from: id, to: faceId(to), kind: "face", through: [through] });
      else if (!line.through.some((t) => t.id === through.id)) line.through.push(through);
    };
    for (const r of web.relations) {
      const [a, b] = [drawn(r.from, content.folded), drawn(r.to, content.folded)];
      if (a !== b && has(a) && has(b)) add({ id: [a, b].sort().join("|"), from: a, to: b, kind: r.kind, label: r.label });
      if (r.kind !== "connector" || has(a) === has(b)) continue;
      const [here, there] = has(a) ? [a, r.to] : [b, r.from];
      web.touches.get(there)!.filter((f) => f !== face).forEach((f) => outward(here, f, { id: there, label: elementName(web.byId.get(there)!) }));
    }
    content.elements.forEach((el, id) => {
      if (!has(id)) return;
      web.faces.get(id)!.filter((f) => f !== face).forEach((f) => outward(id, f, { id, label: elementName(el) }));
      const title = elementName(el);
      conceptsOf(face).forEach((c) => {
        if (namesConcept(title, c)) add({ id: `${id}|${conceptId(c.path)}`, from: id, to: conceptId(c.path), kind: "names" });
      });
      const way = web.reach.get(id);
      // Said why, it has a line of its own, whatever else it is joined to.
      if (el.coreLink?.why) add({ id: `${id}|${CORE_ID}`, from: id, to: CORE_ID, kind: "core", held: web.bonds.get(id)!.bond === "held" ? 1 : 0 });
      // Drawn from the last element on this face; the ones before it lead there by their own lines.
      if (way && (way.next === null || !has(drawn(way.next, content.folded)))) add({ id: `${id}|${CORE_ID}`, from: id, to: CORE_ID, kind: "core", held: 0 });
    });
    if (coreWeight(source) > 0) {
      conceptsOf(face).forEach((c) => {
        if (readConcept(source, c.path, stageId).weight > 0) add({ id: `${conceptId(c.path)}|${CORE_ID}`, from: conceptId(c.path), to: CORE_ID, kind: "core" });
      });
    }
    return links;
  };
  const nowLinks = linksIn(nowWeb, now, project);
  const nextLinks = proposed ? linksIn(nextWeb, next, proposed) : nowLinks;
  const links: StarLink[] = Array.from(new Map([...Array.from(nowLinks), ...Array.from(nextLinks)]).values()).map((link) => ({
    ...link,
    phase: !nextLinks.has(link.id) ? "leaving" : !nowLinks.has(link.id) ? "ghost" : "solid",
  }));

  const ways: Star[] = CUBE_FACES.flatMap((f, i) => {
    const through = links.filter((l) => l.to === faceId(i));
    if (through.length === 0) return [];
    return [{
      ...BARE, id: faceId(i), kind: "face" as const, type: "Face", label: f.label, toFace: i, face, ...wayTo(face, i), d: 0,
      weight: Math.min(1, 0.3 + through.length / 8), excerpt: f.semanticRole, phase: "solid" as const, total: through.length,
    }];
  });

  const everyone = Array.from(nextWeb.byId.keys()).filter((id) => nextWeb.faces.get(id)!.includes(face));
  const held = everyone.filter((id) => nextWeb.bonds.get(id)!.bond === "held").length;
  // Asked of the container rather than of each thing in it, and only of what is there to stay.
  const toReflect = elementStars
    .filter((s) => s.bond !== "held" && s.phase === "solid" && !placed.has(nextWeb.holder.get(s.id) ?? ""))
    .sort((a, b) => FIRST.indexOf(a.bond) - FIRST.indexOf(b.bond) || b.weight - a.weight)
    .map(({ id, label }) => ({ id, label }));
  return {
    face,
    stars: [coreStar(project, proposed, everyone.length, held), ...concepts, ...ways, ...elementStars],
    links,
    hidden: new Set([...Array.from(now.elements.keys()), ...Array.from(next.elements.keys())]).size - placed.size,
    total: everyone.length,
    held,
    toReflect,
  };
}

/** The cube as it is and, when a proposal is waiting, what applying it would do. */
export function buildConstellation(
  project: CXDProject,
  { face = null, proposed = null, stageId }: { face?: number | null; proposed?: CXDProject | null; stageId?: string | null } = {},
): Constellation {
  return face === null ? wholeCube(project, proposed, stageId) : openFace(face, project, proposed, stageId);
}

export interface Focus {
  stars: Set<string>;
  links: Set<string>;
}

/** Points at every element whose connection to the core has not been considered. */
export const LOOSE = "loose";

/** Everything that belongs with one star or line: its own connections, and its way to the core. */
export function focusOn({ face, stars, links }: Constellation, id: string): Focus | null {
  if (id === LOOSE) return { stars: new Set([CORE_ID, ...stars.filter((s) => s.kind === "element" && s.bond !== "held").map((s) => s.id)]), links: new Set() };
  const line = links.find((l) => l.id === id);
  if (line) return { stars: new Set([line.from, line.to]), links: new Set([line.id]) };
  if (!stars.some((s) => s.id === id)) return null;

  const focus: Focus = { stars: new Set([id]), links: new Set() };
  const take = (l: StarLink) => {
    focus.links.add(l.id);
    focus.stars.add(l.from).add(l.to);
  };
  links.filter((l) => l.from === id || l.to === id).forEach(take);
  if (face === null) {
    const at = stars.find((s) => s.id === id)!.toFace;
    stars.filter((s) => s.kind === "concept" && s.face === at).forEach((s) => focus.stars.add(s.id));
    return focus;
  }
  if (id === CORE_ID) return focus;

  // Only lines that carry reach: a name in common is not a way to the core.
  const carries = links.filter((l) => l.kind === "connector" || l.kind === "holds" || (l.kind === "core" && !l.from.startsWith("concept:")));
  const cameBy = new Map<string, StarLink>();
  const queue = [id];
  const seen = new Set(queue);
  for (let i = 0; i < queue.length && !seen.has(CORE_ID); i++) {
    for (const l of carries) {
      if (l.from !== queue[i] && l.to !== queue[i]) continue;
      const other = l.from === queue[i] ? l.to : l.from;
      if (seen.has(other)) continue;
      seen.add(other);
      cameBy.set(other, l);
      queue.push(other);
    }
  }
  if (seen.has(CORE_ID)) {
    for (let at = CORE_ID; at !== id; ) {
      const l = cameBy.get(at)!;
      take(l);
      at = l.from === at ? l.to : l.from;
    }
  }
  return focus;
}
