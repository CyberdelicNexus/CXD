// Client service for the Canvas Assistant operations path: build context from
// the LIVE store and call the propose route. Applying lives in
// use-canvas-operations, which needs React context for collaboration sync.

import { useCXDStore } from "@/store/cxd-store";
import { getFullProjectContext, buildCanvasInventory } from "@/utils/ai-context-aggregator";
import type { SanitizedProposal } from "@/types/ai-operations";
import type { CanvasElement } from "@/types/canvas-elements";
import { tagInstruction } from "@/lib/ai/assistant-tags";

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
  options: { provider?: string; selectedElementIds?: string[]; groundingText?: string; planTasksOnly?: boolean; taggedIds?: string[]; earlierTaggedIds?: string[] } = {},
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
    // A tagged element counts as selected: that marks it for the model and keeps it when the list is cut.
    const tagged = options.taggedIds || [];
    const changeable = new Set(visible.map((el) => el.id));
    const selected = Array.from(new Set([...tagged.filter((id) => changeable.has(id)), ...(options.selectedElementIds || [])]));
    const inventory = buildCanvasInventory(visible, selected, edges);
    // Past the cap an element is not in the list the model gets, so it cannot be a target either.
    const listed = new Set(inventory.elements.map((el) => el.id));
    const tagNote = tagInstruction(tagged, options.earlierTaggedIds || [], elements, listed);

    const fullInstruction = [
      instruction.trim(),
      tagNote,
      options.groundingText ? `Ground the changes on this assistant answer:\n${options.groundingText.slice(0, 6000)}` : "",
    ].filter(Boolean).join("\n\n");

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
