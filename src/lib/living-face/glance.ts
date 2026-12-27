// What the constellation says in words: the line under a hovered star, what a
// line means, and the question each of them opens with the assistant. Pure.

import { tagLabel, type ElementTag } from "@/lib/ai/assistant-tags";
import type { CanvasElement } from "@/types/canvas-elements";
import { CORE_ID, type Constellation, type Star, type StarLink } from "./constellation";

const things = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Said of a face, or of the core: how much of what is there leads to the core. */
export function reachText(total: number, reached: number): string {
  if (total === 0) return "Nothing tagged yet";
  if (reached === 0) return total === 1 ? "1 element, not connected to the core yet" : `${total} elements, none connected to the core yet`;
  return `${reached} of ${things(total, "element")} ${reached === 1 ? "reaches" : "reach"} the core`;
}

/** How one element gets to the core. */
export function wayText(star: Star): string {
  if (star.reach === null) return "Not connected to the core yet";
  if (star.reach === 0) return "Part of the core";
  return `Reaches the core through ${star.via.slice(0, 2).join(", then ")}${star.reach > 2 ? ` and ${star.reach - 2} more` : ""}`;
}

/** One line under the name while a star is pointed at. */
export function starGlance(star: Star, { face, links }: Constellation): string {
  if (star.kind === "concept") return star.excerpt.length > 70 ? `${star.excerpt.slice(0, 69).trimEnd()}…` : star.excerpt;
  if (star.kind === "core") return reachText(star.total, star.reached);
  if (star.kind === "face") {
    return face === null ? reachText(star.total, star.reached) : `${things(star.total, "connection")} from here`;
  }
  const joined = links.filter((l) => (l.from === star.id || l.to === star.id) && (l.kind === "connector" || l.kind === "holds")).length;
  const parts = [star.type];
  if (star.holds.length > 0) parts.push(`holds ${star.holds.length}`);
  if (joined > 0) parts.push(things(joined, "link"));
  parts.push(star.reach === null ? "not connected to the core" : star.reach === 0 ? "part of the core" : "reaches the core");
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
      case "shows": return `${from.label} shows this answer on your canvas`;
      case "names": return `Named after ${to.label}`;
      case "core":
        if (from.kind === "face") return reachText(from.total, from.reached);
        return from.kind === "concept" ? "This answer serves your intention" : wayText(from);
      case "face":
        return link.through.some((t) => t.id === from.id) ? `Also part of ${to.label}` : `Connected to ${link.through[0].label} on ${to.label}`;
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

/** `connect` asks for a way to the core instead of opening a conversation. */
export function askAboutStar(star: Star, elements: CanvasElement[], connect = false): AssistantDraft {
  if (star.kind === "concept") {
    return { tags: [], text: star.weight === 0 ? `Help me decide on ${star.label} for this experience. ` : `How could our ${star.label} answer serve the intention better? ` };
  }
  if (star.kind === "core") return { tags: [], text: "What in this design doesn't serve our intention yet? " };
  if (star.kind === "face") return { tags: [], text: `What should ${star.label} add to this experience? ` };
  return draft(elements, (name) =>
    connect ? `How could ${name(star.id)} serve our intention? Suggest what it should connect to. ` : `About ${name(star.id)}: `,
  );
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
