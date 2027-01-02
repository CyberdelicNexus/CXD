// Run: npx tsx src/lib/__verify__/image-route.verify.ts
// The whole image endpoint with stand-ins for the database, storage and all three
// AI companies: who pays, what is refunded, and whose key goes where.
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";

let failed = 0;
const check = (name: string, ok: boolean, got?: unknown) => { console.log(`${ok ? "✓" : "✗"} ${name}${ok || got === undefined ? "" : ` (got ${JSON.stringify(got)})`}`); if (!ok) failed++; };

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const drawn = () => json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "image", data: JPEG, mime_type: "image/jpeg" }] }], usage: { total_tokens: 1290 } });

async function main() {
  const rpc: { fn: string; cost: number }[] = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const fn = req.url!.split("/").pop()!;
      rpc.push({ fn, cost: JSON.parse(body || "{}").p_cost });
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ success: true }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.NEXT_PUBLIC_SUPABASE_URL = base;
  for (const name of ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY"]) process.env[name] = "test";
  process.env.ENCRYPTION_KEY = "ab".repeat(32);
  process.env.ANTHROPIC_API_KEY = "claude-platform";
  process.env.GOOGLE_GENERATIVE_AI_API_KEY = "google-platform";
  delete process.env.OPENAI_API_KEY;
  delete process.env.UPSTASH_REDIS_REST_URL;

  // The signed-in user, whose cookies would need a real request.
  let user: string | null = "u0";
  let plan = "pro";
  let own: Record<string, string> = {};
  let storageFails = false;
  const uploads: { path: string; type: string }[] = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: user ? { id: user } : null }, error: null }) },
    from: (name: string) => {
      const where: Record<string, unknown> = {};
      const query: any = { select: () => query, eq: (k: string, v: unknown) => { where[k] = v; return query; } };
      query.single = async () => ({ data: name === "subscriptions" ? { plan_id: plan } : null });
      query.maybeSingle = async () => ({ data: own[where.provider as string] ? { encrypted_key: own[where.provider as string] } : null });
      query.then = (done: (v: unknown) => void) => done({ data: Object.keys(own).map((provider) => ({ provider })) });
      return query;
    },
    storage: { from: () => ({
      upload: async (p: string, _b: unknown, o: { contentType: string }) => { if (storageFails) return { data: null, error: { message: "full" } }; uploads.push({ path: p, type: o.contentType }); return { data: { path: p }, error: null }; },
      getPublicUrl: (p: string) => ({ data: { publicUrl: `https://store.test/${p}` } }),
    }) },
  };
  const req = createRequire(__filename);
  const serverFile = req.resolve(path.resolve(__dirname, "../../supabase/server.ts"));
  req.cache[serverFile] = { id: serverFile, filename: serverFile, loaded: true, exports: { createClient: async () => client } } as unknown as NodeModule;

  // The AI companies
  const sent: { host: string; url: string; headers: Headers; body: any }[] = [];
  let google: (n: number, signal?: AbortSignal | null) => Response | Promise<Response> = drawn;
  let openai: () => Response = () => json({ data: [{ b64_json: JPEG }, { b64_json: JPEG }] });
  let claude: () => Response = () => json({ id: "m", type: "message", role: "assistant", model: "c", content: [{ type: "text", text: "A drowned observatory door, blue light" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } });
  const realFetch = globalThis.fetch;
  let gCalls = 0;
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = String(input?.url ?? input);
    if (url.startsWith(base)) return realFetch(input, init);
    const host = new URL(url).host;
    sent.push({ host, url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "null")) });
    if (host === "generativelanguage.googleapis.com") return google(gCalls++, init?.signal);
    if (host === "api.openai.com") return openai();
    if (host === "api.anthropic.com") return claude();
    throw new Error(`unexpected call to ${host}`);
  }) as typeof fetch;

  const { GET, POST } = await import("@/app/api/ai/generate-image/route");
  const { encryptAPIKey } = await import("@/lib/encryption");
  const log = console.info;
  const logged: string[] = [];
  console.info = (...a: unknown[]) => { logged.push(a.join(" ")); };
  console.error = () => {};
  console.warn = () => {};

  let who = 0;
  const ask = { model: "gemini-nano-banana-3", prompt: "a door", count: 1, ratio: "1:1", references: [], design: null };
  /** Each call is a new user, so the per-minute limit of one never reaches the next. */
  const post = async (over: object = {}, init: RequestInit = {}, sameUser = false) => {
    if (!sameUser) user = `u${++who}`;
    rpc.length = sent.length = uploads.length = logged.length = 0; gCalls = 0;
    const response = await POST(new Request("http://x/api", { method: "POST", body: JSON.stringify({ ...ask, ...over }), ...init }));
    return { status: response.status, body: await response.json() };
  };
  const paid = () => rpc.filter((c) => c.fn === "deduct_ai_credits").reduce((s, c) => s + c.cost, 0) - rpc.filter((c) => c.fn === "refund_ai_credits").reduce((s, c) => s + c.cost, 0);

  let r = await post();
  check("one image: stored as what it is, 5 credits", r.status === 200 && r.body.images.length === 1 && uploads[0].type === "image/jpeg" && /^canvas-images\/\d+-generated-.*\.jpg$/.test(uploads[0].path) && paid() === 5, r);
  check("the answer holds a link, not the picture", r.body.images[0].url.startsWith("https://store.test/") && !JSON.stringify(r.body).includes(JPEG) && r.body.images[0].bytes === 7);
  check("the tokens used are logged, the key and prompt are not", /1290/.test(logged.join()) && !/google-platform|a door/.test(logged.join()));

  google = (n) => (n === 1 ? json({ error: { message: "internal" } }, 500) : drawn());
  r = await post({ count: 4 });
  check("three of four: only three are paid for", r.status === 200 && r.body.images.length === 3 && r.body.missing === 1 && paid() === 15, { r, paid: paid() });

  google = () => json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "I can't draw that." }] }] });
  r = await post({ count: 2 });
  check("a refusal says so and costs nothing", r.status === 422 && /safety filter/.test(r.body.error) && paid() === 0, r);
  google = () => json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Your prepayment credits are depleted." } }, 429);
  r = await post();
  check("our empty account: our problem, refunded", r.status === 503 && /our side/.test(r.body.error) && paid() === 0, r);
  google = drawn; storageFails = true;
  r = await post({ count: 2 });
  check("images that can't be stored are refunded", r.status === 500 && paid() === 0, r);
  storageFails = false;

  const design = { concept: "Tide", message: "", world: "A drowned observatory", story: "", magic: "" };
  r = await post({ design });
  check("use my design: Claude writes the prompt, and it comes back", /drowned observatory door/.test(r.body.prompt) && sent[1].body.input[0].text === r.body.prompt && /A drowned observatory/.test(JSON.stringify(sent[0].body)), r);
  claude = () => json({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, 529);
  r = await post({ design });
  check("…and when Claude fails, the user's words are used", r.status === 200 && r.body.prompt === "a door" && paid() === 5, r);
  r = await post();
  check("without it, Claude isn't asked", sent.every((s) => s.host !== "api.anthropic.com"));

  r = await post({ model: "gpt-image-2.6-flare" });
  check("a model without a key is not charged for", r.status === 503 && sent.length === 0 && paid() === 0, r);
  user = "g";
  let usable = await (await GET()).json();
  check("GET: only Google's model without an OpenAI key, and no key details", usable.models.length === 1 && usable.models[0].ownKey === false && !/platform/.test(JSON.stringify(usable)), usable);

  own = { openai: encryptAPIKey("sk-users-own") };
  r = await post({ model: "gpt-image-2.6-sunburst", count: 2, design });
  check("own OpenAI key: used, and no credits", r.status === 200 && r.body.images.length === 2 && r.body.credits === 0 && rpc.length === 0 && sent.at(-1)!.headers.get("authorization") === "Bearer sk-users-own", r);
  check("…and it never reaches Anthropic", sent.filter((s) => s.host === "api.anthropic.com").every((s) => !JSON.stringify(Object.fromEntries(s.headers as any)).includes("sk-users-own")));
  openai = () => json({ error: { code: "insufficient_quota", message: "You exceeded your current quota" } }, 429);
  r = await post({ model: "gpt-image-2.6-flare" });
  check("own key out of credit: says whose and where", r.status === 402 && /Your OpenAI account is out of credit/.test(r.body.error), r);
  usable = await (await GET()).json();
  check("GET: their key brings both OpenAI models", usable.models.length === 3 && usable.models.filter((m: any) => m.ownKey).length === 2, usable);
  plan = "free";
  usable = await (await GET()).json();
  check("GET: not on Free", usable.models.length === 1 && usable.canBringKeys === false, usable);
  plan = "pro"; own = {};

  r = await post({ references: ["https://169.254.169.254/latest"] });
  check("a link as reference is refused before anything is charged", r.status === 400 && rpc.length === 0 && sent.length === 0, r);
  r = await post({ prompt: "x".repeat(4_500_000) });
  check("an oversized body is refused", r.status === 413 && rpc.length === 0, r);
  check("broken JSON is refused", (await POST(new Request("http://x", { method: "POST", body: "{" }))).status === 400);
  user = null;
  check("signed out: 401 for both", (await GET()).status === 401 && (await POST(new Request("http://x", { method: "POST", body: "{}" }))).status === 401);

  const stopper = new AbortController();
  google = (_n, signal) => new Promise((_, reject) => { signal!.addEventListener("abort", () => reject(signal!.reason)); setTimeout(() => stopper.abort(), 20); });
  r = await post({}, { signal: stopper.signal });
  check("cancelling stops the provider call and refunds", r.status === 499 && paid() === 0, r);

  google = drawn;
  const codes: number[] = [];
  user = "burst";
  for (let i = 0; i < 8; i++) codes.push((await post({}, {}, true)).status);
  check("Pro gets 6 requests a minute, and slots are freed each time", codes.join() === "200,200,200,200,200,200,429,429", codes);

  console.info = log;
  server.close();
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
void main();
