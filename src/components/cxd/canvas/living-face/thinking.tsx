"use client";

// Thinking a connection through. It asks, the designer writes or speaks, and
// what they keep is theirs, word for word. Asking is all it does: the first
// questions are free and local, the deeper ones come from the assistant.

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Loader2, MessageCircleQuestion, Pencil, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { addSpoken, useDictation } from "@/hooks/use-dictation";
import { askNextQuestion } from "@/lib/ai/reflection-service";
import { MAX_ANSWER, type ReflectionRequest, type ReflectionTurn } from "@/lib/ai/reflection";
import { MAX_WHY } from "@/lib/living-face/core-link";
import { DictationButton, DictationStatus } from "../dictation";

interface ThinkingProps {
  /** What is being thought about; unfinished thoughts are kept by it. */
  id: string;
  openings: string[];
  /** What was kept before, when it still stands. */
  held: string;
  /** What was kept before the core changed. */
  moved?: string;
  about: Omit<ReflectionRequest, "turns">;
  /** Asked over the words about to be kept. */
  closing: string;
  /** Said once they are kept. */
  keptNote: string;
  next?: { label: string; go: () => void; skip?: string };
  onKeep: (words: string) => void;
  onDone: () => void;
}

interface Thoughts {
  turns: ReflectionTurn[];
  /** Which of the opening questions; ignored once the assistant has asked one. */
  opening: number;
  asked: string | null;
  answer: string;
  insight: string;
  /** The words about to be kept; null while still exploring. */
  keeping: string | null;
}
const FRESH: Thoughts = { turns: [], opening: 0, asked: null, answer: "", insight: "", keeping: null };

/** Closing the panel, or looking at something else, must not lose what was written. */
const unfinished = new Map<string, Thoughts>();

const button = "flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-45";
export const primaryButton = cn(button, "bg-violet-500 text-white hover:bg-violet-400 disabled:hover:bg-violet-500");
export const secondaryButton = cn(button, "border border-white/20 text-white/85 hover:bg-white/10");
const quietButton = cn(button, "px-2 text-white/65 hover:text-white");

export function Thinking({ id, openings, held, moved = "", about, closing, keptNote, next, onKeep, onDone }: ThinkingProps) {
  const [thoughts, setThoughts] = useState<Thoughts>(() => unfinished.get(id) ?? FRESH);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Opened on something already connected, it shows that first.
  const [kept, setKept] = useState(() => !!held && !unfinished.has(id));
  const [justKept, setJustKept] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const { turns, opening, asked, answer, insight, keeping } = thoughts;
  const change = useCallback((what: Partial<Thoughts>) => setThoughts((was) => ({ ...was, ...what })), []);

  useEffect(() => {
    if (kept || (!thoughts.answer.trim() && thoughts.turns.length === 0)) unfinished.delete(id);
    else unfinished.set(id, thoughts);
  }, [id, thoughts, kept]);
  useEffect(() => () => requestRef.current?.abort(), []);

  const stillHolds = !!moved && !answer.trim() && turns.length === 0;
  const question = asked ?? openings[opening % openings.length];

  const dictation = useDictation((phrase) =>
    setThoughts((was) => (was.keeping !== null
      ? { ...was, keeping: addSpoken(was.keeping, phrase).slice(0, MAX_WHY) }
      : { ...was, answer: addSpoken(was.answer, phrase).slice(0, MAX_ANSWER) })),
  );
  const written = keeping ?? answer;
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight + 2, 180)}px`;
  }, [written, keeping, kept]);
  useEffect(() => {
    if (!kept) boxRef.current?.focus({ preventScroll: true });
  }, [question, keeping === null, kept]); // eslint-disable-line react-hooks/exhaustive-deps

  const goDeeper = async () => {
    if (!answer.trim() || busy) return;
    dictation.stop();
    setBusy(true);
    setError(null);
    const controller = new AbortController();
    requestRef.current = controller;
    const soFar = [...turns, { question, answer: answer.trim() }];
    const result = await askNextQuestion({ ...about, turns: soFar }, controller.signal);
    if (controller.signal.aborted) return;
    setBusy(false);
    if (result.ok) setThoughts((was) => ({ ...was, turns: soFar, asked: result.reply.question, answer: "", insight: result.reply.insight || was.insight }));
    else setError(result.error);
  };

  // Their words, as they stand: the insight if there is one, or simply what they answered.
  const startKeeping = () => {
    dictation.stop();
    setError(null);
    const last = answer.trim();
    if (!last && turns.length === 0) return change({ keeping: moved });
    change({ keeping: (insight ? [insight, last] : [...turns.map((t) => t.answer), last]).filter(Boolean).join(" ").slice(0, MAX_WHY) });
  };
  const keep = () => {
    if (!keeping?.trim()) return;
    dictation.stop();
    onKeep(keeping.trim());
    setKept(true);
    setJustKept(true);
  };

  if (kept) {
    return (
      <div role="status">
        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-300"><Check className="h-3.5 w-3.5 flex-shrink-0" /> {justKept ? keptNote : "In your words"}</p>
        <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-white">“{justKept ? keeping : held}”</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {next && (
            <button type="button" onClick={next.go} className={primaryButton}>{next.label} <ArrowRight className="h-3.5 w-3.5" /></button>
          )}
          <button
            type="button"
            onClick={() => {
              setKept(false);
              change({ ...FRESH, keeping: justKept ? keeping : held });
            }}
            className={secondaryButton}
          >
            <Pencil className="h-3.5 w-3.5" /> Change
          </button>
          {justKept && <button type="button" onClick={onDone} className={quietButton}>Done</button>}
        </div>
      </div>
    );
  }

  const box = (
    <div className="mt-3 rounded-xl border border-white/20 bg-black/30 p-1.5 focus-within:border-white/45">
      <div className="flex items-end gap-1">
        <textarea
          ref={boxRef}
          rows={2}
          value={written}
          maxLength={keeping === null ? MAX_ANSWER : MAX_WHY}
          disabled={busy}
          onChange={(e) => change(keeping === null ? { answer: e.target.value } : { keeping: e.target.value })}
          onKeyDown={(e) => {
            // Enter alone is a new line: this is for thinking, and asking uses a credit.
            if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (keeping === null) goDeeper();
            else keep();
          }}
          aria-label={keeping === null ? question : closing}
          placeholder={dictation.supported ? "Write or speak freely" : "Write freely"}
          className="min-h-[56px] min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm leading-5 text-white placeholder:text-white/45 focus:outline-none disabled:opacity-60"
        />
        <DictationButton dictation={dictation} />
      </div>
      <DictationStatus dictation={dictation} className="px-2 pb-1" />
    </div>
  );

  if (keeping !== null) {
    return (
      <>
        <p className="text-base font-medium leading-snug text-white">{closing}</p>
        <p className="mt-1 text-xs text-white/65">These are your words. Change them until they say what you mean.</p>
        {box}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={keep} disabled={!keeping.trim()} className={primaryButton}><Check className="h-3.5 w-3.5" /> Keep</button>
          <button type="button" onClick={() => (held && turns.length === 0 && !answer.trim() ? setKept(true) : change({ keeping: null }))} className={secondaryButton}>
            {held && turns.length === 0 && !answer.trim() ? "Leave it as it was" : "Keep exploring"}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {moved && turns.length === 0 && <p className="mb-2.5 border-l-2 border-amber-200/40 pl-2.5 text-xs leading-relaxed text-white/70">You wrote: {moved}</p>}
      {turns.length > 0 && <p className="mb-2.5 max-h-24 overflow-y-auto border-l-2 border-white/20 pl-2.5 text-xs leading-relaxed text-white/70">You said: {turns[turns.length - 1].answer}</p>}
      <p aria-live="polite" className="text-base font-medium leading-snug text-white">{question}</p>
      {box}
      {insight && (
        <div className="mt-2.5 rounded-xl bg-violet-400/10 px-3 py-2">
          <p className="text-[11px] font-medium text-violet-200">What you have said so far</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-white/90">{insight}</p>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs leading-snug text-amber-200">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(answer.trim() || turns.length > 0 || stillHolds) && (
          <button type="button" onClick={startKeeping} disabled={busy} className={primaryButton}>{stillHolds ? "It still holds" : "That's why"}</button>
        )}
        <button type="button" onClick={goDeeper} disabled={!answer.trim() || busy} title="The assistant asks what follows from your answer. 1 credit, or your own Claude key" className={secondaryButton}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircleQuestion className="h-3.5 w-3.5" />} {busy ? "Listening to that" : "Ask me more"}
        </button>
        {asked === null && !answer.trim() && !stillHolds && (
          <button type="button" onClick={() => change({ opening: opening + 1 })} className={quietButton}><RefreshCw className="h-3.5 w-3.5" /> Another question</button>
        )}
        {next?.skip && !answer.trim() && turns.length === 0 && <button type="button" onClick={next.go} className={cn(quietButton, "ml-auto")}>{next.skip}</button>}
      </div>
    </>
  );
}
