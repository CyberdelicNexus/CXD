// What the constellation says in words: the line under a hovered star, what a
// line means, and the question each of them opens with the assistant. Pure.

import { tagLabel, type ElementTag } from "@/lib/ai/assistant-tags";
import type { CanvasElement } from "@/types/canvas-elements";
import { CUBE_FACES } from "@/components/cxd/canvas/hypercube-geometry";
import { CORE_ID, type Constellation, type CoreSupport, type Star, type StarLink } from "./constellation";
import type { FacePair } from "./face-pairs";

const things = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Said of a face, or of the core: how much of what is there has a reason to be. */
export function heldText(total: number, held: number): string {
  if (total === 0) return "Nothing tagged yet";
  if (held === 0) return total === 1 ? "1 element, not tied to the core in your words yet" : `${total} elements, none tied to the core in your words yet`;
  return `${held} of ${things(total, "element")} tied to the core in your words`;
}

const listed = (names: string[], last: "and" | "or") => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${last} ${names[names.length - 1]}`);

/** What one more reason would do, or has just done, for the core: said of the face it stands on. */
export function supportText({ faces, total, held }: CoreSupport, face: number, kept: boolean): string {
  const here = faces[face];
  const name = CUBE_FACES[face].shortLabel;
  if (!kept) return here.held === 0 ? `Nothing on ${name} says how it serves your core yet. This would be the first.` : `${here.held} of ${here.total} on ${name} say how they serve your core.`;
  const bare = faces.flatMap((f, i) => (f.total > 0 && f.held === 0 ? [CUBE_FACES[i].shortLabel] : []));
  const start = here.held === 1 ? `The first on ${name}. ` : "";
  return `${start}${held} of ${things(total, "element")} now ${held === 1 ? "holds" : "hold"} your core${bare.length > 0 ? `, none yet from ${listed(bare, "or")}` : ""}.`;
}

/** How one element stands to the core. */
export function wayText(star: Star): string {
  if (star.bond === "moved") return "The core has changed since you wrote this";
  if (star.bond === "held") return star.coveredBy ? `Serves the core as part of ${star.coveredBy}` : "Serves the core";
  if (star.reach === null) return "Not connected to the core yet";
  if (star.reach === 0) return "Tagged to the core, but not why yet";
  return `Linked to the core through ${star.via.slice(0, 2).join(", then ")}${star.reach > 2 ? ` and ${star.reach - 2} more` : ""}, but not why yet`;
}

const BOND: Record<Star["bond"], string> = {
  none: "not connected to the core", linked: "linked to the core, not why yet", held: "serves the core", moved: "the core has changed since",
};

/** One line under the name while a star is pointed at. */
export function starGlance(star: Star, { face, links }: Constellation): string {
  if (star.kind === "concept") return star.excerpt.length > 70 ? `${star.excerpt.slice(0, 69).trimEnd()}…` : star.excerpt;
  if (star.kind === "core") return heldText(star.total, star.held);
  if (star.kind === "face") {
    return face === null ? heldText(star.total, star.held) : `${things(star.total, "connection")} from here. Click to see them`;
  }
  const joined = links.filter((l) => (l.from === star.id || l.to === star.id) && (l.kind === "connector" || l.kind === "holds")).length;
  const parts = [star.type];
  if (star.holds.length > 0) parts.push(`holds ${star.holds.length}`);
  if (joined > 0) parts.push(things(joined, "link"));
  parts.push(BOND[star.bond]);
  return parts.join(" · ");
}

const PHASE: Partial<Record<StarLink["phase"], string>> = { ghost: "Proposed: ", leaving: "Would be removed: " };

/** What a line stands for. */
export function linkText(link: StarLink, stars: Star[]): string {
  const [from, to] = [link.from, link.to].map((id) => stars.find((s) => s.id === id));
  if (!from || !to) return "";
  const said = (() => {
    switch (link.kind) {
      case "connector": return link.label ? `“${link.label}”` : "Connected on your canvas";
      case "holds": return `${from.label} holds ${to.label}`;
      case "names": return `Named after ${to.label}`;
      case "core":
        if (from.kind === "face") return heldText(from.total, from.held);
        if (from.kind === "concept") return "Written around the same intention";
        return from.why && !from.coveredBy ? `“${from.why}”` : wayText(from);
      case "face":
        if (link.through.some((t) => t.id === from.id)) return `Also part of ${to.label}`;
        return link.through[0].label === to.label ? `Connected to ${to.label}` : `Connected to ${link.through[0].label} on ${to.label}`;
      case "bridge": return `${things(link.through.length, "element")} ${link.through.length === 1 ? "ties" : "tie"} these faces together`;
    }
  })();
  return `${PHASE[link.phase] ?? ""}${said}`;
}

export interface AssistantDraft {
  text: string;
  tags: ElementTag[];
}

/** A message ready to edit and send, with the elements in it tagged so the assistant reads what they say. */
function draft(elements: CanvasElement[], write: (name: (id: string) => string) => string): AssistantDraft {
  const tags: ElementTag[] = [];
  const text = write((id) => {
    const el = elements.find((e) => e.id === id);
    if (!el) return "this";
    const label = tagLabel(el);
    if (!tags.some((t) => t.id === id)) tags.push({ id, label });
    return `@${label}`;
  });
  return { text, tags };
}

export function askAboutStar(star: Star, elements: CanvasElement[]): AssistantDraft {
  if (star.kind === "concept") {
    return { tags: [], text: star.weight === 0 ? `Help me decide on ${star.label} for this experience. ` : `How could our ${star.label} answer serve the intention better? ` };
  }
  if (star.kind === "core") return { tags: [], text: "What in this design doesn't serve our intention yet? " };
  if (star.kind === "face") return { tags: [], text: `What should ${star.label} add to this experience? ` };
  return draft(elements, (name) => `About ${name(star.id)}: `);
}

export function askAboutLink(link: StarLink, stars: Star[], elements: CanvasElement[]): AssistantDraft {
  const [from, to] = [link.from, link.to].map((id) => stars.find((s) => s.id === id)!);
  if (link.kind === "bridge") {
    const ids = link.through.slice(0, 3).map((t) => t.id);
    return draft(elements, (name) => `How do ${from.label} and ${to.label} work together through ${ids.map(name).join(", ")}? `);
  }
  if (from.kind !== "element") return askAboutStar(to.id === CORE_ID ? from : to, elements);
  if (to.kind === "element") return draft(elements, (name) => `How does ${name(from.id)} shape ${name(to.id)}, and will people feel that connection? `);
  if (to.kind === "core") return draft(elements, (name) => `How well does ${name(from.id)} carry our intention? `);
  return draft(elements, (name) => `What does ${name(from.id)} do for ${to.label}? `);
}

/** Where the assistant can take over from the designer's own thinking about two faces. */
export function askAboutPair([a, b]: FacePair, shared: Star["holds"], elements: CanvasElement[]): AssistantDraft {
  const [one, other] = [CUBE_FACES[a].label, CUBE_FACES[b].label];
  if (shared.length === 0) return { tags: [], text: `Nothing ties ${one} to ${other} yet. What in this design could? ` };
  return draft(elements, (name) => `Where do ${one} and ${other} pull against each other here, through ${shared.slice(0, 3).map((t) => name(t.id)).join(", ")}? `);
}
