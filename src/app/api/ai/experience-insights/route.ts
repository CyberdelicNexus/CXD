import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  experienceInsightsSchema,
  boundInsightsInput,
  buildInsightsPrompt,
  sanitizeInsights,
  INSIGHTS_SYSTEM_PROMPT,
} from "@/lib/ai/experience-insights";

export const maxDuration = 120;

export async function POST(request: Request) {
  let gate: AIGate | null = null;

  try {
    // 1. Authenticate
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Parse + bound request
    const body = await request.json();
    const { input }: { input?: unknown } = body;

    const boundedInput = boundInsightsInput(input);
    if (!boundedInput) {
      return NextResponse.json({ error: "Missing required field: input" }, { status: 400 });
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/experience-insights", bucket: "analysis", cost: creditCostFor("analyze") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Build prompt
    const userPrompt = buildInsightsPrompt(boundedInput);

    // 5. Model
    const { model, maxTokens } = assistantModel("design", access.ownKey);

    // 6. Generate (90s timeout, abort on client disconnect)
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 90000);
    if (request.signal.aborted) {
      abortController.abort();
    } else {
      request.signal.addEventListener("abort", () => abortController.abort(), { once: true });
    }

    let result;
    try {
      result = await generateObject({
        model,
        system: INSIGHTS_SYSTEM_PROMPT,
        prompt: userPrompt,
        schema: experienceInsightsSchema,
        maxOutputTokens: maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 7. Server-side sanitize before returning
    const insights = sanitizeInsights(result.object);
    if (!insights.summary && insights.recommendations.length === 0) {
      await access.refund();
      return NextResponse.json(
        { error: "The model produced no usable insights. Try again." },
        { status: 422 },
      );
    }

    return NextResponse.json({ insights, usage: result.usage });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/experience-insights", "AI insights failed. Please try again.");
  }
}
