import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  reflectionSystemPrompt, buildReflectionPrompt, readReflectionReply, readReflectionRequest, reflectionSchema,
} from "@/lib/ai/reflection";

export const maxDuration = 60;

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
    const reflection = readReflectionRequest(await request.json().catch(() => null));
    if (!reflection) {
      return NextResponse.json({ error: "Write an answer first, then ask for the next question." }, { status: 400 });
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/reflect", bucket: "chat", cost: creditCostFor("chat") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Ask (45s timeout, abort on client disconnect)
    const { model, maxTokens } = assistantModel("light", access.ownKey);
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 45000);
    if (request.signal.aborted) abortController.abort();
    else request.signal.addEventListener("abort", () => abortController.abort(), { once: true });

    let result;
    try {
      result = await generateObject({
        model,
        system: reflectionSystemPrompt(reflection),
        prompt: buildReflectionPrompt(reflection),
        schema: reflectionSchema,
        maxOutputTokens: maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 5. A question, and only an insight that is really theirs
    const reply = readReflectionReply(result.object, reflection);
    if (!reply) throw new Error("Reflection returned no question");
    return NextResponse.json(reply);
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/reflect", "The next question didn't arrive. Try again; your answer is still here.");
  }
}
