// npx tsx src/lib/__verify__/constellation.verify.ts
import { buildConstellation, coreWeight, namesAbove, MAX_ELEMENT_STARS, anchorId } from "@/lib/living-face/constellation";
import { cameraMatrix, starPosition } from "@/lib/living-face/face-space";
import { projectPoint } from "@/components/cxd/canvas/hypercube-geometry";
import { createDefaultProject, type CXDProject } from "@/types/cxd-schema";

let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`, ok ? "" : extra);
};

const note = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, type: "freeform", cardType: "note", noteTitle: `Note ${id}`, x: 0, y: 0, width: 1, height: 1, zIndex: 0, hypercubeTags: ["Meaning Architecture"], ...over }) as any;
const project = (elements: any[], edges: any[] = [], meaning: Partial<CXDProject["contextAndMeaning"]> = {}): CXDProject => {
  const p = createDefaultProject("p", "P", "u");
  p.contextAndMeaning = { world: "", story: "", magic: "", ...meaning };
  p.canvasLayout = { ...p.canvasLayout, elements, edges } as any;
  return p;
};
const star = (c: ReturnType<typeof buildConstellation>, id: string) => c.stars.find((s) => s.id === id);

const empty = buildConstellation(project([]));
check("an empty face has three unlit anchors and no lines", empty.stars.length === 3 && empty.stars.every((s) => s.weight === 0) && empty.links.length === 0, empty);

const edge = { id: "x", fromNodeId: "a", toNodeId: "b" };
const base = project([note("a"), note("b"), note("c", { hypercubeTags: ["Sensory Domains"] }), { id: "box", type: "container", label: "Acts", hypercubeTags: ["Meaning Architecture"] }, note("kid", { containerId: "box", hypercubeTags: [] })], [edge, { id: "y", fromNodeId: "a", toNodeId: "c" }], { world: "A drowned observatory", story: "You sink until the dark answers" });
const c = buildConstellation(base);
check("only this face's elements, counting what a tagged container holds", ["a", "b", "box", "kid"].every((id) => star(c, id)) && !star(c, "c"), c.stars.map((s) => s.id));
check("lines are the real connector, the container and the written anchors", c.links.length === 3, c.links);
check("nothing is proposed", c.stars.every((s) => s.phase === "solid"));
check("the same project always looks the same", JSON.stringify(buildConstellation(base)) === JSON.stringify(c));

const with1 = (el: any) => ({ ...base, canvasLayout: { ...base.canvasLayout!, elements: [...base.canvasLayout!.elements!, el] } }) as CXDProject;
const proposed = { ...with1(note("new")), contextAndMeaning: { ...base.contextAndMeaning, magic: "Breath moves the light" } } as CXDProject;
const g = buildConstellation(base, proposed);
check("a proposed element is a ghost, a proposed answer is changing", star(g, "new")?.phase === "ghost" && star(g, anchorId("magic"))?.phase === "changing");
check("nothing already there moves for a proposal", c.stars.every((s) => { const n = star(g, s.id)!; return n.u === s.u && n.v === s.v && n.d === s.d; }));
const applied = buildConstellation(proposed);
check("applied, the ghost is solid in the same place", star(applied, "new")!.phase === "solid" && star(applied, "new")!.u === star(g, "new")!.u && star(applied, "new")!.v === star(g, "new")!.v);

const grouped = Array.from({ length: 24 }, (_, i) => (i % 6 === 0 ? { id: `b${i}`, type: "container", label: `Box ${i}`, hypercubeTags: ["Meaning Architecture"] } : note(`q${i}`, i % 3 ? { containerId: `b${i - (i % 6)}`, hypercubeTags: [] } : {})));
const later = project([...grouped, note("n1"), note("n2")]);
const waiting = buildConstellation(project(grouped), later);
const done = buildConstellation(later);
check("among grouped cards too, applying moves nothing", done.stars.every((s) => { const w = star(waiting, s.id)!; return w.u === s.u && w.v === s.v && w.d === s.d; }));
const loop = project([{ id: "x", type: "container", containerId: "y", hypercubeTags: ["Meaning Architecture"] }, { id: "y", type: "container", containerId: "x", hypercubeTags: ["Meaning Architecture"] }]);
check("containers that hold each other don't hang it", buildConstellation(loop).stars.length === 5);

const spot = (id: string, u: number, v: number, kind: "anchor" | "element" = "element") => ({ id, u, v, kind });
check("a name moves above when an anchor's is underneath", namesAbove([spot("x", 0.05, -0.45), spot("s", 0, -0.52, "anchor")]).has("x") && !namesAbove([spot("x", -0.6, -0.5), spot("s", 0.5, 0.5, "anchor")]).has("x"));

const without = { ...base, canvasLayout: { ...base.canvasLayout!, elements: base.canvasLayout!.elements!.filter((e) => e.id !== "b"), edges: [] } } as CXDProject;
const l = buildConstellation(base, without);
check("a proposed removal is leaving, with its line", star(l, "b")?.phase === "leaving" && l.links.some((k) => k.phase === "leaving"), l.links);
const reworded = { ...base, canvasLayout: { ...base.canvasLayout!, elements: base.canvasLayout!.elements!.map((e) => (e.id === "a" ? { ...e, noteTitle: "Other" } : { ...e, x: 50 })) } } as CXDProject;
const r = buildConstellation(base, reworded);
check("a reworded card is changing, a moved one is not", star(r, "a")?.phase === "changing" && star(r, "b")?.phase === "solid");

const many = project(Array.from({ length: 200 }, (_, i) => note(`n${i}`)));
const crowd = buildConstellation(many, { ...many, canvasLayout: { ...many.canvasLayout!, elements: [...many.canvasLayout!.elements!, note("late")] } } as CXDProject);
check("a crowd is capped, counted, and keeps the proposal", crowd.stars.length === MAX_ELEMENT_STARS + 3 && crowd.hidden === 201 - MAX_ELEMENT_STARS && star(crowd, "late")?.phase === "ghost", [crowd.stars.length, crowd.hidden]);
check("every star is inside the frame", crowd.stars.every((s) => Math.abs(s.u) <= 0.84 && Math.abs(s.v) <= 0.84 && s.d >= 0 && s.d <= 1));
const gaps = crowd.stars.map((s, i) => Math.min(...crowd.stars.filter((_, j) => j !== i).map((o) => Math.hypot(o.u - s.u, o.v - s.v))));
check("stars do not sit on each other", Math.min(...gaps) > 0.04, Math.min(...gaps));
check("the core is dark without an intention", coreWeight(project([])) === 0, coreWeight(project([])));

// The 3D layer has to land exactly on the drawn cube.
let worst = 0;
for (const rotation of [{ x: -25, y: -35 }, { x: -90, y: 0 }, { x: 40, y: 700 }, { x: 0, y: 180 }]) {
  const m = cameraMatrix(rotation);
  for (const p of [[100, 100, 100], [-100, 100, 60], [0, 40, 0], [13, -70, 88]]) {
    const cam = [0, 4, 8].map((o) => m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2]);
    const k = 600 / (600 - cam[2]);
    const drawn = projectPoint(p, rotation);
    worst = Math.max(worst, Math.hypot(400 + cam[0] * k - drawn.x, 400 - cam[1] * k - drawn.y));
  }
}
check("3D and drawn cube agree to a hundredth of a pixel", worst < 0.01, worst);
let out = 0;
for (const open of [0, 0.5, 1]) for (const s of crowd.stars) {
  const at = projectPoint(starPosition(s, open), { x: -90, y: 0 });
  out = Math.max(out, Math.abs(at.x - 400), Math.abs(at.y - 400));
}
check("opened or closed, stars stay behind the glass", out < 120, out);

if (failed) process.exit(1);
