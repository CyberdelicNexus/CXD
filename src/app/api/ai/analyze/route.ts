import { generateText } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  getAnalysisPrompt,
  getHolisticAnalysisPrompt,
  getCoreSystemPrompt,
  getGeneralSystemPrompt,
} from "@/lib/ai/system-prompts";
import type { AIProjectContext, FaceContext } from "@/types/ai-types";

export const maxDuration = 180;

export async function POST(request: Request) {
  let gate: AIGate | null = null;

  try {
    // 1. Authenticate
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Parse request
    const body = await request.json();
    const {
      faceKey,
      projectContext,
      faceContext,
      analysisType = "face",
    }: {
      faceKey: string;
      projectContext: AIProjectContext;
      faceContext?: FaceContext;
      analysisType: "face" | "holistic" | "erd";
    } = body;

    if (!faceKey || !projectContext) {
      return NextResponse.json(
        { error: "Missing required fields: faceKey, projectContext" },
        { status: 400 },
      );
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/analyze", bucket: "analysis", cost: creditCostFor(analysisType === "erd" ? "erd" : "analyze") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Build prompt based on analysis type
    let systemPrompt: string;
    let userPrompt: string;

    if (analysisType === "holistic") {
      systemPrompt = getGeneralSystemPrompt(projectContext);
      userPrompt = getHolisticAnalysisPrompt(projectContext);
    } else if (analysisType === "erd") {
      systemPrompt = getGeneralSystemPrompt(projectContext);
      userPrompt = body.erdPrompt || getHolisticAnalysisPrompt(projectContext);
    } else {
      if (faceKey === "core") {
        systemPrompt = getCoreSystemPrompt(projectContext);
        userPrompt = getHolisticAnalysisPrompt(projectContext);
      } else if (faceContext) {
        systemPrompt = getGeneralSystemPrompt(projectContext);
        userPrompt = getAnalysisPrompt(faceKey, faceContext, projectContext);
      } else {
        systemPrompt = getGeneralSystemPrompt(projectContext);
        userPrompt = getHolisticAnalysisPrompt(projectContext);
      }
    }

    // 5. Model
    const { model, maxTokens } = assistantModel("design", access.ownKey);


    // 7. Generate full response (non-streaming for analysis, 120s timeout, abort on client disconnect)
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 120000);

    // Forward client disconnect (tab close, navigate away) to model so we stop billing tokens
    if (request.signal.aborted) {
      abortController.abort();
    } else {
      request.signal.addEventListener("abort", () => abortController.abort(), { once: true });
    }

    let result;
    try {
      result = await generateText({
        model,
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens: analysisType === "erd" ? 8192 : maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    return NextResponse.json({
      content: result.text,
      usage: result.usage,
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/analyze", "The analysis failed. Please try again.");
  }
}
