import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  generatePitchSchema,
  sanitizePitchSections,
  buildPitchPrompt,
  PITCH_SYSTEM_PROMPT,
  PITCH_MAX_PROMPT_LEN,
  PITCH_SECTION_KINDS,
  type PitchProjectSummary,
  type PitchBuilderOptions,
  type PitchSectionKind,
} from "@/lib/ai/pitch-generation";

export const maxDuration = 180;

// Bound the incoming summary so a hostile/oversized body can't reach the model.
function boundSummary(input: unknown): PitchProjectSummary | null {
  if (!input || typeof input !== "object") return null;
  const s = input as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const labeled = (v: unknown) =>
    Array.isArray(v)
      ? v
          .slice(0, 8)
          .map((i) => {
            const r = (i || {}) as Record<string, unknown>;
            return { label: str(r.label, 60), value: str(r.value, 600) };
          })
          .filter((i) => i.value)
      : [];
  const sensory = Array.isArray(s.sensory)
    ? s.sensory
        .slice(0, 12)
        .map((i) => {
          const r = (i || {}) as Record<string, unknown>;
          return { label: str(r.label, 40), value: Math.max(0, Math.min(100, Number(r.value) || 0)) };
        })
        .filter((i) => i.value > 0)
    : [];

  return {
    name: str(s.name, 200) || "Untitled Experience",
    mainConcept: str(s.mainConcept, 600),
    coreMessage: str(s.coreMessage, 600),
    desiredChange: labeled(s.desiredChange),
    personas: labeled(s.personas),
    sensory,
    stats: labeled(s.stats),
  };
}

function boundOptions(input: unknown): PitchBuilderOptions {
  const o = (input || {}) as Record<string, unknown>;
  const sections = Array.isArray(o.sections)
    ? (o.sections.filter(
        (k): k is PitchSectionKind => typeof k === "string" && (PITCH_SECTION_KINDS as readonly string[]).includes(k),
      ) as PitchSectionKind[])
    : [];
  return {
    theme: o.theme === "light" ? "light" : "dark",
    accent: typeof o.accent === "string" ? o.accent.slice(0, 16) : "#8b5cf6",
    includeImages: o.includeImages !== false,
    sections,
    length: o.length === "single" ? "single" : "deck",
  };
}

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
    const {
      prompt = "",
      summary,
      options,
    }: {
      prompt?: string;
      summary?: unknown;
      options?: unknown;
    } = body;

    if (typeof prompt !== "string" || prompt.length > PITCH_MAX_PROMPT_LEN) {
      return NextResponse.json({ error: "Emphasis prompt is too long." }, { status: 413 });
    }

    const boundedSummary = boundSummary(summary);
    if (!boundedSummary) {
      return NextResponse.json({ error: "Missing required field: summary" }, { status: 400 });
    }
    const boundedOptions = boundOptions(options);

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/generate-pitch", bucket: "analysis", cost: creditCostFor("analyze") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Build prompt
    const userPrompt = buildPitchPrompt(boundedSummary, boundedOptions, prompt);

    // 5. Model
    const { model, maxTokens } = assistantModel("design", access.ownKey);

    // 6. Generate structured pitch (120s timeout, abort on client disconnect)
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
        system: PITCH_SYSTEM_PROMPT,
        prompt: userPrompt,
        schema: generatePitchSchema,
        maxOutputTokens: maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 7. Server-side sanitize before returning to the client
    const sections = sanitizePitchSections(
      result.object.sections,
      boundedOptions.sections.length > 0 ? boundedOptions.sections : undefined,
    );
    if (sections.length === 0) {
      await access.refund();
      return NextResponse.json(
        { error: "The model produced no usable sections. Try rephrasing the request." },
        { status: 422 },
      );
    }

    return NextResponse.json({ sections, usage: result.usage });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/generate-pitch", "The pitch could not be written. Please try again.");
  }
}
