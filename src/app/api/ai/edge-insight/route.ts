import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  edgeInsightSchema,
  sanitizeEdgeInsight,
  buildEdgeInsightPrompt,
  EDGE_INSIGHT_SYSTEM_PROMPT,
  EDGE_INSIGHT_MODES,
  MAX_EDGE_ELEMENTS,
  MAX_EDGE_ELEMENT_TEXT,
  MAX_HYPOTHESIS_LEN,
  type EdgeInsightElement,
  type EdgeInsightMode,
} from "@/lib/ai/edge-insight";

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

    // 2. Parse + validate body
    const body = await request.json();
    const {
      faceA: rawFaceA,
      faceB: rawFaceB,
      aCount: rawACount,
      bCount: rawBCount,
      sharedCount: rawSharedCount,
      elements: rawElements,
      hypothesis: rawHypothesis,
      mode: rawMode,
    }: {
      faceA?: string;
      faceB?: string;
      aCount?: number;
      bCount?: number;
      sharedCount?: number;
      elements?: EdgeInsightElement[];
      hypothesis?: string;
      mode?: string;
    } = body;

    const faceA = typeof rawFaceA === "string" ? rawFaceA.slice(0, 80).trim() : "";
    const faceB = typeof rawFaceB === "string" ? rawFaceB.slice(0, 80).trim() : "";
    if (!faceA || !faceB) {
      return NextResponse.json({ error: "Missing required fields: faceA, faceB" }, { status: 400 });
    }

    // Sanitize/bound the input server-side (don't trust client sizes).
    const elements: EdgeInsightElement[] = (Array.isArray(rawElements) ? rawElements : [])
      .filter((el) => el && typeof el.text === "string" && el.text.trim().length > 0)
      .slice(0, MAX_EDGE_ELEMENTS)
      .map((el) => ({ text: el.text.slice(0, MAX_EDGE_ELEMENT_TEXT) }));

    if (elements.length === 0) {
      return NextResponse.json({ error: "No shared elements to analyze." }, { status: 400 });
    }

    const mode: EdgeInsightMode = EDGE_INSIGHT_MODES.includes(rawMode as EdgeInsightMode)
      ? (rawMode as EdgeInsightMode)
      : "analyze";
    const hypothesis =
      typeof rawHypothesis === "string" ? rawHypothesis.slice(0, MAX_HYPOTHESIS_LEN) : undefined;
    const clampCount = (n: unknown): number =>
      typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 9999) : 0;
    const aCount = clampCount(rawACount);
    const bCount = clampCount(rawBCount);
    const sharedCount = clampCount(rawSharedCount) || elements.length;

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/edge-insight", bucket: "analysis", cost: creditCostFor("suggestion") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Model
    const { model, maxTokens } = assistantModel("light", access.ownKey);

    // 5. Generate (90s timeout, abort on client disconnect)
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
        system: EDGE_INSIGHT_SYSTEM_PROMPT,
        prompt: buildEdgeInsightPrompt({ faceA, faceB, aCount, bCount, sharedCount, elements, hypothesis, mode }),
        schema: edgeInsightSchema,
        maxOutputTokens: maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 6. Validate/clamp before returning — never hand raw model output to the client.
    const insight = sanitizeEdgeInsight(result.object);

    return NextResponse.json({
      insight,
      mode,
      considered: elements.length,
      usage: result.usage,
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/edge-insight", "The analysis failed. Please try again.");
  }
}
