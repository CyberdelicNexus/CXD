// The considered connection between an element and the core: when it still
// holds, and the questions that help a designer find it. The questions never
// offer an answer. Pure.

import type { CXDProject } from "@/types/cxd-schema";
import { CUBE_FACES } from "@/components/cxd/canvas/hypercube-geometry";

export const MAX_WHY = 600;

const plain = (text: unknown): string => (typeof text === "string" ? text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "");

/** The core as it reads now. */
export function coreText(project: CXDProject): string {
  return [plain(project.intentionCore?.mainConcept), plain(project.intentionCore?.coreMessage)].filter(Boolean).join(" / ");
}

const wordsOf = (text: string) => new Set(text.toLowerCase().match(new RegExp("[\\p{L}\\p{N}]+", "gu")) ?? []);

/** Whether the core says something else now. A typo or a comma is not a new intention. */
export function coreMoved(then: string, now: string): boolean {
  const [a, b] = [wordsOf(then), wordsOf(now)];
  const all = new Set([...Array.from(a), ...Array.from(b)]);
  if (all.size === 0) return false;
  return Array.from(a).filter((w) => b.has(w)).length / all.size < 0.75;
}

// The element and the core are both in full view while these are asked, so
// "this" is never in doubt and no name has to be cut to fit.
const FACE_QUESTIONS: Record<string, string[]> = {
  realityPlanes: [
    "Why does this need to happen in this medium and not in another?",
    "What does this let people do that they couldn't do without it?",
  ],
  sensoryDomains: [
    "What should someone's body notice first here?",
    "If this went silent and dark, what would go missing?",
  ],
  presence: [
    "How should someone feel present while this is happening?",
    "What does this ask people to give of themselves?",
  ],
  stateMapping: [
    "What is someone feeling just before this, and what has shifted just after?",
    "What has to be true in that moment for this to move someone?",
  ],
  traitMapping: [
    "A month later, what does someone do differently because of this?",
    "What does this give people practice at?",
  ],
  contextAndMeaning: [
    "What does this make true in your world that wasn't true before?",
    "What is this really saying to the person who meets it?",
  ],
};

const ANY_FACE = [
  "If you took this away, what would the experience lose?",
  "What made you put this here in the first place?",
  "Where does this pull against your core?",
];

/** Questions to open with, for one element on one face. The first differs from element to element. */
export function openingQuestions(id: string, face: number, moved = false): string[] {
  const own = FACE_QUESTIONS[CUBE_FACES[face].id];
  const start = Array.from(id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % own.length;
  const turned = [...own.slice(start), ...own.slice(0, start), ...ANY_FACE];
  return moved ? ["Your core has changed since you wrote this. What does this do for it now?", ...turned] : turned;
}
