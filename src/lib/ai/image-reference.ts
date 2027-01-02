// Makes the small copies of images that go along with a prompt. Browser only.

import type { ImageElement } from "@/types/canvas-elements";
import { visiblePart, type Box } from "@/lib/image-crop";
import { MAX_REFERENCE_CHARS } from "./image-models";

const UNREADABLE = "That image can't be used as a reference. Try another one.";

async function open(source: Blob | string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof source === "string") {
    try {
      // Past the browser's cache: a copy cached for plain display may lack the
      // headers that allow reading its pixels.
      const response = await fetch(source, { cache: "no-store" });
      if (response.ok) return await createImageBitmap(await response.blob());
    } catch { /* hosts outside the connect policy can still load as an image */ }
    const image = document.createElement("img");
    image.crossOrigin = "anonymous";
    image.src = source;
    await image.decode();
    return image;
  }
  return createImageBitmap(source);
}

/** The size of an image in a data URL. */
export async function sizeOf(url: string): Promise<{ width: number; height: number }> {
  const image = document.createElement("img");
  image.src = url;
  await image.decode();
  return { width: image.naturalWidth, height: image.naturalHeight };
}

/** Where the subject of a cut-out is; null when it fills the picture or can't be told. */
export function visiblePartOf(image: HTMLImageElement): Box | null {
  try {
    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    const width = (canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)));
    const height = (canvas.height = Math.max(1, Math.round(image.naturalHeight * scale)));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    return visiblePart((x, y) => data[(y * width + x) * 4 + 3], width, height);
  } catch {
    return null;
  }
}

/** A small JPEG or WebP data URL of an image, or of the part and side of it that shows. */
export async function makeReference(source: Blob | string, edits?: ImageElement["imageEdits"]): Promise<string> {
  let image: ImageBitmap | HTMLImageElement | null = null;
  try {
    image = await open(source);
    const full = "naturalWidth" in image ? { width: image.naturalWidth, height: image.naturalHeight } : image;
    const crop = edits?.crop ?? { x: 0, y: 0, width: 100, height: 100 };
    const sw = Math.max(1, (full.width * crop.width) / 100);
    const sh = Math.max(1, (full.height * crop.height) / 100);
    for (const longest of [1024, 768, 512]) {
      const scale = Math.min(1, longest / Math.max(sw, sh));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(sw * scale));
      canvas.height = Math.max(1, Math.round(sh * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      const draw = () => {
        ctx.setTransform(edits?.flipH ? -1 : 1, 0, 0, edits?.flipV ? -1 : 1, edits?.flipH ? canvas.width : 0, edits?.flipV ? canvas.height : 0);
        ctx.drawImage(image!, (full.width * crop.x) / 100, (full.height * crop.y) / 100, sw, sh, 0, 0, canvas.width, canvas.height);
      };
      draw();
      let url = canvas.toDataURL("image/webp", 0.85);
      if (!url.startsWith("data:image/webp")) {
        // Safari can't write WebP. JPEG has no transparency, so put white behind.
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        url = canvas.toDataURL("image/jpeg", 0.85);
      }
      if (url.length <= MAX_REFERENCE_CHARS) return url;
    }
  } catch { /* said below */ } finally {
    if (image && "close" in image) image.close();
  }
  throw new Error(UNREADABLE);
}
