// The models behind the assistant. Server-only.

import { wrapLanguageModel, type LanguageModelMiddleware } from "ai";
import { anthropic, createAnthropic } from "@ai-sdk/anthropic";
import { CHAT_MODEL_ID, DESIGN_MODEL_ID } from "./assistant-models";

/**
 * The 4.7-and-later Claude models changed their request surface in ways that
 * turn this app's existing calls into 400s (verified by probe, 2026-10):
 *   - any `temperature` / `topP` / `topK` is rejected, and every route sets one;
 *   - a forced tool call is rejected, which is how the AI SDK implements
 *     generateObject unless told to use native structured output;
 *   - thinking is always on, so its depth has to be set with `effort`.
 * This middleware adapts every call in one place. Explicit providerOptions from
 * a route still win. Models older than that (reachable only through an env
 * override) are left untouched, since they need the opposite: they reject `effort`.
 */
const LEGACY_CLAUDE_RE = /claude-(3|(opus|sonnet|haiku)-4-[0-6](\b|-))/;

function modernClaude(effort: "low" | "medium"): LanguageModelMiddleware {
  return {
    specificationVersion: "v3",
    transformParams: async ({ params }) => {
      const { temperature: _t, topP: _p, topK: _k, ...rest } = params;
      return {
        ...rest,
        providerOptions: {
          ...rest.providerOptions,
          anthropic: { structuredOutputMode: "outputFormat", effort, ...rest.providerOptions?.anthropic },
        },
      };
    },
  };
}

/**
 * What a request is for:
 *   chat   — conversation;
 *   light  — short structured answers (tags, questions, picking a template);
 *   design — analysis and canvas changes, which get more thought.
 * Thinking counts toward maxTokens.
 */
export type AssistantTask = "chat" | "light" | "design";

const TASKS: Record<AssistantTask, { modelId: string; maxTokens: number; effort: "low" | "medium" }> = {
  chat: { modelId: process.env.CLAUDE_CHAT_MODEL || CHAT_MODEL_ID, maxTokens: 8192, effort: "low" },
  light: { modelId: process.env.CLAUDE_TIER1_MODEL || DESIGN_MODEL_ID, maxTokens: 8192, effort: "low" },
  design: { modelId: process.env.CLAUDE_TIER2_MODEL || DESIGN_MODEL_ID, maxTokens: 16000, effort: "medium" },
};

/** The model for a task, on the user's own key when they have one. */
export function assistantModel(task: AssistantTask, ownKey?: string) {
  const { modelId, maxTokens, effort } = TASKS[task];
  const base = (ownKey ? createAnthropic({ apiKey: ownKey }) : anthropic)(modelId);
  const model = LEGACY_CLAUDE_RE.test(modelId) ? base : wrapLanguageModel({ model: base, middleware: modernClaude(effort) });
  return { model, modelId, maxTokens };
}

/**
 * Extra settings for the routes that answer with one long JSON object
 * (canvas-operations, generate-elements). A canvas build is layout arithmetic,
 * not deliberation: at low effort the large test diagram came out as complete
 * and slightly tighter, for fewer (billed) thinking tokens.
 */
export const CANVAS_BUILD_OPTIONS = { anthropic: { effort: "low" } } as const;
