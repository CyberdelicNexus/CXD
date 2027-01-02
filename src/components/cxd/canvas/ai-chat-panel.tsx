"use client";

import { memo, useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  MessageSquare,
  Sparkles,
  ExternalLink,
  X,
  Star,
  Loader2,
  FileText,
  Plus,
  Clock,
  Maximize2,
  Minimize2,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAIChat } from "@/hooks/use-ai-chat";
import { useCanvasOperations } from "@/hooks/use-canvas-operations";
import { isActionableMessage } from "@/lib/ai/canvas-operations";
import { CanvasOperationsPreview } from "./canvas-operations-preview";
import type { PendingPreview } from "@/lib/map-preview";
import { useCXDStore } from "@/store/cxd-store";
import { getElementTitle } from "@/utils/ai-context-aggregator";
import { AIChatHistory } from "./ai-chat-history";
import { StreamingMarkdown } from "./ai-chat-markdown";
import { DESIGN_MODEL_ID } from "@/lib/ai/assistant-models";
import { formatCompletion, clampToUnit } from "@/lib/display-utils";
import { classifyResponse } from "@/lib/ai/ai-response-classifier";
import { AIActionBar } from "./ai-action-bar";
import { AssistantComposer } from "./assistant-composer";
import { AssistantFormChooser } from "./assistant-form-chooser";
import { AssistantHome, type QuickActionMode } from "./assistant-home";
import { logAssistantEvent, sendAssistantEvent, snapshotBuild } from "@/lib/ai/assistant-feedback";
import { getFullProjectContext } from "@/utils/ai-context-aggregator";
import { creditCostFor } from "@/lib/ai-credit-config";
import { tidyLayout, connectInOrder } from "@/lib/ai/canvas-tools";
import { setAssistantThinking } from "@/lib/ai/assistant-build";
import { describeTagged, isTaggable, splitByLabels, tagLabel, withoutTags, type ElementTag } from "@/lib/ai/assistant-tags";
import type { AssistantDraft } from "@/lib/living-face/glance";
import { describeFocus, focusLabel, type AssistantFocus } from "@/lib/ai/assistant-focus";
import {
  allDiagramForms, describeStyle, explicitForm, fetchFormOptions, isDrawRequest, needsFormChoice,
  projectStarters, readAssistantPrefs, reworksSelection, suggestForms, writeAssistantPrefs,
  type AssistantPrefs, type FormId, type FormOption,
} from "@/lib/ai/assistant-forms";
import type { ProposalEntry, ProposeOptions } from "@/hooks/use-canvas-operations";

/** A draw request waiting for the user to pick a form. */
interface PendingDraw {
  subject: string;
  instruction: string;
  options: FormOption[];
  propose: ProposeOptions;
  /** Send the text to the chat instead when the model reads it as conversation. */
  fallbackToChat: boolean;
}

/** A sent message, with the elements it tagged picked out. */
const UserMessageText = memo(function UserMessageText({ content }: { content: string }) {
  const parts = useMemo(() => {
    if (!content.includes("@")) return [{ text: content, tag: false }];
    const elements = useCXDStore.getState().getCurrentProject()?.canvasLayout?.elements || [];
    return splitByLabels(content, elements.filter(isTaggable).map(tagLabel));
  }, [content]);
  return (
    <span className="whitespace-pre-wrap">
      {parts.map((part, i) => (part.tag ? <span key={i} className="font-medium text-violet-300">{part.text}</span> : part.text))}
    </span>
  );
});

const APPLY_ANSWER_INSTRUCTION =
  "Put this answer on the canvas. If it describes concrete changes to existing elements, apply those. Otherwise draw its content as ONE diagram in the form that fits it.";


// Expanded pool of prompt suggestions for each hypercube face (9 per face for dynamic rotation)
function getAllPromptSuggestions(faceKey: string): string[] {
  const suggestions: Record<string, string[]> = {
    realityPlanes: [
      "What technologies would best support this experience?",
      "How should physical and digital elements integrate?",
      "What platform choices align with this vision?",
      "Which reality planes should dominate this experience?",
      "How can AR/VR enhance the physical experience?",
      "What hybrid experiences bridge digital and physical?",
      "How do we balance screen time with real-world interaction?",
      "What platforms enable the richest engagement?",
      "Should this be mobile-first, web-based, or physical-first?",
    ],
    sensoryDomains: [
      "Which senses should this experience prioritize?",
      "How can we create multisensory engagement?",
      "What sensory patterns evoke the desired feeling?",
      "How can sound design amplify the experience?",
      "What role does scent play in memory formation?",
      "How do we design for tactile feedback?",
      "What visual motifs reinforce the core message?",
      "How can taste be incorporated meaningfully?",
      "What sensory contrasts create impact?",
    ],
    presence: [
      "What presence should users feel in this space?",
      "How do we foster authentic connection?",
      "What creates meaningful presence here?",
      "How do we balance solitude and community?",
      "What makes someone feel 'seen' in this experience?",
      "How can asynchronous presence feel meaningful?",
      "What spatial metaphors enhance belonging?",
      "How do we design for psychological safety?",
      "What rituals strengthen presence over time?",
    ],
    stateMapping: [
      "What emotional states should users flow through?",
      "How do we guide transitions between states?",
      "What triggers each state change?",
      "How long should each emotional state last?",
      "What's the ideal opening emotional state?",
      "How do we create cathartic moments?",
      "What prevents emotional whiplash?",
      "How can we design for emotional resilience?",
      "What recovery paths exist after negative states?",
    ],
    traitMapping: [
      "What lasting impressions should this create?",
      "Which traits define the experience character?",
      "How do traits compound over time?",
      "What makes this experience memorable?",
      "How do we build trust through repeated interactions?",
      "What personality does this experience embody?",
      "How can curiosity be sustained long-term?",
      "What habits should this experience cultivate?",
      "How do we measure trait development?",
    ],
    contextAndMeaning: [
      "What story framework shapes this experience?",
      "How does meaning emerge through context?",
      "What narrative threads connect the elements?",
      "What metaphors anchor the experience?",
      "How do we layer meaning for different audiences?",
      "What cultural context should we consider?",
      "How can symbolism enhance understanding?",
      "What's the hero's journey in this experience?",
      "How do we make abstract concepts tangible?",
    ],
    core: [
      "How do all dimensions integrate into one coherent experience?",
      "What's the unifying principle across all faces?",
      "Where are the strongest synergies between dimensions?",
      "What's the one thing that makes this unique?",
      "How do the parts create a greater whole?",
      "Where are potential conflicts between dimensions?",
      "What's the simplest expression of this experience?",
      "How can we test the core hypothesis?",
      "What would be lost if we removed each dimension?",
    ],
    canvas: [
      "Summarize what's on my canvas right now",
      "Group my selected cards into a container",
      "Tag the selected elements to the right hypercube faces",
      "Add a 3-stage onboarding flow as containers",
      "Connect the related concepts with arrows",
      "Clean up: delete my empty cards",
      "Turn my latest notes into tasks in the Plan tab",
      "What's missing from this canvas composition?",
      "Add a note to my inbox summarizing today's direction",
    ],
    general: [
      "Help me clarify the core intention of this experience",
      "What's missing from my current design approach?",
      "How can I make this more cohesive?",
      "What assumptions am I making that need testing?",
      "How can I simplify without losing essence?",
      "What would delight users most?",
      "Where should I focus my energy first?",
      "What similar experiences can I learn from?",
      "How do I measure success for this experience?",
    ],
  };

  return suggestions[faceKey] || suggestions.general;
}

interface AIChatPanelProps {
  faceKey: string;
  projectId: string;
  accentHue: number;
  faceName: string;
  semanticRole: string;
  faceGlyph: string | null;
  faceSummary?: string;
  onClose: () => void;
  onConfigure?: () => void;
  onGenerateERD?: () => void;
  /** Layer 2: Enriched diagnostic context with structured data */
  insightContext?: {
    issueSummary: string;
    dataPoints: Record<string, number | string>;
    suggestedQuestions: string[];
    relatedFaceIds: string[];
    userQuestion?: string; // If present, use only this question instead of full diagnostic
  };
  onInsightConsumed?: () => void;
  sizeVariant?: "default" | "assistant";
  /** Fill the space it is given instead of sizing itself to the window. */
  docked?: boolean;
  /** Follows the proposals waiting for an answer, so the screen can show them. */
  onPreviewProposal?: (entryId: string, preview: PendingPreview | null) => void;
  /** The assistant started or finished working on an answer. */
  onWorkingChange?: (working: boolean) => void;
  /** Called when a history entry from a different face is clicked */
  onNavigateToFace?: (faceKey: string) => void;
  /** The assistant: enables proposing changes. `focus` says where it was opened from (Canvas when absent). */
  canvasOps?: { selectedElementIds: string[]; focus?: AssistantFocus };
  /** A change request made elsewhere on the screen (an insight's Fix button), run once. */
  changeRequest?: AssistantChangeRequest;
  onChangeRequestTaken?: () => void;
  /** A message started elsewhere on the screen, put in the box to finish and send. */
  /** `send`: already asked elsewhere, so it goes out as soon as the conversation is here. */
  draft?: AssistantDraft & { id: string; send?: boolean };
  onDraftTaken?: () => void;
}

export interface AssistantChangeRequest {
  id: string;
  /** What the card says was asked. */
  label: string;
  instruction: string;
}

export function AIChatPanel({
  faceKey,
  projectId,
  accentHue,
  faceName,
  semanticRole,
  faceGlyph,
  faceSummary,
  onClose,
  onConfigure,
  onGenerateERD,
  insightContext,
  onInsightConsumed,
  sizeVariant = "default",
  docked = false,
  onPreviewProposal,
  onWorkingChange,
  onNavigateToFace,
  canvasOps,
  changeRequest,
  onChangeRequestTaken,
  draft,
  onDraftTaken,
}: AIChatPanelProps) {
  const focus = canvasOps?.focus;
  const onCanvas = !focus || focus.surface === "canvas";
  const [isFocused, setIsFocused] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showNewSessionConfirm, setShowNewSessionConfirm] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  // Track used questions per face to avoid repetition
  const [usedQuestionsByFace, setUsedQuestionsByFace] = useState<Record<string, Set<string>>>({});

  // Get 3 unused questions for the current face (memoized to avoid recalculation)
  const availableQuestions = useMemo((): string[] => {
    const allQuestions = getAllPromptSuggestions(faceKey);
    const usedQuestions = usedQuestionsByFace[faceKey] || new Set();

    // Filter out used questions
    const unusedQuestions = allQuestions.filter(q => !usedQuestions.has(q));

    // If all questions have been used, show first 3 (will reset on next click)
    if (unusedQuestions.length === 0) {
      return allQuestions.slice(0, 3);
    }

    // Return up to 3 unused questions
    return unusedQuestions.slice(0, 3);
  }, [faceKey, usedQuestionsByFace]);

  // Mark a question as used, with auto-reset when all questions exhausted
  const markQuestionAsUsed = useCallback((question: string) => {
    setUsedQuestionsByFace(prev => {
      const allQuestions = getAllPromptSuggestions(faceKey);
      const currentUsed = prev[faceKey] || new Set();
      const newUsed = new Set(currentUsed);
      newUsed.add(question);

      // If we just used the last question, reset for next time
      if (newUsed.size >= allQuestions.length) {
        return {
          ...prev,
          [faceKey]: new Set(),
        };
      }

      return {
        ...prev,
        [faceKey]: newUsed,
      };
    });
  }, [faceKey]);

  // Selection titles for the chat persona. Read through getState() rather than
  // subscribing: getCurrentProject() mutates in place, so a [project] dep here
  // would loop (see the inbox-items note in MEMORY.md).
  const selectedIdsKey = canvasOps?.selectedElementIds.join(",") ?? "";
  const canvasSelection = useMemo(() => {
    if (!canvasOps || canvasOps.selectedElementIds.length === 0) return undefined;
    const els = useCXDStore.getState().getCurrentProject()?.canvasLayout?.elements || [];
    const titles = canvasOps.selectedElementIds
      .map((id) => els.find((e) => e.id === id))
      .filter((el): el is NonNullable<typeof el> => !!el)
      // Tags ride along: "read the tags" must not come back as "I can't see them".
      .map((el) => `${getElementTitle(el)}${el.hypercubeTags?.length ? ` [tags: ${el.hypercubeTags.join(", ")}]` : ""}`);
    return { count: titles.length, titles };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIdsKey]);

  const extraContext = useMemo(
    () => ({ ...(canvasSelection ? { canvasSelection } : {}), ...(describeFocus(focus) ? { focus: describeFocus(focus) } : {}) }),
    [canvasSelection, focus],
  );

  const {
    messages,
    sendMessage,
    isStreaming,
    error,
    input,
    setInput,
    starMessage,
    newSession,
    isLoadingHistory,
  } = useAIChat({ faceKey, projectId, enabled: true, faceLabel: faceName, faceHue: accentHue, extraContext });

  // Elements named with "@" in the message being written, and earlier in this
  // conversation: a follow-up like "make it shorter" still means that card.
  const [tags, setTags] = useState<ElementTag[]>([]);
  const threadTagsRef = useRef<string[]>([]);
  useEffect(() => {
    // What is being written comes along to the next face, so what it names does too.
    setTags((was) => was.filter((t) => input.includes(`@${t.label}`)));
    threadTagsRef.current = [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, faceKey]);

  const lastDraftRef = useRef("");
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (!draft) return;
    if (draft.send) {
      setAsked(draft.text);
      onDraftTaken?.();
      return;
    }
    // Someone's own words stay; an earlier draft left as it was makes way.
    const own = input.trim() && input !== lastDraftRef.current;
    setInput(own ? `${input.trimEnd()} ${draft.text}` : draft.text);
    setTags((was) => (own ? [...was.filter((t) => !draft.tags.some((d) => d.id === t.id)), ...draft.tags] : draft.tags));
    lastDraftRef.current = draft.text;
    onDraftTaken?.();
    // After the box has taken the text, so the caret lands behind it.
    requestAnimationFrame(() => {
      const box = inputRef.current;
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  /** Send to the chat with what the tagged elements say right now. */
  const say = useCallback(
    (text: string, taggedIds: string[] = []) => {
      const state = useCXDStore.getState();
      const elements = state.getCurrentProject()?.canvasLayout?.elements || [];
      const taggedElements = describeTagged(taggedIds, elements, state.activeBoardId ?? null, threadTagsRef.current);
      sendMessage(text, taggedElements.length > 0 ? { taggedElements } : undefined);
    },
    [sendMessage],
  );

  const [actMode, setActMode] = useState(false);
  // Per-project assistant preferences (this browser): ask the form first, saved style.
  const [prefs, setPrefs] = useState<AssistantPrefs>(() => readAssistantPrefs(projectId));
  useEffect(() => setPrefs(readAssistantPrefs(projectId)), [projectId]);
  const updatePrefs = useCallback((next: AssistantPrefs) => {
    setPrefs(next);
    writeAssistantPrefs(projectId, next);
  }, [projectId]);

  const ops = useCanvasOperations({
    selectedElementIds: canvasOps?.selectedElementIds ?? [],
    styleNote: prefs.style,
    projectId,
    focus,
    threadKey: faceKey,
  });
  const proposals = ops.proposals.filter((p) => p.threadKey === faceKey);
  const [pendingDraw, setPendingDraw] = useState<PendingDraw | null>(null);
  // Read through refs by the routing callbacks, which are created before the
  // selection helpers further down.
  const selectionIdsRef = useRef<string[]>([]);
  selectionIdsRef.current = canvasOps?.selectedElementIds ?? [];
  const liveCanvasRef = useRef(() => {
    const layout = useCXDStore.getState().getCurrentProject()?.canvasLayout;
    return { elements: layout?.elements || [], edges: layout?.edges || [] };
  });

  // Let the launcher icon animate while the canvas assistant is working.
  const assistantWorking = !!canvasOps && (isStreaming || ops.isProposing);
  useEffect(() => {
    if (!canvasOps) return;
    setAssistantThinking(assistantWorking);
    return () => setAssistantThinking(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantWorking]);

  useEffect(() => {
    onWorkingChange?.(assistantWorking);
    return () => onWorkingChange?.(false);
  }, [assistantWorking, onWorkingChange]);

  // What a canvas change costs with the model in use, shown before the click.
  const drawCost = creditCostFor("canvasOperations");
  const chatCost = creditCostFor("chat");

  /** Below this, a form picked without asking is left to the drawing model instead. */
  const AUTO_PICK_CONFIDENCE = 0.6;
  const [choosingForm, setChoosingForm] = useState(false);

  /**
   * Run a canvas request. When the form is left open, the options come from
   * the server (Jev when configured, local rules otherwise): shown as a
   * chooser if the user wants to be asked, applied directly if they do not.
   */
  const requestDraw = useCallback(
    (instruction: string, opts: { subject?: string; formSource?: string; propose?: ProposeOptions; fallbackToChat?: boolean; wording?: string } = {}) => {
      const subject = opts.subject ?? instruction;
      const fallbackToChat = opts.fallbackToChat ?? false;
      const propose: ProposeOptions = { ...opts.propose, label: opts.propose?.label ?? subject };
      const formSource = opts.formSource ?? instruction;
      const run = (extra: ProposeOptions = {}) =>
        void ops.propose(instruction, { ...propose, ...extra }).then((outcome) => {
          if (outcome !== "proposed" && fallbackToChat) say(subject, propose.taggedIds);
        });

      // A form named in the request is the answer; nothing to ask or suggest.
      // Judged on the user's wording: an element called "Peak flow" is not a form.
      const wording = opts.wording ?? instruction;
      const named = explicitForm(wording);
      if (named) return run({ form: named });
      if (opts.formSource === undefined && !needsFormChoice(wording)) return run();

      setChoosingForm(true);
      void fetchFormOptions(formSource).then((suggestion) => {
        setChoosingForm(false);
        if (prefs.askForm) {
          setPendingDraw({ subject, instruction, options: suggestion.options, propose, fallbackToChat });
          return;
        }
        // Not asking: use Jev's pick when it is confident, else let the drawing model choose.
        const top = suggestion.options[0]?.id;
        run(suggestion.source === "jev" && top && (suggestion.confidence ?? 0) >= AUTO_PICK_CONFIDENCE ? { form: top, suggestedForm: top } : {});
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prefs.askForm, ops.propose, say],
  );

  /**
   * Route a canvas request that may be about the current selection. "Rearrange
   * these into a better diagram" is built FROM the selected elements and
   * replaces them (shown as a red, switch-off-able row on the preview);
   * anything else is a fresh request.
   */
  const routeCanvasText = useCallback(
    (text: string, textTags: ElementTag[] = []) => {
      setPendingDraw(null);
      const wording = withoutTags(text, textTags);
      const taggedIds = textTags.map((t) => t.id);
      const tagged: ProposeOptions = { taggedIds, earlierTaggedIds: threadTagsRef.current };
      // Away from the Canvas most changes are to the design itself, so the
      // question "which diagram form?" is only asked for an outright drawing.
      if (!onCanvas && !isDrawRequest(wording)) {
        void ops.propose(text, tagged).then((outcome) => {
          if (outcome !== "proposed") say(text, taggedIds);
        });
        return;
      }
      // Naming elements is more specific than having some selected.
      const subjectIds = taggedIds.length > 0 ? taggedIds : selectionIdsRef.current;
      if (reworksSelection(wording, subjectIds.length)) {
        const ids = subjectIds;
        const { elements } = liveCanvasRef.current();
        const picked = elements.filter((el) => ids.includes(el.id));
        const described = picked.map((el) => `- ${getElementTitle(el)}${el.hypercubeTags?.length ? ` [tags: ${el.hypercubeTags.join(", ")}]` : ""}`).join("\n");
        requestDraw(
          `${text}\n\nThis request is about the ${ids.length} ${taggedIds.length > 0 ? "tagged" : "selected"} elements. Rebuild them as the requested diagram: keep every element's exact title, content and tags, and keep their relationships. Do not invent new content.`,
          { subject: text, formSource: `${text}\n${described}`, propose: { ...tagged, replaceIds: ids }, fallbackToChat: true, wording },
        );
        return;
      }
      requestDraw(text, { fallbackToChat: true, propose: tagged, wording });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requestDraw, onCanvas, ops.propose, say],
  );

  // A request from outside the panel waits its turn, runs once, and answers in
  // the chat when the model has nothing to propose.
  const takenRequestRef = useRef<string | null>(null);
  useEffect(() => {
    if (!changeRequest || ops.isProposing || isStreaming || takenRequestRef.current === changeRequest.id) return;
    takenRequestRef.current = changeRequest.id;
    const { instruction, label } = changeRequest;
    onChangeRequestTaken?.();
    setPendingDraw(null);
    ops.clearProposeError();
    void ops.propose(instruction, { label }).then((outcome) => {
      if (outcome === "empty") say(label);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changeRequest, ops.isProposing, isStreaming]);
  const pickForm = useCallback(
    (form: FormId | null) => {
      const draw = pendingDraw;
      if (!draw) return;
      setPendingDraw(null);
      // The first option is the recommendation; logging it beside the pick
      // shows where the suggestions are wrong.
      const suggestedForm = draw.options[0]?.id;
      void ops.propose(draw.instruction, { ...draw.propose, ...(form ? { form } : {}), ...(suggestedForm ? { suggestedForm } : {}) }).then((outcome) => {
        if (outcome !== "proposed" && draw.fallbackToChat) say(draw.subject, draw.propose.taggedIds);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingDraw, ops.propose, say],
  );

  /** Ids from a build that are still on the canvas. */
  const stillThere = useCallback((ids: string[] | undefined) => {
    const live = new Set((useCXDStore.getState().getCurrentProject()?.canvasLayout?.elements || []).map((el) => el.id));
    return (ids ?? []).filter((id) => live.has(id));
  }, []);

  const refineBuild = useCallback(
    (entry: ProposalEntry, label: string, instruction: string) => {
      const ids = stillThere(entry.builtIds);
      if (ids.length === 0) return;
      // Which refinement people reach for says what the first draft got wrong.
      void logAssistantEvent({
        entryId: entry.id, event: "refined", reason: label, projectId, model: DESIGN_MODEL_ID, instruction: entry.instruction,
        payload: { form: entry.form ?? null },
      });
      ops.markSuperseded(entry.id);
      void ops.propose(`Revise the diagram made of the selected elements. ${instruction}`, {
        targetIds: ids,
        replaceIds: ids,
        label: `${label}: ${entry.instruction}`,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ops.propose, stillThere],
  );

  const changeBuildForm = useCallback(
    (entry: ProposalEntry) => {
      const ids = stillThere(entry.builtIds);
      if (ids.length === 0) return;
      ops.markSuperseded(entry.id);
      setPendingDraw({
        subject: `Redraw: ${entry.instruction}`,
        instruction: "Redraw the diagram made of the selected elements in the form named below, keeping its content.",
        options: suggestForms(entry.instruction),
        propose: { targetIds: ids, replaceIds: ids, label: `Redraw: ${entry.instruction}` },
        fallbackToChat: false,
      });
    },
    [stillThere],
  );

  /**
   * Thumbs on a built result: the beta's training signal. Stored with a
   * snapshot of what is on the canvas now (so later hand edits are captured
   * too). In development a thumbs-down also becomes a Structure Lab input, so
   * the request can be re-run and judged there.
   */
  const rateResult = useCallback(async (entry: ProposalEntry, rating: 1 | -1, reason?: string): Promise<{ credited: boolean }> => {
    const ids = new Set(stillThere(entry.builtIds));
    const layout = useCXDStore.getState().getCurrentProject()?.canvasLayout;
    const elements = (layout?.elements || []).filter((el) => ids.has(el.id));
    const result = await sendAssistantEvent({
      entryId: entry.id, event: "rated", rating, reason, projectId, model: DESIGN_MODEL_ID, instruction: entry.instruction,
      payload: {
        form: entry.form ?? null,
        built: entry.builtIds?.length ?? 0,
        stillOnCanvas: elements.length,
        ...(elements.length > 0 ? { snapshot: snapshotBuild(elements, layout?.edges || []) } : {}),
      },
    });
    if (rating === -1 && process.env.NODE_ENV !== "production") {
      void fetch("/api/lab/inputs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: `Rated down${reason ? ` (${reason})` : ""}: ${entry.instruction}`.slice(0, 120), type: "topic", text: entry.instruction.slice(0, 8000) }),
      }).catch(() => {});
    }
    return { credited: result.credited };
  }, [projectId, stillThere]);

  /** Start a quick action from the new-chat menu. */
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const runQuickAction = useCallback(
    (mode: QuickActionMode, text: string) => {
      if (mode === "compose") {
        setInput(text);
        requestAnimationFrame(() => {
          const el = inputRef.current;
          if (!el) return;
          el.focus();
          el.setSelectionRange(text.length, text.length);
        });
        return;
      }
      if (isStreaming || ops.isProposing) return;
      ops.clearProposeError();
      if (mode === "canvas") {
        routeCanvasText(text);
      } else {
        say(text);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStreaming, ops.isProposing, routeCanvasText, say, setInput],
  );
  // Selection tools. Both free ones run locally with no model call.
  const selectionIds = canvasOps?.selectedElementIds ?? [];
  const liveCanvas = useCallback(() => {
    const layout = useCXDStore.getState().getCurrentProject()?.canvasLayout;
    return { elements: layout?.elements || [], edges: layout?.edges || [] };
  }, []);
  const selectionStyle = useMemo(() => {
    if (selectionIds.length < 2) return null;
    const { elements, edges } = liveCanvas();
    return describeStyle(elements, edges, selectionIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIdsKey]);

  // Starting points built from this project's own framing and canvas.
  const projectStarterPrompts = useMemo(() => {
    if (!canvasOps) return [];
    if (!onCanvas) return [];
    const project = useCXDStore.getState().getCurrentProject();
    if (!project) return projectStarters(null, selectionIds.length);
    const { elements, edges } = liveCanvas();
    return projectStarters(getFullProjectContext(project, elements, edges), selectionIds.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, selectedIdsKey, !!canvasOps, onCanvas]);

  // Auto-scroll when new messages arrive or streaming
  // The first pass (opening the panel with existing history) jumps straight to
  // the end instead of visibly scrolling the whole conversation past.
  const hasAutoScrolledRef = useRef(false);
  useEffect(() => {
    // Scrolls the thread itself: scrollIntoView would drag the Map along with it.
    const thread = threadRef.current;
    thread?.scrollTo({ top: thread.scrollHeight, behavior: hasAutoScrolledRef.current ? "smooth" : "auto" });
    if (messages.length > 0) hasAutoScrolledRef.current = true;
  }, [messages, isStreaming, proposals.length, ops.isProposing]);

  // Layer 2: Populate input from enriched insight context
  useEffect(() => {
    if (insightContext) {
      let userMessage: string;

      // If this is a direct question from a question chip, use only that question
      if (insightContext.userQuestion) {
        userMessage = insightContext.userQuestion;
      } else {
        // Otherwise, build the full diagnostic message
        // Format completion as percentage if present
        const completionValue = insightContext.dataPoints.completion ??
                                insightContext.dataPoints.stateCompletion ??
                                insightContext.dataPoints.traitCompletion ??
                                insightContext.dataPoints.meaningCompletion ??
                                insightContext.dataPoints.sensoryCompletion ??
                                insightContext.dataPoints.presenceCompletion ??
                                insightContext.dataPoints.realityCompletion;

        userMessage = insightContext.issueSummary;

        // If we have a completion value, append it in a user-friendly way
        if (typeof completionValue === 'number') {
          const pct = formatCompletion(clampToUnit(completionValue, 'insightContext'));
          userMessage += ` (${pct} complete)`;
        }

        // Add suggested questions as helpful prompts
        if (insightContext.suggestedQuestions && insightContext.suggestedQuestions.length > 0) {
          userMessage += '\n\nSome questions to consider:\n' +
            insightContext.suggestedQuestions.map(q => `• ${q}`).join('\n');
        }
      }

      setInput(userMessage);
      onInsightConsumed?.();
    }
  }, [insightContext, setInput, onInsightConsumed]);

  // Close expand on Escape
  useEffect(() => {
    if (!isExpanded) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsExpanded(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isExpanded]);

  const onSubmit = useCallback(
    () => {
      if (isStreaming || ops.isProposing) return;
      const text = input.trim();
      if (!text) return;
      const sentTags = tags;
      const wording = withoutTags(text, sentTags);
      setTags([]);
      // A failure notice belongs to the turn that produced it.
      ops.clearProposeError();
      // Canvas assistant only: route change requests to the operations path.
      // "empty" (model read it as conversation) and "failed" both fall through
      // to the chat stream, so a message is never silently swallowed.
      if (canvasOps && (actMode || isActionableMessage(wording) || isDrawRequest(wording))) {
        setInput("");
        routeCanvasText(text, sentTags);
      } else {
        say(text, sentTags.map((t) => t.id));
      }
      const sentIds = sentTags.map((t) => t.id);
      threadTagsRef.current = [...threadTagsRef.current.filter((id) => !sentIds.includes(id)), ...sentIds].slice(-6);
    },
    [say, isStreaming, input, tags, canvasOps, actMode, ops, routeCanvasText, setInput],
  );

  /** Submit a prompt chip through the same routing as typed text. */
  const submitPrompt = useCallback(
    (text: string) => {
      if (isStreaming || ops.isProposing) return;
      ops.clearProposeError();
      if (canvasOps && (actMode || isActionableMessage(text) || isDrawRequest(text))) {
        routeCanvasText(text);
        return;
      }
      say(text);
    },
    [isStreaming, ops, canvasOps, actMode, routeCanvasText, say],
  );

  // Earlier messages replace the list when they arrive, so nothing is sent before.
  useEffect(() => {
    if (asked === null || isLoadingHistory) return;
    setAsked(null);
    submitPrompt(asked);
  }, [asked, isLoadingHistory, submitPrompt]);

  const handleNewSession = useCallback(async () => {
    setShowNewSessionConfirm(false);
    setShowHistory(false);
    // Don't reset questions - let them rotate through all 9 across sessions
    threadTagsRef.current = [];
    await newSession();
  }, [newSession]);

  const isGeneral = faceKey === "general";
  const isAssistantInline = sizeVariant === "assistant" && !isExpanded;

  // Only the last assistant message is actively streaming; used to drive the reveal.
  const lastMessage = messages[messages.length - 1];
  const streamingMessageId =
    isStreaming && lastMessage?.role === "assistant" ? lastMessage.id : null;

  // ─── Panel content (shared between normal + expanded) ─────────────

  const panelContent = (
    <>
      {/* Header */}
      <div
        className="px-4 py-2.5 border-b border-border flex items-center justify-between flex-shrink-0"
        style={{
          background:
            isAssistantInline
              ? "radial-gradient(140% 120% at 0% 0%, rgba(167,139,250,0.25) 0%, rgba(0,0,0,0) 45%), radial-gradient(130% 110% at 100% 0%, rgba(45,212,191,0.22) 0%, rgba(0,0,0,0) 42%), linear-gradient(180deg, rgba(38,28,60,0.92) 0%, rgba(18,15,30,0.88) 100%)"
              : `hsl(${accentHue} 30% 15% / 0.5)`,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {faceGlyph ? (
            <svg width="24" height="24" viewBox="0 0 40 40" className="flex-shrink-0">
              <path
                d={faceGlyph}
                fill="none"
                stroke={`hsl(${accentHue} 50% 65%)`}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <Sparkles
              className="w-5 h-5 flex-shrink-0"
              style={{ color: `hsl(${accentHue} 60% 65%)` }}
            />
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5 min-w-0">
              <span className="truncate">{faceName}</span>
              {docked ? null : canvasOps ? (
                <span
                  className="flex-shrink-0 rounded-full border border-violet-400/40 bg-violet-500/15 px-1.5 py-px text-[9px] font-medium uppercase tracking-wide text-violet-200"
                  title="The assistant is in beta. Rate its results with the thumbs on each card: that is what trains it."
                >
                  Beta
                </span>
              ) : (
                <MessageSquare className="w-3 h-3 text-muted-foreground flex-shrink-0" />
              )}
            </h2>
            <p
              className="text-[10px] text-muted-foreground truncate"
              title={docked ? "The assistant is in beta. Rate its results with the thumbs on each card: that is what trains it." : undefined}
            >
              {docked && canvasOps && "Beta · "}
              {onCanvas ? semanticRole : focus?.stage ? `${semanticRole} · ${focus.stage.name}` : semanticRole}
            </p>
          </div>
        </div>

        {/* Right-side buttons */}
        <div className="flex items-center gap-1">
          {canvasOps && (
            <button
              onClick={() => setActMode(!actMode)}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                actMode
                  ? "bg-violet-500/25 text-violet-300"
                  : "hover:bg-white/10 text-muted-foreground/60 hover:text-foreground",
              )}
              title={
                actMode
                  ? "Make changes: ON. Every message proposes changes"
                  : "Make changes: auto, detected from your wording"
              }
            >
              <Wand2 className="w-3.5 h-3.5" />
            </button>
          )}
          {/* Session toolbar */}
          <button
            onClick={() => {
              if (messages.length === 0) {
                handleNewSession();
              } else {
                setShowNewSessionConfirm(true);
              }
            }}
            className="p-1.5 hover:bg-white/10 rounded-md text-muted-foreground/60 hover:text-foreground transition-colors"
            title="New session"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={cn(
              "p-1.5 rounded-md transition-colors",
              showHistory
                ? "bg-white/10 text-foreground"
                : "hover:bg-white/10 text-muted-foreground/60 hover:text-foreground",
            )}
            title="Session history"
          >
            <Clock className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 hover:bg-white/10 rounded-md text-muted-foreground/60 hover:text-foreground transition-colors"
            title={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Divider */}
          <div className="w-px h-4 bg-border/50 mx-0.5" />

          {onGenerateERD && (
            <button
              onClick={onGenerateERD}
              data-tour-id="map-erd-button"
              className="px-2.5 py-1 text-[11px] font-medium rounded-md transition-all flex items-center gap-1.5 text-white/90 hover:text-white active:scale-95"
              style={{
                background: "linear-gradient(135deg, hsl(270 60% 40%), hsl(200 70% 40%))",
                boxShadow: "0 0 8px rgba(139,92,246,0.25), inset 0 1px 0 rgba(255,255,255,0.1)",
              }}
              title="Generate Experience Requirement Document"
            >
              <FileText className="w-3 h-3" />
              ERD
            </button>
          )}
          {onConfigure && (
            <button
              onClick={onConfigure}
              aria-label="Configure"
              title="Configure"
              className="px-2.5 py-1 text-xs bg-primary/20 hover:bg-primary/30 text-primary rounded-md transition-colors flex items-center gap-1"
            >
              <span className={cn(docked && "hidden xl:inline")}>Configure</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
          <button
            onClick={isExpanded ? () => setIsExpanded(false) : onClose}
            className="p-1.5 hover:bg-white/10 rounded-md text-muted-foreground hover:text-foreground transition-colors"
            title={isExpanded ? "Collapse" : "Close"}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* New Session Confirmation */}
      {showNewSessionConfirm && (
        <div className="px-4 py-2.5 border-b border-border bg-amber-500/5 flex items-center justify-between gap-3">
          <p className="text-xs text-amber-300/80">
            Archive current session and start fresh?
          </p>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={handleNewSession}
              className="px-2.5 py-1 text-xs bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded-md transition-colors"
            >
              Archive & New
            </button>
            <button
              onClick={() => setShowNewSessionConfirm(false)}
              className="px-2.5 py-1 text-xs hover:bg-white/10 text-muted-foreground rounded-md transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* History Panel (replaces chat body) */}
      {showHistory ? (
        <div className="flex-1 overflow-hidden">
          <AIChatHistory
            projectId={projectId}
            faceKey={faceKey}
            accentHue={accentHue}
            onClose={() => setShowHistory(false)}
            onNavigateToFace={onNavigateToFace}
          />
        </div>
      ) : (
        <>
          {/* Chat Thread */}
          <div
            ref={threadRef}
            className="chat-scrollbar flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 min-h-[120px]"
          >
            {isLoadingHistory ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground/50" />
              </div>
            ) : canvasOps && messages.length === 0 && proposals.length === 0 && !ops.isProposing && !pendingDraw && !choosingForm ? (
              <AssistantHome
                focus={focus}
                note={faceSummary}
                starters={onCanvas ? projectStarterPrompts : availableQuestions}
                canvasCost={drawCost}
                chatCost={chatCost}
                selectionCount={selectionIds.length}
                disabled={isStreaming}
                onRun={runQuickAction}
              />
            ) : messages.length === 0 && proposals.length === 0 && !ops.isProposing && !pendingDraw && !choosingForm ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-6">
                <MessageSquare
                  className="w-10 h-10 mb-3"
                  style={{ color: `hsl(${accentHue} 30% 45%)` }}
                />
                <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
                  {isGeneral
                    ? "Ask anything about your experience design. Click a System Insight to start a conversation."
                    : faceKey === "core"
                      ? "Ask me about your experience\u2019s core integration\u2026"
                      : `Ask questions about your ${faceName.toLowerCase()} design, or click a System Insight to start a conversation.`}
                </p>
                {faceSummary && (
                  <p className="text-xs text-muted-foreground/60 mt-3 leading-relaxed max-w-sm italic">
                    {faceSummary}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3 overflow-x-hidden">
                {messages.map((msg) => {
                  // Classify assistant responses for actionable content
                  const actionableContent = msg.role === "assistant"
                    ? classifyResponse(msg.content, {
                        sourceFaces: faceKey !== 'general' ? [faceKey] : [],
                      })
                    : null;

                  return (
                    <div key={msg.id}>
                      <div
                        className={cn(
                          "flex group animate-in fade-in slide-in-from-bottom-1 duration-500",
                          msg.role === "user" ? "justify-end" : "justify-start",
                        )}
                      >
                        <div className="relative max-w-[85%]">
                          <div
                            className={cn(
                              "rounded-xl px-4 py-2.5 text-sm leading-relaxed break-words [overflow-wrap:anywhere]",
                              msg.role === "user"
                                ? "text-foreground rounded-br-sm border"
                                : "text-foreground/90 border rounded-bl-sm",
                            )}
                            style={
                              msg.role === "user"
                                ? {
                                  borderColor: `hsl(${accentHue} 42% 42% / 0.38)`,
                                  background:
                                    "linear-gradient(155deg, rgba(56,44,92,0.88) 0%, rgba(30,24,54,0.92) 55%, rgba(16,14,30,0.95) 100%)",
                                  boxShadow: `inset 0 0 0 1px hsl(${accentHue} 55% 60% / 0.12)`,
                                }
                                : {
                                  borderColor: "rgba(148,163,184,0.20)",
                                  background:
                                    "linear-gradient(160deg, rgba(17, 7, 23, 0.94) 0%, rgba(14, 18, 34, 0.95) 52%, rgba(23, 10, 26, 0.96) 100%)",
                                }
                            }
                          >
                            {msg.role === "assistant" ? (
                              <StreamingMarkdown
                                content={msg.content}
                                streaming={msg.id === streamingMessageId}
                              />
                            ) : (
                              <UserMessageText content={msg.content} />
                            )}
                          </div>
                          {msg.role === "assistant" && (
                            <button
                              onClick={() => starMessage(msg.id)}
                              className="absolute -right-6 top-1 opacity-0 group-hover:opacity-100 transition-opacity p-0.5"
                              title={msg.isStarred ? "Unstar message" : "Star message"}
                            >
                              <Star
                                className={cn(
                                  "w-3.5 h-3.5",
                                  msg.isStarred
                                    ? "fill-yellow-400 text-yellow-400"
                                    : "text-muted-foreground/40 hover:text-yellow-400/70",
                                )}
                              />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* AI Action Bar for assistant messages with actionable content */}
                      {msg.role === "assistant" && actionableContent && (actionableContent.tasks.length > 0 || actionableContent.noteContent.length > 0 || msg.content.trim().length > 120) && (
                        <div className="flex justify-start">
                          <div className="w-full min-w-0">
                            <AIActionBar
                              tasks={actionableContent.tasks}
                              noteContent={actionableContent.noteContent}
                              sourceFaces={actionableContent.sourceFaces}
                              chatMessageId={msg.id}
                              messageContent={msg.content.trim().length > 120 ? msg.content : undefined}
                              onElementsPlaced={(count) => {
                                console.log(`[AIChatPanel] ${count} AI-drafted elements placed on canvas`);
                              }}
                              onTasksAdded={() => {
                                // Optional: Could add toast notification here
                                console.log('[AIChatPanel] Tasks added to Plan tab');
                              }}
                              onNoteCreated={() => {
                                // Phase 2: Note creation
                                console.log('[AIChatPanel] Note added to Canvas Inbox');
                              }}
                              proposeCost={drawCost}
                              onProposeChanges={canvasOps ? (content) => {
                                requestDraw(APPLY_ANSWER_INSTRUCTION, {
                                  subject: "Put this answer on the canvas",
                                  formSource: content,
                                  propose: { groundingText: content },
                                });
                              } : undefined}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {isStreaming && (
                  <div className="flex justify-start">
                    <div className="bg-white/5 border border-border/40 rounded-xl rounded-bl-sm px-4 py-2.5 flex items-center gap-2">
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin"
                        style={{ color: `hsl(${accentHue} 50% 60%)` }}
                      />
                      <span className="text-xs text-muted-foreground">Thinking...</span>
                    </div>
                  </div>
                )}

                {canvasOps && proposals.map((entry) => (
                  <CanvasOperationsPreview
                    key={entry.id}
                    entry={entry}
                    onApply={ops.apply}
                    onDiscard={ops.discard}
                    onPreview={onPreviewProposal}
                    onRefine={ops.isProposing ? undefined : refineBuild}
                    onChangeForm={ops.isProposing ? undefined : changeBuildForm}
                    onRate={rateResult}
                    onUndoFraming={ops.undoFraming}
                    onShowOnCanvas={onCanvas ? undefined : ops.showOnCanvas}
                  />
                ))}
                {canvasOps && pendingDraw && !ops.isProposing && (
                  <AssistantFormChooser
                    subject={pendingDraw.subject}
                    options={pendingDraw.options}
                    more={allDiagramForms()}
                    cost={drawCost}
                    onPick={pickForm}
                    onCancel={() => setPendingDraw(null)}
                    onStopAsking={() => {
                      updatePrefs({ ...prefs, askForm: false });
                      pickForm(pendingDraw.options[0]?.id ?? null);
                    }}
                  />
                )}
                {canvasOps && choosingForm && !ops.isProposing && (
                  <div className="flex justify-start">
                    <div className="bg-white/5 border border-border/40 rounded-xl px-4 py-2.5 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
                      <span className="text-xs text-muted-foreground">Looking at which form fits…</span>
                    </div>
                  </div>
                )}
                {canvasOps && ops.isProposing && (
                  <div className="flex justify-start">
                    <div className="bg-white/5 border border-border/40 rounded-xl px-4 py-2.5 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
                      {/* One model call with no stages to report, so the honest signal is the clock. */}
                      <span className="text-xs text-muted-foreground">
                        {onCanvas ? "Designing it for your canvas" : "Working out the changes"} · {ops.elapsedSeconds}s
                        {ops.elapsedSeconds >= 8 && <span className="text-muted-foreground/60"> (usually 15 to 40)</span>}
                      </span>
                    </div>
                  </div>
                )}
                {canvasOps && ops.proposeError && (
                  <p className="text-xs text-red-400 px-1">{ops.proposeError}</p>
                )}

              </div>
            )}
          </div>

          {/* Error display */}
          {error && (
            <div className="px-4 py-2 border-t border-red-500/20 bg-red-500/5 text-xs text-red-400">
              {error.message || "Something went wrong. Please try again."}
            </div>
          )}

          {/* Prompt Suggestions - Dynamic (shows 3 unused questions) */}
          {/* The canvas assistant's new-chat menu already holds its starting points. */}
          {messages.length === 0 && !canvasOps && (
            <div className="px-4 py-2 border-t border-border/50 flex-shrink-0">
              <div className="flex flex-wrap gap-1.5 justify-center">
                {(canvasOps ? projectStarterPrompts : availableQuestions).map((suggestion, index) => (
                  <button
                    key={suggestion}
                    onClick={() => {
                      // The canvas assistant's starters come from the project
                      // itself and go through the same routing as typed text.
                      if (canvasOps) {
                        submitPrompt(suggestion);
                        return;
                      }
                      // Mark this question as used
                      markQuestionAsUsed(suggestion);
                      setInput(suggestion);
                      // Auto-send the prompt
                      setTimeout(() => {
                        say(suggestion);
                      }, 50);
                    }}
                    disabled={isStreaming}
                    className="px-3 py-1.5 text-xs rounded-md transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-center"
                    style={{
                      background: `linear-gradient(135deg, hsl(${accentHue} 35% 20% / 0.8) 0%, hsl(${accentHue} 30% 15% / 0.4) 50%, transparent 100%)`,
                      border: `1px solid hsl(${accentHue} 45% 40% / 0.25)`,
                      color: `hsl(${accentHue} 60% 85%)`,
                      boxShadow: `inset 0 1px 0 hsl(${accentHue} 50% 70% / 0.08)`,
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selection tools: act on exactly what is selected. The first two
              are computed locally (instant, no credits); the others ask the model. */}
          {canvasOps && selectionIds.length >= 2 && !ops.isProposing && (
            <div className="px-4 pt-2 flex-shrink-0 border-t border-border/50">
              <p className="mb-1.5 text-[10px] uppercase tracking-wide text-muted-foreground/50">
                {selectionIds.length} selected
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: "Tidy layout", free: true,
                    run: () => { const c = liveCanvas(); ops.applyLocal("Tidy layout", tidyLayout(c.elements, c.edges, selectionIds), "Already tidy."); },
                  },
                  {
                    label: "Connect in order", free: true,
                    run: () => { const c = liveCanvas(); ops.applyLocal("Connect in order", connectInOrder(c.elements, c.edges, selectionIds), "Already connected."); },
                  },
                  {
                    label: "Turn into a diagram", free: false,
                    run: () => requestDraw("Turn the selected elements into one connected diagram that keeps all of their content.", {
                      subject: `Turn ${selectionIds.length} selected elements into a diagram`,
                      formSource: canvasSelection?.titles.join("\n") ?? "",
                      propose: { replaceIds: selectionIds },
                    }),
                  },
                  {
                    label: "Summarise as table", free: false,
                    run: () => void ops.propose("Summarise the selected elements as one table placed beside them. Leave the selected elements as they are.", {
                      form: "table", label: `Summarise ${selectionIds.length} selected elements as a table`,
                    }),
                  },
                ].map((tool) => (
                  <button
                    key={tool.label}
                    type="button"
                    onClick={tool.run}
                    title={tool.free ? "Instant, no credits" : `Uses ${drawCost} credits`}
                    className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-[11px] text-foreground/75 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-foreground"
                  >
                    {tool.label}
                    {tool.free && <span className="text-emerald-300/70">free</span>}
                  </button>
                ))}
                {selectionStyle && (
                  <button
                    type="button"
                    onClick={() => updatePrefs({ ...prefs, style: selectionStyle })}
                    title={`Draw future diagrams in this project like the selection. ${selectionStyle}`}
                    className="inline-flex h-7 items-center whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-[11px] text-foreground/75 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-foreground"
                  >
                    {prefs.style === selectionStyle ? "Style saved" : "Draw like this from now on"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Standing preferences for this project, each one click to change. */}
          {canvasOps && (prefs.style || !prefs.askForm) && (
            <div className="px-4 pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground/60 flex-shrink-0">
              {prefs.style && (
                <span title={prefs.style}>
                  Using your saved style ·{" "}
                  <button type="button" className="underline-offset-2 hover:text-foreground hover:underline" onClick={() => updatePrefs({ askForm: prefs.askForm })}>
                    clear
                  </button>
                </span>
              )}
              {!prefs.askForm && (
                <span>
                  Picking the form for you ·{" "}
                  <button type="button" className="underline-offset-2 hover:text-foreground hover:underline" onClick={() => updatePrefs({ ...prefs, askForm: true })}>
                    ask me again
                  </button>
                </span>
              )}
            </div>
          )}

          {/* Chat Input */}
          <AssistantComposer
            value={input}
            onChange={setInput}
            tags={tags}
            onTagsChange={setTags}
            onSubmit={onSubmit}
            placeholder={
              canvasOps && !onCanvas
                ? focus?.surface === "plan"
                  ? "Ask, or say what to change in your plan..."
                  : `Ask, or say what to change${focusLabel(focus) ? ` in ${focusLabel(focus)}` : ""}...`
                : canvasOps
                ? "Ask, or say what to change..."
                : isGeneral
                ? "Ask about your experience design..."
                : faceKey === "core"
                  ? "Ask about core integration..."
                  : `Ask about ${faceName.toLowerCase()}...`
            }
            busy={isStreaming || ops.isProposing}
            accentHue={accentHue}
            canTag={!!canvasOps}
            selectedIds={selectionIds}
            onFocusChange={setIsFocused}
            inputRef={inputRef}
          />
        </>
      )}
    </>
  );

  // ─── Expanded (focus) mode ─────────────────────────────────────────

  if (isExpanded) {
    return (
      <>
        {/* Backdrop */}
        <div
          className="fixed inset-x-0 bottom-0 top-[76px] z-[120] bg-black/60 backdrop-blur-sm animate-[fadeIn_300ms_ease_forwards]"
          onClick={() => setIsExpanded(false)}
        />

        {/* Expanded panel */}
        <div className="fixed inset-x-0 bottom-0 top-[76px] z-[121] flex items-center justify-center pointer-events-none animate-[scaleIn_300ms_cubic-bezier(0.16,1,0.3,1)_forwards] px-4 py-4">
          <div
            className={cn(
              "pointer-events-auto backdrop-blur-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col",
              isStreaming && "ai-chat-streaming-glow",
            )}
            style={{
              "--chat-scrollbar-hue": accentHue,
              borderColor: `hsl(${accentHue} 40% 40% / 0.5)`,
              width: "min(75vw, 800px)",
              height: "min(calc(100vh - 140px), 900px)",
              background: "hsl(var(--card) / 0.98)",
              boxShadow: isStreaming
                ? undefined
                : `0 40px 80px -20px rgba(0,0,0,0.8), 0 0 0 1px hsl(${accentHue} 60% 60% / 0.3), 0 0 30px 8px hsl(${accentHue} 70% 58% / 0.15)`,
            } as React.CSSProperties}
          >
            {panelContent}
          </div>
        </div>
      </>
    );
  }

  // ─── Normal (inline) mode ─────────────────────────────────────────

  return (
    <div
      className={cn(
        "bg-card/95 backdrop-blur-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col",
        isStreaming && "ai-chat-streaming-glow",
      )}
      style={{
        "--chat-scrollbar-hue": accentHue,
        borderColor: `hsl(${accentHue} 40% 40% / 0.5)`,
        // Taller now that the map's face selector no longer occupies the top bar;
        // the calc guard keeps it fully on-screen on short viewports.
        height: docked ? "100%" : "min(76vh, calc(100vh - 140px))",
        transition: "box-shadow 260ms ease, border-color 260ms ease",
        boxShadow: isStreaming
          ? undefined
          : isFocused
            ? `0 24px 50px -24px rgba(0,0,0,0.9), 0 0 0 1px hsl(${accentHue} 60% 60% / 0.35), 0 0 14px 3px hsl(${accentHue} 70% 58% / 0.45)`
            : undefined,
      } as React.CSSProperties}
    >
      {panelContent}
    </div>
  );
}
