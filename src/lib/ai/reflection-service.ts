// Asks /api/ai/reflect for the next question. Read-only: what is kept is
// written by the designer, on the Map.

import type { ReflectionReply, ReflectionRequest } from "@/lib/ai/reflection";

export type ReflectionResult = { ok: true; reply: ReflectionReply } | { ok: false; error: string };

export async function askNextQuestion(request: ReflectionRequest, signal: AbortSignal): Promise<ReflectionResult> {
  try {
    const response = await fetch("/api/ai/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data?.question) return { ok: true, reply: { question: data.question, insight: data.insight ?? "" } };
    return { ok: false, error: data?.error || "The next question didn't arrive. Try again; your answer is still here." };
  } catch {
    return { ok: false, error: "The next question didn't arrive. Check your connection; your answer is still here." };
  }
}
