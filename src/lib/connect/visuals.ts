/**
 * Opens the pictures and documents a creator put on the canvas, so an agent can
 * see the visual direction and not only read about it.
 *
 * Addresses come from project content, which collaborators can edit, so the
 * server only ever fetches from CXD's own upload storage. Anything hosted
 * elsewhere is given to the agent as an address and never opened here.
 */
import sharp from 'sharp';
import type { CXDProject } from '@/types/cxd-schema';
import type { ImageElement } from '@/types/canvas-elements';
import { ConnectError, openProject, PAGE_CHARS, type ConnectContext } from './service';
import type { XSpec } from './xspec-schema';

type Asset = XSpec['assets'][number];

export const MAX_IMAGES = 4;
const MAX_SIDE = 1200;
const IMAGE_BYTES = 20 * 1024 * 1024;
const DOCUMENT_BYTES = 15 * 1024 * 1024;
const MAX_PDF_PAGES = 200;

const describe = (a: Asset) => ({ id: a.sourceId, label: a.label, stage: a.stage, location: a.location });

/** The address, if it points into CXD's public upload folder. Exported for its check. */
export function ownUpload(address: string, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''): URL | null {
  if (!URL.canParse(address) || !URL.canParse(supabaseUrl)) return null;
  const url = new URL(address);
  const folder = new URL('/storage/v1/object/public/canvas-uploads/', supabaseUrl);
  const inside = url.origin === folder.origin && url.pathname.startsWith(folder.pathname) && !/%2f|%5c|%2e/i.test(url.pathname);
  return inside && !url.username ? url : null;
}

async function download(address: string, maxBytes: number): Promise<Buffer> {
  const url = ownUpload(address);
  if (!url) throw new ConnectError(`This is hosted outside CXD, so CXD does not open it. Its address is ${address}`);
  const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok || !response.body) throw new ConnectError('The uploaded file is no longer there. Ask the creator to add it again.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ConnectError('This file is too large to open here.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function findImage(project: CXDProject, id: string): ImageElement | undefined {
  const layout = project.canvasLayout;
  return [...(layout?.elements ?? []), ...(layout?.boards ?? []).flatMap((b) => b.nodes ?? [])]
    .find((e): e is ImageElement => e.id === id && e.type === 'image');
}

/** Only everyday photo formats, told apart by their bytes and not by name. */
function isPhoto(b: Buffer): boolean {
  const start = b.subarray(0, 12).toString('latin1');
  return start.startsWith('\x89PNG') || start.startsWith('\xff\xd8\xff') || start.startsWith('GIF8')
    || (start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP');
}

/** Sized for an agent to look at, and cropped and flipped the way the creator sees it. */
export async function preparePicture(bytes: Buffer, edits?: ImageElement['imageEdits']): Promise<Buffer> {
  if (!isPhoto(bytes)) throw new ConnectError('This picture is in a format CXD cannot show to an agent.');
  try {
    const upright = await sharp(bytes, { limitInputPixels: 60_000_000 }).autoOrient().toBuffer({ resolveWithObject: true });
    let image = sharp(upright.data);
    const { width, height } = upright.info;
    const crop = edits?.crop;
    if (crop && [crop.x, crop.y, crop.width, crop.height].every(Number.isFinite)) {
      const left = Math.min(width - 1, Math.max(0, Math.round((crop.x / 100) * width)));
      const top = Math.min(height - 1, Math.max(0, Math.round((crop.y / 100) * height)));
      image = image.extract({
        left, top,
        width: Math.min(width - left, Math.max(1, Math.round((crop.width / 100) * width))),
        height: Math.min(height - top, Math.max(1, Math.round((crop.height / 100) * height))),
      });
    }
    if (edits?.flipH) image = image.flop();
    return await image.resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  } catch {
    throw new ConnectError('This picture is damaged or too large to open.');
  }
}

export type Shown = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

/** One picture that fails does not hide the others. */
export async function viewImages(ctx: ConnectContext, projectId: string, ids: string[]): Promise<Shown[]> {
  const { spec, project } = await openProject(ctx, projectId);
  const shown = await Promise.all(Array.from(new Set(ids)).map(async (id): Promise<Shown[]> => {
    const asset = spec.assets.find((a) => a.sourceId === id && a.kind === 'image');
    if (!asset) return [{ type: 'text', text: JSON.stringify({ id, problem: 'No picture with that id in this project.' }) }];
    try {
      const element = findImage(project, id);
      const bytes = asset.url
        ? await download(asset.url, IMAGE_BYTES)
        : Buffer.from((element?.src ?? '').replace(/^data:[^,]*,/, ''), 'base64');
      const picture = await preparePicture(bytes, element?.imageEdits);
      return [{ type: 'text', text: JSON.stringify(describe(asset)) }, { type: 'image', data: picture.toString('base64'), mimeType: 'image/webp' }];
    } catch (e) {
      const problem = e instanceof ConnectError ? e.message : 'This picture could not be opened just now.';
      return [{ type: 'text', text: JSON.stringify({ ...describe(asset), problem }) }];
    }
  }));
  return shown.flat();
}

export async function documentText(bytes: Buffer, name: string): Promise<string> {
  try {
    if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') {
      const { extractText, getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      if (pdf.numPages > MAX_PDF_PAGES) throw new ConnectError(`This PDF has more than ${MAX_PDF_PAGES} pages.`);
      const { text } = await extractText(pdf, { mergePages: false });
      return text.map((t, i) => `[Page ${i + 1}]\n${t.trim()}`).join('\n\n');
    }
    if (bytes.subarray(0, 2).toString('latin1') === 'PK' && /\.docx$/i.test(name)) {
      const mammoth = await import('mammoth');
      return (await mammoth.extractRawText({ buffer: bytes })).value.trim();
    }
    if (/\.(txt|md|csv|json)$/i.test(name)) return bytes.toString('utf8');
  } catch (e) {
    throw e instanceof ConnectError ? e : new ConnectError('This document is damaged or protected and could not be read.');
  }
  throw new ConnectError('CXD can read PDF, Word (.docx) and plain text documents. This is another kind of file.');
}

export async function readDocument(ctx: ConnectContext, projectId: string, id: string, start = 0) {
  const { spec } = await openProject(ctx, projectId);
  const asset = spec.assets.find((a) => a.sourceId === id && a.kind === 'file');
  if (!asset?.url) throw new ConnectError('No document with that id in this project. Documents are the assets of kind "file".');
  const name = decodeURIComponent(new URL(asset.url).pathname.split('/').pop() ?? '');
  const text = await documentText(await download(asset.url, DOCUMENT_BYTES), name);
  const end = start + PAGE_CHARS;
  const words = text.replace(/\[Page \d+\]/g, '').trim();
  return {
    ...describe(asset), totalCharacters: text.length, start, text: text.slice(start, end), next: end < text.length ? end : null,
    ...(words ? {} : { note: 'No text was found. It may be a scan or made of pictures. Ask the creator to add the pages to the canvas as images.' }),
  };
}
