// Two faces and what is between them: how they bear on each other, and the
// questions that help a designer say it for this experience. Pure.

import { CUBE_FACES, EDGE_ADJACENT_FACES } from "@/components/cxd/canvas/hypercube-geometry";

export type FacePair = [number, number];

export const pairKey = (a: number, b: number): string => [a, b].sort((x, y) => x - y).join("|");

const RELATION: Record<string, string> = {
  "realityPlanes|sensoryDomains": "The medium decides what the senses can receive.",
  "realityPlanes|stateMapping": "What the technology does sets off what people feel in the moment.",
  "realityPlanes|traitMapping": "The medium decides what people can practise, and so what stays with them.",
  "contextAndMeaning|realityPlanes": "The medium gives the story a place to happen.",
  "presence|sensoryDomains": "What people sense shapes how present they are.",
  "sensoryDomains|traitMapping": "What the body meets often enough, it keeps.",
  "contextAndMeaning|sensoryDomains": "People sense the story before they understand it.",
  "presence|stateMapping": "How present someone is colours what they feel.",
  "presence|traitMapping": "The way people are present here becomes a way of being.",
  "contextAndMeaning|presence": "People are present when the story gives them a reason to be.",
  "stateMapping|traitMapping": "Moments pass. What they leave behind is a trait.",
  "contextAndMeaning|stateMapping": "The story tells people what their feelings are about.",
  "presence|realityPlanes": "The medium decides how someone can be there.",
  "sensoryDomains|stateMapping": "What people sense moves what they feel.",
  "contextAndMeaning|traitMapping": "What a story means to someone is what they carry home.",
};

/** How these two faces bear on each other, in any experience. */
export function relationOf(a: number, b: number): string {
  return RELATION[[CUBE_FACES[a].id, CUBE_FACES[b].id].sort().join("|")] ?? "";
}

/** Each face as a designer would say it aloud. */
const SPOKEN: Record<string, string> = {
  realityPlanes: "the medium",
  sensoryDomains: "what people sense",
  presence: "how present people are",
  stateMapping: "what people feel in the moment",
  traitMapping: "what stays with people",
  contextAndMeaning: "the story",
};

export function pairQuestions(a: number, b: number): string[] {
  const [one, other] = [SPOKEN[CUBE_FACES[a].id], SPOKEN[CUBE_FACES[b].id]];
  return [
    `In your experience, how does ${one} change ${other}?`,
    `Where do ${one} and ${other} pull against each other?`,
    `Think of one moment where ${one} and ${other} meet. What happens there?`,
  ];
}

/** Neighbours with something on both and the least between them; null when no two faces are both in use. */
export function weakestPair(onFace: number[], shared: ReadonlyMap<string, unknown[]>, skip?: string): FacePair | null {
  let best: { pair: FacePair; rank: number } | null = null;
  for (const [a, b] of EDGE_ADJACENT_FACES) {
    if (!onFace[a] || !onFace[b] || pairKey(a, b) === skip) continue;
    // Among equals, the two with most to connect come first.
    const rank = (shared.get(pairKey(a, b))?.length ?? 0) - Math.min(onFace[a] + onFace[b], 99) / 100;
    if (!best || rank < best.rank) best = { pair: [a, b], rank };
  }
  return best?.pair ?? null;
}
