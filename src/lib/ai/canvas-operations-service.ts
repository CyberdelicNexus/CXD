// Client service for the Canvas Assistant operations path: build context from
// the LIVE store and call the propose route. Applying lives in
// use-canvas-operations, which needs React context for collaboration sync.

import { useCXDStore } from "@/store/cxd-store";
import { getFullProjectContext, buildCanvasInventory } from "@/utils/ai-context-aggregator";
import type { SanitizedProposal } from "@/types/ai-operations";
import type { CanvasElement } from "@/types/canvas-elements";

export interface ProposeResult {
  success: boolean;
  proposal?: SanitizedProposal;
  error?: string;
}

function isPlanTask(el: CanvasElement): boolean {
  if (el.type !== "freeform" && el.type !== "text") return false;
  const card = el as { cardType?: string; taskMetadata?: { isActionable?: boolean; status?: string; isArchived?: boolean } };
  if (card.taskMetadata?.isArchived) return false;
  return card.cardType === "task" || !!card.taskMetadata?.isActionable || !!card.taskMetadata?.status;
}

export async function proposeCanvasOperations(
  instruction: string,
  options: { provider?: string; selectedElementIds?: string[]; groundingText?: string; planTasksOnly?: boolean } = {},
): Promise<ProposeResult> {
  try {
    if (!instruction || !instruction.trim()) {
      return { success: false, error: "Instruction is required" };
    }

    // Read through getState() rather than a subscription: this runs on submit,
    // and a stale projection would propose against elements that moved on.
    const state = useCXDStore.getState();
    const project = state.getCurrentProject();
    if (!project) return { success: false, error: "No active project" };

    const elements = project.canvasLayout?.elements || [];
    const edges = project.canvasLayout?.edges || [];
    const projectContext = getFullProjectContext(project, elements, edges);
    // The assistant works on the board the user has open: other boards' elements
    // are not on screen and must not be offered as targets.
    const activeBoardId = state.activeBoardId ?? null;
    // In Plan it is the reverse: tasks are the subject, wherever they are kept.
    const visible = options.planTasksOnly
      ? elements.filter(isPlanTask)
      : elements.filter((el) => (el.boardId ?? null) === activeBoardId && !el.inInbox && el.surface !== "hypercube");
    const inventory = buildCanvasInventory(visible, options.selectedElementIds || [], edges);

    const fullInstruction = options.groundingText
      ? `${instruction.trim()}\n\nGround the changes on this assistant answer:\n${options.groundingText.slice(0, 6000)}`
      : instruction.trim();

    const response = await fetch("/api/ai/canvas-operations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instruction: fullInstruction,
        projectContext,
        inventory,
        provider: options.provider,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return { success: false, error: data.error || `Request failed (${response.status})` };
    }

    const data = await response.json();
    // Same event the chat path dispatches, so the credit meter refreshes.
    window.dispatchEvent(new CustomEvent("ai-credits-changed"));
    return { success: true, proposal: data.proposal as SanitizedProposal };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Network error" };
  }
}
