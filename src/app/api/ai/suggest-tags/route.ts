import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  tagSuggestionSchema,
  sanitizeSuggestions,
  buildTagSuggestionPrompt,
  TAG_SUGGESTION_SYSTEM_PROMPT,
  MAX_TAGGABLE_ITEMS,
  MAX_ITEM_TEXT,
  type TaggableItem,
} from "@/lib/ai/tag-suggestion";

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
    const { items: rawItems }: { items: TaggableItem[] } = body;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return NextResponse.json({ error: "Missing required field: items" }, { status: 400 });
    }

    // Sanitize/bound the input server-side (don't trust client sizes)
    const items: TaggableItem[] = rawItems
      .filter((it) => it && typeof it.id === "string" && typeof it.text === "string" && it.text.trim().length >= 3)
      .slice(0, MAX_TAGGABLE_ITEMS)
      .map((it) => ({ id: it.id, text: it.text.slice(0, MAX_ITEM_TEXT) }));

    if (items.length === 0) {
      return NextResponse.json({ error: "No classifiable elements provided." }, { status: 400 });
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/suggest-tags", bucket: "analysis", cost: creditCostFor("suggestion") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Model
    const { model, maxTokens } = assistantModel("light", access.ownKey);

    // 5. Classify (90s timeout, abort on client disconnect)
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
        system: TAG_SUGGESTION_SYSTEM_PROMPT,
        prompt: buildTagSuggestionPrompt(items),
        schema: tagSuggestionSchema,
        maxOutputTokens: maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 6. Validate against known ids/tags before returning
    const validIds = new Set(items.map((it) => it.id));
    const suggestions = sanitizeSuggestions(result.object.suggestions, validIds);

    return NextResponse.json({
      suggestions,
      considered: items.length,
      usage: result.usage,
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/suggest-tags", "Tag suggestion failed. Please try again.");
  }
}
