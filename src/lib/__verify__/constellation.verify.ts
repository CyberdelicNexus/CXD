// npx tsx src/lib/__verify__/constellation.verify.ts
import { buildConstellation, conceptId, readSupport, coreWeight, faceId, focusOn, CORE_ID, FOLD_AT, LOOSE, MAX_ELEMENT_STARS, type Constellation } from "@/lib/living-face/constellation";
import { cameraMatrix, faceFacing, starPosition, wayTo } from "@/lib/living-face/face-space";
import { coreMoved, openingQuestions } from "@/lib/living-face/core-link";
import { buildReflectionPrompt, readReflectionReply, readReflectionRequest, reflectionSystemPrompt } from "@/lib/ai/reflection";
import { applyElementUpdates, canvasElementToYMap, yMapToCanvasElement } from "@/lib/yjs/element-serializers";
import { elementMatchesFace } from "@/types/canvas-elements";
import * as Y from "yjs";
import { elementName, elementSays } from "@/lib/living-face/element-says";
import { pairKey, pairQuestions, relationOf, weakestPair } from "@/lib/living-face/face-pairs";
import { askAboutLink, askAboutPair, askAboutStar, heldText, linkText, starGlance, supportText, wayText } from "@/lib/living-face/glance";
import { nameOffset, placeNames, type NameSide } from "@/lib/living-face/names";
import { CUBE_FACES, EDGE_ADJACENT_FACES, getRotationForFace, projectPoint } from "@/components/cxd/canvas/hypercube-geometry";
import { createDefaultProject, type CXDProject } from "@/types/cxd-schema";

let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`, ok ? "" : extra);
};

const MEANING = CUBE_FACES.findIndex((f) => f.id === "contextAndMeaning");
const SENSORY = CUBE_FACES.findIndex((f) => f.id === "sensoryDomains");
const STATES = CUBE_FACES.findIndex((f) => f.id === "stateMapping");
const PLANES = CUBE_FACES.findIndex((f) => f.id === "realityPlanes");

const note = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, type: "freeform", cardType: "note", noteTitle: `Note ${id}`, x: 0, y: 0, width: 1, height: 1, zIndex: 0, hypercubeTags: ["Meaning Architecture"], ...over }) as any;
const project = (elements: any[], edges: any[] = [], over: Partial<CXDProject> = {}): CXDProject => {
  const p = { ...createDefaultProject("p", "P", "u"), contextAndMeaning: { world: "", story: "", magic: "" }, ...over } as CXDProject;
  p.canvasLayout = { ...p.canvasLayout, elements, edges } as any;
  return p;
};
const open = (p: CXDProject, proposed: CXDProject | null = null, face = MEANING) => buildConstellation(p, { face, proposed });
const star = (c: Constellation, id: string) => c.stars.find((s) => s.id === id)!;
const line = (c: Constellation, a: string, b: string) => c.links.find((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
const elements = (c: Constellation) => c.stars.filter((s) => s.kind === "element");

// ── One face ──
const empty = open(project([]));
check("an empty face has its unlit concepts, the core, and no lines", empty.stars.length === 4 && empty.stars.every((s) => s.weight === 0) && empty.links.length === 0, empty);
check("every face has its own concepts", CUBE_FACES.map((_, i) => open(project([]), null, i).stars.filter((s) => s.kind === "concept").length).join() === "7,5,6,4,4,3");

const base = project(
  [
    note("a"), note("b"), note("lone"),
    note("c", { hypercubeTags: ["Sensory Domains"] }),
    note("both", { noteTitle: "Magic water", hypercubeTags: ["Meaning Architecture", "State Mapping"] }),
    { id: "box", type: "container", label: "Acts", hypercubeTags: ["Meaning Architecture"] },
    note("kid", { containerId: "box", hypercubeTags: [] }),
    note("heart", { hypercubeTags: ["Core"], noteTitle: "Why we do this" }),
  ],
  [
    { id: "x", fromNodeId: "a", toNodeId: "b", label: { text: "leads to" } }, { id: "y", fromNodeId: "a", toNodeId: "c" },
    { id: "z", fromNodeId: "b", toNodeId: "heart" }, { id: "gone", fromNodeId: "a", toNodeId: "deleted" },
  ],
  { contextAndMeaning: { world: "A drowned observatory", story: "You sink until the dark answers", magic: "" }, intentionCore: { projectName: "P", mainConcept: "Stillness as a doorway", coreMessage: "" } },
);
const c = open(base);
check("only this face's elements, counting what a tagged container holds", elements(c).map((s) => s.id).sort().join() === "a,b,both,box,kid,lone", elements(c).map((s) => s.id));
check("a connector is a line, with what it says", line(c, "a", "b")?.kind === "connector" && line(c, "a", "b")?.label === "leads to");
check("a container holds its card", line(c, "box", "kid")?.kind === "holds");
check("written answers serve the core, unwritten ones don't", !!line(c, conceptId("contextAndMeaning.world"), CORE_ID) && !line(c, conceptId("contextAndMeaning.magic"), CORE_ID));
check("a card named after a concept is joined to it", line(c, "both", conceptId("contextAndMeaning.magic"))?.kind === "names");
check("a card on two faces points to the other", line(c, "both", faceId(STATES))?.kind === "face" && star(c, "both").faces.join() === String(STATES));
check("so does a connector to a card on another face", line(c, "a", faceId(SENSORY))?.through[0].id === "c" && linkText(line(c, "a", faceId(SENSORY))!, c.stars) === "Connected to Note c on Sensory Domains", c.links);
check("faces with nothing in common are left out", !star(c, faceId(PLANES)) && c.stars.filter((s) => s.kind === "face").length === 2);
check("the way to the core follows the connectors", star(c, "b").reach === 1 && star(c, "a").reach === 2 && star(c, "a").via.join() === "Note b,Why we do this" && star(c, "lone").reach === null, [star(c, "a"), star(c, "b")]);
check("the line to the core is drawn from the last card on this face", !!line(c, "b", CORE_ID) && !line(c, "a", CORE_ID));
check("counts are of this face, and wiring alone holds nothing", c.total === 6 && c.held === 0 && star(c, CORE_ID).total === 6, [c.total, c.held]);
check("nothing is proposed", c.stars.every((s) => s.phase === "solid") && c.links.every((l) => l.phase === "solid"));
check("the same project always looks the same", JSON.stringify(open(base)) === JSON.stringify(c));
check("titles only match whole words", !line(open(project([note("s", { noteTitle: "Storyboard, or br" })])), "s", conceptId("contextAndMeaning.story")));
const vr = open(project([note("v", { noteTitle: "VR headset", hypercubeTags: ["Reality Planes"] }), note("w", { noteTitle: "vr", hypercubeTags: ["Reality Planes"] })]), null, PLANES);
check("planes are also known by their code, as written", !!line(vr, "v", conceptId("realityPlanes.VR")) && !line(vr, "w", conceptId("realityPlanes.VR")));
const boarded = open(project([{ id: "bd", type: "board", childBoardId: "b1", title: "Sea", hypercubeTags: ["Meaning Architecture", "Core"] }, note("in", { boardId: "b1" })] as any[]));
check("a board leads what is inside it to the core", star(boarded, "in").reach === 1 && line(boarded, "bd", "in")?.kind === "holds");

// ── Experience blocks are windows onto a face, not part of it ──
const win = (id: string, componentKey: string, tag: string) => ({ id, type: "experienceBlock", componentKey, title: id, hypercubeTags: [tag] }) as any;
const windows = project(
  [win("Meaning", "contextAndMeaning", "Meaning Architecture"), win("Presence Types", "presenceTypes", "Presence Types"), win("Intention", "intentionCore", "Core"), note("m"), note("far")],
  [{ id: "1", fromNodeId: "Presence Types", toNodeId: "m" }, { id: "2", fromNodeId: "m", toNodeId: "Intention" }, { id: "3", fromNodeId: "Meaning", toNodeId: "Presence Types" }],
);
const seen = open(windows);
const PRESENCE = CUBE_FACES.findIndex((f) => f.id === "presence");
check("a window is never a star, and never counted", elements(seen).map((s) => s.id).join() === "m,far" && seen.total === 2 && buildConstellation(windows).total === 2 && !elementMatchesFace(windows.canvasLayout!.elements![0], "Meaning Architecture", windows.canvasLayout!.elements!), elements(seen).map((s) => s.id));
check("a connector to one still leads to its face", line(seen, "m", faceId(PRESENCE))?.kind === "face" && linkText(line(seen, "m", faceId(PRESENCE))!, seen.stars) === "Connected to Presence Types", seen.links);
check("and to the core", star(seen, "m").bond === "linked" && star(seen, "m").reach === 1 && star(seen, "far").bond === "none");
const closed = line(buildConstellation(windows), faceId(MEANING), faceId(PRESENCE));
check("two windows joined to each other tie no faces together", closed?.through.map((t) => t.id).join() === "m", closed);

// ── Held: the designer has said why ──
const CORE_SAYS = "Stillness as a doorway";
const because = (why: string, core = CORE_SAYS) => ({ coreLink: { why, core, at: "" } });
const why = (over: Record<string, any>, p: CXDProject = base): CXDProject => ({ ...p, canvasLayout: { ...p.canvasLayout!, elements: p.canvasLayout!.elements!.map((e) => ({ ...e, ...over[e.id] })) } }) as CXDProject;
const h = open(why({ lone: because("It is the only silence"), box: because("Each act slows them down") }));
check("said why, it is held, with a line of its own", star(h, "lone").bond === "held" && star(h, "lone").why === "It is the only silence" && line(h, "lone", CORE_ID)?.held === 1 && linkText(line(h, "lone", CORE_ID)!, h.stars) === "“It is the only silence”");
check("what a container is for covers what it holds", star(h, "kid").bond === "held" && star(h, "kid").coveredBy === "Acts" && !line(h, "kid", CORE_ID) && wayText(star(h, "kid")) === "Serves the core as part of Acts" && h.held === 3, [star(h, "kid"), h.held]);
check("a tag to the core, or a connector, hangs by a thread", line(h, "b", CORE_ID)?.held === 0 && star(h, "b").bond === "linked" && star(h, "a").bond === "linked" && star(h, "both").bond === "none");
check("what is left to reflect on: linked first, no containers' contents", h.toReflect.map((t) => t.id).join() === "b,a,both" || h.toReflect.map((t) => t.id).join() === "a,b,both", h.toReflect);
check("closed, the line to the core shows how much is held", line(buildConstellation(why({ lone: because("x") })), faceId(MEANING), CORE_ID)?.held === 1 / 6 && heldText(6, 1) === "1 of 6 elements tied to the core in your words");
const shifted = open(why({ lone: because("Loud on purpose", "Noise and collision in a crowd") }));
check("when the core changes, it asks again, first", star(shifted, "lone").bond === "moved" && shifted.held === 0 && shifted.toReflect[0].id === "lone" && line(shifted, "lone", CORE_ID)?.held === 0);
check("a typo in the core changes nothing", !coreMoved("Stillness as a doorway into the sea at night", "Stillness, as a doorway into the sea by night") && coreMoved("Stillness as a doorway", "Noise and collision") && !coreMoved("", ""));
check("its first question says so", openingQuestions("x", MEANING, true)[0].includes("changed") && !openingQuestions("x", MEANING)[0].includes("changed"));
const openers = CUBE_FACES.flatMap((_, i) => openingQuestions("lone", i));
check("every opening is one short question, with no name cut to fit", openers.length === 30 && openers.every((q) => !/[“…]/.test(q) && q.length < 90 && q.endsWith("?") && q.split("?").length === 2), openers);
check("two elements don't open with the same question", new Set(["a", "b"].map((id) => openingQuestions(id, MEANING)[0])).size === 2);
const ydoc = new Y.Doc();
const yEl = canvasElementToYMap(note("k", because("Kept")));
ydoc.getMap("e").set("k", yEl);
check("it is saved with the element", yMapToCanvasElement(yEl).coreLink?.why === "Kept");
applyElementUpdates(yEl, because("Kept again") as any);
check("and replaced as a whole", JSON.stringify(yMapToCanvasElement(yEl).coreLink) === JSON.stringify(because("Kept again").coreLink));

// ── What holds the core up ──
const s0 = readSupport(base);
const s1 = readSupport(why({ lone: { coreLink: { why: "It is the only silence", core: CORE_SAYS, at: "2" } }, c: { coreLink: { why: "The body goes first", core: CORE_SAYS, at: "3" } } }));
check("support is counted on every face, and once overall", s0.held === 0 && s0.total === 7 && s0.faces[MEANING].total === 6 && s1.held === 2 && s1.faces[MEANING].held === 1 && s1.faces[SENSORY].held === 1, [s0.total, s1.held]);
check("reasons are the designer's, newest first", s1.reasons.map((r) => r.why).join() === "The body goes first,It is the only silence" && s0.reasons.length === 0);
check("what to ask about next is the same as on the face", s1.toReflect.map((t) => t.id).sort().join() === "a,b,both,box" && s1.standing.get("lone")!.bond === "held", s1.toReflect);
check("what a reason adds is said of its face, before and after", supportText(s0, SENSORY, false) === "Nothing on Sensory says how it serves your core yet. This would be the first." && supportText(s1, SENSORY, true) === "The first on Sensory. 2 of 7 elements now hold your core, none yet from States.", [supportText(s0, SENSORY, false), supportText(s1, SENSORY, true)]);

// ── Elements, whole ──
const long = "Create an olfactory prototype brief with one low-intensity, short-duration scent cue that arrives before anything is seen, and is gone by the time it is noticed";
const longSays = elementSays(note("L", { noteTitle: "", noteBody: "", content: `<p>${long}</p><p>Second line</p>` }), []);
check("a long first line is all there", longSays.title === "" && longSays.text === `${long}\nSecond line`, longSays);
check("a short one is the title", JSON.stringify(elementSays(note("s", { noteTitle: "Brass lantern", noteBody: "<p>A lamp &amp; a rule</p>", content: "Brass lantern" }), [])) === JSON.stringify({ title: "Brass lantern", text: "A lamp & a rule", holds: [] }), elementSays(note("s", { noteTitle: "Brass lantern", noteBody: "<p>A lamp &amp; a rule</p>" }), []));
check("a label that had to be cut says so", elementName(note("L", { noteTitle: "", content: long })).endsWith("…") && elementName(note("s", { noteTitle: "Brass lantern" })) === "Brass lantern", elementName(note("L", { noteTitle: "", content: long })));
check("a container says what it holds", elementSays(base.canvasLayout!.elements!.find((e) => e.id === "box")!, base.canvasLayout!.elements!).holds.join() === "Note kid");
check("every type of element can be shown", (["text", "shape", "image", "link", "table", "board", "line"] as const).every((type) => typeof elementSays({ id: "q", type } as any, []).text === "string"));

// ── Two faces ──
const everyPair = CUBE_FACES.flatMap((_, a) => CUBE_FACES.map((__, b) => [a, b])).filter(([a, b]) => a < b);
check("every pair of faces has its own words", everyPair.length === 15 && new Set(everyPair.map(([a, b]) => relationOf(a, b))).size === 15 && everyPair.every(([a, b]) => relationOf(a, b) === relationOf(b, a) && relationOf(a, b).endsWith(".") && pairQuestions(a, b).every((q) => q.endsWith("?"))));
const meaningAndStates = s0.shared.get(pairKey(STATES, MEANING));
check("what two faces share is known whichever way it is asked", meaningAndStates?.map((e) => e.id).join() === "both" && s0.shared.get(pairKey(MEANING, STATES)) === meaningAndStates);
const pairPick = weakestPair([0, 3, 0, 2, 0, 5], new Map([[pairKey(1, 3), [1]], [pairKey(5, 3), [1, 2]]]));
check("the pair to look at is two used neighbours with least between them", pairPick?.slice().sort().join() === "1,5" && weakestPair([0, 0, 4, 0, 0, 0], new Map()) === null, pairPick);
check("asking about a pair names both and tags what they share", askAboutPair([MEANING, STATES], meaningAndStates!, base.canvasLayout!.elements!).tags[0].id === "both" && askAboutPair([MEANING, PLANES], [], []).text.includes("Reality Planes"));

// ── What the assistant may say back ──
const talk = readReflectionRequest({ element: { title: "Brass lantern", type: "Card", text: "<b>A lamp that dims</b>" }, face: "Sensory Domains", core: CORE_SAYS, turns: [{ question: "What do you notice?", answer: "The light goes down when people breathe slowly, so they learn that being quiet changes the room" }, { question: "", answer: "x" }] })!;
check("a request is bounded and cleaned", talk.turns.length === 1 && talk.element.text === "A lamp that dims" && buildReflectionPrompt(talk).includes(CORE_SAYS));
check("nothing answered, or no core, is refused", !readReflectionRequest({ ...talk, turns: [] }) && !readReflectionRequest({ ...talk, core: " " }) && !readReflectionRequest(null) && !readReflectionRequest({ ...talk, turns: "x" }));
const reply = (insight: string, question = "What happens to someone who can't be quiet?") => readReflectionReply({ insight, question }, talk);
check("their own words come back", reply("When people breathe slowly the light goes down, so being quiet changes the room")?.insight.startsWith("When people") === true);
check("someone else's idea does not", reply("The lantern symbolises transcendence and invites profound collective healing")?.insight === "" && reply("")?.insight === "");
check("nor the core repeated back", reply("Stillness as a doorway")?.insight === "");
check("an answer instead of a question is refused", reply("", "It could represent calm.") === null);

const two = readReflectionRequest({ element: { title: "Sensory Domains", type: "side", text: "Touch leads" }, other: { title: "State Mapping", type: "side", text: "Awe" }, core: "", turns: talk.turns })!;
check("two faces can be thought about before there is a core", !!two && two.other?.title === "State Mapping" && buildReflectionPrompt(two).includes("The other side: \"State Mapping\"") && reflectionSystemPrompt(two) !== reflectionSystemPrompt(talk));
check("but not with one of them missing", !readReflectionRequest({ ...two, other: { title: "" } }));

// ── Focus ──
const f = focusOn(c, "a")!;
check("pointing at a card lights its links and its whole way to the core", ["a", "b", CORE_ID, faceId(SENSORY)].every((id) => f.stars.has(id)) && f.stars.size === 4 && f.links.size === 3, [Array.from(f.stars), Array.from(f.links)]);
check("a lone card lights alone", focusOn(c, "lone")!.stars.size === 1);
check("a name in common is not a way to the core", !focusOn(c, "both")!.links.has(`${conceptId("contextAndMeaning.magic")}|${CORE_ID}`) && !focusOn(c, "both")!.stars.has(CORE_ID));
check("pointing at a line lights its two ends", focusOn(c, line(c, "a", "b")!.id)!.stars.size === 2);
check("loose points at what has no reason yet", Array.from(focusOn(h, LOOSE)!.stars).sort().join() === "a,b,both,core");
check("something that is gone has no focus", focusOn(c, "nope") === null);

// ── Words ──
check("a star says how it stands", starGlance(star(c, "b"), c) === "Card · 1 link · linked to the core, not why yet" && wayText(star(c, "a")) === "Linked to the core through Note b, then Why we do this, but not why yet" && wayText(star(c, "lone")) === "Not connected to the core yet", [starGlance(star(c, "b"), c), wayText(star(c, "a"))]);
check("lines say what they stand for", linkText(line(c, "a", "b")!, c.stars) === "“leads to”" && linkText(line(c, "both", faceId(STATES))!, c.stars) === "Also part of State Mapping");
const all = base.canvasLayout!.elements!;
const asked = askAboutLink(line(c, "a", "b")!, c.stars, all);
check("asking about a line tags both cards", asked.tags.map((t) => t.id).join() === "a,b" && asked.tags.every((t) => asked.text.includes(`@${t.label}`)), asked);
check("asking about a card tags it", askAboutStar(star(c, "lone"), all).tags[0].id === "lone");
check("every star and line has words", c.links.every((l) => linkText(l, c.stars) && askAboutLink(l, c.stars, all).text) && c.stars.every((s) => starGlance(s, c) && askAboutStar(s, all).text));

// ── Proposals ──
const with1 = (el: any) => ({ ...base, canvasLayout: { ...base.canvasLayout!, elements: [...all, el] } }) as CXDProject;
const proposed = { ...with1(note("new")), contextAndMeaning: { ...base.contextAndMeaning, magic: "Breath moves the light" } } as CXDProject;
proposed.canvasLayout!.edges = [...base.canvasLayout!.edges!, { id: "n", fromNodeId: "new", toNodeId: "lone" }, { id: "n2", fromNodeId: "lone", toNodeId: "heart" }] as any;
const g = open(base, proposed);
check("a proposed element is a ghost, a proposed answer is changing", star(g, "new").phase === "ghost" && star(g, conceptId("contextAndMeaning.magic")).phase === "changing");
check("so is what it would connect, and the reach it would bring", line(g, "new", "lone")?.phase === "ghost" && line(g, "lone", CORE_ID)?.phase === "ghost" && star(g, "new").reach === 2 && star(g, "new").bond === "linked" && !g.toReflect.some((t) => t.id === "new"), star(g, "new"));
const same = (a: Constellation, b: Constellation) => elements(a).concat(a.stars.filter((s) => s.kind === "concept")).every((s) => { const n = star(b, s.id); return n && n.u === s.u && n.v === s.v && n.d === s.d; });
check("nothing already there moves for a proposal", same(c, g));
const applied = open(proposed);
check("applied, the ghost is solid in the same place", star(applied, "new").phase === "solid" && same(g, applied));
const grouped = Array.from({ length: 24 }, (_, i) => (i % 6 === 0 ? { id: `b${i}`, type: "container", label: `Box ${i}`, hypercubeTags: ["Meaning Architecture"] } : note(`q${i}`, i % 3 ? { containerId: `b${i - (i % 6)}`, hypercubeTags: [] } : {})));
const later = project([...grouped, note("n1"), note("n2")]);
check("among grouped cards too, applying moves nothing", same(open(project(grouped), later), open(later)));
const loop = project([{ id: "x", type: "container", containerId: "y", hypercubeTags: ["Meaning Architecture"] }, { id: "y", type: "container", containerId: "x", hypercubeTags: ["Meaning Architecture"] }]);
check("containers that hold each other don't hang it", elements(open(loop)).length === 2);
const without = { ...base, canvasLayout: { ...base.canvasLayout!, elements: all.filter((e) => e.id !== "b"), edges: [] } } as CXDProject;
check("a proposed removal is leaving, with its line", star(open(base, without), "b")?.phase === "leaving" && line(open(base, without), "a", "b")?.phase === "leaving");
const reworded = { ...base, canvasLayout: { ...base.canvasLayout!, elements: all.map((e) => (e.id === "a" ? { ...e, noteTitle: "Other" } : { ...e, x: 50 })) } } as CXDProject;
check("a reworded card is changing, a moved one is not", star(open(base, reworded), "a").phase === "changing" && star(open(base, reworded), "b").phase === "solid");

// ── Crowds ──
const many = project(Array.from({ length: 200 }, (_, i) => note(`n${i}`)));
const crowd = open(many, { ...many, canvasLayout: { ...many.canvasLayout!, elements: [...many.canvasLayout!.elements!, note("late")] } } as CXDProject);
check("a crowd is capped, counted, and keeps the proposal", elements(crowd).length === MAX_ELEMENT_STARS && crowd.hidden === 201 - MAX_ELEMENT_STARS && crowd.total === 201 && star(crowd, "late").phase === "ghost", [elements(crowd).length, crowd.hidden]);
check("every element is inside the frame", crowd.stars.every((s) => Math.abs(s.u) <= 0.84 && Math.abs(s.v) <= 0.84 && s.d >= 0 && s.d <= 1));
const spots = crowd.stars;
const gaps = spots.map((s, i) => Math.min(...spots.filter((_, j) => j !== i).map((o) => Math.hypot(o.u - s.u, o.v - s.v))));
check("stars do not sit on each other, or on the core", Math.min(...gaps) > 0.04, Math.min(...gaps));
const boxes = Array.from({ length: 60 }, (_, i) => (i % 10 === 0 ? { id: `b${i}`, type: "container", label: `Box ${i}`, hypercubeTags: ["Meaning Architecture"] } : note(`q${i}`, { containerId: `b${i - (i % 10)}`, hypercubeTags: [] })));
const folded = open(project(boxes, [{ id: "e", fromNodeId: "q1", toNodeId: "q11" }]));
check(`past ${FOLD_AT}, containers keep their cards inside and take over their connectors`, elements(folded).length === 6 && star(folded, "b0").holds.length === 9 && line(folded, "b0", "b10")?.kind === "connector" && folded.hidden === 0 && folded.total === 60, [elements(folded).length, folded.links]);

// ── The whole cube ──
const whole = buildConstellation(base);
check("closed, there are faces and concepts but no single elements", whole.stars.filter((s) => s.kind === "face").length === 6 && whole.stars.filter((s) => s.kind === "concept").length === 29 && elements(whole).length === 0);
const bridge = line(whole, faceId(MEANING), faceId(STATES));
check("faces with an element in common are bridged", bridge?.kind === "bridge" && bridge.through[0].id === "both", whole.links);
check("so are faces a connector joins", line(whole, faceId(MEANING), faceId(SENSORY))?.through[0].id === "a");
const wholeHeld = buildConstellation(why({ box: because("Each act slows them down"), c: because("x") }));
check("each face knows how much of it is held", star(wholeHeld, faceId(MEANING)).held === 2 && star(wholeHeld, faceId(SENSORY)).held === 1 && wholeHeld.total === 7 && wholeHeld.held === 3 && whole.held === 0, [wholeHeld.total, wholeHeld.held]);
check("never more lines than pairs of faces and ways to the core", buildConstellation(project(Array.from({ length: 300 }, (_, i) => note(`n${i}`, { hypercubeTags: ["Meaning Architecture", "State Mapping", "Sensory Domains", "Presence Types", "Trait Mapping", "Reality Planes"] })))).links.length === 21);
check("a whole cube has words too", whole.links.every((l) => linkText(l, whole.stars) && askAboutLink(l, whole.stars, all).text) && whole.stars.every((s) => starGlance(s, whole)));
const staged = project([], [], { experienceFlowStages: [{ id: "s1", name: "Peak", narrativeNotes: "", sensoryDomains: { visual: 90, auditory: 0, olfactory: 0, gustatory: 0, haptic: 0 } }] as any });
const sense = (stageId?: string) => star(buildConstellation(staged, { face: SENSORY, stageId }), conceptId("sensoryDomains.visual")).weight;
check("a stage shows its own senses", sense("s1") === 0.9 && sense() !== 0.9, [sense("s1"), sense()]);
check("the core is dark without an intention", coreWeight(project([])) === 0);

// ── Names keep out of each other's way ──
const name = (id: string, x: number, y: number) => ({ id, x, y, w: 80, h: 18, gap: 16 });
const boxOf = (n: ReturnType<typeof name>, side: NameSide) => { const o = nameOffset(side, n); return [n.x + o.x - n.w / 2, n.y + o.y - n.h / 2]; };
const clash = (names: ReturnType<typeof name>[], sides: Map<string, NameSide>) =>
  names.some((a, i) => names.slice(i + 1).some((b) => { const [p, q] = [boxOf(a, sides.get(a.id)!), boxOf(b, sides.get(b.id)!)]; return Math.abs(p[0] - q[0]) < 78 && Math.abs(p[1] - q[1]) < 16; }));
check("alone, a name goes underneath", placeNames([name("a", 0, 0)], 200).get("a") === "below");
check("at the bottom it goes above", placeNames([name("a", 0, 190)], 200).get("a") === "above");
const close = [name("a", 0, 0), name("b", 20, 6), name("c", -30, 40), name("d", 30, 44)];
check("four stars close together keep four readable names", !clash(close, placeNames(close, 200)));
const moved = [name("a", 0, 0), name("b", 0, -45)];
check("a name stays where it is while that still works", placeNames([moved[0]], 200, new Map([["a", "above" as const]])).get("a") === "above" && placeNames(moved, 200, new Map([["b", "below" as const], ["a", "above" as const]])).size === 2);

// ── Space: the 3D layer has to land exactly on the drawn cube ──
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
const upright = CUBE_FACES.every((_, face) => {
  const seen = (u: number, v: number) => projectPoint(starPosition({ face, u, v, d: 0.3 }, 1), getRotationForFace(face));
  const [mid, right, down] = [seen(0, 0), seen(0.5, 0), seen(0, 0.5)];
  return right.x > mid.x + 20 && Math.abs(right.y - mid.y) < 0.01 && down.y > mid.y + 20 && Math.abs(down.x - mid.x) < 0.01 && faceFacing(face, getRotationForFace(face)) > 0.999;
});
check("every face reads upright when opened", upright);
const opposite = (a: number, b: number) => !EDGE_ADJACENT_FACES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
check("the way to a neighbour is on the edge they share, the opposite face in a corner", CUBE_FACES.every((_, a) => CUBE_FACES.every((__, b) => {
  if (a === b) return true;
  const { u, v } = wayTo(a, b);
  if (opposite(a, b)) return Math.abs(u) === Math.abs(v);
  // The spot on the frame must lie towards the neighbour's own middle.
  const at = starPosition({ face: a, u, v, d: 0 }, 0);
  const other = starPosition({ face: b, u: 0, v: 0, d: 0 }, 0);
  return at[0] * other[0] + at[1] * other[1] + at[2] * other[2] > 5000;
})));
let out = 0;
for (const o of [0, 0.5, 1]) for (const s of crowd.stars) {
  const at = projectPoint(starPosition(s, o), getRotationForFace(MEANING));
  out = Math.max(out, Math.abs(at.x - 400), Math.abs(at.y - 400));
}
check("opened or closed, stars stay behind the glass", out < 120, out);

if (failed) process.exit(1);
