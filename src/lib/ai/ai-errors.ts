// Turns whatever the AI SDK throws into one sentence the user can act on.
//
// Classify by status code first and by whole phrases second. The routes used to
// look for loose words, and Google's "your prepayment credits are depleted …
// higher rate limits" was shown to users as a rate limit for that reason.

import { APICallError } from "ai";

export type AIFailure = "timeout" | "key" | "billing" | "busy" | "too-long" | "unknown";

/** The SDK wraps provider errors in retry and cause chains; the useful one is inside. */
function innermost(error: unknown): unknown {
  let current = error;
  for (let depth = 0; depth < 6; depth++) {
    if (APICallError.isInstance(current)) return current;
    const next = (current as { lastError?: unknown; cause?: unknown } | null)?.lastError
      ?? (current as { cause?: unknown } | null)?.cause;
    if (!next) return current;
    current = next;
  }
  return current;
}

export function classifyAIError(error: unknown): AIFailure {
  const inner = innermost(error);
  const status = APICallError.isInstance(inner) ? inner.statusCode : undefined;
  const name = inner instanceof Error ? inner.name : "";
  const message = (inner instanceof Error ? inner.message : String(inner)).toLowerCase();

  // Anthropic reports an empty balance as a 400, so the wording has to decide.
  if (status === 402 || /credit balance|prepayment credits|billing|usage limits/.test(message)) return "billing";
  if (status === 401 || status === 403 || name === "AI_LoadAPIKeyError") return "key";
  if (status === 429 || status === 503 || status === 529) return "busy";
  if (status === 413 || /prompt is too long|maximum context/.test(message)) return "too-long";
  if (status === 408 || status === 504 || name === "AbortError" || name === "TimeoutError" ||
      /timed? ?out|etimedout|aborted/.test(message)) return "timeout";
  return "unknown";
}

/** What to tell the user. `ownKey` is true when the request ran on their own key. */
export function describeAIError(
  failure: AIFailure,
  ownKey: boolean,
  fallback: string,
): { status: number; error: string } {
  switch (failure) {
    case "timeout":
      return { status: 504, error: "That took too long, so it was stopped. Try again, or ask for a smaller change." };
    case "too-long":
      return { status: 413, error: "There is too much on this canvas for one request. Select the part you want to work on and try again." };
    case "busy":
      return ownKey
        ? { status: 429, error: "Your Claude account has reached its own rate limit. Wait a minute and try again." }
        : { status: 503, error: "Claude is very busy right now. Wait a minute and try again." };
    case "billing":
      return ownKey
        ? { status: 402, error: "Your Claude account is out of credit. Top it up at Anthropic, or turn your key off in Settings to use CXD credits." }
        : { status: 503, error: "The assistant is unavailable right now. This is a problem on our side, not your plan's limit." };
    case "key":
      return ownKey
        ? { status: 401, error: "Anthropic didn't accept your Claude key. Replace it or turn it off in Settings, under AI." }
        : { status: 503, error: "The assistant is unavailable right now. This is a problem on our side, not your plan's limit." };
    default:
      return { status: 500, error: fallback };
  }
}
