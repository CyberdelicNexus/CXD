import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import { COMPOSER_TEMPLATES, FREE_TEMPLATE_IDS } from "@/lib/templates";
import { getTemplateAccess } from "@/lib/plans";

// The AI template composer: given the user's completed framing (summary text),
// pick the best starting template from the curated catalog. Cheap 'chat'-tier
// classification — the catalog is small and the answer is one id.

export const maxDuration = 60;

const MAX_SUMMARY_LEN = 8000;

const suggestionSchema = z.object({
  templateId: z.string().describe("The id of the single best-fitting template from the catalog"),
  // No .max(): the reason is sliced to 240 below; length bounds are not portable across providers.
  reason: z.string().describe("One sentence, addressed to the user, explaining why this template fits their framing"),
});

export async function POST(request: Request) {
  let gate: AIGate | null = null;

  try {
    // 1. Authenticate
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Parse + bound
    const body = await request.json();
    const { summary }: { summary?: unknown } = body;
    if (typeof summary !== "string" || summary.trim().length === 0) {
      return NextResponse.json({ error: "Missing required field: summary" }, { status: 400 });
    }
    if (summary.length > MAX_SUMMARY_LEN) {
      return NextResponse.json({ error: "Summary too long" }, { status: 413 });
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/suggest-template", bucket: "chat", cost: creditCostFor("suggestion") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Prompt — catalog is authoritative on the server, never from the
    // client. Free-tier callers only see the quickstart set: the Composer
    // must never recommend a template the caller can't insert.
    const availableTemplates =
      getTemplateAccess(access.planId) === "full"
        ? COMPOSER_TEMPLATES
        : COMPOSER_TEMPLATES.filter((t) => FREE_TEMPLATE_IDS.has(t.id));
    const catalog = availableTemplates.map(
      (t) => `- id: ${t.id} | ${t.name} (${t.category}) — ${t.description}`,
    ).join("\n");
    const prompt = [
      "The user just completed the framing of an experience-design project. Their framing summary:",
      "",
      summary,
      "",
      "Available starting templates:",
      catalog,
      "",
      "Pick the ONE template that best kick-starts THIS project's design work, and explain why in one sentence addressed to the user.",
    ].join("\n");

    // 5. Model (cheap chat tier)
    const { model, maxTokens } = assistantModel("light", access.ownKey);

    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 45000);
    if (request.signal.aborted) abortController.abort();
    else request.signal.addEventListener("abort", () => abortController.abort(), { once: true });

    let result;
    try {
      result = await generateObject({
        model,
        prompt,
        schema: suggestionSchema,
        // Thinking counts toward this ceiling on current models, so 400 could cut the answer off.
        maxOutputTokens: Math.min(maxTokens, 2000),
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 6. Sanitize: the id must exist in the caller's AVAILABLE catalog —
    // validating against the full list would let a hallucinated Pro id
    // slip through to a free user.
    const chosen = availableTemplates.find((t) => t.id === result.object.templateId);
    if (!chosen) {
      await access.refund();
      return NextResponse.json(
        { error: "Model chose an unknown template.", templateId: null },
        { status: 422 },
      );
    }
    return NextResponse.json({
      templateId: chosen.id,
      templateName: chosen.name,
      reason: result.object.reason.slice(0, 240),
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/suggest-template", "Template suggestion failed.");
  }
}
