import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import {
  experienceQuestionsSchema,
  sanitizeExperienceQuestions,
  buildExperienceQuestionsPrompt,
  EXPERIENCE_QUESTIONS_SYSTEM_PROMPT,
  MAX_FACES,
  MAX_SAMPLES_PER_FACE,
  MAX_TOTAL_SAMPLES,
  MAX_SAMPLE_TEXT,
  MAX_INTENTION_LEN,
  MAX_CHANGE_LEN,
  MAX_TITLE_LEN,
  type FaceDensity,
  type FaceSummary,
} from "@/lib/ai/experience-questions";

const VALID_DENSITY: FaceDensity[] = ['sparse', 'developing', 'rich'];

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
      title: rawTitle,
      intentionCore: rawIntention,
      desiredChange: rawChange,
      totalElements: rawTotal,
      taggedElements: rawTagged,
      faces: rawFaces,
    }: {
      title?: string;
      intentionCore?: string;
      desiredChange?: string;
      totalElements?: number;
      taggedElements?: number;
      faces?: unknown;
    } = body;

    // Sanitize/bound the input server-side (don't trust client sizes).
    const clampCount = (n: unknown): number =>
      typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 99999) : 0;
    const str = (v: unknown, max: number): string =>
      typeof v === "string" ? v.slice(0, max).trim() : "";

    let sampleBudget = MAX_TOTAL_SAMPLES;
    const faces: FaceSummary[] = (Array.isArray(rawFaces) ? rawFaces : [])
      .slice(0, MAX_FACES)
      .map((f): FaceSummary => {
        const rec = (f && typeof f === "object" ? f : {}) as Record<string, unknown>;
        const density: FaceDensity = VALID_DENSITY.includes(rec.density as FaceDensity)
          ? (rec.density as FaceDensity)
          : "sparse";
        const samples: string[] = [];
        const rawSamples = Array.isArray(rec.samples) ? rec.samples : [];
        for (const s of rawSamples) {
          if (samples.length >= MAX_SAMPLES_PER_FACE || sampleBudget <= 0) break;
          if (typeof s === "string" && s.trim().length > 0) {
            samples.push(s.slice(0, MAX_SAMPLE_TEXT));
            sampleBudget--;
          }
        }
        return {
          face: str(rec.face, 80) || "Dimension",
          elementCount: clampCount(rec.elementCount),
          density,
          samples,
        };
      });

    const title = str(rawTitle, MAX_TITLE_LEN);
    const intentionCore = str(rawIntention, MAX_INTENTION_LEN);
    const desiredChange = str(rawChange, MAX_CHANGE_LEN);
    const totalElements = clampCount(rawTotal);
    const taggedElements = clampCount(rawTagged);

    const hasContent =
      intentionCore.length > 0 ||
      desiredChange.length > 0 ||
      faces.some((f) => f.samples.length > 0 || f.elementCount > 0);
    if (!hasContent) {
      return NextResponse.json(
        { error: "Not enough design content yet to generate questions." },
        { status: 400 },
      );
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/experience-questions", bucket: "analysis", cost: creditCostFor("suggestion") });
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
        system: EXPERIENCE_QUESTIONS_SYSTEM_PROMPT,
        prompt: buildExperienceQuestionsPrompt({
          title,
          intentionCore,
          desiredChange,
          totalElements,
          taggedElements,
          faces,
        }),
        schema: experienceQuestionsSchema,
        maxOutputTokens: maxTokens,
        abortSignal: abortController.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      await access.release();
    }

    // 6. Validate/clamp before returning — never hand raw model output to the client.
    const sanitized = sanitizeExperienceQuestions(result.object);

    if (sanitized.questions.length === 0) {
      await access.refund();
      return NextResponse.json(
        { error: "The model returned no usable questions. Try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      questions: sanitized.questions,
      focusAreas: sanitized.focusAreas,
      consideredFaces: faces.length,
      usage: result.usage,
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/experience-questions", "The analysis failed. Please try again.");
  }
}
