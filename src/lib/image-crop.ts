// Crops are kept as a part of the picture, in percent, with the element's box
// shrunk to match. Both directions of that, in one place.

import type { ImageElement } from "@/types/canvas-elements";

export interface Box { x: number; y: number; width: number; height: number }

const WHOLE: Box = { x: 0, y: 0, width: 100, height: 100 };

/** Where a part of a picture sits when the whole picture fills `box`. */
export const partOf = (box: Box, part: Box): Box => ({
  x: box.x + (box.width * part.x) / 100,
  y: box.y + (box.height * part.y) / 100,
  width: Math.max(20, (box.width * part.width) / 100),
  height: Math.max(20, (box.height * part.height) / 100),
});

/** The box the whole picture would fill now, wherever the cropped element was moved or resized to. */
export function uncroppedBox(element: ImageElement): Box {
  const { x, y, width, height, imageEdits } = element;
  // A storyboard cell has a shape of its own, so there it can only be remembered.
  if (element.storyboard) return imageEdits?.preCropBounds ?? { x, y, width, height };
  const crop = imageEdits?.crop ?? WHOLE;
  const full = { width: (width * 100) / Math.max(0.01, crop.width), height: (height * 100) / Math.max(0.01, crop.height) };
  return { x: x - (full.width * crop.x) / 100, y: y - (full.height * crop.y) / 100, ...full };
}

/** The part of a picture that isn't see-through, in percent with a little room; null when that is nearly all of it, or nothing. */
export function visiblePart(alpha: (x: number, y: number) => number, width: number, height: number): Box | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha(x, y) <= 12) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  const room = Math.max(width, height) * 0.015;
  const [x, y] = [Math.max(0, left - room), Math.max(0, top - room)];
  const part = {
    x: (x / width) * 100,
    y: (y / height) * 100,
    width: ((Math.min(width, right + 1 + room) - x) / width) * 100,
    height: ((Math.min(height, bottom + 1 + room) - y) / height) * 100,
  };
  return part.width * part.height > 9200 ? null : part;
}
