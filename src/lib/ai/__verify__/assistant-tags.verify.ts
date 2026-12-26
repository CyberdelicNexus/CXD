// Run: npx tsx src/lib/ai/__verify__/assistant-tags.verify.ts
import assert from "node:assert/strict";
import type { CanvasElement } from "@/types/canvas-elements";
import {
  MAX_TAGS, describeTagged, findTagQuery, insertTags, liveTags, removeTag, searchTaggable, splitByLabels, tagInstruction, tagLabel, withoutTags,
} from "../assistant-tags";
import { getTaggedElementsBlock } from "../system-prompts";
import { isActionableMessage } from "../canvas-operations";

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`ok ${name}`); };
const el = (id: string, content: string, extra: object = {}) =>
  ({ id, type: "text", content, x: 0, y: 0, width: 10, height: 10, zIndex: 1, ...extra }) as unknown as CanvasElement;

check("finds the tag being typed, not an email address", () => {
  assert.deepEqual(findTagQuery("make @Wel", 9), { start: 5, query: "Wel" });
  assert.deepEqual(findTagQuery("@", 1), { start: 0, query: "" });
  assert.deepEqual(findTagQuery("a\n@Welcome rit", 14), { start: 2, query: "Welcome rit" });
  assert.equal(findTagQuery("me@site", 7), null);
  assert.equal(findTagQuery("@one\ntwo", 8), null);
});

check("search: best match first, open board first, no connectors, unnamed only on request", () => {
  const els = [
    el("a", "The peak"), el("b", "Peak moment", { boardId: "other" }), el("c", "Peak"),
    el("d", ""), el("l", "Peak line", { type: "line" }), el("h", "Peak cube", { surface: "hypercube" }),
    el("t", "Peak task", { taskMetadata: { status: "completed", isArchived: true } }),
  ];
  assert.deepEqual(searchTaggable(els, "peak").map((e) => e.id), ["c", "b", "a"]);
  assert.deepEqual(searchTaggable(els, "").map((e) => e.id), ["c", "a", "b"]);
  assert.equal(searchTaggable(els, "", { selectedIds: ["a"] })[0].id, "a");
  assert.deepEqual(searchTaggable(els, "peak", { excludeIds: ["c"] }).map((e) => e.id), ["b", "a"]);
  assert.deepEqual(searchTaggable(els, "untitled").map((e) => e.id), ["d"]);
});

check("insert puts the caret after the tag and keeps words apart", () => {
  assert.deepEqual(insertTags("make @We shorter", 5, 8, ["Welcome ritual"]), { text: "make @Welcome ritual shorter", caret: 21 });
  assert.deepEqual(insertTags("connect", 7, 7, ["A", "B"]), { text: "connect @A @B ", caret: 14 });
});

check("a tag lives as long as its name is in the text", () => {
  const tags = [{ id: "1", label: "Peak" }, { id: "2", label: "Peak moment" }];
  assert.deepEqual(liveTags("@Peak and @Peak moment", tags).map((t) => t.id), ["1", "2"]);
  assert.deepEqual(liveTags("see @Peak moment", tags).map((t) => t.id), ["2"]);
  const same = [{ id: "1", label: "Step" }, { id: "2", label: "Step" }];
  assert.equal(liveTags("@Step @Step", same).length, 2);
  assert.equal(liveTags("@Step", same).length, 1);
  assert.equal(removeTag("make @Peak shorter", tags[0]), "make shorter");
});

check("an element's name cannot trigger a command", () => {
  const tags = [{ id: "1", label: "Draw the map and add flow" }];
  const text = "what do you think of @Draw the map and add flow";
  assert.equal(withoutTags(text, tags), "what do you think of that");
  assert.equal(isActionableMessage(withoutTags("thoughts on @Draw the map and add flow", tags)), false);
  assert.equal(isActionableMessage(withoutTags("make @Draw the map and add flow shorter", tags)), true);
});

check("labels are one short line", () => {
  assert.equal(tagLabel(el("a", "Hello   there\nmore")), "Hello there");
  assert.equal(tagLabel(el("a", "x".repeat(100))).length, 40);
});

check("sent text splits into names and plain text without losing anything", () => {
  const text = "make @Peak moment\nlike @Peak, not me@x";
  const parts = splitByLabels(text, ["Peak", "Peak moment"]);
  assert.equal(parts.map((p) => p.text).join(""), text);
  assert.deepEqual(parts.filter((p) => p.tag).map((p) => p.text), ["@Peak moment", "@Peak"]);
});

check("what the chat is told: live content, children, earlier tags, deleted ones dropped", () => {
  const els = [
    el("c", "", { type: "container", label: "Arrival" }), el("k", "Shoes off", { containerId: "c" }),
    el("t", "Book pool\nTwo evenings", { taskMetadata: { status: "in_progress", dueDate: "2027-01-08" }, boardId: "b1" }),
  ];
  const got = describeTagged(["c", "gone"], els, null, ["t", "c"]);
  assert.equal(got.length, 2);
  assert.deepEqual(got[0].contains, ["Shoes off"]);
  assert.equal(got[1].earlier, true);
  assert.equal(got[1].task, "in progress, due 2027-01-08");
  const many = Array.from({ length: 30 }, (_, i) => el(`m${i}`, `Card ${i}`));
  assert.equal(describeTagged(many.map((m) => m.id), many, null, ["m29"]).length, MAX_TAGS);
  const block = getTaggedElementsBlock(got);
  assert.match(block, /In this message:\n- @Arrival/);
  assert.match(block, /Earlier in this conversation:\n- @Book pool .*Two evenings/);
});

check("the chat route ignores malformed tags and bounds long ones", () => {
  assert.equal(getTaggedElementsBlock("x"), "");
  assert.equal(getTaggedElementsBlock([null, 3, {}, { title: 4 }]), "");
  assert.ok(getTaggedElementsBlock(Array.from({ length: 50 }, () => ({ title: "t".repeat(999), text: "y".repeat(9999) }))).length < 10000);
});

check("change requests: only listed elements are offered as targets", () => {
  const els = [el("a", "Here"), el("b", "There\nfar away text")];
  const note = tagInstruction(["a", "b"], [], els, new Set(["a"]));
  assert.match(note, /@Here is element id a/);
  assert.match(note, /@There is kept elsewhere.*far away text/);
  assert.ok(!/element id b/.test(note));
  assert.equal(tagInstruction([], [], els, new Set()), "");
});

console.log(`${n} checks passed`);
