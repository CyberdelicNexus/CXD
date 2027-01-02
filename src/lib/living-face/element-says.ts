// What an element says, whole: titles elsewhere are cut to fit a label, and
// nobody can think about a connection to half a sentence. Pure.

import type { CanvasElement } from "@/types/canvas-elements";
import { getElementTitle } from "@/utils/ai-context-aggregator";

export interface ElementSays {
  /** Empty when the first line is itself the text. */
  title: string;
  text: string;
  image?: string;
  /** Containers and boards: what is in them. */
  holds: string[];
}

/** A first line longer than this is something being said, not a name. */
const TITLE_MAX = 90;
const NAME_MAX = 80;

const lines = (value: unknown): string[] =>
  typeof value === "string"
    ? value.replace(/<(br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean)
    : [];

/** The name used on labels, with a mark where it was cut. */
export function elementName(el: CanvasElement): string {
  const title = getElementTitle(el);
  return title.length >= NAME_MAX ? `${title.slice(0, NAME_MAX - 1).trimEnd()}…` : title;
}

export function elementSays(el: CanvasElement, all: CanvasElement[]): ElementSays {
  const { noteTitle, noteBody, content, richContent, label, title, alt, description, url, src, cells, taskMetadata } = el as unknown as Record<string, unknown>;
  const named = (name: unknown, rest: string[]): ElementSays => ({ title: lines(name).join(" "), text: rest.join("\n"), holds: [] });

  switch (el.type) {
    case "freeform":
    case "text":
    case "shape": {
      const body = lines(content).length > 0 ? lines(content) : lines(richContent);
      const task = lines((taskMetadata as { description?: unknown } | undefined)?.description);
      const own = lines(noteTitle).join(" ");
      const said = [...(lines(noteBody).length > 0 ? lines(noteBody) : body.filter((l) => l !== own)), ...task];
      if (own && own.length <= TITLE_MAX) return named(own, said);
      const rest = own ? [own, ...said] : lines(noteBody).length > 0 && body.length > 0 ? [body[0], ...said] : said;
      const [first = "", ...others] = rest;
      return first.length <= TITLE_MAX ? named(first, others) : named("", rest);
    }
    case "image":
      return { ...named(alt, lines(description)), image: typeof src === "string" ? src : undefined };
    case "link":
      return named(title || url, [...lines(description), ...(title ? lines(url) : [])]);
    case "table":
      return named(getElementTitle(el), Array.isArray(cells) ? cells.slice(1, 6).map((row) => (Array.isArray(row) ? row.map((c) => c?.text ?? "").join(" · ") : "")).filter(Boolean) : []);
    case "container":
    case "board": {
      const inside = all.filter((o) => (el.type === "board" ? o.boardId === el.childBoardId : o.containerId === el.id) && o.type !== "line" && o.type !== "connector");
      return { ...named(label || title || getElementTitle(el), lines(description)), holds: inside.map(elementName) };
    }
    default:
      return named(getElementTitle(el), []);
  }
}
