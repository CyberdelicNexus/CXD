"use client";

// Under the cube at home: the assistant, in one line, and a few good places to
// start. It is the same assistant as everywhere else; a question asked here
// opens the conversation beside the cube.

import { useState } from "react";
import NextImage from "next/image";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { addSpoken, useDictation } from "@/hooks/use-dictation";
import { DictationButton, DictationStatus } from "./dictation";

export interface Suggestion {
  id: string;
  /** What is so. */
  text: string;
  /** What can be done about it. */
  action: string;
  title: string;
  color: string;
  onClick: () => void;
}

interface MapHelperProps {
  suggestions: Suggestion[];
  placeholder: string;
  onAsk: (text: string) => void;
  onOpen: () => void;
}

export function MapHelper({ suggestions, placeholder, onAsk, onOpen }: MapHelperProps) {
  const [text, setText] = useState("");
  const dictation = useDictation((phrase) => setText((was) => addSpoken(was, phrase)));
  const send = () => {
    dictation.stop();
    if (text.trim()) onAsk(text.trim());
    else onOpen();
  };
  return (
    <div className="flex w-full flex-col items-center gap-3">
      {suggestions.length > 0 && (
        <ul className="flex max-w-full flex-col items-center justify-center gap-2 md:flex-row md:items-end" data-tour-id="map-next-step">
          {suggestions.map((s) => (
            <li key={s.id} className="min-w-0 max-w-[420px]">
              <button
                type="button"
                onClick={s.onClick}
                title={s.title}
                className="pointer-events-auto flex min-h-10 items-center gap-2 rounded-[20px] border border-white/[0.12] bg-black/55 px-4 py-2 text-left text-xs leading-snug text-white/80 backdrop-blur-md transition-colors hover:border-white/35 hover:bg-black/75 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <span aria-hidden className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="min-w-0">{s.text.replace(/\.$/, "")}</span>
                <span className="flex-shrink-0 whitespace-nowrap font-semibold text-white">{s.action}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        data-tour-id="map-cyberdelic-tab"
        className="pointer-events-auto flex h-[52px] w-full max-w-[640px] items-center gap-1 rounded-full border border-white/20 bg-[#120c20]/90 pl-1.5 pr-1.5 shadow-[0_8px_40px_rgb(0_0_0/0.45)] backdrop-blur-xl transition-colors focus-within:border-violet-300/70"
      >
        <button type="button" onClick={onOpen} title="Open the Cyberdelic Assistant" aria-label="Open the Cyberdelic Assistant" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
          <NextImage src="/images/CXD Logo 2.png" alt="" width={26} height={26} className="h-[26px] w-[26px] object-contain" />
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          placeholder={placeholder}
          aria-label="Ask the Cyberdelic Assistant"
          className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-sm text-white placeholder:text-white/55 focus:outline-none"
        />
        <DictationButton dictation={dictation} className="rounded-full" />
        <button
          type="submit"
          aria-label="Send"
          className={cn("flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60", text.trim() ? "bg-violet-500 text-white hover:bg-violet-400" : "bg-white/10 text-white/60 hover:bg-white/15")}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
      <DictationStatus dictation={dictation} />
    </div>
  );
}
