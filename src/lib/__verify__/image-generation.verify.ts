// Run: npx tsx src/lib/__verify__/image-generation.verify.ts
// What goes to the image services, how their answers are read, and where results land.
import { describeAIError, ProviderError, classifyAIError } from "@/lib/ai/ai-errors";
import { buildDesignPrompt, imageCalls, readImageRequest, readImages, readProviderFailure, sniffImage, type ImageRequest } from "@/lib/ai/image-generation";
import { IMAGE_COUNTS, IMAGE_MODELS, IMAGE_RATIOS, IMAGE_SIZES, imageCredits, MAX_REFERENCE_CHARS, megapixelSize, cutoutModel, nearestRatio } from "@/lib/ai/image-models";
import { besideBatch, designBrief, fitLongest, replaceBatch, cutoutBatch } from "@/lib/ai/image-placement";
import { partOf, uncroppedBox, visiblePart } from "@/lib/image-crop";
import type { CanvasElement, ImageElement } from "@/types/canvas-elements";
import { createDefaultProject } from "@/types/cxd-schema";

let failed = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; };

// Models, sizes, cost
check("credits per image are whole and positive", IMAGE_MODELS.every((m) => Number.isInteger(m.credits) && m.credits > 0));
check("four of the dearest cost 32", Math.max(...IMAGE_MODELS.map((m) => imageCredits(m, 4))) === 32);
for (const r of IMAGE_RATIOS) {
  const { width: w, height: h } = IMAGE_SIZES[r];
  const [a, b] = r.split(":").map(Number);
  check(`${r}: a size OpenAI accepts, true to its shape`, w % 16 === 0 && h % 16 === 0 && w * h >= 655_360 && w * h <= 1_100_000 && Math.abs(w / h - a / b) < 0.01);
}
check("the nearest shape", nearestRatio(300, 200) === "4:3" && nearestRatio(1920, 1080) === "16:9" && nearestRatio(90, 160) === "9:16" && nearestRatio(0, 5) === "1:1");

// What the client may send
const PIXEL = "data:image/png;base64,iVBORw0KGgo=";
const good = { model: "gemini-nano-banana-3", prompt: " a tide pool ", count: 2, ratio: "16:9", references: [PIXEL], design: { concept: "x".repeat(5000), world: "Ocean", evil: "y" } };
const read = (over: object) => readImageRequest({ ...good, ...over });
const refused = (over: object) => typeof read(over) === "string";
const ok = read({}) as ImageRequest;
check("a good request is trimmed and bounded", ok.prompt === "a tide pool" && ok.design!.concept.length === 700 && ok.design!.magic === "" && !("evil" in ok.design!));
check("no body, unknown model, empty and endless prompts are refused", typeof readImageRequest(null) === "string" && refused({ model: "dall-e" }) && refused({ prompt: "  " }) && refused({ prompt: "x".repeat(2001) }));
check("odd counts and shapes are refused", refused({ count: 3 }) && refused({ count: 1000 }) && refused({ count: "2" }) && refused({ ratio: "21:9" }) && refused({ ratio: undefined }));
check("a link is never accepted as a reference", refused({ references: ["https://example.test/a.png"] }) && refused({ references: ["http://169.254.169.254/"] }));
check("neither are SVG, five images, one too large, or not a list", refused({ references: ["data:image/svg+xml;base64,AAAA"] }) && refused({ references: Array(5).fill(PIXEL) }) && refused({ references: [`data:image/png;base64,${"A".repeat(MAX_REFERENCE_CHARS)}`] }) && refused({ references: "x" }));
check("four full references fit in one request", 4 * MAX_REFERENCE_CHARS + 10_000 < 4_400_000);
check("an empty design counts as none", (read({ design: { world: "  " } }) as ImageRequest).design === null && (read({ design: "x" }) as ImageRequest).design === null);

// What is sent
const google = imageCalls(ok, "KEY");
const gBody = google[0].body as any;
check("Google: one call per image, 1K, the key in a header", google.length === 2 && gBody.response_format.image_size === "1K" && gBody.response_format.aspect_ratio === "16:9" && !google[0].url.includes("KEY") && google[0].headers["x-goog-api-key"] === "KEY");
check("Google: the prompt first, then the bare image data", gBody.input[0].text === "a tide pool" && gBody.input[1].data === "iVBORw0KGgo=" && gBody.input[1].mime_type === "image/png");
const flare = IMAGE_MODELS[1];
const fresh = imageCalls({ ...ok, model: flare, references: [] }, "KEY");
const edit = imageCalls({ ...ok, model: flare }, "KEY");
const oBody = fresh[0].body as any;
check("OpenAI: one call for all, medium, a named size", fresh.length === 1 && oBody.n === 2 && oBody.quality === "medium" && oBody.size === "1280x720" && !("images" in oBody) && fresh[0].url.endsWith("/generations"));
check("OpenAI: references go to edits", edit[0].url.endsWith("/edits") && (edit[0].body as any).images[0].image_url === PIXEL);
check("nothing is ever left on auto", IMAGE_MODELS.every((m) => IMAGE_COUNTS.every((count) => IMAGE_RATIOS.every((ratio) => !/"auto"/.test(JSON.stringify(imageCalls({ ...ok, model: m, count, ratio }, "K")))))));

// Nothing behind the subject
const clear = { ...ok, transparent: true };
const clearG = imageCalls(clear, "K")[0].body as any;
const clearO = imageCalls({ ...clear, model: flare, references: [] }, "K")[0].body as any;
check("transparent: asked for, in a format that has it", clearG.response_format.background === "transparent" && clearG.response_format.mime_type === "image/png" && clearO.background === "transparent" && clearO.output_format === "webp");
check("transparent: the prompt keeps the surroundings out", clearO.prompt.startsWith("a tide pool") && /no scenery/.test(clearO.prompt) && gBody.input[0].text === "a tide pool" && !("background" in oBody) && !("background" in gBody.response_format));
check("transparent only when it is really asked for", (read({ transparent: true }) as ImageRequest).transparent && !(read({ transparent: "yes" }) as ImageRequest).transparent && !ok.transparent);
check("transparent: the design is told to describe the subject alone", /only the subject/.test(buildDesignPrompt("a door", ok.design!, 0, true)) && !/only the subject/.test(buildDesignPrompt("a door", ok.design!, 0)));

const cut = read({ cutout: { width: 700, height: 940 }, count: 1, prompt: "make it a cat" }) as ImageRequest;
const cutG = imageCalls(cut, "K")[0].body as any;
const cutO = imageCalls({ ...cut, model: flare }, "K")[0].body as any;
check("cut-out: our prompt, no design, always transparent", /Remove the background/.test(cut.prompt) && !/cat/.test(cut.prompt) && cut.design === null && cut.transparent && !/no scenery/.test(cutG.input[0].text));
check("cut-out: keeps the image's own shape", !("aspect_ratio" in cutG.response_format) && Math.abs(Number(cutO.size.split("x")[0]) / Number(cutO.size.split("x")[1]) - 700 / 940) < 0.02);
check("cut-out: exactly one image, once", refused({ cutout: { width: 7, height: 9 } }) && refused({ cutout: { width: 7, height: 9 }, count: 1, references: [] }) && refused({ cutout: { width: 7, height: 9 }, count: 1, references: [PIXEL, PIXEL] }));
check("cut-out: a size that isn't one is an ordinary request", (read({ cutout: { width: -1, height: "9" } }) as ImageRequest).cutout === null);
check("any shape becomes sizes OpenAI accepts", [[1, 9000], [9000, 1], [700, 940], [1920, 1080]].every(([w, h]) => { const z = megapixelSize(w, h); return z.width % 16 === 0 && z.height % 16 === 0 && z.width / z.height <= 3.05 && z.height / z.width <= 3.05 && z.width * z.height > 655_360 && z.width * z.height < 1_100_000; }));
check("cut-outs go to the model that keeps the subject", cutoutModel([{ id: "gpt-image-2.6-sunburst" }, { id: "gpt-image-2.6-flare" }, { id: "gemini-nano-banana-3" }] as const)?.id === "gemini-nano-banana-3" && cutoutModel([{ id: "gpt-image-2.6-sunburst" }, { id: "gpt-image-2.6-flare" }] as const)?.id === "gpt-image-2.6-flare" && cutoutModel([]) === undefined);

// Answers
const failure = (work: () => unknown) => { try { work(); return "none"; } catch (e) { return classifyAIError(e); } };
check("Google: the finished image, not the sketch", readImages("google", { status: "completed", steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: "hi" }, { type: "image", data: "AAA" }, { type: "image", data: "BBB" }] }], usage: { total_tokens: 9 } }).images.join() === "BBB");
check("Google: words instead of an image is a refusal", failure(() => readImages("google", { status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "I can't" }] }] })) === "refused");
check("Google: a safety error is a refusal, another one isn't", failure(() => readImages("google", { status: "failed", errors: [{ code: "SAFETY", message: "blocked" }] })) === "refused" && failure(() => readImages("google", { status: "failed", errors: [{ code: "internal", message: "oops" }] })) === "unknown");
check("OpenAI: every image, empty ones dropped", readImages("openai", { data: [{ b64_json: "AAA" }, {}, { b64_json: "" }, { b64_json: "BBB" }] }).images.join() === "AAA,BBB");
check("answers that make no sense don't crash", [null, [], "x", { steps: "x" }, { data: [null, 3] }, { steps: [{ type: "model_output", content: null }] }].every((b) => failure(() => readImages("google", b)) !== "none" && failure(() => readImages("openai", b)) === "unknown"));

const err = (p: "google" | "openai", status: number, error: unknown) => readProviderFailure(p, status, { error }).failure;
check("OpenAI: moderation is a refusal", err("openai", 400, { type: "image_generation_user_error", code: "moderation_blocked", message: "Your request was rejected" }) === "refused");
check("OpenAI: an empty account is not 'busy'", err("openai", 429, { code: "insufficient_quota", message: "You exceeded your current quota" }) === "billing" && err("openai", 429, { code: "rate_limit_exceeded", message: "Rate limit reached" }) === "busy");
check("OpenAI: an unverified organization", err("openai", 403, { message: "Your organization must be verified to use the model" }) === "access");
check("OpenAI: a wrong key", err("openai", 401, { code: "invalid_api_key", message: "Incorrect API key provided" }) === "key");
check("Google: an empty prepaid account", err("google", 429, { code: 429, status: "RESOURCE_EXHAUSTED", message: "Your prepayment credits are depleted. Adding funds can also move you to a higher tier with higher rate limits." }) === "billing");
check("Google: a wrong key comes as a 400", err("google", 400, { code: 400, status: "INVALID_ARGUMENT", message: "API key not valid. Please pass a valid API key." }) === "key");
check("a plain bad request is ours to look at", err("google", 400, { message: "Unknown field" }) === "unknown" && readProviderFailure("openai", 502, null).failure === "unknown" && err("openai", 503, {}) === "busy");

const say = (f: Parameters<typeof describeAIError>[0], own: boolean, p: "google" | "openai") => describeAIError(f, own, "Fallback.", p).error;
check("texts name the right company", /Google/.test(say("billing", true, "google")) && /OpenAI/.test(say("key", true, "openai")) && !/Claude|Anthropic/.test((["timeout", "key", "billing", "busy", "access", "refused"] as const).flatMap((f) => [say(f, true, "google"), say(f, false, "openai")]).join()));
check("refusal, credit, key, busy and timeout all read differently", new Set((["refused", "billing", "key", "busy", "timeout"] as const).map((f) => say(f, true, "openai"))).size === 5);
check("the assistant's own texts are unchanged", describeAIError("billing", true, "").error === "Your Claude account is out of credit. Top it up at Anthropic, or turn your key off in Settings to use CXD credits." && describeAIError("timeout", false, "").error === "That took too long, so it was stopped. Try again, or ask for a smaller change.");
check("a ProviderError keeps its reading", classifyAIError(new ProviderError("access", "x")) === "access");

check("bytes are trusted, labels are not", sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext === "jpg" && sniffImage(new TextEncoder().encode("<svg onload=x>")) === null && sniffImage(new Uint8Array()) === null);
check("the design prompt leaves empty notes out", !/Story|Magic/.test(buildDesignPrompt("a door", { concept: "Tide", message: "", world: "Ocean", story: "", magic: "" }, 0)));

// Placing
const image = { url: "https://x.test/a.jpg", bytes: 10, width: 1376, height: 768 };
const el = (over: Partial<ImageElement> = {}): ImageElement => ({ id: "a", type: "image", src: "", x: 0, y: 0, width: 300, height: 200, zIndex: 3, ...over });
const box = (e: ImageElement) => replaceBatch(e, image, "p").updates[0].updates as ImageElement;
check("an empty frame grows to the size an upload gets, in the image's shape", box(el()).width === 400 && box(el()).height === 223);
check("a replaced image keeps its size, not its shape", box(el({ src: "x", width: 500, height: 900 })).width === 900);
check("a storyboard cell keeps its box", box(el({ storyboard: true, width: 320, height: 300 })).width === 320 && box(el({ storyboard: true, width: 320, height: 300 })).height === 300);
check("old crop, flip and reframe are cleared", box(el()).imageEdits?.crop?.width === 100 && box(el()).imageEdits?.flipH === false && box(el()).storyboardObjectPosition?.x === 50);
check("a thin image never gets a side under 100", fitLongest(2000, 200, 400).height === 100);
let n = 0;
const others: CanvasElement[] = [el({ src: "x", width: 400 }), el({ id: "b", src: "x", x: 430, width: 300 }), el({ id: "c", src: "x", x: 430, boardId: "other" })];
const beside = besideBatch(others[0] as ImageElement, [image, image], "p", others, () => `n${n++}`).addElements;
check("beside: to the right, past what is there, not on each other", beside[0].x === 754 && beside[1].x >= beside[0].x + beside[0].width + 24 && beside.every((b) => b.y === 0 && b.zIndex > 3));
const box1 = { id: "k", type: "container", x: -20, y: -20, width: 900, height: 400, zIndex: 0 } as CanvasElement;
const inBox = besideBatch(el({ src: "x", containerId: "k", width: 400 }), [image, image], "p", [box1, el({ src: "x", containerId: "k", width: 400 })], () => `m${n++}`).addElements;
check("beside: stays in the container only while it fits", inBox[0].containerId === "k" && !inBox[1].containerId);

// Cropping, and closing in on a cut-out
const near = (a: object, b: object) => Object.entries(b).every(([k, v]) => Math.abs((a as Record<string, number>)[k] - v) < 0.01);
const part = { x: 50, y: 10, width: 40, height: 60 };
const cropped = el({ ...partOf({ x: 100, y: 100, width: 400, height: 200 }, part), imageEdits: { crop: part, preCropBounds: { x: 100, y: 100, width: 400, height: 200 } } });
check("a crop can be opened again exactly", near(cropped, { x: 300, y: 120, width: 160, height: 120 }) && near(uncroppedBox(cropped), { x: 100, y: 100, width: 400, height: 200 }));
check("…where it is now, at the size it is now", near(uncroppedBox({ ...cropped, x: 1300, width: 320, height: 240 }), { x: 900, y: 80, width: 800, height: 400 }));
check("an uncropped image is its own box, whatever it remembers", near(uncroppedBox(el({ x: 7, imageEdits: { crop: { x: 0, y: 0, width: 100, height: 100 }, preCropBounds: { x: 0, y: 0, width: 9, height: 9 } } })), { x: 7, y: 0, width: 300, height: 200 }));
const seen = visiblePart((x, y) => (x >= 50 && x < 80 && y >= 20 && y < 90 ? 255 : 5), 100, 100)!;
check("the visible part, with a little room", near(seen, { x: 48.5, y: 18.5, width: 33, height: 73 }));
check("full and empty pictures are left alone", visiblePart(() => 255, 40, 40) === null && visiblePart(() => 0, 40, 40) === null);
const closed = cutoutBatch(el({ src: "x", x: 10, y: 20, width: 400, height: 300, alt: "Lens" }), { ...image, transparent: true, visible: part }).updates[0].updates as ImageElement;
check("a cut-out's frame closes in, without the subject moving", near(closed, { x: 210, width: 160 }) && closed.imageEdits!.crop === part && near(uncroppedBox({ ...el(), ...closed }), { x: 10, y: 20, width: 400 }) && !("alt" in closed));
check("a storyboard cell keeps its frame", near(cutoutBatch(el({ src: "x", storyboard: true }), { ...image, visible: part }).updates[0].updates, { x: 0, y: 0, width: 300, height: 200 }));

const project = createDefaultProject("p", "Tidal", "u");
check("no framing, nothing to design from", designBrief(project) === null && designBrief(null) === null);
project.contextAndMeaning.world = "A drowned observatory";
check("one filled field is enough", designBrief(project)?.world === "A drowned observatory");

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
