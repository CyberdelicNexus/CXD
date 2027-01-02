// The one way into the AI for every route: plan, own key, limits and credits on
// the way in; releasing, refunding and explaining on the way out. Server-only.

import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import type { createClient } from "@/supabase/server";
import { getSupabaseAdmin } from "@/supabase/admin";
import { canBringOwnKeys } from "@/lib/ai-credit-config";
import { decryptAPIKey } from "@/lib/encryption";
import { classifyAIError, describeAIError } from "./ai-errors";
import { getDailyCreditCap } from "./cost-tracking";
import { refundAICredits } from "./credit-refund";
import { KEY_PROVIDERS, type KeyProvider } from "./key-providers";
import { acquireConcurrencySlot, checkRateLimit, recordRequest, releaseConcurrencySlot, type AIBucket } from "./rate-limiter";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface AIGate {
  planId: string;
  /** Whose key `ownKey` is, and whose account pays. */
  provider: KeyProvider;
  /** The user's own key. When set, no CXD credits are charged. */
  ownKey?: string;
  /** Free the user's request slot. Safe to call more than once. */
  release: () => Promise<void>;
  /** Hand back what is left of the charge, or part of it. Never returns more than was charged. */
  refund: (credits?: number) => Promise<void>;
}

const refuse = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status });

function isMissing(error: { code?: string; message?: string }): boolean {
  const msg = error.message || "";
  return (
    error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42P01" ||
    msg.includes("schema cache") || msg.includes("Could not find") || msg.includes("does not exist")
  );
}

/** Returns the gate, or the response to send when the request can't go ahead. */
export async function openAIGate(
  supabase: Supabase,
  userId: string,
  { route, bucket, cost, provider = "anthropic" }: { route: string; bucket: AIBucket; cost: number; provider?: KeyProvider },
): Promise<AIGate | NextResponse> {
  const { data: subscription } = await supabase
    .from("subscriptions").select("plan_id").eq("user_id", userId).single();
  const planId: string = subscription?.plan_id || "free";

  const keyName = KEY_PROVIDERS[provider].key;
  let ownKey: string | undefined;
  if (canBringOwnKeys(planId)) {
    const { data: saved } = await supabase
      .from("user_api_keys").select("encrypted_key")
      .eq("user_id", userId).eq("provider", provider).eq("is_active", true).maybeSingle();
    if (saved?.encrypted_key) {
      try {
        ownKey = decryptAPIKey(saved.encrypted_key);
      } catch {
        // Falling back to CXD credits here would spend them behind the user's back.
        return refuse(409, `Your saved ${keyName} can't be read any more. Add it again in Settings, under AI.`);
      }
    }
  }

  const rate = await checkRateLimit(userId, bucket, planId);
  if (!rate.allowed) {
    const seconds = Math.max(1, Math.ceil(rate.retryAfterMs / 1000));
    return refuse(429, `You're sending requests faster than your plan allows. Try again in ${seconds} second${seconds === 1 ? "" : "s"}.`, { retryAfterMs: rate.retryAfterMs });
  }
  if (!(await acquireConcurrencySlot(userId))) {
    return refuse(429, "The assistant is still working on your last requests. Wait for one to finish, then try again.");
  }

  let holding = true;
  const release = async () => {
    if (!holding) return;
    holding = false;
    try { await releaseConcurrencySlot(userId); } catch { /* the slot expires by itself */ }
  };

  let charged = 0;
  try {
    if (!ownKey) {
      const { data, error } = await getSupabaseAdmin().rpc("deduct_ai_credits", {
        p_user_id: userId, p_cost: cost, p_daily_cap: getDailyCreditCap(planId),
      });
      if (error) {
        if (isMissing(error)) console.warn(`[${route}] deduct_ai_credits RPC not found — skipping. Run migrations to fix.`);
        else console.error(`[${route}] credit deduction failed`, error);
      }
      // Business-logic refusals come back in `data`, not `error`.
      const result = data as { success?: boolean; error?: string; used_today?: number; daily_cap?: number } | null;
      if (result?.success === false) {
        if (result.error === "daily_cap_reached") {
          await release();
          return refuse(402, `You've reached today's limit of ${result.daily_cap ?? getDailyCreditCap(planId)} AI credits. It resets at midnight UTC.`, {
            usedToday: result.used_today, dailyCap: result.daily_cap,
          });
        }
        if (result.error === "insufficient_credits") {
          await release();
          return refuse(402, canBringOwnKeys(planId)
            ? `You don't have enough AI credits left for this. Get more from the credit menu, or use your own ${keyName} in Settings.`
            : "You don't have enough AI credits left for this. Get more from the credit menu, or wait for your monthly reset.");
        }
        // no_credits_record: let it through; /api/ai/credits creates the row.
      }
      if (result?.success === true) charged = cost;
    }
  } catch (error) {
    await release();
    throw error;
  }
  recordRequest(userId, bucket);

  const refund = async (credits = charged) => {
    const back = Math.min(credits, charged);
    if (back <= 0) return;
    charged -= back;
    await refundAICredits(userId, back, route);
  };
  return { planId, provider, ownKey, release, refund };
}

/** Report a failure, undo what the gate did, and say what happened. */
export async function settleAIFailure(
  error: unknown,
  gate: AIGate | null,
  route: string,
  fallback: string,
): Promise<{ status: number; error: string }> {
  await gate?.release();
  await gate?.refund();

  const failure = classifyAIError(error);
  const ownKey = !!gate?.ownKey;
  console.error(`[${route}] ${failure}${ownKey ? " (own key)" : ""}`, error);
  // A user's own empty account or bad key is theirs to fix. Ours stops every
  // user's assistant, so it goes out at the highest level. A safety filter doing
  // its job is nobody's error.
  if (failure !== "refused" && !(ownKey && ["billing", "key", "busy", "access"].includes(failure))) {
    Sentry.captureException(error, {
      level: failure === "billing" || failure === "key" || failure === "access" ? "fatal" : "error",
      tags: { route, ai_failure: failure },
    });
  }
  return describeAIError(failure, ownKey, fallback, gate?.provider);
}

export async function aiFailureResponse(
  error: unknown, gate: AIGate | null, route: string, fallback: string,
): Promise<NextResponse> {
  const { status, error: message } = await settleAIFailure(error, gate, route, fallback);
  return refuse(status, message);
}
