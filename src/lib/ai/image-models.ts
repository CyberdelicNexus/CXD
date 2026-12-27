// The image models, what they cost and the shapes they can draw. Client-safe.

import type { KeyProvider } from "./key-providers";

export type ImageModelId = "gemini-nano-banana-3" | "gpt-image-2.6-flare" | "gpt-image-2.6-sunburst";

export interface ImageModel {
  id: ImageModelId;
  provider: Exclude<KeyProvider, "anthropic">;
  name: string;
  description: string;
  /** Per image, at the one size and quality we ask for (about one US cent each). */
  credits: number;
}

export const IMAGE_MODELS: readonly ImageModel[] = [
  { id: "gemini-nano-banana-3", provider: "google", name: "Nano Banana 3", description: "Everyday images and edits", credits: 5 },
  { id: "gpt-image-2.6-flare", provider: "openai", name: "GPT Image 2.6 Flare", description: "Faster results", credits: 5 },
  { id: "gpt-image-2.6-sunburst", provider: "openai", name: "GPT Image 2.6 Sunburst", description: "More thought, higher quality", credits: 8 },
];

export const findImageModel = (id: unknown): ImageModel | undefined => IMAGE_MODELS.find((m) => m.id === id);

/** Nano Banana leaves the subject as it was; OpenAI's models draw it again, so they come second. */
const CUTOUT_ORDER: readonly ImageModelId[] = ["gemini-nano-banana-3", "gpt-image-2.6-flare", "gpt-image-2.6-sunburst"];

/** The model that takes a background away, out of the ones that can be used. */
export const cutoutModel = <T extends { id: ImageModelId }>(usable: readonly T[]): T | undefined =>
  CUTOUT_ORDER.flatMap((id) => usable.filter((m) => m.id === id))[0];

export const IMAGE_COUNTS = [1, 2, 4] as const;
export type ImageCount = (typeof IMAGE_COUNTS)[number];

export const imageCredits = (model: ImageModel, count: number): number => model.credits * count;

export const IMAGE_RATIOS = ["1:1", "4:3", "3:4", "16:9", "9:16"] as const;
export type ImageRatio = (typeof IMAGE_RATIOS)[number];

/** Pixels asked of OpenAI: its sides must be multiples of 16, and all of these are close to one megapixel. */
export const IMAGE_SIZES: Record<ImageRatio, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "4:3": { width: 1152, height: 864 },
  "3:4": { width: 864, height: 1152 },
  "16:9": { width: 1280, height: 720 },
  "9:16": { width: 720, height: 1280 },
};

/** Any shape, at about one megapixel, in sides OpenAI accepts. */
export function megapixelSize(width: number, height: number): { width: number; height: number } {
  const shape = Math.min(3, Math.max(1 / 3, width / height));
  const side = (n: number) => Math.round(n / 16) * 16;
  return { width: side(Math.sqrt(1_000_000 * shape)), height: side(Math.sqrt(1_000_000 / shape)) };
}

/** The offered shape closest to a box. */
export function nearestRatio(width: number, height: number): ImageRatio {
  if (!(width > 0 && height > 0)) return "1:1";
  const distance = (r: ImageRatio) => Math.abs(Math.log((width / height) * (IMAGE_SIZES[r].height / IMAGE_SIZES[r].width)));
  return IMAGE_RATIOS.reduce((best, r) => (distance(r) < distance(best) ? r : best));
}

export const MAX_REFERENCES = 4;
export const MAX_PROMPT_CHARS = 2000;
/** One reference as a data URL. Four of them stay under the 4.5 MB a request may carry. */
export const MAX_REFERENCE_CHARS = 1_000_000;

export interface DesignBrief {
  concept: string;
  message: string;
  world: string;
  story: string;
  magic: string;
}

export interface GeneratedImage {
  url: string;
  bytes: number;
}
