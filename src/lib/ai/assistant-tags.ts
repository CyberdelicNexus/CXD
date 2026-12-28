// Tagging canvas elements in a message to the assistant: "make @Welcome ritual
// shorter". The text carries the readable label; the tag beside it carries the
// id, so two cards with the same name stay distinct.

import type { CanvasElement } from "@/types/canvas-elements";
import { getElementBody, getElementTitle } from "@/utils/ai-context-aggregator";

export interface ElementTag {
  id: string;
  /** What follows the "@" in the message. */
  label: string;
}

/** What the chat route is told about a tagged element. */
export interface TaggedElementContext {
  title: string;
  type: string;
  where: string;
  text?: string;
  faces?: string[];
  /** Why it serves the core, in the designer's words. */
  servesCore?: string;
  task?: string;
  contains?: string[];
  /** Tagged in an earlier message of this conversation, not this one. */
  earlier?: boolean;
}

export const MAX_TAGS = 12;
const LABEL_MAX = 40;
const NAMELESS = /^(Untitled (Card|Text|Board)|Empty \S+|Container|Link|Image|Element|Table|Experience Block)$/;

export function tagLabel(element: CanvasElement): string {
  const title = getElementTitle(element).replace(/\s+/g, " ").replace(/^@+/, "").trim() || "Untitled";
  return title.length > LABEL_MAX ? `${title.slice(0, LABEL_MAX - 1).trimEnd()}…` : title;
}

export function isTaggable(element: CanvasElement): boolean {
  if (element.type === "line" || element.type === "connector" || element.surface === "hypercube") return false;
  return !(element as { taskMetadata?: { isArchived?: boolean } }).taskMetadata?.isArchived;
}

/** The "@..." being typed at the caret, if any. An "@" inside a word (an email address) is not one. */
export function findTagQuery(text: string, caret: number): { start: number; query: string } | null {
  const match = /(^|[\s(])@([^\n@]{0,40})$/.exec(text.slice(0, caret));
  if (!match) return null;
  return { start: caret - match[2].length - 1, query: match[2] };
}

/** Elements to offer for a query, best first. With no query: the selection, then the open board, newest first. */
export function searchTaggable(
  elements: CanvasElement[],
  query: string,
  opts: { boardId?: string | null; selectedIds?: string[]; excludeIds?: string[]; limit?: number } = {},
): CanvasElement[] {
  const q = query.trim().toLowerCase();
  const selected = new Set(opts.selectedIds);
  const excluded = new Set(opts.excludeIds);
  const board = opts.boardId ?? null;
  return elements
    .map((el, index) => {
      if (excluded.has(el.id) || !isTaggable(el)) return null;
      const title = getElementTitle(el).toLowerCase();
      let score = 0;
      if (q) {
        if (title.startsWith(q)) score = 300;
        else if (title.includes(` ${q}`)) score = 200;
        else if (title.includes(q)) score = 100;
        else return null;
      } else if (NAMELESS.test(getElementTitle(el))) return null;
      if (selected.has(el.id)) score += 50;
      if ((el.boardId ?? null) === board && !el.inInbox) score += 20;
      return { el, score, index };
    })
    .filter((r): r is NonNullable<typeof r> => !!r)
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, opts.limit ?? 8)
    .map((r) => r.el);
}

/** Put "@label " in place of text[start, end) and say where the caret goes. */
export function insertTags(text: string, start: number, end: number, labels: string[]): { text: string; caret: number } {
  const before = text.slice(0, start);
  const after = text.slice(end).replace(/^ /, "");
  const lead = before && !/[\s(]$/.test(before) ? " " : "";
  const inserted = `${lead}${labels.map((l) => `@${l}`).join(" ")} `;
  return { text: before + inserted + after, caret: before.length + inserted.length };
}

/**
 * The tags whose "@label" is still in the text. Longest label first, each using
 * up one occurrence, so "@Peak moment" does not keep a deleted "@Peak" alive.
 */
export function liveTags(text: string, tags: ElementTag[]): ElementTag[] {
  let rest = text;
  const kept = new Set<string>();
  for (const tag of [...tags].sort((a, b) => b.label.length - a.label.length)) {
    const at = rest.indexOf(`@${tag.label}`);
    if (at === -1) continue;
    kept.add(tag.id);
    rest = `${rest.slice(0, at)}\n${rest.slice(at + tag.label.length + 1)}`;
  }
  return tags.filter((t) => kept.has(t.id));
}

export function removeTag(text: string, tag: ElementTag): string {
  const at = text.indexOf(`@${tag.label}`);
  if (at === -1) return text;
  const after = text.slice(at + tag.label.length + 1);
  return text.slice(0, at) + (/(^|\s)$/.test(text.slice(0, at)) ? after.replace(/^ /, "") : after);
}

/** The message without the tagged names, so a card called "Draw the map" is not read as a command. */
export function withoutTags(text: string, tags: ElementTag[]): string {
  return [...tags]
    .sort((a, b) => b.label.length - a.label.length)
    .reduce((t, tag) => t.split(`@${tag.label}`).join("that"), text);
}

/** Split a sent message into plain text and the element names tagged in it. */
export function splitByLabels(text: string, labels: string[]): { text: string; tag: boolean }[] {
  const known = Array.from(new Set(labels)).sort((a, b) => b.length - a.length);
  const parts: { text: string; tag: boolean }[] = [];
  let plain = "";
  for (let i = 0; i < text.length; ) {
    const label = text[i] === "@" ? known.find((l) => text.startsWith(l, i + 1)) : undefined;
    if (label === undefined) {
      plain += text[i++];
      continue;
    }
    if (plain) parts.push({ text: plain, tag: false });
    plain = "";
    parts.push({ text: `@${label}`, tag: true });
    i += label.length + 1;
  }
  if (plain) parts.push({ text: plain, tag: false });
  return parts;
}

export function elementTypeName(element: CanvasElement): string {
  if ((element as { taskMetadata?: { status?: string; isActionable?: boolean } }).taskMetadata?.status) return "Task";
  const names: Partial<Record<CanvasElement["type"], string>> = {
    freeform: "Card", text: "Text", shape: "Shape", container: "Container", board: "Board",
    image: "Image", link: "Link", table: "Table", experienceBlock: "Experience block",
  };
  return names[element.type] ?? "Element";
}

export function elementPlace(element: CanvasElement, elements: CanvasElement[], openBoardId: string | null): string {
  if (element.inInbox) return "Inbox";
  const board = element.boardId ?? null;
  if (board === openBoardId) return "This board";
  if (board === null) return "Main canvas";
  const parent = elements.find((el) => el.type === "board" && (el as { childBoardId?: string }).childBoardId === board);
  return parent ? getElementTitle(parent) : "Another board";
}

/** Look tagged elements up again, so what is sent is what they say now. Deleted ones drop out. */
export function describeTagged(
  ids: string[],
  elements: CanvasElement[],
  openBoardId: string | null,
  earlierIds: string[] = [],
): TaggedElementContext[] {
  const byId = new Map(elements.map((el) => [el.id, el]));
  const describe = (id: string, earlier: boolean): TaggedElementContext | null => {
    const el = byId.get(id);
    if (!el) return null;
    const text = getElementBody(el, 600);
    const inside = el.type === "container"
      ? elements.filter((c) => c.containerId === id)
      : el.type === "board"
        ? elements.filter((c) => c.boardId === (el as { childBoardId?: string }).childBoardId)
        : [];
    const contains = inside.filter(isTaggable).slice(0, 20).map((c) => getElementTitle(c));
    const meta = (el as { taskMetadata?: { status?: string; priority?: string; dueDate?: string } }).taskMetadata;
    const task = meta?.status
      ? [meta.status.replace(/_/g, " "), meta.priority && `${meta.priority} priority`, meta.dueDate && `due ${meta.dueDate}`].filter(Boolean).join(", ")
      : "";
    return {
      title: getElementTitle(el),
      type: elementTypeName(el),
      where: elementPlace(el, elements, openBoardId),
      ...(text ? { text } : {}),
      ...(el.hypercubeTags?.length ? { faces: [...el.hypercubeTags] } : {}),
      ...(el.coreLink?.why ? { servesCore: el.coreLink.why } : {}),
      ...(task ? { task } : {}),
      ...(contains.length > 0 ? { contains } : {}),
      ...(earlier ? { earlier: true } : {}),
    };
  };
  const now = ids.slice(0, MAX_TAGS);
  const room = MAX_TAGS - now.length;
  const before = room > 0 ? earlierIds.filter((id) => !now.includes(id)).slice(-room) : [];
  return [
    ...now.map((id) => describe(id, false)),
    ...before.map((id) => describe(id, true)),
  ].filter((t): t is TaggedElementContext => !!t);
}

const NOTE_MAX = 3500;

/**
 * What the change-proposing request says about tagged elements. Only elements
 * in its inventory can be changed; the rest are passed as reading material.
 */
export function tagInstruction(ids: string[], earlierIds: string[], elements: CanvasElement[], changeable: Set<string>): string {
  const byId = new Map(elements.map((el) => [el.id, el]));
  const line = (id: string): string => {
    const el = byId.get(id);
    if (!el) return "";
    if (changeable.has(id)) return `- @${tagLabel(el)} is element id ${id}`;
    const body = getElementBody(el, 400);
    return `- @${tagLabel(el)} is kept elsewhere: use it as reference, do not target it.${body ? ` It says: ${body}` : ""}`;
  };
  const list = (from: string[]) => from.map(line).filter(Boolean).join("\n");
  const now = list(ids);
  const before = list(earlierIds.filter((id) => !ids.includes(id)));
  return [
    now && `Elements the designer tagged in this request. It is about these. Anything else marked as selected only matters if the request says so ("these", "the selection"):\n${now}`,
    before && `Tagged earlier in the conversation. Only relevant if the request refers back to them ("it", "that card"):\n${before}`,
  ].filter(Boolean).join("\n\n").slice(0, NOTE_MAX);
}
