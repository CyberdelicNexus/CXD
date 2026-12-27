// Turning generated images into canvas changes: one batch each, so one undo step.

import type { CanvasBatchMutation } from "@/types/ai-operations";
import type { CanvasElement, ImageElement } from "@/types/canvas-elements";
import type { CXDProject } from "@/types/cxd-schema";
import { partOf, type Box } from "@/lib/image-crop";
import type { DesignBrief } from "./image-models";

export interface ReadyImage {
  url: string;
  bytes: number;
  width: number;
  height: number;
  transparent?: boolean;
  /** The part with something in it, in percent, when the rest is empty. */
  visible?: Box | null;
}

/** The longest side a new image gets, the same as an uploaded one. */
const LONGEST = 400;
const SHORTEST = 100;
const GAP = 24;

/** The image's own shape, with a given longest side. */
export function fitLongest(width: number, height: number, longest: number): { width: number; height: number } {
  const scale = longest / Math.max(width, height);
  const up = Math.max(1, SHORTEST / (Math.min(width, height) * scale));
  return { width: Math.round(width * scale * up), height: Math.round(height * scale * up) };
}

const boxFor = (element: ImageElement, image: ReadyImage) =>
  element.storyboard
    ? { width: element.width, height: element.height }
    : fitLongest(image.width, image.height, element.src ? Math.max(element.width, element.height) : Math.max(LONGEST, element.width, element.height));

const content = (image: ReadyImage, name: string) => ({
  src: image.url,
  imageMeta: { width: image.width, height: image.height, bytes: image.bytes, originalName: name, transparent: !!image.transparent },
  // Any crop, flip or reframe belonged to the previous image.
  imageEdits: { crop: { x: 0, y: 0, width: 100, height: 100 }, flipH: false, flipV: false },
  storyboardObjectPosition: { x: 50, y: 50 },
});

const nameOf = (prompt: string) => prompt.replace(/\s+/g, " ").trim().slice(0, 80);

const change = (part: Partial<CanvasBatchMutation>): CanvasBatchMutation =>
  ({ addElements: [], addEdges: [], updates: [], removeElementIds: [], removeEdgeIds: [], ...part });

export function replaceBatch(element: ImageElement, image: ReadyImage, prompt: string): CanvasBatchMutation {
  return change({ updates: [{ id: element.id, updates: { ...content(image, nameOf(prompt)), alt: nameOf(prompt), ...boxFor(element, image) } as Partial<ImageElement> }] });
}

/**
 * The same picture without its background: its name and place stay. The frame
 * closes in on what is left, as a crop, so "Reset image" opens it again.
 */
export function cutoutBatch(element: ImageElement, image: ReadyImage): CanvasBatchMutation {
  const { src, imageMeta, imageEdits } = content(image, element.imageMeta?.originalName ?? "");
  const box = { x: element.x, y: element.y, ...boxFor(element, image) };
  const framed = image.visible && !element.storyboard
    ? { ...partOf(box, image.visible), imageEdits: { ...imageEdits, crop: image.visible, preCropBounds: box } }
    : { ...box, imageEdits };
  return change({ updates: [{ id: element.id, updates: { src, imageMeta, ...framed } as Partial<ImageElement> }] });
}

/** New images in a row to the right of `element`, stepping over whatever is already there. */
export function besideBatch(
  element: ImageElement,
  images: ReadyImage[],
  prompt: string,
  all: CanvasElement[],
  newId: () => string,
): CanvasBatchMutation {
  const here = all.filter((e) => (e.boardId ?? null) === (element.boardId ?? null) && !e.inInbox && e.type !== "container" && e.type !== "line" && e.type !== "connector");
  const container = element.containerId ? all.find((e) => e.id === element.containerId) : undefined;
  let zIndex = Math.max(0, ...all.map((e) => (Number.isFinite(e.zIndex) ? e.zIndex : 0)));
  // An empty frame grows when it is filled, so leave it that room.
  const own = element.src ? element.width : Math.max(element.width, ...images.map((i) => boxFor(element, i).width));
  let x = element.x + own + GAP;
  const addElements = images.map((image): ImageElement => {
    const box = boxFor(element, image);
    for (;;) {
      const inTheWay = here.filter((e) => e.x < x + box.width && e.x + e.width > x && e.y < element.y + box.height && e.y + e.height > element.y);
      if (inTheWay.length === 0) break;
      x = Math.max(...inTheWay.map((e) => e.x + e.width)) + GAP;
    }
    const inside = container && x + box.width <= container.x + container.width && element.y + box.height <= container.y + container.height;
    const added: ImageElement = {
      id: newId(),
      type: "image",
      x,
      y: element.y,
      ...box,
      zIndex: ++zIndex,
      boardId: element.boardId ?? null,
      objectFit: element.objectFit ?? "cover",
      ...content(image, nameOf(prompt)),
      alt: nameOf(prompt),
      ...(inside ? { containerId: container.id } : {}),
      ...(element.surface ? { surface: element.surface } : {}),
      ...(element.storyboard ? {
        storyboard: true,
        ...(element.storyboardBgColor ? { storyboardBgColor: element.storyboardBgColor } : {}),
        ...(element.storyboardBorderColor ? { storyboardBorderColor: element.storyboardBorderColor } : {}),
        ...(element.storyboardBorderWidth !== undefined ? { storyboardBorderWidth: element.storyboardBorderWidth } : {}),
        ...(element.storyboardTextColor ? { storyboardTextColor: element.storyboardTextColor } : {}),
        ...(element.storyboardCaptionRatio !== undefined ? { storyboardCaptionRatio: element.storyboardCaptionRatio } : {}),
      } : {}),
    };
    x += box.width + GAP;
    return added;
  });
  return change({ addElements });
}

export const joinBatches = (a: CanvasBatchMutation, b: CanvasBatchMutation): CanvasBatchMutation =>
  change({ addElements: [...a.addElements, ...b.addElements], updates: [...a.updates, ...b.updates] });

/** What "Use my design" sends; null when the framing has nothing to draw from yet. */
export function designBrief(project: CXDProject | null | undefined): DesignBrief | null {
  if (!project) return null;
  const { intentionCore, contextAndMeaning } = project;
  const brief: DesignBrief = {
    concept: intentionCore?.mainConcept ?? "",
    message: intentionCore?.coreMessage ?? "",
    world: contextAndMeaning?.world ?? "",
    story: contextAndMeaning?.story ?? "",
    magic: contextAndMeaning?.magic ?? "",
  };
  return Object.values(brief).some((v) => typeof v === "string" && v.trim()) ? brief : null;
}
