"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Check, ChevronDown, ChevronLeft, ImageIcon, ImagePlus, LayoutGrid, Loader2, Plus, Sparkles, Square, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { useAICredits } from "@/hooks/use-ai-credits";
import { cn } from "@/lib/utils";
import { useCXDStore } from "@/store/cxd-store";
import type { ImageElement } from "@/types/canvas-elements";
import { KEY_PROVIDERS } from "@/lib/ai/key-providers";
import {
  IMAGE_COUNTS, IMAGE_MODELS, IMAGE_RATIOS, IMAGE_SIZES, imageCredits, MAX_PROMPT_CHARS, MAX_REFERENCES, nearestRatio,
  type ImageCount, type ImageModelId, type ImageRatio,
} from "@/lib/ai/image-models";
import {
  cancelImages, closeImagePanel, dismissImageJob, generateImages, loadImageModels, openImagePanel, placeImages,
  recentPrompts, rememberPrompt, useImageJobs, type ImageJob, type PromptReference,
} from "@/lib/ai/image-jobs";
import { designBrief } from "@/lib/ai/image-placement";
import { makeReference } from "@/lib/ai/image-reference";
import { CANVAS_OVERLAY_LAYER_ID } from "./canvas-overlay";

const WIDTH = 392;
const GAP = 12;
/** Room for the canvas's own controls, which sit above the panel. */
const INSET = { top: 104, right: 64, bottom: 52, left: 84 };
const MODEL_KEY = "cxd-image-model";

/** Half-written prompts, so closing the panel loses nothing. Filling an empty frame starts a new one. */
const drafts = new Map<string, { prompt: string; references: PromptReference[] }>();
const draftKey = (element: ImageElement) => `${element.id}:${element.src ? "edit" : "new"}`;

/** What shows through an image with nothing behind it. */
const CHECKERBOARD = { background: "repeating-conic-gradient(#3f3f46 0% 25%, #27272a 0% 50%) 0 0 / 14px 14px" };
const DESIGN_FIELDS = ["concept", "message", "world", "story", "magic"] as const;

const pill = "flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-violet-400 disabled:opacity-40";
const menu = "border-white/10 bg-zinc-950/95 backdrop-blur-2xl text-zinc-200";
const menuItem = "cursor-pointer gap-2 focus:bg-white/10 focus:text-white";

function RatioGlyph({ ratio }: { ratio: ImageRatio }) {
  const { width, height } = IMAGE_SIZES[ratio];
  const scale = 11 / Math.max(width, height);
  return <span aria-hidden className="grid h-3.5 w-3.5 shrink-0 place-items-center"><span className="rounded-[2px] border border-current" style={{ width: width * scale, height: height * scale }} /></span>;
}

/** Keeps the panel beside its element and inside the canvas while either moves. */
function useAnchoredPosition(panelRef: React.RefObject<HTMLDivElement>, anchorRef: React.RefObject<HTMLDivElement>, zoom: number) {
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useLayoutEffect(() => {
    let frame = 0;
    let written = "";
    let side = "";
    const place = () => {
      frame = requestAnimationFrame(place);
      const panel = panelRef.current;
      const anchor = anchorRef.current?.getBoundingClientRect();
      const view = document.getElementById(CANVAS_OVERLAY_LAYER_ID)?.parentElement?.getBoundingClientRect();
      if (!panel || !anchor || !view) return;
      const bottom = Math.min(view.bottom, window.innerHeight) - INSET.bottom;
      const min = { x: view.left + INSET.left, y: view.top + INSET.top };
      const tallest = `${Math.max(240, Math.round(bottom - min.y))}px`;
      if (panel.style.maxHeight !== tallest) panel.style.maxHeight = tallest;
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      const max = { x: Math.min(view.right, window.innerWidth) - INSET.right - w, y: bottom - h };
      const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, Math.max(a, b)));
      const middle = clamp(anchor.left + (anchor.width - w) / 2, min.x, max.x);
      const level = clamp(anchor.top, min.y, max.y);
      const options = [
        { side: "below", x: middle, y: anchor.bottom + GAP, fits: anchor.bottom + GAP <= max.y },
        { side: "right", x: anchor.right + GAP, y: level, fits: anchor.right + GAP <= max.x },
        { side: "left", x: anchor.left - GAP - w, y: level, fits: anchor.left - GAP - w >= min.x },
        { side: "above", x: middle, y: anchor.top - GAP - h, fits: anchor.top - GAP - h >= min.y },
      ];
      // Stays on its side while it fits there, so growing by a line doesn't make it jump.
      const spot = options.find((o) => o.side === side && o.fits) ?? options.find((o) => o.fits) ?? options[0];
      side = spot.side;
      const z = zoomRef.current;
      const x = clamp(spot.x, min.x, max.x) - anchor.left;
      const y = clamp(spot.y, min.y, max.y) - anchor.top;
      const next = `translate(${x / z}px, ${y / z}px) scale(${1 / z})`;
      if (next !== written) {
        panel.style.transform = written = next;
        panel.style.visibility = "visible";
      }
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [panelRef, anchorRef]);
}

export function ImagePromptPanel({ element, zoom }: { element: ImageElement; zoom: number }) {
  const editing = !!element.src;
  const job = useImageJobs((s) => s.jobs[element.id]);
  const models = useImageJobs((s) => s.models);
  const canBringKeys = useImageJobs((s) => s.canBringKeys);
  const working = job?.status === "working";
  const project = useCXDStore((s) => s.getCurrentProject());
  const projectId = project?.id ?? "";
  const design = useMemo(() => designBrief(project), [project]);
  const { remainingCredits } = useAICredits();

  const draftId = draftKey(element);
  const draft = drafts.get(draftId);
  const [prompt, setPrompt] = useState(draft?.prompt ?? "");
  const [references, setReferences] = useState<PromptReference[]>(
    () => draft?.references ?? (editing ? [{ id: "current", elementId: element.id }] : []),
  );
  useEffect(() => { drafts.set(draftId, { prompt, references }); }, [draftId, prompt, references]);

  const [modelId, setModelId] = useState<ImageModelId | null>(() => {
    try { return localStorage.getItem(MODEL_KEY) as ImageModelId | null; } catch { return null; }
  });
  const usable = useMemo(() => IMAGE_MODELS.flatMap((m) => {
    const known = models?.find((u) => u.id === m.id);
    return known ? [{ ...m, ownKey: known.ownKey }] : [];
  }), [models]);
  const model = usable.find((m) => m.id === modelId) ?? usable[0];

  const [count, setCount] = useState<ImageCount>(1);
  const [ratio, setRatio] = useState<ImageRatio>(() =>
    nearestRatio(element.width, element.height * (element.storyboard && editing ? 1 - (element.storyboardCaptionRatio ?? 0.28) : 1)));
  // A new image should belong to the experience; an edit should do just what was asked.
  const [useDesign, setUseDesign] = useState(!editing);
  const [transparent, setTransparent] = useState(!!element.src && !!element.imageMeta?.transparent);
  const [choosing, setChoosing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [recentAt, setRecentAt] = useState(-1);
  const [hasRecent] = useState(() => recentPrompts(projectId).length > 0);

  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useAnchoredPosition(panelRef, anchorRef, zoom);

  useEffect(() => { void loadImageModels(); }, []);
  useEffect(() => { if (!choosing) inputRef.current?.focus({ preventScroll: true }); }, [choosing]);
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [prompt, choosing]);

  const addFiles = useCallback(async (files: File[]) => {
    const pictures = files.filter((f) => f.type.startsWith("image/"));
    if (pictures.length === 0) return;
    setNotice(null);
    try {
      const made = await Promise.all(pictures.slice(0, MAX_REFERENCES).map(async (f) => ({ id: `${f.name}-${f.lastModified}-${f.size}`, data: await makeReference(f) })));
      setReferences((now) => {
        const all = [...now, ...made.filter((m) => !now.some((n) => n.id === m.id))];
        if (all.length > MAX_REFERENCES) setNotice(`Up to ${MAX_REFERENCES} reference images.`);
        return all.slice(0, MAX_REFERENCES);
      });
    } catch (e) {
      setNotice((e as Error).message);
    }
  }, []);

  const submit = () => {
    const words = prompt.trim();
    if (!words || !model || working) return;
    rememberPrompt(projectId, words);
    setRecentAt(-1);
    setNotice(null);
    void generateImages(element.id, { prompt: words, model: model.id, count, ratio, design: useDesign ? design : null, transparent }, references);
  };

  /** Steps through earlier prompts, as a terminal does. */
  const recall = (step: 1 | -1): boolean => {
    const recent = recentPrompts(projectId);
    const at = recentAt + step;
    if (at >= recent.length || at < -1) return false;
    setRecentAt(at);
    setPrompt(at === -1 ? "" : recent[at]);
    return true;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Canvas shortcuts listen on the window: Delete on a focused button here
    // would otherwise remove the element.
    e.stopPropagation();
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      if (choosing) setChoosing(false);
      else closeImagePanel(element.id);
    }
  };
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    } else if (e.key === "ArrowUp" && (prompt === "" || recentAt >= 0)) {
      if (recall(1)) e.preventDefault();
    } else if (e.key === "ArrowDown" && recentAt >= 0) {
      if (recall(-1)) e.preventDefault();
    }
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const layer = typeof document !== "undefined" ? document.getElementById(CANVAS_OVERLAY_LAYER_ID) : null;
  if (!layer) return null;

  const elements = project?.canvasLayout?.elements ?? [];
  const thumbOf = (r: PromptReference) => ("data" in r ? r.data : (elements.find((e) => e.id === r.elementId) as ImageElement | undefined)?.src);
  const cost = model ? imageCredits(model, count) : 0;
  const short = !!model && !model.ownKey && remainingCredits < cost;

  return createPortal(
    <div
      ref={anchorRef}
      className="absolute pointer-events-none"
      style={{ left: element.x, top: element.y, width: element.width, height: element.height, zIndex: 2000000003 }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-label={editing ? "Edit image with a prompt" : "Generate an image"}
        data-prevent-canvas-wheel="true"
        data-no-drag
        className="pointer-events-auto absolute left-0 top-0 overflow-y-auto overscroll-contain rounded-2xl border border-violet-500/25 bg-zinc-950/95 text-zinc-100 shadow-[0_8px_32px_rgba(0,0,0,0.5)] backdrop-blur-2xl"
        style={{ width: WIDTH, transformOrigin: "top left", visibility: "hidden" }}
        onMouseDown={stop} onPointerDown={stop} onClick={stop} onDoubleClick={stop} onContextMenu={stop} onKeyDown={onKeyDown}
        onPaste={(e) => { e.stopPropagation(); const files = Array.from(e.clipboardData.files); if (files.length) { e.preventDefault(); void addFiles(files); } }}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); void addFiles(Array.from(e.dataTransfer.files)); }}
      >
        <input
          ref={fileRef} type="file" accept="image/*" multiple className="hidden"
          onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}
        />

        <div className="flex items-center gap-1.5 px-3 pt-2.5 text-xs text-zinc-400">
          {choosing ? (
            <button type="button" className="-ml-1 flex items-center gap-1 rounded px-1 text-zinc-300 hover:text-white" onClick={() => setChoosing(false)}>
              <ChevronLeft className="h-3.5 w-3.5" /> Choose from canvas
            </button>
          ) : (
            <span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-violet-400" />{editing ? "Edit with a prompt" : "Generate an image"}</span>
          )}
          <button type="button" aria-label="Close" className="ml-auto rounded p-0.5 hover:bg-white/10 hover:text-white" onClick={() => closeImagePanel(element.id)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {choosing ? (
          <CanvasImages
            boardId={element.boardId ?? null}
            picked={references.flatMap((r) => ("elementId" in r ? [r.elementId] : []))}
            full={references.length >= MAX_REFERENCES}
            onToggle={(id) => setReferences((now) => now.some((r) => "elementId" in r && r.elementId === id)
              ? now.filter((r) => !("elementId" in r && r.elementId === id))
              : [...now, { id, elementId: id }].slice(0, MAX_REFERENCES))}
            onDone={() => setChoosing(false)}
          />
        ) : models !== null && usable.length === 0 ? (
          <p className="px-3 pb-3 pt-2 text-sm leading-relaxed text-zinc-300">
            {canBringKeys
              ? "To generate images, add your own Google or OpenAI key in Settings, under AI."
              : "Image generation isn't available right now."}
          </p>
        ) : (
          <>
            {job?.status === "ready" && <Results element={element} job={job} />}

            {references.length > 0 && (
              <ul className="flex gap-2 px-3 pt-2.5" aria-label="Reference images">
                {references.map((r, i) => (
                  <li key={r.id} className="group relative h-12 w-12">
                    {thumbOf(r)
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={thumbOf(r)} alt={`Reference ${i + 1}`} title={"elementId" in r && r.elementId === element.id ? "This image" : undefined} className="h-full w-full rounded-lg border border-white/15 object-cover" draggable={false} />
                      : <span className="grid h-full w-full place-items-center rounded-lg border border-white/15"><ImageIcon className="h-4 w-4 text-zinc-500" /></span>}
                    <button
                      type="button" aria-label={`Remove reference ${i + 1}`}
                      onClick={() => { setNotice(null); setReferences((now) => now.filter((x) => x.id !== r.id)); inputRef.current?.focus(); }}
                      className="absolute -right-1.5 -top-1.5 rounded-full border border-white/15 bg-zinc-900 p-0.5 text-zinc-300 opacity-0 transition-opacity hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <textarea
              ref={inputRef}
              value={prompt}
              rows={2}
              maxLength={MAX_PROMPT_CHARS}
              aria-label="Describe the image"
              placeholder={(references.length > 0 ? "What should change?" : "Describe the image") + (hasRecent ? "   ↑ for recent prompts" : "")}
              onChange={(e) => { setPrompt(e.target.value); setRecentAt(-1); }}
              onKeyDown={onInputKeyDown}
              className="block w-full resize-none border-0 bg-transparent px-3 pb-1 pt-2.5 text-sm leading-relaxed text-white outline-none placeholder:text-zinc-500 focus:ring-0"
            />

            {(notice || job?.status === "failed") && (
              <p role="alert" className="px-3 pb-1 text-xs leading-relaxed text-amber-300">{notice || job?.error}</p>
            )}

            <div className="flex items-center gap-0.5 px-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Add a reference image" className={cn(pill, "px-1.5")} disabled={references.length >= MAX_REFERENCES}><Plus className="h-4 w-4" /></button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className={menu} onCloseAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
                  <DropdownMenuItem className={menuItem} onSelect={() => fileRef.current?.click()}><ImagePlus /> Add images</DropdownMenuItem>
                  <DropdownMenuItem className={menuItem} onSelect={() => setChoosing(true)}><LayoutGrid /> Choose from canvas</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Image model" className={cn(pill, "min-w-0")} disabled={!model}>
                    <span className="truncate">{model?.name ?? "Loading models"}</span><ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className={cn(menu, "w-72")} onCloseAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
                  {usable.map((m) => (
                    <DropdownMenuItem
                      key={m.id} className={cn(menuItem, "items-start")}
                      onSelect={() => { setModelId(m.id); try { localStorage.setItem(MODEL_KEY, m.id); } catch { /* storage blocked */ } }}
                    >
                      <Check className={cn("mt-0.5", m.id !== model?.id && "opacity-0")} />
                      <span className="min-w-0 flex-1">
                        <span className="block">{m.name}</span>
                        <span className="block text-xs text-zinc-400">{m.description}</span>
                      </span>
                      <span className="mt-0.5 shrink-0 text-xs text-zinc-400">{m.ownKey ? "Your key" : `${m.credits} credits`}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label={`Shape ${ratio}`} className={pill}><RatioGlyph ratio={ratio} />{ratio}</button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className={cn(menu, "min-w-[7rem]")} onCloseAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
                  {IMAGE_RATIOS.map((r) => (
                    <DropdownMenuItem key={r} className={menuItem} onSelect={() => setRatio(r)}>
                      <RatioGlyph ratio={r} />{r}{r === ratio && <Check className="ml-auto" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <div role="radiogroup" aria-label="Number of images" className="ml-auto flex rounded-lg bg-white/5 p-0.5">
                {IMAGE_COUNTS.map((n) => (
                  <button
                    key={n} type="button" role="radio" aria-checked={n === count} aria-label={n === 1 ? "1 image" : `${n} images`}
                    onClick={() => { setCount(n); inputRef.current?.focus(); }}
                    className={cn("h-6 w-6 rounded-md text-xs transition-colors", n === count ? "bg-white/15 text-white" : "text-zinc-400 hover:text-white")}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2 space-y-2 border-t border-white/10 px-3 pt-2.5">
              <PanelSwitch
                label="Use my design" checked={useDesign && !!design} disabled={!design} onChange={setUseDesign}
                hint={design
                  ? `Matches the image to your ${listWords(DESIGN_FIELDS.filter((f) => design[f].trim()))}`
                  : "Fill in your concept, world, story or magic in Framing first"}
              />
              <PanelSwitch label="Transparent background" checked={transparent} onChange={setTransparent} hint="Only the subject, with the canvas showing around it" />
            </div>
            <div className="flex items-center gap-2 px-3 pb-2 pt-1">
              {model && (
                <span className={cn("ml-auto text-xs tabular-nums", short ? "text-amber-300" : "text-zinc-400")}>
                  {model.ownKey ? `Your ${KEY_PROVIDERS[model.provider].key}` : short ? `${cost} credits, you have ${remainingCredits}` : `${cost} credits`}
                </span>
              )}
              {working ? (
                <button type="button" aria-label="Stop generating" title="Stop" onClick={() => cancelImages(element.id)} className={cn("grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25", !model && "ml-auto")}>
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button" aria-label="Generate" title="Generate (Enter)" disabled={!prompt.trim() || !model} onClick={submit}
                  className={cn("grid h-8 w-8 place-items-center rounded-full bg-violet-500 text-white transition-colors hover:bg-violet-400 disabled:bg-white/10 disabled:text-zinc-500", !model && "ml-auto")}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    layer,
  );
}

const listWords = (words: readonly string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

function PanelSwitch({ label, hint, checked, disabled, onChange }: { label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={cn("flex items-start gap-2.5 text-xs", disabled ? "text-zinc-500" : "cursor-pointer text-zinc-200")}>
      <Switch aria-label={label} checked={checked} disabled={disabled} onCheckedChange={onChange} className="mt-0.5 data-[state=checked]:bg-violet-500 data-[state=unchecked]:bg-zinc-700" />
      <span className="min-w-0">
        {label}
        <span className={cn("block text-[11px] leading-snug", disabled ? "text-zinc-500" : "text-zinc-400")}>{hint}</span>
      </span>
    </label>
  );
}

function CanvasImages({ boardId, picked, full, onToggle, onDone }: {
  boardId: string | null;
  picked: string[];
  full: boolean;
  onToggle: (id: string) => void;
  onDone: () => void;
}) {
  const project = useCXDStore((s) => s.getCurrentProject());
  const images = useMemo(() => {
    const all = (project?.canvasLayout?.elements ?? []).filter((e): e is ImageElement => e.type === "image" && !!e.src);
    // This board first: that is what the user is looking at.
    const here = all.filter((e) => (e.boardId ?? null) === boardId);
    return [...here, ...all.filter((e) => !here.includes(e))];
  }, [project, boardId]);

  if (images.length === 0) return <p className="px-3 pb-3 pt-2 text-sm text-zinc-400">There are no images on this canvas yet.</p>;
  return (
    <>
      <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto px-3 pt-2.5">
        {images.map((image, i) => {
          const on = picked.includes(image.id);
          return (
            <button
              key={image.id} type="button" aria-pressed={on} disabled={full && !on} onClick={() => onToggle(image.id)}
              aria-label={image.alt || image.imageMeta?.originalName || `Image ${i + 1}`}
              className={cn("relative aspect-square overflow-hidden rounded-lg border transition disabled:opacity-40", on ? "border-violet-400 ring-1 ring-violet-400" : "border-white/10 hover:border-white/40")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.src} alt="" loading="lazy" className="h-full w-full object-cover" draggable={false} />
              {on && <span className="absolute right-1 top-1 rounded-full bg-violet-500 p-0.5"><Check className="h-3 w-3" /></span>}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between px-3 py-2.5 text-xs text-zinc-400">
        {full ? `Up to ${MAX_REFERENCES} reference images` : `${picked.length} chosen`}
        <button type="button" onClick={onDone} className="rounded-lg bg-white/10 px-3 py-1.5 text-zinc-100 hover:bg-white/20">Done</button>
      </div>
    </>
  );
}

function Results({ element, job }: { element: ImageElement; job: ImageJob }) {
  const left = job.images.filter((i) => !job.placed.includes(i.url));
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = left.find((i) => i.url === chosen) ?? left[0];
  if (!pick) return null;
  const several = left.length > 1;
  const action = "rounded-lg px-2.5 py-1.5 text-xs transition-colors";
  return (
    <div className="px-3 pt-2.5">
      <div className={cn("grid gap-2", job.images.length > 1 && "grid-cols-2")}>
        {job.images.map((image, i) => {
          const placed = job.placed.includes(image.url);
          return (
            <button
              key={image.url} type="button" disabled={placed} aria-pressed={image === pick} aria-label={`Result ${i + 1}${placed ? ", placed" : ""}`}
              onClick={() => setChosen(image.url)}
              className={cn(
                "relative flex justify-center overflow-hidden rounded-lg border bg-black/40 transition",
                image === pick ? "border-violet-400 ring-1 ring-violet-400" : "border-white/10 hover:border-white/40",
                placed && "opacity-50",
              )}
              style={image.transparent ? CHECKERBOARD : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt={job.ask.prompt} className={cn("w-full object-contain", job.images.length > 1 ? "max-h-36" : "max-h-60")} draggable={false} />
              {placed && <span className="absolute right-1.5 top-1.5 rounded-full bg-violet-500 p-0.5"><Check className="h-3 w-3" /></span>}
            </button>
          );
        })}
      </div>
      {job.missing > 0 && (
        <p className="pt-2 text-xs text-zinc-400">{job.missing === 1 ? "1 image didn't come out." : `${job.missing} images didn't come out.`} You weren&apos;t charged for {job.missing === 1 ? "it" : "them"}.</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5 pb-1 pt-2">
        <button type="button" className={cn(action, "bg-violet-500 text-white hover:bg-violet-400")} onClick={() => { drafts.delete(draftKey(element)); placeImages(element.id, [pick.url], "here"); }}>
          {element.src ? "Replace" : "Use this one"}
        </button>
        {(element.src || !several) && (
          <button type="button" className={cn(action, "bg-white/10 hover:bg-white/20")} onClick={() => placeImages(element.id, [pick.url], "beside")}>Place beside</button>
        )}
        {several && (
          <button type="button" className={cn(action, "bg-white/10 hover:bg-white/20")} onClick={() => placeImages(element.id, left.map((i) => i.url), "all")}>Place all</button>
        )}
        <button type="button" className={cn(action, "ml-auto text-zinc-400 hover:text-white")} onClick={() => dismissImageJob(element.id)}>Discard</button>
      </div>
      {job.promptUsed && (
        <details className="pb-1 text-xs text-zinc-400">
          <summary className="cursor-pointer select-none hover:text-zinc-200">Prompt used</summary>
          <p className="max-h-28 select-text overflow-y-auto pt-1 leading-relaxed text-zinc-300">{job.promptUsed}</p>
        </details>
      )}
      <div className="mt-1.5 border-t border-white/10" />
    </div>
  );
}

/** What the element itself shows while its image is being made, and after, when the panel is closed. */
export function ImageJobVeil({ elementId }: { elementId: string }) {
  const job = useImageJobs((s) => s.jobs[elementId]);
  const open = useImageJobs((s) => s.openFor === elementId);
  if (!job || (job.status !== "working" && open)) return null;
  const n = job.status === "working" ? job.ask.count : job.images.length - job.placed.length;
  const chip = "flex items-center gap-1.5 rounded-full border border-white/15 bg-zinc-950/85 px-2.5 py-1 text-xs text-zinc-100 shadow-lg";
  if (job.status === "working") {
    return (
      <div role="status" className="absolute inset-0 z-20 overflow-hidden rounded-lg bg-violet-950/45">
        <div aria-hidden className="absolute inset-0 -translate-x-full animate-image-sweep bg-gradient-to-r from-transparent via-violet-300/20 to-transparent motion-reduce:animate-none" />
        <div className="absolute inset-x-0 bottom-3 flex justify-center">
          <span className={chip} data-no-drag>
            <Loader2 className="h-3 w-3 animate-spin text-violet-300 motion-reduce:animate-none" />
            {job.ask.cutout ? "Removing the background" : n === 1 ? "Making your image" : `Making ${n} images`}
            <button type="button" className="ml-1 text-zinc-400 hover:text-white" onClick={(e) => { e.stopPropagation(); cancelImages(elementId); }}>Cancel</button>
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
      <button type="button" data-no-drag className={cn(chip, "pointer-events-auto hover:border-violet-400")} onClick={() => openImagePanel(elementId)}>
        <Sparkles className="h-3 w-3 text-violet-300" />
        {job.status === "failed" ? (job.ask.cutout ? "Background not removed. See why" : "No image. See why") : n === 1 ? "Your image is ready" : `${n} images are ready`}
      </button>
    </div>
  );
}
