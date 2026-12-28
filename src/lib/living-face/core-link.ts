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

type Ask = (name: string) => string;

const FACE_QUESTIONS: Record<string, Ask[]> = {
  realityPlanes: [
    (n) => `What can ${n} do in this reality that it couldn't do in any other?`,
    (n) => `What would someone lose if ${n} happened in a different medium?`,
  ],
  sensoryDomains: [
    (n) => `What do you want someone's body to notice first when they meet ${n}?`,
    (n) => `If ${n} went silent and dark, what would go missing with it?`,
  ],
  presence: [
    (n) => `How is someone there while ${n} is happening to them?`,
    (n) => `What does ${n} ask people to give of themselves?`,
  ],
  stateMapping: [
    (n) => `What is someone feeling just before ${n}, and what has shifted just after?`,
    (n) => `What has to be true in that moment for ${n} to move someone?`,
  ],
  traitMapping: [
    (n) => `A month later, what does someone do differently because of ${n}?`,
    (n) => `What part of a person does ${n} give practice to?`,
  ],
  contextAndMeaning: [
    (n) => `What does ${n} make true in this world that wasn't true before?`,
    (n) => `What is ${n} saying that you haven't said out loud yet?`,
  ],
};

const ANY_FACE: Ask[] = [
  (n) => `If you took ${n} away, what would the experience still be missing?`,
  (n) => `What made you put ${n} here in the first place?`,
  (n) => `Where does ${n} pull against your core?`,
];

/** Questions to open with, for one element on one face. The first differs from element to element. */
export function openingQuestions(id: string, label: string, face: number, moved = false): string[] {
  const name = `“${label.length > 60 ? `${label.slice(0, 59).trimEnd()}…` : label}”`;
  const own = FACE_QUESTIONS[CUBE_FACES[face].id];
  const start = Array.from(id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % own.length;
  const turned = [...own.slice(start), ...own.slice(0, start), ...ANY_FACE].map((ask) => ask(name));
  return moved ? [`Your core has changed since you wrote this. What does ${name} do for it now?`, ...turned] : turned;
}
