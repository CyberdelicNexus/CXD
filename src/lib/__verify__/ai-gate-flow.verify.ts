// Run: npx tsx src/lib/__verify__/ai-gate-flow.verify.ts
// Follows the credits through the gate against a stand-in database: who is
// charged, who is refunded, and that a refused request never holds a slot.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { NextResponse } from "next/server";
import { APICallError } from "ai";

let failed = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; };

async function main() {
  const calls: string[] = [];
  let deduct: Record<string, unknown> = { success: true };
  const server = http.createServer((req, res) => {
    const fn = req.url!.split("/").pop()!;
    calls.push(fn);
    req.resume();
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(fn === "deduct_ai_credits" ? deduct : { success: true }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const name of ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY"]) process.env[name] = "test";
  process.env.ENCRYPTION_KEY = "ab".repeat(32);
  delete process.env.UPSTASH_REDIS_REST_URL;

  const { openAIGate, settleAIFailure } = await import("@/lib/ai/ai-gate");
  const { encryptAPIKey } = await import("@/lib/encryption");

  const db = (plan: string, encrypted_key?: string) => {
    const table = (name: string) => {
      const row = name === "subscriptions" ? { plan_id: plan } : encrypted_key ? { encrypted_key } : null;
      const query: Record<string, unknown> = {};
      for (const m of ["select", "eq"]) query[m] = () => query;
      for (const m of ["single", "maybeSingle"]) query[m] = async () => ({ data: row });
      return query;
    };
    return { from: table } as unknown as Parameters<typeof openAIGate>[0];
  };
  const ask = { route: "test", bucket: "changes" as const, cost: 8 };
  const count = (fn: string) => calls.filter((c) => c === fn).length;
  const words = async (r: unknown) => (r instanceof NextResponse ? (await r.json()).error as string : "");
  console.error = () => {};

  // On credits
  const paid = await openAIGate(db("pro"), "a", ask);
  if (paid instanceof NextResponse) throw new Error("refused");
  check("no key: credits are charged once", count("deduct_ai_credits") === 1 && !paid.ownKey);
  await settleAIFailure(new Error("boom"), paid, "test", "Fallback.");
  await paid.refund();
  check("a failure refunds, and only once", count("refund_ai_credits") === 1);

  // On their own key
  calls.length = 0;
  const own = await openAIGate(db("pro", encryptAPIKey("sk-ant-test")), "b", ask);
  if (own instanceof NextResponse) throw new Error("refused");
  check("own key: used, and no credits charged", own.ownKey === "sk-ant-test" && calls.length === 0);
  const said = await settleAIFailure(new APICallError({ message: "Your credit balance is too low", statusCode: 400, url: "x", requestBodyValues: {} }), own, "test", "Fallback.");
  check("own key: their empty account is explained, nothing refunded", /Your Claude account/.test(said.error) && calls.length === 0);

  const free = await openAIGate(db("free", encryptAPIKey("sk-ant-test")), "c", ask);
  check("a key left over from a past plan is not used on Free", !(free instanceof NextResponse) && !free.ownKey && count("deduct_ai_credits") === 1);

  calls.length = 0;
  const broken = await openAIGate(db("pro", "not:a:real:key"), "d", ask);
  check("an unreadable key stops the request instead of spending credits", /Add it again/.test(await words(broken)) && calls.length === 0);

  // Refusals must give the slot back: two slots exist, so a leak shows on the third try.
  deduct = { success: false, error: "daily_cap_reached", daily_cap: 250, used_today: 249 };
  const caps = [];
  for (let i = 0; i < 4; i++) caps.push(await words(await openAIGate(db("pro"), "e", ask)));
  check("the daily limit says how much and when it resets, every time", caps.every((m) => /250 AI credits.*midnight UTC/.test(m)));
  deduct = { success: false, error: "insufficient_credits" };
  check("out of credits offers the own-key route on Pro", /own Claude key/.test(await words(await openAIGate(db("pro"), "f", ask))));
  check("…and not on Free", !/own Claude key/.test(await words(await openAIGate(db("free"), "g", ask))));

  deduct = { success: true };
  const held = [await openAIGate(db("pro"), "h", ask), await openAIGate(db("pro"), "h", ask)];
  check("a third request at once is asked to wait", /still working/.test(await words(await openAIGate(db("pro"), "h", ask))));
  for (const g of held) if (!(g instanceof NextResponse)) await g.release();
  check("…and goes through once one finishes", !((await openAIGate(db("pro"), "h", ask)) instanceof NextResponse));

  const burst = [];
  for (let i = 0; i < 12; i++) {
    const g = await openAIGate(db("pro"), "i", ask);
    if (g instanceof NextResponse) burst.push(await words(g)); else await g.release();
  }
  check("Pro gets 10 changes a minute, then is told how long to wait", burst.length === 2 && /Try again in \d+ second/.test(burst[0]));

  server.close();
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
void main();
