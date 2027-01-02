// Run: npx tsx src/lib/__verify__/ai-gate.verify.ts
// What a user is told when the AI fails, who pays, and that no route skips the gate.
import fs from "node:fs";
import path from "node:path";
import { APICallError, RetryError } from "ai";
import { classifyAIError, describeAIError, type AIFailure } from "@/lib/ai/ai-errors";
import { canBringOwnKeys, creditCostFor } from "@/lib/ai-credit-config";

let failed = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; };

const api = (statusCode: number | undefined, message: string) =>
  new APICallError({ message, statusCode, url: "https://example.test", requestBodyValues: {}, isRetryable: false });
const is = (name: string, error: unknown, want: AIFailure) => {
  const got = classifyAIError(error);
  check(`${name} → ${want}${got === want ? "" : ` (got ${got})`}`, got === want);
};

is("Google's empty prepaid account", api(402, "Your prepayment credits are depleted. Adding funds can also move you to a higher tier with higher rate limits."), "billing");
is("the same text without a status", new Error("Your prepayment credits are depleted ... higher rate limits."), "billing");
is("Anthropic's empty balance (a 400)", api(400, "Your credit balance is too low to access the Anthropic API."), "billing");
is("Anthropic's spend limit (a 400)", api(400, "You have reached your specified API usage limits."), "billing");
is("a rejected key", api(401, "invalid x-api-key"), "key");
is("a rate limit", api(429, "This request would exceed your rate limit"), "busy");
is("an overloaded provider", api(529, "Overloaded"), "busy");
is("an error wrapped by the SDK's retries", new RetryError({ message: "Failed after 3 attempts", reason: "maxRetriesExceeded", errors: [api(529, "Overloaded")] }), "busy");
is("our own timer", new DOMException("This operation was aborted", "AbortError"), "timeout");
is("too much context", api(400, "prompt is too long: 1200000 tokens"), "too-long");
is("a message that only contains 'rate' inside 'generate'", new Error("No object generated: could not generate a response"), "unknown");
is("a plain bad request", api(400, "messages: field required"), "unknown");

for (const failure of ["timeout", "key", "billing", "busy", "too-long", "unknown"] as AIFailure[]) {
  const ours = describeAIError(failure, false, "Fallback.");
  const theirs = describeAIError(failure, true, "Fallback.");
  check(`${failure}: never tells the user to switch model`, !/switch|different model|another model/i.test(ours.error + theirs.error));
  if (failure === "billing" || failure === "key") {
    check(`${failure}: our problem is not blamed on the user`, ours.status === 503 && /our side/.test(ours.error));
    check(`${failure}: their key's problem says where to fix it`, /Settings/.test(theirs.error));
  }
}

check("own keys: Pro, Lifetime and beta testers", ["pro", "lifetime", "beta_tester"].every(canBringOwnKeys));
check("own keys: not Free, not an unknown plan", !canBringOwnKeys("free") && !canBringOwnKeys(""));
check("prices are whole positive credits", (["chat", "suggestion", "analyze", "erd", "generateElements", "canvasOperations"] as const).every((a) => Number.isInteger(creditCostFor(a)) && creditCostFor(a) > 0));

const root = path.resolve(process.cwd(), "src/app/api/ai");
const routes = fs.readdirSync(root).map((d) => ({ d, src: fs.readFileSync(path.join(root, d, "route.ts"), "utf8") }))
  .filter((r) => /\b(generateObject|generateText|streamText)\(/.test(r.src));
check(`every AI route was found (${routes.length})`, routes.length === 10);
for (const { d, src } of routes) {
  check(`${d}: goes through the gate, on the user's key, and reports failures`,
    /await openAIGate\(/.test(src) && /assistantModel\("\w+", access\.ownKey\)/.test(src) && /access\.release\(\)/.test(src) && /aiFailureResponse\(error, gate/.test(src));
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
