// unpdf ships its types behind "exports", which moduleResolution "node" does not read.
declare module 'unpdf' {
  export function getDocumentProxy(data: Uint8Array): Promise<{ numPages: number }>;
  export function extractText(pdf: { numPages: number }, options: { mergePages: false }): Promise<{ totalPages: number; text: string[] }>;
}
