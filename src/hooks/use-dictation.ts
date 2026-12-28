"use client";

// Speech to text with the browser's own recognition: free, and nothing passes
// through CXD. Finished phrases are handed over; the one being said is `hearing`.

import { useCallback, useEffect, useRef, useState } from "react";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const PROBLEMS: Record<string, string> = {
  "not-allowed": "Your browser is blocking the microphone. Allow it for this site, then try again.",
  "service-not-allowed": "This browser doesn't allow speech to text here. You can still type.",
  "audio-capture": "No microphone was found. Plug one in or choose one in your system settings.",
  network: "Speech to text needs a connection. Check yours, then try again.",
  "language-not-supported": "This browser can't transcribe your language. You can still type.",
};

/** The browser gives up after a silence; this many quick endings in a row mean it isn't going to work. */
const MAX_QUICK_ENDS = 3;

/** Only one box listens at a time. */
let stopOther: (() => void) | null = null;

/** Join a spoken phrase to what is already written. */
export function addSpoken(text: string, phrase: string): string {
  const said = phrase.trim();
  if (!said) return text;
  const starts = !text.trim() || /[.!?…]\s*$|\n\s*$/.test(text);
  return `${text}${text && !/\s$/.test(text) ? " " : ""}${starts ? said.charAt(0).toUpperCase() + said.slice(1) : said}`;
}

export interface Dictation {
  supported: boolean;
  listening: boolean;
  hearing: string;
  problem: string | null;
  toggle: () => void;
  stop: () => void;
}

export function useDictation(onPhrase: (phrase: string) => void): Dictation {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const onPhraseRef = useRef(onPhrase);
  onPhraseRef.current = onPhrase;

  // After mount, so the server and the first render agree.
  useEffect(() => setSupported(!!recognitionClass()), []);

  const finish = useCallback((how: "stop" | "abort") => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (stopOther === stopRef.current) stopOther = null;
    setListening(false);
    // Stopping hands over the phrase in progress; aborting drops it.
    if (how === "stop") recognition?.stop();
    else {
      setHearing("");
      recognition?.abort();
    }
  }, []);
  const stop = useCallback(() => finish("stop"), [finish]);
  const stopRef = useRef(stop);

  const start = useCallback(() => {
    const Recognition = recognitionClass();
    if (!Recognition) return;
    stopOther?.();
    stopOther = stopRef.current;
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    let quickEnds = 0;
    let began = Date.now();
    recognition.onresult = (e) => {
      quickEnds = 0;
      let said = "";
      let saying = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const { isFinal, 0: best } = e.results[i];
        if (isFinal) said += ` ${best.transcript}`;
        else saying += best.transcript;
      }
      if (said) onPhraseRef.current(said);
      setHearing(saying.trim());
    };
    recognition.onerror = ({ error }) => {
      if (error === "no-speech" || error === "aborted") return;
      setProblem(PROBLEMS[error] ?? "Speech to text stopped working. Try again, or type instead.");
      if (recognitionRef.current === recognition) finish("abort");
    };
    recognition.onend = () => {
      setHearing("");
      if (recognitionRef.current !== recognition) return;
      // A pause to think is not the end: keep listening until told to stop.
      quickEnds = Date.now() - began < 1000 ? quickEnds + 1 : 0;
      began = Date.now();
      if (quickEnds >= MAX_QUICK_ENDS) {
        setProblem("Speech to text stopped working. Try again, or type instead.");
        finish("abort");
        return;
      }
      try {
        recognition.start();
      } catch {
        finish("abort");
      }
    };
    recognitionRef.current = recognition;
    setProblem(null);
    setListening(true);
    try {
      recognition.start();
    } catch {
      setProblem("Speech to text stopped working. Try again, or type instead.");
      finish("abort");
    }
  }, [finish]);

  const toggle = useCallback(() => (recognitionRef.current ? stop() : start()), [start, stop]);
  useEffect(() => () => {
    if (recognitionRef.current) finish("abort");
  }, [finish]);

  return { supported, listening, hearing, problem, toggle, stop };
}
