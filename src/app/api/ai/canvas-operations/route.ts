import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel, CANVAS_BUILD_OPTIONS } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import { getGeneralSystemPrompt } from "@/lib/ai/system-prompts";
import { canvasOperationsSchema, sanitizeCanvasOperations, CANVAS_OPERATIONS_GUIDE } from "@/lib/ai/canvas-operations";
import type { AIProjectContext } from "@/types/ai-types";
import type { CanvasInventory } from "@/types/ai-operations";
import { framingStages, formatFramingFields } from "@/lib/framing/framing-prompt";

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

    // 2. Parse + bound
    const body = await request.json();
    const {
      instruction,
      projectContext,
      inventory,
    }: {
      instruction: string;
      projectContext?: AIProjectContext;
      inventory: CanvasInventory;
    } = body;

    if (!instruction || typeof instruction !== "string" || !instruction.trim()) {
      return NextResponse.json({ error: "Missing required field: instruction" }, { status: 400 });
    }
    if (instruction.length > 12000) {
      return NextResponse.json({ error: "Instruction too long." }, { status: 413 });
    }
    if (!inventory || !Array.isArray(inventory.elements) || inventory.elements.length > 200) {
      return NextResponse.json({ error: "Invalid canvas inventory." }, { status: 400 });
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/canvas-operations", bucket: "changes", cost: creditCostFor("canvasOperations") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Prompts: project context + ops guide as system; inventory + instruction as user prompt
    const systemPrompt =
      (projectContext ? getGeneralSystemPrompt(projectContext) : "You are the CXD canvas assistant.") +
      "\n" + CANVAS_OPERATIONS_GUIDE;
    const framingFields = formatFramingFields(projectContext?.framing);
    const userPrompt =
      `Canvas inventory (${inventory.totalCount} elements total${inventory.truncated ? ", truncated to the most relevant" : ""}):\n` +
      JSON.stringify(inventory.elements) +
      (Array.isArray(inventory.connections) && inventory.connections.length > 0
        ? `\n\nExisting connectors between them (from id -> to id):\n${JSON.stringify(inventory.connections.slice(0, 200))}`
        : "") +
      (framingFields ? `\n\nFRAMING FIELDS:\n${framingFields}` : "") +
      `\n\nSelected element ids: ${JSON.stringify(inventory.selectedIds)}` +
      `\n\nInstruction:\n${instruction.trim()}`;

    // 5. Model
    const { model, maxTokens } = assistantModel("design", access.ownKey);

    // 6. Generate structured operations (90s timeout, abort on client disconnect)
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
        system: systemPrompt,
        prompt: userPrompt,
        schema: canvasOperationsSchema,
        maxOutputTokens: maxTokens,
        providerOptions: CANVAS_BUILD_OPTIONS,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 7. Server-side sanitize — the client never applies raw model output
    const proposal = sanitizeCanvasOperations(result.object, inventory, framingStages(projectContext?.framing));

    // A model that hallucinates ids produces a confident reply with nothing to
    // approve; surface that rather than letting it fail silently.
    if (proposal.droppedCount > 0) {
      console.warn(
        `[AI CanvasOps] dropped ${proposal.droppedCount} unusable operation row(s) ` +
        `(kept ${proposal.rows.length}) for user=${user.id}`,
      );
    }

    // Nothing to approve (the model read this as conversation, or every row
    // was unusable): the user gets no change set, so they do not pay for one.
    if (proposal.rows.length === 0) {
      await access.refund();
    }

    return NextResponse.json({ proposal, usage: result.usage });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/canvas-operations", "Couldn't build a change set. Try rephrasing the request.");
  }
}
