"use client";

// Finding out why one element serves the core. It asks, the designer writes or
// speaks, and what they keep becomes the connection. Asking is all it does: the
// first questions are free and local, the deeper ones come from the assistant.

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Loader2, MessageCircleQuestion, RefreshCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { addSpoken, useDictation } from "@/hooks/use-dictation";
import { askNextQuestion } from "@/lib/ai/reflection-service";
import { MAX_ANSWER, type ReflectionTurn } from "@/lib/ai/reflection";
import { MAX_WHY, openingQuestions } from "@/lib/living-face/core-link";
import type { Star } from "@/lib/living-face/constellation";
import { DictationButton, DictationStatus } from "../dictation";
import { CUBE_FACES } from "../hypercube-geometry";

interface ReflectionCardProps {
  projectId: string;
  star: Star;
  /** What the core says now. */
  core: string;
  elementText: string;
  /** What to reflect on after this one. */
  next: { id: string; label: string } | null;
  onKeep: (why: string) => void;
  onNext: (id: string) => void;
  onClose: () => void;
}

interface Thinking {
  turns: ReflectionTurn[];
  /** Which of the opening questions; ignored once the assistant has asked one. */
  opening: number;
  asked: string | null;
  answer: string;
  insight: string;
  /** The words about to be kept; null while still exploring. */
  keeping: string | null;
}
const FRESH: Thinking = { turns: [], opening: 0, asked: null, answer: "", insight: "", keeping: null };

/** Closing the card, or looking at something else, must not lose what was written. */
const unfinished = new Map<string, Thinking>();

const button = "flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-45";
const primary = cn(button, "bg-violet-500/80 text-white hover:bg-violet-500 disabled:hover:bg-violet-500/80");
const secondary = cn(button, "border border-white/20 text-white/85 hover:bg-white/10");

export function ReflectionCard({ projectId, star, core, elementText, next, onKeep, onNext, onClose }: ReflectionCardProps) {
  const key = `${projectId}:${star.id}`;
  const [thinking, setThinking] = useState<Thinking>(() => unfinished.get(key) ?? (star.why && !star.coveredBy && star.bond === "held" ? { ...FRESH, keeping: star.why } : FRESH));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const { turns, opening, asked, answer, insight, keeping } = thinking;
  const change = useCallback((what: Partial<Thinking>) => setThinking((was) => ({ ...was, ...what })), []);

  useEffect(() => {
    if (kept || (!thinking.answer.trim() && thinking.turns.length === 0)) unfinished.delete(key);
    else unfinished.set(key, thinking);
  }, [key, thinking, kept]);
  useEffect(() => () => requestRef.current?.abort(), []);

  const stillHolds = star.bond === "moved" && !answer.trim() && turns.length === 0;
  const openings = openingQuestions(star.id, star.label, star.face, star.bond === "moved");
  const question = asked ?? openings[opening % openings.length];

  const dictation = useDictation((phrase) =>
    setThinking((was) => (was.keeping !== null
      ? { ...was, keeping: addSpoken(was.keeping, phrase).slice(0, MAX_WHY) }
      : { ...was, answer: addSpoken(was.answer, phrase).slice(0, MAX_ANSWER) })),
  );
  const written = keeping ?? answer;
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight + 2, 140)}px`;
  }, [written, keeping]);
  useEffect(() => boxRef.current?.focus({ preventScroll: true }), [question, keeping === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const goDeeper = async () => {
    if (!answer.trim() || busy) return;
    dictation.stop();
    setBusy(true);
    setError(null);
    const controller = new AbortController();
    requestRef.current = controller;
    const soFar = [...turns, { question, answer: answer.trim() }];
    const result = await askNextQuestion(
      { element: { title: star.label, type: star.type, text: elementText }, face: CUBE_FACES[star.face].label, core, turns: soFar },
      controller.signal,
    );
    if (controller.signal.aborted) return;
    setBusy(false);
    if (result.ok) setThinking((was) => ({ ...was, turns: soFar, asked: result.reply.question, answer: "", insight: result.reply.insight || was.insight }));
    else setError(result.error);
  };

  // Their words, as they stand: the insight if there is one, or simply what they answered.
  const startKeeping = () => {
    dictation.stop();
    setError(null);
    const last = answer.trim();
    if (!last && turns.length === 0) return change({ keeping: star.why });
    change({ keeping: (insight ? [insight, last] : [...turns.map((t) => t.answer), last]).filter(Boolean).join(" ").slice(0, MAX_WHY) });
  };
  const keep = () => {
    if (!keeping?.trim()) return;
    dictation.stop();
    onKeep(keeping.trim());
    setKept(true);
  };

  const box = (
    <div className="mt-2.5 rounded-xl border border-white/15 bg-white/5 p-1.5 focus-within:border-white/35">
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
          aria-label={keeping === null ? question : `Why ${star.label} serves the core`}
          placeholder={dictation.supported ? "Write or speak freely" : "Write freely"}
          className="min-h-[52px] min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm leading-5 text-white placeholder:text-white/40 focus:outline-none disabled:opacity-60"
        />
        <DictationButton dictation={dictation} />
      </div>
      <DictationStatus dictation={dictation} className="px-2 pb-1" />
    </div>
  );

  return (
    <section
      aria-label={`Reflect on ${star.label}`}
      data-reflection=""
      className="pointer-events-auto w-[min(440px,100%)] rounded-2xl border border-white/15 bg-[#0d0916]/95 p-4 text-left shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xs font-medium text-white/70">{star.label} <span aria-label="to" className="text-white/40">→</span> Core</h3>
          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-sky-200/85">{core}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {kept ? (
        <div role="status">
          <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-300"><Check className="h-3.5 w-3.5" /> Connected, in your words</p>
          <p className="mt-1.5 max-h-24 overflow-y-auto text-sm leading-relaxed text-white">“{keeping}”</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {next && (
              <button type="button" onClick={() => onNext(next.id)} className={cn(primary, "max-w-[260px]")}>
                <span className="truncate">Next: {next.label}</span> <ArrowRight className="h-3.5 w-3.5 flex-shrink-0" />
              </button>
            )}
            <button type="button" onClick={onClose} className={secondary}>Done</button>
          </div>
        </div>
      ) : keeping !== null ? (
        <>
          <p className="mt-3 text-[15px] font-medium leading-snug text-white">So, why does it serve the core?</p>
          <p className="mt-1 text-xs text-white/60">These are your words. Change them until they say what you mean.</p>
          {box}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={keep} disabled={!keeping.trim()} className={primary}><Check className="h-3.5 w-3.5" /> Keep</button>
            <button type="button" onClick={() => change({ keeping: null })} className={secondary}>Keep exploring</button>
          </div>
        </>
      ) : (
        <>
          {star.bond === "moved" && turns.length === 0 && (
            <p className="mt-2.5 line-clamp-2 border-l-2 border-amber-200/40 pl-2 text-xs leading-snug text-white/60">You wrote: {star.why}</p>
          )}
          {turns.length > 0 && (
            <p className="mt-2.5 line-clamp-2 border-l-2 border-white/15 pl-2 text-xs leading-snug text-white/60">You said: {turns[turns.length - 1].answer}</p>
          )}
          <p aria-live="polite" className="mt-3 text-[15px] font-medium leading-snug text-white">{question}</p>
          {box}
          {insight && (
            <div className="mt-2.5 rounded-xl bg-violet-400/10 px-3 py-2">
              <p className="text-[11px] font-medium text-violet-200">What you have said so far</p>
              <p className="mt-0.5 text-xs leading-relaxed text-white/90">{insight}</p>
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-xs leading-snug text-amber-200">{error}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={goDeeper} disabled={!answer.trim() || busy} title="The assistant asks what follows from your answer. 1 credit, or your own Claude key" className={primary}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircleQuestion className="h-3.5 w-3.5" />} {busy ? "Listening to that" : "Ask me more"}
            </button>
            {(answer.trim() || turns.length > 0 || stillHolds) && (
              <button type="button" onClick={startKeeping} disabled={busy} className={secondary}>{stillHolds ? "It still holds" : "That's why"}</button>
            )}
            {asked === null && !answer.trim() && !stillHolds && (
              <button type="button" onClick={() => change({ opening: opening + 1 })} className={cn(button, "px-2 text-white/65 hover:text-white")}>
                <RefreshCw className="h-3.5 w-3.5" /> Another question
              </button>
            )}
            {next && !answer.trim() && turns.length === 0 && (
              <button type="button" onClick={() => onNext(next.id)} className={cn(button, "ml-auto px-2 text-white/65 hover:text-white")}>Not now</button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
