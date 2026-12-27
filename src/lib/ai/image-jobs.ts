// Image generation as the canvas sees it. Kept outside the image element: the
// canvas unmounts elements that scroll out of view, and a request takes longer
// than a selection lasts.

import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";
import { useCXDStore } from "@/store/cxd-store";
import type { ImageElement } from "@/types/canvas-elements";
import { cutoutModel, IMAGE_SIZES, type DesignBrief, type GeneratedImage, type ImageCount, type ImageModelId, type ImageRatio } from "./image-models";
import { besideBatch, cutoutBatch, joinBatches, replaceBatch, type ReadyImage } from "./image-placement";
import { makeReference, sizeOf, visiblePartOf } from "./image-reference";

export interface ImageAsk {
  prompt: string;
  model: ImageModelId;
  count: ImageCount;
  ratio: ImageRatio;
  design: DesignBrief | null;
  transparent: boolean;
  /** Only take the background away; the prompt is ours. */
  cutout?: boolean;
}

/** An image on the canvas is read when the request is made, so later crops count. */
export type PromptReference = { id: string; elementId: string } | { id: string; data: string };

export interface ImageJob {
  id: string;
  status: "working" | "ready" | "failed";
  ask: ImageAsk;
  images: ReadyImage[];
  /** Already on the canvas, by url. */
  placed: string[];
  /** The prompt the model got, when "Use my design" rewrote it. */
  promptUsed: string | null;
  missing: number;
  error: string | null;
}

export interface UsableModel { id: ImageModelId; ownKey: boolean }

interface ImageJobsState {
  jobs: Record<string, ImageJob>;
  /** The element whose prompt panel is open. */
  openFor: string | null;
  /** null until known. */
  models: UsableModel[] | null;
  canBringKeys: boolean;
}

export const useImageJobs = create<ImageJobsState>()(() => ({ jobs: {}, openFor: null, models: null, canBringKeys: false }));

const { setState: set, getState: get } = useImageJobs;
const running = new Map<string, AbortController>();

export const openImagePanel = (elementId: string) => set({ openFor: elementId });
export const closeImagePanel = (elementId: string) => { if (get().openFor === elementId) set({ openFor: null }); };

const writeJob = (elementId: string, job: ImageJob | null) =>
  set((s) => {
    const { [elementId]: _gone, ...rest } = s.jobs;
    return { jobs: job ? { ...rest, [elementId]: job } : rest };
  });

export const dismissImageJob = (elementId: string) => writeJob(elementId, null);

const imageOnCanvas = (elementId: string): ImageElement | null => {
  const found = useCXDStore.getState().getCurrentProject()?.canvasLayout?.elements?.find((e) => e.id === elementId);
  return found?.type === "image" ? found : null;
};

// ---- Which models can be used ----

let modelsStale = true;
let modelsRequest: Promise<void> | null = null;
// Sent when a key is added or removed, among others.
if (typeof window !== "undefined") window.addEventListener("ai-credits-changed", () => { modelsStale = true; });

export function loadImageModels(): Promise<void> {
  if (!modelsStale) return Promise.resolve();
  modelsRequest ??= fetch("/api/ai/generate-image", { cache: "no-store" })
    .then(async (r) => {
      if (!r.ok) return;
      const data = (await r.json()) as { models: UsableModel[]; canBringKeys: boolean };
      modelsStale = false;
      set({ models: data.models, canBringKeys: data.canBringKeys });
    })
    .catch(() => { /* asked again the next time an image is selected */ })
    .finally(() => { modelsRequest = null; });
  return modelsRequest;
}

// ---- Making images ----

/** Loads the picture ahead of placing it, so it appears at once and in its own shape. */
function measure(image: GeneratedImage, { ratio, transparent, cutout }: ImageAsk): Promise<ReadyImage> {
  return new Promise((resolve) => {
    const img = document.createElement("img");
    if (cutout) img.crossOrigin = "anonymous"; // its pixels are read
    img.onload = () => resolve({ ...image, transparent, width: img.naturalWidth, height: img.naturalHeight, visible: cutout ? visiblePartOf(img) : null });
    img.onerror = () => {
      if (!img.crossOrigin) return resolve({ ...image, transparent, ...IMAGE_SIZES[ratio] });
      img.crossOrigin = null; // its size can still be had where its pixels can't
      img.src = image.url;
    };
    img.src = image.url;
  });
}

async function readReference(reference: PromptReference): Promise<string> {
  if ("data" in reference) return reference.data;
  const element = imageOnCanvas(reference.elementId);
  if (!element?.src) throw new Error("A reference image is no longer on the canvas. Remove it and try again.");
  return makeReference(element.src, element.imageEdits);
}

export async function generateImages(elementId: string, ask: ImageAsk, references: PromptReference[]): Promise<void> {
  if (running.has(elementId)) return;
  const controller = new AbortController();
  running.set(elementId, controller);
  const job: ImageJob = { id: uuidv4(), status: "working", ask, images: [], placed: [], promptUsed: null, missing: 0, error: null };
  writeJob(elementId, job);
  const before = imageOnCanvas(elementId)?.src;
  try {
    const data = await Promise.all(references.map(readReference));
    const response = await fetch("/api/ai/generate-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...ask, references: data, cutout: ask.cutout ? await sizeOf(data[0]) : undefined }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body?.images)) {
      throw new Error(body?.error || "The image could not be made. Try again in a moment.");
    }
    const images = await Promise.all((body.images as GeneratedImage[]).map((i) => measure(i, ask)));
    const ready: ImageJob = {
      ...job,
      status: "ready",
      images,
      missing: Number(body.missing) || 0,
      promptUsed: !ask.cutout && typeof body.prompt === "string" && body.prompt !== ask.prompt ? body.prompt : null,
    };
    // One image for an empty frame needs no choosing. A frame that was deleted
    // meanwhile keeps its result aside, in case the deletion is undone.
    const element = imageOnCanvas(elementId);
    // Nor does a cut-out, unless the picture was changed in the meantime.
    const batch = ask.count !== 1 || !element ? null
      : ask.cutout ? (element.src === before ? cutoutBatch(element, images[0]) : null)
      : element.src ? null : replaceBatch(element, images[0], ask.prompt);
    if (batch && useCXDStore.getState().applyCanvasBatch(batch)) {
      writeJob(elementId, null);
      closeImagePanel(elementId);
    } else {
      writeJob(elementId, ready);
    }
  } catch (error) {
    if (controller.signal.aborted) writeJob(elementId, null);
    else writeJob(elementId, { ...job, status: "failed", error: error instanceof TypeError ? "The connection was lost. Try again." : (error as Error).message });
  } finally {
    running.delete(elementId);
    window.dispatchEvent(new CustomEvent("ai-credits-changed"));
  }
}

export function removeBackground(elementId: string): void {
  const model = cutoutModel(get().models ?? []);
  if (!model) return;
  void generateImages(
    elementId,
    { prompt: "", model: model.id, count: 1, ratio: "1:1", design: null, transparent: true, cutout: true },
    [{ id: "current", elementId }],
  );
}

export const cancelImages = (elementId: string) => running.get(elementId)?.abort();

// ---- Placing results ----

export function placeImages(elementId: string, urls: string[], where: "here" | "beside" | "all"): void {
  const job = get().jobs[elementId];
  const element = imageOnCanvas(elementId);
  if (job?.status !== "ready" || !element) return;
  const picked = job.images.filter((i) => urls.includes(i.url));
  if (picked.length === 0) return;
  const store = useCXDStore.getState();
  const all = store.getCurrentProject()?.canvasLayout?.elements ?? [];
  const { prompt } = job.ask;

  const batch = where === "here"
    ? replaceBatch(element, picked[0], prompt)
    : where === "beside" || element.src
      ? besideBatch(element, picked, prompt, all, uuidv4)
      : (() => {
          // All of them, starting with the empty frame itself.
          const first = replaceBatch(element, picked[0], prompt);
          const filled = { ...element, ...first.updates[0].updates } as ImageElement;
          return joinBatches(first, besideBatch(filled, picked.slice(1), prompt, all.filter((e) => e.id !== elementId), uuidv4));
        })();
  if (!store.applyCanvasBatch(batch)) return;

  const placed = [...job.placed, ...picked.map((i) => i.url)];
  if (where === "beside" && job.images.some((i) => !placed.includes(i.url))) {
    writeJob(elementId, { ...job, placed });
  } else {
    writeJob(elementId, null);
    closeImagePanel(elementId);
  }
}

// ---- Recent prompts, per project, in this browser ----

const RECENT_MAX = 12;
const recentKey = (projectId: string) => `cxd-image-prompts:${projectId}`;

export function recentPrompts(projectId: string): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(recentKey(projectId)) || "[]");
    return Array.isArray(saved) ? saved.filter((p): p is string => typeof p === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function rememberPrompt(projectId: string, prompt: string): void {
  try {
    localStorage.setItem(recentKey(projectId), JSON.stringify([prompt, ...recentPrompts(projectId).filter((p) => p !== prompt)].slice(0, RECENT_MAX)));
  } catch { /* storage full or blocked */ }
}
