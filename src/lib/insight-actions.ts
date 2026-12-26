// What a Map insight can turn into: a proposal, a Plan task, or nothing.

import type { ExtractedTask } from "@/lib/ai/ai-response-classifier";
import { getFaceDisplayName } from "@/lib/display-utils";
import type { EnrichedDiagnostic } from "@/types/diagnostics";

const facesOf = (d: EnrichedDiagnostic) => Array.from(new Set(d.relatedFaces || []));
const listFaces = (ids: string[]) => ids.map(getFaceDisplayName).join(", ");

/** Praise has nothing to fix; it can still be built on. */
const isPositive = (d: EnrichedDiagnostic) => d.category === "opportunity" || d.category === "integration";

export const fixLabel = (d: EnrichedDiagnostic): string => (isPositive(d) ? "Build on it" : "Fix");

/** The face the fix belongs to: the one the insight says is missing, else the first it names. */
export function insightFace(d: EnrichedDiagnostic): string | null {
  const faces = facesOf(d);
  if (faces.length === 0 || faces.length === 6) return null;
  // Balance insights list the dominant face first and the weak ones after it.
  return d.category === "balance" && faces.length > 1 ? faces[1] : faces[0];
}

/** Sent to the assistant as a change request, so it comes back as a card to approve. */
export function fixInstruction(d: EnrichedDiagnostic): string {
  const faces = facesOf(d);
  const about = faces.length > 0 && faces.length < 6 ? ` It concerns ${listFaces(faces)}.` : "";
  const insight = `The Map shows this insight: "${d.message}" ${d.chatContext?.issueSummary || ""}`.trim() + about;
  if (d.message.startsWith("No canvas elements tagged")) {
    return `${insight}\nTag the existing canvas elements that already belong to this face. If none do, add up to three short canvas elements that express what its Framing says, and tag them.`;
  }
  if (isPositive(d)) {
    return `${insight}\nPropose one to three small changes to the Framing answers that build on this strength.`;
  }
  return `${insight}\nPropose the smallest set of changes to the Framing answers that resolves it, staying true to what the project already says. Do not draw anything on the canvas.`;
}

export function insightTask(d: EnrichedDiagnostic): ExtractedTask {
  const faces = facesOf(d);
  const target = faces.length === 6 ? "the design" : listFaces(insightFace(d) ? [insightFace(d)!] : faces) || "the design";
  return {
    title: `${isPositive(d) ? "Build on" : "Resolve"}: ${d.message.replace(/\.$/, "")}`.slice(0, 160),
    description: [d.chatContext?.issueSummary, `Start with ${target}.`, ...(d.chatContext?.suggestedQuestions || []).slice(0, 2)].filter(Boolean).join("\n"),
    // A task on all six faces would inflate every score on the Map.
    suggestedFaces: faces.length === 6 ? [] : faces,
    isSubtask: false,
  };
}

// Dismissals are a personal reading state, so they stay in this browser.
const dismissKey = (projectId: string) => `cxd:map-dismissed-insights:${projectId}`;

export function loadDismissedInsights(projectId: string | undefined): Set<string> {
  if (!projectId || typeof window === "undefined") return new Set();
  try {
    const ids = JSON.parse(window.localStorage.getItem(dismissKey(projectId)) || "[]");
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveDismissedInsights(projectId: string | undefined, ids: Set<string>): void {
  if (!projectId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(dismissKey(projectId), JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Storage full or blocked: the dismissal still holds for this visit.
  }
}
