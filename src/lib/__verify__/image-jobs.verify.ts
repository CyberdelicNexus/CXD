// Run: npx tsx src/lib/__verify__/image-jobs.verify.ts
// A generated image from request to canvas, on a real Y.Doc: placed in one undo
// step, and never written to an element that is gone.
import type { CanvasElement, ImageElement } from "@/types/canvas-elements";

let failed = 0;
const check = (name: string, ok: boolean, got?: unknown) => { console.log(`${ok ? "✓" : "✗"} ${name}${ok || got === undefined ? "" : ` (got ${JSON.stringify(got)})`}`); if (!ok) failed++; };

const g = globalThis as any;
const kept = new Map<string, string>();
g.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
g.requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame = clearTimeout;
g.window = Object.assign(new EventTarget(), { localStorage: g.localStorage });
let credits = 0;
g.window.addEventListener("ai-credits-changed", () => { credits++; });
g.createImageBitmap = async () => ({ width: 1200, height: 800, close() {} });
g.document = { createElement: (tag: string) => {
  if (tag === "canvas") return { getContext: () => ({ setTransform() {}, drawImage() {} }), toDataURL: () => "data:image/webp;base64,AAAA" };
  const img: any = { naturalWidth: 1376, naturalHeight: 768, decode: async () => {} }; Object.defineProperty(img, "src", { set: () => setTimeout(() => img.onload?.(), 0) }); return img; } };

let answer: (body: any, signal: AbortSignal) => Promise<Response>;
const asked: any[] = [];
g.fetch = async (_url: string, init: RequestInit) => { if (!init.body) return new Response("x"); const body = JSON.parse(String(init.body)); asked.push(body); return answer(body, init.signal!); };
const made = (n: number, extra = {}) => async () => new Response(JSON.stringify({ images: Array.from({ length: n }, (_, i) => ({ url: `https://s.test/${asked.length}-${i}.jpg`, bytes: 9 })), prompt: "a door", missing: 0, ...extra }));

async function main() {
  const { useCXDStore: store } = await import("@/store/cxd-store");
  const { createProjectYDoc, initializeYDoc, getYDocElement, getYDocElements } = await import("@/lib/yjs/y-doc-factory");
  const { YjsZustandBridge } = await import("@/lib/yjs/y-zustand-bridge");
  const { createDefaultProject } = await import("@/types/cxd-schema");
  const jobs = await import("@/lib/ai/image-jobs");

  const image = (id: string, over: Partial<ImageElement> = {}): ImageElement => ({ id, type: "image", src: "", x: 0, y: 0, width: 300, height: 200, zIndex: 1, boardId: null, ...over });
  const project = createDefaultProject("p1", "Tidal", "u");
  project.canvasLayout = { elements: [image("empty"), image("full", { src: "https://s.test/old.jpg", x: 1000, imageEdits: { crop: { x: 10, y: 10, width: 50, height: 50 }, flipH: true } }), image("gone", { y: 900 }), image("many", { y: 2000 })], edges: [] };
  store.setState({ projects: [project], currentProjectId: "p1" } as any);
  const doc = createProjectYDoc();
  initializeYDoc(doc, project);
  store.getState().setYDoc(doc);
  const write = (change: (elements: CanvasElement[]) => CanvasElement[]) => store.setState((s) => ({
    projects: s.projects.map((p) => ({ ...p, canvasLayout: { ...p.canvasLayout, elements: change(p.canvasLayout?.elements ?? []) } })),
  }));
  const patch = (id: string, element: CanvasElement) => write((els) => (els.some((e) => e.id === id) ? els.map((e) => (e.id === id ? element : e)) : [...els, element]));
  new YjsZustandBridge(doc, {
    setElements: (elements) => write(() => elements),
    patchElement: patch,
    patchElements: (updates) => updates.forEach((u) => patch(u.id, u.element)),
    removeElement: (id) => write((els) => els.filter((e) => e.id !== id)),
    setEdges: () => {}, patchEdge: () => {}, removeEdge: () => {}, setDesignField: () => {}, setMetaField: () => {}, setRealityPlanesV2: () => {},
    setExperienceFlowStages: () => {}, setExperienceFlowDescription: () => {}, setComments: () => {}, setVersions: () => {}, setOKRs: () => {},
  }).start();

  const all = (): CanvasElement[] => store.getState().getCurrentProject()!.canvasLayout!.elements!;
  const now = (id: string) => all().find((e) => e.id === id) as ImageElement | undefined;
  const saved = (id: string) => getYDocElement(doc, id) as ImageElement | null;
  const job = (id: string) => jobs.useImageJobs.getState().jobs[id];
  const steps = () => store.getState().canvasUndoManager!.undoStack.length;
  const pause = () => new Promise((r) => setTimeout(r, 520)); // past the undo manager's grouping window
  const ask = { prompt: "a door", model: "gemini-nano-banana-3" as const, count: 1 as const, ratio: "16:9" as const, design: null, transparent: false };

  answer = made(1);
  jobs.openImagePanel("empty");
  await jobs.generateImages("empty", ask, []);
  check("an empty frame is filled directly, on screen and in the document", !!now("empty")!.src && saved("empty")!.src === now("empty")!.src && now("empty")!.width === 400, now("empty"));
  check("…the panel closes and nothing is left to choose", !job("empty") && jobs.useImageJobs.getState().openFor === null);
  check("…in one undo step", steps() === 1, steps());
  store.getState().undo();
  await pause();
  check("…which empties it again, on screen and in the document", [saved("empty")!, now("empty")!].every((e) => e.src === "" && e.width === 300), now("empty"));
  check("credits are refreshed", credits === 1);

  await pause();
  await jobs.generateImages("full", { ...ask }, [{ id: "x", data: "data:image/png;base64,AAAA" }]);
  check("an existing image is not touched until the user chooses", now("full")!.src.endsWith("old.jpg") && job("full")?.status === "ready" && asked.at(-1).references.length === 1);
  const before = steps();
  jobs.placeImages("full", [job("full")!.images[0].url], "here");
  check("Replace: new image, crop and flip cleared, one step", !now("full")!.src.endsWith("old.jpg") && saved("full")!.imageEdits!.crop!.width === 100 && saved("full")!.imageEdits!.flipH === false && steps() === before + 1 && !job("full"));

  await pause();
  const lastly = steps();
  jobs.useImageJobs.setState({ models: [{ id: "gpt-image-2.6-flare", ownKey: false }, { id: "gemini-nano-banana-3", ownKey: false }] });
  store.getState().updateCanvasElement("full", { alt: "The old door", imageEdits: { crop: { x: 10, y: 10, width: 50, height: 50 }, flipH: true } } as any);
  await pause();
  const settled = async (id: string) => { for (let i = 0; i < 100 && job(id)?.status === "working"; i++) await new Promise((r) => setTimeout(r, 5)); };
  const uncut = now("full")!.src;
  jobs.removeBackground("full");
  await settled("full");
  const sentCut = asked.at(-1);
  check("Remove background: placed at once, one undo step", !job("full") && now("full")!.src !== uncut && saved("full")!.src === now("full")!.src && steps() === lastly + 2, job("full"));
  check("…keeps its name, drops the crop that went into it", now("full")!.alt === "The old door" && now("full")!.imageEdits!.crop!.width === 100 && saved("full")!.imageMeta!.transparent === true, now("full"));
  check("…sent as a cut-out of that one image, to Nano Banana", sentCut.model === "gemini-nano-banana-3" && sentCut.cutout.width === 1376 && sentCut.references.length === 1 && sentCut.count === 1, sentCut);
  store.getState().undo();
  await pause();
  check("…and undo brings the background back", now("full")!.src === uncut && !saved("full")!.imageMeta!.transparent, now("full"));

  await pause();
  store.getState().updateCanvasElement("full", { x: 77 });
  jobs.removeBackground("full"); // with no pause on either side
  await settled("full");
  store.getState().updateCanvasElement("full", { width: 640 });
  store.getState().undo();
  await pause();
  check("an edit right after it is undone on its own", now("full")!.width !== 640 && now("full")!.src !== uncut && saved("full")!.imageMeta!.transparent === true, now("full"));
  store.getState().undo();
  await pause();
  check("…then the cut-out, keeping the edit right before it", now("full")!.src === uncut && saved("full")!.x === 77 && now("full")!.x === 77, now("full"));
  await pause();
  answer = async () => { store.getState().updateCanvasElement("full", { src: "https://s.test/newer.jpg" } as any); return made(1)(); };
  jobs.removeBackground("full");
  await settled("full");
  check("…a picture changed meanwhile isn't overwritten", now("full")!.src.endsWith("newer.jpg") && job("full")?.status === "ready");
  jobs.dismissImageJob("full");

  await pause();
  answer = made(4);
  await jobs.generateImages("many", { ...ask, count: 4 }, []);
  const many = job("many")!;
  const count = all().length;
  jobs.placeImages("many", many.images.slice(2, 3).map((i) => i.url), "beside");
  check("Place beside: one added, the rest still offered", all().length === count + 1 && job("many")!.placed.length === 1);
  await pause();
  const mid = steps();
  jobs.placeImages("many", many.images.filter((i) => !job("many")!.placed.includes(i.url)).map((i) => i.url), "all");
  check("Place all: the frame and the others, one step", !!now("many")!.src && all().length === count + 3 && steps() === mid + 1 && !job("many"), all().length);
  const row = all().filter((e) => e.y === 2000).sort((a, b) => a.x - b.x);
  check("…none overlapping", row.length === 4 && row.every((e, i) => i === 0 || e.x >= row[i - 1].x + row[i - 1].width), row.map((e) => [e.x, e.width]));
  check("…all in the document", getYDocElements(doc).length === all().length);

  answer = async (b, s) => { store.getState().removeCanvasElement("gone"); await pause(); return made(1)(); };
  await jobs.generateImages("gone", ask, []);
  check("deleted meanwhile: nothing is written, nothing comes back", !now("gone") && !saved("gone") && job("gone")?.status === "ready");
  jobs.placeImages("gone", [job("gone")!.images[0].url], "here");
  check("…not even when placed", !now("gone") && !saved("gone"));

  answer = (_b, signal) => new Promise((_, no) => signal.addEventListener("abort", () => no(signal.reason)));
  const waiting = jobs.generateImages("empty", ask, []);
  await new Promise((r) => setTimeout(r, 5));
  const working = job("empty")?.status;
  void jobs.generateImages("empty", ask, []);
  const calls = asked.length;
  jobs.cancelImages("empty");
  await waiting;
  check("cancel clears the job; a second request meanwhile is ignored", working === "working" && !job("empty") && asked.length === calls);

  answer = async () => new Response(JSON.stringify({ error: "Google's safety filter stopped this image." }), { status: 422 });
  await jobs.generateImages("empty", ask, []);
  check("a refusal is shown in the server's words", job("empty")?.status === "failed" && /safety filter/.test(job("empty")!.error!));
  answer = async () => { throw new TypeError("Failed to fetch"); };
  await jobs.generateImages("empty", ask, []);
  check("a lost connection reads as one", /connection/.test(job("empty")!.error!));
  await jobs.generateImages("empty", ask, [{ id: "r", elementId: "gone" }]);
  check("a deleted reference is explained before anything is asked", /no longer on the canvas/.test(job("empty")!.error!));

  await pause();
  store.setState({ objectQuota: all().length } as any);
  answer = made(1);
  await jobs.generateImages("full", ask, []);
  jobs.placeImages("full", [job("full")!.images[0].url], "beside");
  check("a full free canvas keeps the results", job("full")?.status === "ready" && job("full")!.placed.length === 0 && (store.getState() as any).quotaWallOpen === true);

  for (let i = 0; i < 15; i++) jobs.rememberPrompt("p1", `p${i}`);
  jobs.rememberPrompt("p1", "p10");
  check("recent prompts: newest first, no repeats, per project", jobs.recentPrompts("p1").length === 12 && jobs.recentPrompts("p1")[0] === "p10" && jobs.recentPrompts("p2").length === 0);

  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
void main();
