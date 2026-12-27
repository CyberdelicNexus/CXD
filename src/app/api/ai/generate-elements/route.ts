import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel, CANVAS_BUILD_OPTIONS } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import { getGeneralSystemPrompt } from "@/lib/ai/system-prompts";
import {
  generateElementsSchema,
  generatedToCanvas,
  CANVAS_GENERATION_GUIDE,
} from "@/lib/ai/element-generation";
import type { AIProjectContext } from "@/types/ai-types";

export const maxDuration = 180;

const BASE_SYSTEM_PROMPT =
  "You are the CXD AI design assistant. You turn briefs, chat answers, and framing " +
  "content into well-structured canvas layouts for experience designers.";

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
      prompt,
      projectContext,
    }: {
      prompt: string;
      projectContext?: AIProjectContext;
    } = body;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "Missing required field: prompt" }, { status: 400 });
    }
    if (prompt.length > 20000) {
      return NextResponse.json({ error: "Prompt too long." }, { status: 413 });
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/generate-elements", bucket: "changes", cost: creditCostFor("generateElements") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Build prompt
    const systemPrompt =
      (projectContext ? getGeneralSystemPrompt(projectContext) : BASE_SYSTEM_PROMPT) +
      "\n" + CANVAS_GENERATION_GUIDE;

    // 5. Model
    const { model, maxTokens } = assistantModel("design", access.ownKey);

    // 6. Generate structured elements (120s timeout, abort on client disconnect)
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 120000);
    if (request.signal.aborted) {
      abortController.abort();
    } else {
      request.signal.addEventListener("abort", () => abortController.abort(), { once: true });
    }

    let result;
    try {
      result = await generateObject({
        model,
        system: systemPrompt,
        prompt: prompt.trim(),
        schema: generateElementsSchema,
        maxOutputTokens: maxTokens,
        providerOptions: CANVAS_BUILD_OPTIONS,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 7. Server-side validation + conversion to real CanvasElement[] + edges
    const { elements, edges } = generatedToCanvas(result.object.elements, result.object.edges);
    if (elements.length === 0) {
      await access.refund();
      return NextResponse.json(
        { error: "The model produced no usable elements. Try rephrasing the request." },
        { status: 422 },
      );
    }

    return NextResponse.json({
      title: result.object.title,
      elements,
      edges,
      usage: result.usage,
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/generate-elements", "The drawing failed. Please try again.");
  }
}
