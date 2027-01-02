// Draws the images. Server-only.

import { generateText } from "ai";
import { assistantModel } from "./provider-registry";
import {
  buildDesignPrompt, DESIGN_PROMPT_SYSTEM, imageCalls, readImages, readProviderFailure, sniffImage,
  type ImageRequest, type ProviderCall,
} from "./image-generation";
import { MAX_PROMPT_CHARS, type ImageModel } from "./image-models";

export interface DrawnImage {
  bytes: Uint8Array;
  mime: string;
  ext: string;
}

const DESIGN_STEP_MS = 15_000;

/** The prompt with the project worked in. The user's own words are always good enough to go on with. */
export async function promptFromDesign({ prompt, design, references, transparent }: ImageRequest, signal: AbortSignal): Promise<string> {
  if (!design) return prompt;
  try {
    const { model } = assistantModel("chat");
    const { text } = await generateText({
      model,
      system: DESIGN_PROMPT_SYSTEM,
      prompt: buildDesignPrompt(prompt, design, references.length, transparent),
      maxOutputTokens: 1500,
      maxRetries: 0,
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(DESIGN_STEP_MS)]),
    });
    return text.trim().slice(0, MAX_PROMPT_CHARS) || prompt;
  } catch (error) {
    if (signal.aborted) throw error;
    console.warn("[ai/generate-image] prompt step failed, using the request as written:", error instanceof Error ? error.message : error);
    return prompt;
  }
}

async function run(call: ProviderCall, provider: ImageModel["provider"], signal: AbortSignal) {
  const response = await fetch(call.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...call.headers },
    body: JSON.stringify(call.body),
    cache: "no-store",
    signal,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw readProviderFailure(provider, response.status, body);
  return readImages(provider, body);
}

/** Up to `count` images: fewer when some failed. Throws only when there are none. */
export async function drawImages(request: Omit<ImageRequest, "design">, key: string, signal: AbortSignal): Promise<{ images: DrawnImage[]; usage: unknown[] }> {
  const { provider } = request.model;
  const settled = await Promise.allSettled(imageCalls(request, key).map((call) => run(call, provider, signal)));
  const done = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  const images = done
    .flatMap((d) => d.images)
    .slice(0, request.count)
    .flatMap((data) => {
      const bytes = new Uint8Array(Buffer.from(data, "base64"));
      const kind = sniffImage(bytes);
      return kind ? [{ bytes, ...kind }] : [];
    });
  if (images.length === 0) {
    const failure = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
    throw failure ? failure.reason : new Error(`${provider} returned something that isn't an image`);
  }
  return { images, usage: done.map((d) => d.usage) };
}
