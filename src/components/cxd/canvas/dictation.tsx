"use client";

// The microphone beside a text box, and the line that shows it is listening.

import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Dictation } from "@/hooks/use-dictation";

export function DictationButton({ dictation, className }: { dictation: Dictation; className?: string }) {
  if (!dictation.supported) return null;
  const { listening, toggle } = dictation;
  return (
    <button
      type="button"
      // The caret stays in the text, so typing and speaking can alternate.
      onMouseDown={(e) => e.preventDefault()}
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? "Stop listening" : "Speak instead of typing"}
      title={listening ? "Stop listening" : "Speak instead of typing. Your browser turns it into text"}
      className={cn(
        "relative flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
        listening ? "bg-rose-500/25 text-rose-200 hover:bg-rose-500/35" : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
        className,
      )}
    >
      {listening && <span aria-hidden className="absolute inset-1 animate-ping rounded-lg bg-rose-400/20 motion-reduce:animate-none" />}
      <Mic className="h-4 w-4" />
    </button>
  );
}

export function DictationStatus({ dictation: { listening, hearing, problem }, className }: { dictation: Dictation; className?: string }) {
  if (!listening && !problem) return null;
  return (
    <p role="status" className={cn("text-xs leading-snug", listening ? "text-rose-200/90" : "text-amber-200", className)}>
      {listening ? hearing || "Listening…" : problem}
    </p>
  );
}
