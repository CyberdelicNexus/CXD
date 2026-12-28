"use client";

import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { CXDSectionId } from "@/types/cxd-schema";
import {
  HypercubeFaceTag,
  CanvasElement,
  BoardElement,
  elementMatchesFace,
  getEffectiveHypercubeTags,
  isFaceWindow,
} from "@/types/canvas-elements";
import {
  ChevronRight,
  Layout,
  Box,
  Type,
  Link2,
  Image,
  Layers,
  RotateCcw,
  Grid3X3,
  CircleDot,
  ZoomIn,
  ZoomOut,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  Compass,
  X,
  Eye,
  MapPin,
  Radio,
  Brain,
  Heart,
  Globe,
  Tag,
  Loader2,
  Sparkles,
  Target,
  Zap,
  StickyNote,
  MessageSquarePlus,
} from "lucide-react";
import NextImage from "next/image";
import { v4 as uuidv4 } from "uuid";
import { useCXDStore } from "@/store/cxd-store";
import type { FreeformElement } from "@/types/canvas-elements";
import type { CXDProject, ExperienceFlowStageV2 } from "@/types/cxd-schema";
import { cn, extractCenterColor, hexToRgba } from "@/lib/utils";
import { DiagnosticPanelRedesign } from "./diagnostic-panel-redesign";
import { AIChatPanel, type AssistantChangeRequest } from "./ai-chat-panel";
import { ERDGenerator } from "./erd-generator";
import { generateDiagnostics, calculateFaceIntensities } from "@/utils/diagnostic-engine";
import { calculateStageFaces, type StageFace, type StageFaceId } from "@/utils/stage-scoring";
import { fixInstruction, fixLabel, insightFace, insightTask, loadDismissedInsights } from "@/lib/insight-actions";
import { changedFaces, previewProposal, type FaceChange, type PendingPreview } from "@/lib/map-preview";
import { CUBE_SIZE, defaultCubeScale, workLayout } from "@/lib/map-layout";
import { nextStep } from "@/lib/map-next-step";
import { CORE_ID, LOOSE, buildConstellation, coreWeight, focusOn, type Star, type StarLink } from "@/lib/living-face/constellation";
import { askAboutLink, askAboutStar, heldText, type AssistantDraft } from "@/lib/living-face/glance";
import type { LivingFaceProps } from "./living-face/living-face";
import { StarCard } from "./living-face/star-card";
import { ReflectionCard } from "./living-face/reflection-card";
import { coreText } from "@/lib/living-face/core-link";
import { getElementBody } from "@/utils/ai-context-aggregator";
import { useCanvasPermissions } from "@/hooks/use-canvas-permissions";
import { createTasksFromAI } from "@/lib/ai/task-creation-service";
import type { AssistantFocus } from "@/lib/ai/assistant-focus";
import { creditCostFor } from "@/lib/ai-credit-config";
import { useCollaborationContext } from "@/contexts/collaboration-context";
import { StageScrubber } from "./stage-scrubber";
import { StageCard } from "./stage-card";
import { MapReadout } from "./map-readout";
import { ShimmerGrid } from "@/components/ui/shimmer-grid";
import type { EnrichedDiagnostic } from "@/types/diagnostics";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { TagSuggestionPanel } from "./tag-suggestion-panel";
import { HypercubeScene, toFaceVisual, type FaceVisual } from "./hypercube-scene";
import {
  CUBE_FACES,
  EDGE_ADJACENT_FACES,
  GLYPHS,
  OUTER_SIZE,
  REST_ROTATION,
  blendHue,
  clampRotationX,
  createRotationStore,
  getFrontFaceFromRotation,
  getRotationForEdge,
  getRotationForFace,
  normalizeAngle,
  projectCorners,
  type CubeFace,
} from "./hypercube-geometry";
import {
  requestTagSuggestions,
  applyTagSuggestions,
  type EnrichedSuggestion,
} from "@/lib/ai/tag-suggestion-service";
import { requestEdgeInsight } from "@/lib/ai/edge-insight-service";
import type { EdgeInsight, EdgeInsightMode } from "@/lib/ai/edge-insight";

// Interaction modes - Two distinct modes per specification
// DEFAULT MODE: Cube auto-rotates, NOT interactive, face buttons are PRIMARY interaction
// EXPLORE MODE: Click-drag rotation enabled, explicit toggle required
//
// ROTATION BEHAVIOR:
// - All elements (faces, edges, inner cube) rotate together as a unified object
// - No independent face glow during rotation - only front-facing face highlights when selected
// - Arrow navigation rotates in 90° steps (left, right, up, down) with proper looping
// - Selection always highlights only the front-facing face after rotation completes
//
// MINIMAP BEHAVIOR (when face/core selected):
// - Inner cube always visible
// - Active face always positioned front-facing
// - When Core selected: highlight only inner cube, no face highlights
// - Rotation, highlighting, and minimap state always consistent
type InteractionMode = "default" | "explore";

const ALL_FACES = CUBE_FACES.map((_, i) => i);
/** A list this long is quicker to search than to read. */
const FILTER_FROM = 8;
// Remembered while the app is open, so a slow device is not tested on every visit.
let livingFaceRuledOut = false;

const NO_SELECTION: string[] = [];
const NO_STAGES: ExperienceFlowStageV2[] = [];
const NO_CHANGES: FaceChange[] = [];

const SECTION_TO_TAG: Record<string, HypercubeFaceTag> = {
  realityPlanes: "Reality Planes",
  sensoryDomains: "Sensory Domains",
  presence: "Presence Types",
  stateMapping: "State Mapping",
  traitMapping: "Trait Mapping",
  contextAndMeaning: "Meaning Architecture",
  intentionCore: "Core",
};

// Edge Resonance v3 — static one-line relationship descriptions per adjacent
// face pair. Keyed by the two face ids sorted alphabetically so the lookup is
// order-independent. Only the 12 adjacent cube pairs exist (opposite faces
// share no edge); a generic fallback covers anything unexpected.
const EDGE_RELATIONSHIP_DESCRIPTIONS: Record<string, string> = {
  "realityPlanes|sensoryDomains":
    "how the technical planes carry and shape what the senses receive",
  "realityPlanes|stateMapping":
    "how the technical substrate triggers the momentary states users pass through",
  "realityPlanes|traitMapping":
    "how the platform's structure cultivates lasting traits over time",
  "contextAndMeaning|realityPlanes":
    "how the technical planes give form to the story and world",
  "presence|sensoryDomains":
    "how sensory input shapes the quality of presence users feel",
  "sensoryDomains|traitMapping":
    "how repeated sensory experience settles into enduring traits",
  "contextAndMeaning|sensoryDomains":
    "how sensory texture carries the meaning and narrative",
  "presence|stateMapping":
    "how the mode of presence colors each passing state",
  "presence|traitMapping":
    "how sustained presence hardens into lasting traits",
  "contextAndMeaning|presence":
    "how presence anchors the felt meaning of the experience",
  "stateMapping|traitMapping":
    "how momentary states accumulate into enduring traits",
  "contextAndMeaning|stateMapping":
    "how inner states are shaped by the meaning layer",
};

function getEdgeRelationshipDescription(faceA: CubeFace, faceB: CubeFace): string {
  const key = [faceA.id, faceB.id].sort().join("|");
  const desc =
    EDGE_RELATIONSHIP_DESCRIPTIONS[key] ||
    `how ${faceA.semanticRole.toLowerCase()} meets ${faceB.semanticRole.toLowerCase()}`;
  return `${faceA.label} ↔ ${faceB.label}: ${desc}`;
}

const ELEMENT_TYPE_ICONS: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  board: Layout,
  container: Box,
  text: Type,
  link: Link2,
  image: Image,
  experienceBlock: Layers,
  freeform: Type,
};

function getElementDisplayName(element: CanvasElement): string {
  switch (element.type) {
    case "board":
      return (element as any).title || "Untitled Board";
    case "container":
      return (element as any).title || "Untitled Container";
    case "text":
      return (element as any).content?.slice(0, 30) || "Text Card";
    case "freeform":
      return (element as any).content?.slice(0, 30) || "Freeform Card";
    case "link":
      return (
        (element as any).title || (element as any).url?.slice(0, 30) || "Link"
      );
    case "image":
      return (element as any).alt || "Image";
    case "experienceBlock":
      return (element as any).title || "Experience Block";
    default:
      return "Element";
  }
}

// Rich content preview for canvas elements
interface ElementPreview {
  id: string;
  type: string;
  title: string;
  excerpt?: string;
  thumbnail?: string;
  domain?: string;
  isEmpty: boolean;
  elementCount?: number; // For boards/containers
  fileName?: string; // For file elements
  url?: string; // For links
}


function getElementPreview(
  element: CanvasElement,
  project?: any,
): ElementPreview {
  const base = { id: element.id, type: element.type, isEmpty: false };

  switch (element.type) {
    case "text":
    case "freeform": {
      const content = (element as any).content || "";
      const lines = content
        .split("\n")
        .filter((l: string) => l.trim().length > 0);
      const title = lines[0]?.slice(0, 60) || "Text Card";
      const excerpt = lines.slice(1).join(" ").slice(0, 120);
      return {
        ...base,
        title,
        excerpt: excerpt || undefined,
        isEmpty: !content,
      };
    }
    case "link": {
      const url = (element as any).url || "";
      const title = (element as any).title || url || "Link";
      let domain = "";
      try {
        domain = new URL(url).hostname;
      } catch { }
      return { ...base, title, domain, url, isEmpty: !url };
    }
    case "image": {
      const alt = (element as any).alt || "Image";
      const src = (element as any).src;
      return { ...base, title: alt, thumbnail: src, isEmpty: !src };
    }
    case "board": {
      const name = (element as any).title || "Untitled Board";
      // Count elements by filtering canvasElements where boardId matches
      // Elements are stored flat in canvasElements with a boardId property
      const boardId = (element as BoardElement).childBoardId;
      const allElements = project?.canvasLayout?.elements || [];
      // Filter to elements in this board, exclude lines and connectors
      const boardElements = allElements.filter(
        (el: any) =>
          el.boardId === boardId &&
          el.type !== "line" &&
          el.type !== "connector",
      );
      const elementCount = boardElements.length;


      return {
        ...base,
        title: name,
        elementCount,
        isEmpty: !name,
      };
    }
    case "container": {
      const title = (element as any).title || "Untitled Container";
      const children = (element as any).children || [];
      return {
        ...base,
        title,
        elementCount: children.length,
        isEmpty: !title,
      };
    }
    case "experienceBlock":
      return {
        ...base,
        title: (element as any).title || "Experience Block",
        excerpt: (element as any).description?.slice(0, 100),
        isEmpty: !(element as any).title,
      };
    default:
      return { ...base, title: "Element", isEmpty: true };
  }
}

// Generate deterministic face summary based on current state
function generateFaceSummary(
  face: CubeFace,
  project: any,
  taggedElements: CanvasElement[],
): string {
  const elementCount = taggedElements.length;

  switch (face.id) {
    case "realityPlanes": {
      const planes = project.realityPlanesV2 || [];
      const activePlanes = planes.filter((p: any) => p.enabled);
      const namedPlanes = activePlanes
        .map((p: any) => (typeof p?.name === "string" ? p.name.trim() : ""))
        .filter((name: string) => name.length > 0);
      const planeNames = namedPlanes.slice(0, 4).join(", ");

      if (activePlanes.length === 0) {
        return "No reality planes are currently active. Define which planes of reality this experience operates within.";
      }
      if (activePlanes.length > 4) {
        return `${activePlanes.length} planes active. Consider simplifying - cognitive load increases with each layer.`;
      }
      if (planeNames) {
        return `Operating across ${activePlanes.length} plane${activePlanes.length > 1 ? "s" : ""}: ${planeNames}. ${elementCount} tagged element${elementCount !== 1 ? "s" : ""} ground this domain.`;
      }
      return `Operating across ${activePlanes.length} active plane${activePlanes.length > 1 ? "s" : ""}. ${elementCount} tagged element${elementCount !== 1 ? "s" : ""} ground this domain.`;
    }

    case "sensoryDomains": {
      const domains = project.sensoryDomains || {};
      const activeKeys = Object.entries(domains).filter(
        ([_, v]: [string, any]) => v > 0,
      );
      const dominantSense = activeKeys.sort((a: any, b: any) => b[1] - a[1])[0];

      if (activeKeys.length === 0) {
        return "No sensory channels are currently emphasized. Define how users will physically experience this design.";
      }
      if (dominantSense) {
        return `${dominantSense[0]} is the dominant sensory channel at ${dominantSense[1]}%. ${activeKeys.length} sense${activeKeys.length > 1 ? "s" : ""} active overall.`;
      }
      return `${activeKeys.length} sensory channels engaged. ${elementCount} tagged element${elementCount !== 1 ? "s" : ""}.`;
    }

    case "presence": {
      const types = project.presenceTypes || {};
      const activeTypes = Object.entries(types).filter(
        ([_, v]: [string, any]) => v > 0,
      );
      const dominantType = activeTypes.sort((a: any, b: any) => b[1] - a[1])[0];

      if (activeTypes.length === 0) {
        return "No presence qualities are defined. What mode of being should users inhabit?";
      }
      return `${dominantType?.[0] || "Multiple"} presence leads at ${dominantType?.[1] || 0}%. ${activeTypes.length} presence mode${activeTypes.length > 1 ? "s" : ""} active.`;
    }

    case "stateMapping": {
      const states = project.stateMapping || {};
      const definedStates = Object.entries(states).filter(
        ([_, v]: [string, any]) => v && String(v).trim().length > 0,
      );

      if (definedStates.length === 0) {
        return "No momentary states defined. What emotional or cognitive states should users pass through?";
      }
      return `${definedStates.length} state${definedStates.length > 1 ? "s" : ""} mapped. ${elementCount > 0 ? `${elementCount} tagged artifact${elementCount !== 1 ? "s" : ""} embody these states.` : "No artifacts yet tagged."}`;
    }

    case "traitMapping": {
      const traits = project.traitMapping || {};
      const definedTraits = Object.entries(traits).filter(
        ([_, v]: [string, any]) => v && String(v).trim().length > 0,
      );

      if (definedTraits.length === 0) {
        return "No lasting traits defined. What enduring qualities should this experience cultivate?";
      }
      return `${definedTraits.length} trait${definedTraits.length > 1 ? "s" : ""} targeted. ${elementCount > 0 ? `${elementCount} tagged artifact${elementCount !== 1 ? "s" : ""} support trait development.` : "No artifacts yet tagged."}`;
    }

    case "contextAndMeaning": {
      const meaning = project.contextAndMeaning || {};
      const hasWorld = meaning.world && meaning.world.trim().length > 0;
      const hasStory = meaning.story && meaning.story.trim().length > 0;
      const hasMagic = meaning.magic && meaning.magic.trim().length > 0;
      const components = [
        hasWorld && "world",
        hasStory && "story",
        hasMagic && "magic",
      ].filter(Boolean);

      if (components.length === 0) {
        return "No narrative architecture defined. What meaning should hold this experience together?";
      }
      return `Grounded in ${components.join(", ")}. ${elementCount > 0 ? `${elementCount} tagged element${elementCount !== 1 ? "s" : ""} carry this meaning.` : "Consider tagging artifacts to this domain."}`;
    }

    default:
      return "Select a face to see its summary.";
  }
}

function groupElementsByType(elements: CanvasElement[]) {
  const groups: Record<string, CanvasElement[]> = {
    board: [],
    container: [],
    text: [],
    freeform: [],
    link: [],
    image: [],
    experienceBlock: [],
  };
  elements.forEach((el) => {
    if (groups[el.type]) groups[el.type].push(el);
  });
  return groups;
}

// Determine which face is currently facing front based on cube rotation
// Returns face index 0-5 based on which face normal points most toward camera (positive Z)
// Icon per face for the compact selector rail (mirrors the Experience
// inspector's iconography so faces read the same across views).
const FACE_ICONS: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  realityPlanes: Layers,
  sensoryDomains: Eye,
  presence: Radio,
  stateMapping: Brain,
  traitMapping: Heart,
  contextAndMeaning: Globe,
};

// Short "what is this face, and how does it shape the whole" copy, shown beside
// the cube while a face button is hovered.
const FACE_BLURBS: Record<string, { essence: string; impact: string }> = {
  realityPlanes: {
    essence: "Where the experience lives: the technical layers from physical to virtual (PR, AR, VR, MR and beyond).",
    impact: "Sets the medium and its limits. Every other face has to work inside the reality you choose.",
  },
  sensoryDomains: {
    essence: "What people see, hear, smell, taste and feel while they are inside it.",
    impact: "The raw material of presence. It decides how real, and how intense, everything else lands.",
  },
  presence: {
    essence: "How people are there: mentally, emotionally, socially, physically, in the environment, in action.",
    impact: "Shapes the kind of attention and involvement your sensory design has to support.",
  },
  stateMapping: {
    essence: "The momentary states participants move through, from arrival to peak to release.",
    impact: "Gives the experience its arc: pacing, intensity and recovery across the journey.",
  },
  traitMapping: {
    essence: "The lasting qualities the experience cultivates once it is over.",
    impact: "The durable change that justifies the states and senses you designed.",
  },
  contextAndMeaning: {
    essence: "The world, story and magic that make the experience matter to the people in it.",
    impact: "Ties every other face together into one coherent reason to care.",
  },
};

// How long the cube takes to glide to its top-right dock. Nothing waits on it.
const DOCK_DURATION_MS = 1300;
/** How long the cube stays on a face the assistant changed before turning back. */
const SHOW_CHANGE_MS = 1600;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const DEFAULT_ZOOM = 1;
// Entering Explore auto-expands the cube to fill most of the central area so
// its scale (and the fact that it can be manipulated) is obvious at a glance.
const EXPLORE_INITIAL_ZOOM = 1.6;
const DRAG_THRESHOLD = 5;

// Auto-rotation speed (degrees per second)
const AUTO_ROTATION_SPEED = 8;

interface Hypercube3DProps {
  project: any;
  onSelectSection: (sectionId: CXDSectionId) => void;
  onCoreClick: () => void;
  selectedSection: CXDSectionId | null;
  onNavigateToElement?: (elementId: string) => void;
  onPreviewElement?: (element: CanvasElement) => void;
}

function scoreFaces(project: CXDProject): Record<string, FaceVisual> {
  const scores = calculateFaceIntensities(project, project?.canvasLayout?.elements || []);
  return Object.fromEntries(Object.entries(scores).map(([faceId, score]) => [faceId, toFaceVisual(score, faceId)]));
}

/** The faces that are answered per stage, as they stand at that stage. */
function atStage(visuals: Record<string, FaceVisual>, stageFaces: Record<StageFaceId, StageFace> | null): Record<string, FaceVisual> {
  if (!stageFaces) return visuals;
  const shown = { ...visuals };
  (Object.entries(stageFaces) as [StageFaceId, StageFace][]).forEach(([faceId, face]) => {
    shown[faceId] = toFaceVisual(
      { completion: face.strength, coherence: 1, elementCount: visuals[faceId].elementCount, state: face.strength > 0 ? "active" : "undeveloped" },
      faceId,
    );
  });
  return shown;
}

export function Hypercube3D({
  project,
  onSelectSection,
  onCoreClick,
  selectedSection,
  onNavigateToElement,
  onPreviewElement,
}: Hypercube3DProps) {
  // Store project reference globally for categorizeElement
  // Guard for SSR / restricted environments
  useEffect(() => {
    if (typeof window === "undefined") return;
    (window as any).__currentProject = project;
  }, [project]);

  const [rotation] = useState(() => createRotationStore(REST_ROTATION));
  const [targetRotation, setTargetRotation] = useState(REST_ROTATION);
  // People who ask their system for less motion get no idle spin and no glides.
  const reduceMotion = useReducedMotion() ?? false;
  const dockMs = reduceMotion ? 0 : DOCK_DURATION_MS;
  const [isAnimating, setIsAnimating] = useState(false);
  // Hovering a face button (default view) turns the cube to show that face.
  const [previewFace, setPreviewFace] = useState<number | null>(null);
  const [focusedFaceIndex, setFocusedFaceIndex] = useState<number | null>(null);
  const [isCoreSelected, setIsCoreSelected] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [mouseDownPos, setMouseDownPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [hasDragged, setHasDragged] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isTaggedListOpen, setIsTaggedListOpen] = useState(false);
  const [listQuery, setListQuery] = useState("");
  // In the constellation: what is selected, what a list row points at, and
  // whether the elements with no way to the core are being shown.
  const [selectedStar, setSelectedStar] = useState<string | null>(null);
  const [pointedStar, setPointedStar] = useState<string | null>(null);
  const [showLoose, setShowLoose] = useState(false);
  const [reflecting, setReflecting] = useState(false);

  // Two-mode interaction system per specification
  // DEFAULT: auto-rotate, non-interactive cube, face buttons are primary
  // EXPLORE: explicit toggle, drag-to-rotate enabled
  const [interactionMode, setInteractionMode] =
    useState<InteractionMode>("default");
  const [hoveredArrowFace, setHoveredArrowFace] = useState<number | null>(null);
  // Geometric Resonance: which cube edge (0-11) has its relationship panel open.
  const [selectedEdgeIndex, setSelectedEdgeIndex] = useState<number | null>(null);

  // Edge Resonance v2 — reflective friction. The user's own hypothesis comes
  // FIRST; the AI responds to it and the hypothesis persists across modes.
  const [edgeHypothesis, setEdgeHypothesis] = useState("");
  const [revealedHypothesis, setRevealedHypothesis] = useState("");
  const [edgeInsight, setEdgeInsight] = useState<EdgeInsight | null>(null);
  const [edgeInsightMode, setEdgeInsightMode] = useState<EdgeInsightMode>("analyze");
  const [edgeInsightLoading, setEdgeInsightLoading] = useState(false);
  const [edgeInsightError, setEdgeInsightError] = useState<string | null>(null);
  const [edgeElementsExpanded, setEdgeElementsExpanded] = useState(false);
  // Brief confirmation after sending the analysis to the canvas Inbox (the Map
  // view shows no canvas change, so the button itself reports success).
  const [edgeDraftPlaced, setEdgeDraftPlaced] = useState(false);
  // v3: the three exploration modes are picked UP FRONT (before revealing).
  // null until the user chooses an orientation for the first reveal.
  const [selectedOrientation, setSelectedOrientation] =
    useState<EdgeInsightMode | null>(null);
  // v3: one-time coach note by the face rail after entering Explore. Dismissed
  // on the first edge click (or on exit). Not per-edge, so it lives outside the
  // per-edge reset effect below.
  const [showEdgeHint, setShowEdgeHint] = useState(false);

  // Fresh reflective slate whenever a different edge (or none) is selected.
  useEffect(() => {
    setEdgeHypothesis("");
    setRevealedHypothesis("");
    setEdgeInsight(null);
    setEdgeInsightMode("analyze");
    setEdgeInsightLoading(false);
    setEdgeInsightError(null);
    setEdgeElementsExpanded(false);
    setSelectedOrientation(null);
    setEdgeDraftPlaced(false);
  }, [selectedEdgeIndex]);

  // Zoom level for explore mode (1.0 = default, can zoom in/out)
  const [exploreZoom, setExploreZoom] = useState(DEFAULT_ZOOM);

  // AI Chatbot state
  const [isGeneralChatActive, setIsGeneralChatActive] = useState(false);
  /** Layer 2: Store enriched chat context instead of just message */
  const [pendingInsightContext, setPendingInsightContext] = useState<EnrichedDiagnostic['chatContext'] | undefined>();
  const [isERDOpen, setIsERDOpen] = useState(false);

  // AI tag suggestion (propose-only) — button lives right of the chat window
  const [suggesting, setSuggesting] = useState(false);
  const [tagSuggestions, setTagSuggestions] = useState<EnrichedSuggestion[] | null>(null);
  const [suggestConsidered, setSuggestConsidered] = useState(0);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);

  const handleSuggestTags = useCallback(async () => {
    if (suggesting) return;
    setSuggesting(true);
    setSuggestNote(null);
    try {
      const res = await requestTagSuggestions();
      if (res.success && res.suggestions.length > 0) {
        setTagSuggestions(res.suggestions);
        setSuggestConsidered(res.considered);
      } else {
        setSuggestNote(
          res.error ||
          (res.considered === 0
            ? "Every element with text is already tagged."
            : "No confident tag suggestions found.")
        );
        setTimeout(() => setSuggestNote(null), 5000);
      }
    } finally {
      setSuggesting(false);
    }
  }, [suggesting]);

  const handleApplyTagSuggestions = useCallback(
    (accepted: Array<{ id: string; tags: HypercubeFaceTag[] }>) => {
      const n = applyTagSuggestions(accepted);
      setTagSuggestions(null);
      setSuggestNote(n > 0 ? `Tagged ${n} element${n !== 1 ? "s" : ""}.` : "No tags applied.");
      setTimeout(() => setSuggestNote(null), 4000);
    },
    []
  );

  // Auto-rotation for overview mode
  const autoRotationRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const sceneRef = useRef<HTMLDivElement>(null);
  const [sceneSize, setSceneSize] = useState({ width: 1440, height: 836 });
  useLayoutEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const measure = () => setSceneSize({ width: scene.clientWidth, height: scene.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);
  const animationRef = useRef<number | null>(null);
  const startRotationRef = useRef({ x: 0, y: 0 });

  // Auto-rotation effect for default mode (when no face selected)
  // Cube slowly auto-rotates in default mode, stops when face is selected or in explore mode
  useEffect(() => {
    // Only auto-rotate when in default mode AND no face is selected
    const shouldAutoRotate =
      !reduceMotion &&
      interactionMode === "default" &&
      focusedFaceIndex === null &&
      !isCoreSelected &&
      !isGeneralChatActive &&
      previewFace === null &&
      !isAnimating;

    if (!shouldAutoRotate) {
      if (autoRotationRef.current) {
        cancelAnimationFrame(autoRotationRef.current);
        autoRotationRef.current = null;
      }
      return;
    }

    const animate = (currentTime: number) => {
      if (lastTimeRef.current === 0) {
        lastTimeRef.current = currentTime;
      }
      const deltaTime = (currentTime - lastTimeRef.current) / 1000;
      lastTimeRef.current = currentTime;

      const current = rotation.get();
      rotation.set({ x: current.x, y: current.y + AUTO_ROTATION_SPEED * deltaTime });

      if (typeof window !== "undefined") {
        autoRotationRef.current = window.requestAnimationFrame(animate);
      }
    };

    if (typeof window !== "undefined") {
      autoRotationRef.current = window.requestAnimationFrame(animate);
    }

    return () => {
      if (autoRotationRef.current && typeof window !== "undefined") {
        window.cancelAnimationFrame(autoRotationRef.current);
      }
      lastTimeRef.current = 0;
    };
  }, [interactionMode, isAnimating, focusedFaceIndex, isCoreSelected, isGeneralChatActive, previewFace, reduceMotion, rotation]);

  // Insights are recomputed whenever the project changes.
  const diagnostics = useMemo(
    () => generateDiagnostics(project, project?.canvasLayout?.elements || []),
    [project],
  );

  // One scoring pass feeds the cube, the rail, the hover card and the overview.
  const faceVisuals = useMemo(() => scoreFaces(project), [project]);

  const faceCompletions = useMemo(() => {
    const intensities = faceVisuals;
    return {
      realityPlanes: intensities.realityPlanes?.completion || 0,
      sensoryDomains: intensities.sensoryDomains?.completion || 0,
      presence: intensities.presence?.completion || 0,
      stateMapping: intensities.stateMapping?.completion || 0,
      traitMapping: intensities.traitMapping?.completion || 0,
      contextAndMeaning: intensities.contextAndMeaning?.completion || 0
    };
  }, [faceVisuals]);

  // Looking at one stage: the four faces that are set per stage show that
  // stage; states and traits belong to the whole experience and stay put.
  const stages: ExperienceFlowStageV2[] = project?.experienceFlowStages || NO_STAGES;
  const [pickedStageId, setSelectedStageId] = useState<string | null>(null);
  const selectedStage = stages.find((s) => s.id === pickedStageId) ?? null;
  const stageFaces = useMemo(
    () => Object.fromEntries(stages.map((s) => [s.id, calculateStageFaces(project, s.id)!])) as Record<string, Record<StageFaceId, StageFace>>,
    [project, stages],
  );
  const activeStageFaces = selectedStage ? stageFaces[selectedStage.id] : null;
  const shownVisuals = useMemo(() => atStage(faceVisuals, activeStageFaces), [activeStageFaces, faceVisuals]);

  // Proposals waiting in the chat. The cube shows the one last touched as if
  // it had been applied, so the choice is made looking at the design.
  const [pendingPreviews, setPendingPreviews] = useState<PendingPreview[]>([]);
  const handlePreviewProposal = useCallback((entryId: string, next: PendingPreview | null) => {
    setPendingPreviews((current) => {
      const rest = current.filter((p) => p.entryId !== entryId);
      return next ? [...rest, next] : rest;
    });
  }, []);
  const pendingPreview = pendingPreviews[pendingPreviews.length - 1];
  const selectedStageId = selectedStage?.id;
  const preview = useMemo(() => {
    if (!pendingPreview || !project) return null;
    const next = previewProposal(project, pendingPreview.proposal, pendingPreview.selectedRowIds);
    const previewStages = Object.fromEntries(
      (next.project.experienceFlowStages || []).map((s) => [s.id, calculateStageFaces(next.project, s.id)!]),
    ) as Record<string, Record<StageFaceId, StageFace>>;
    return {
      project: next.project,
      edits: next.edits,
      stageFaces: previewStages,
      visuals: atStage(scoreFaces(next.project), selectedStageId ? previewStages[selectedStageId] : null),
    };
  }, [pendingPreview, project, selectedStageId]);
  const faceChanges = useMemo(
    () => (preview ? changedFaces(shownVisuals, preview.visuals, preview.edits, stages) : NO_CHANGES),
    [preview, shownVisuals, stages],
  );
  const litFaces = useMemo(() => faceChanges.map((c) => c.faceId), [faceChanges]);

  const handleFaceReference = useCallback((faceId: string) => {
    const faceIndex = CUBE_FACES.findIndex((f) => f.id === faceId);
    if (faceIndex !== -1) {
      selectFace(faceIndex);
    }
  }, []);

  // Animation
  useEffect(() => {
    if (!isAnimating) return;
    if (reduceMotion) {
      rotation.set(targetRotation);
      setIsAnimating(false);
      return;
    }

    startRotationRef.current = rotation.get();
    const startTime =
      typeof performance !== "undefined" ? performance.now() : 0;
    const duration = 1100;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeInOutCubic — graceful acceleration into and settle out of each turn
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;

      const newX =
        startRotationRef.current.x +
        (targetRotation.x - startRotationRef.current.x) * eased;
      const newY =
        startRotationRef.current.y +
        (targetRotation.y - startRotationRef.current.y) * eased;

      rotation.set({ x: newX, y: newY });

      if (progress < 1) {
        if (typeof window !== "undefined") {
          animationRef.current = window.requestAnimationFrame(animate);
        }
      } else {
        // Ensure final rotation exactly matches target to avoid floating-point drift
        rotation.set({ x: targetRotation.x, y: targetRotation.y });
        setIsAnimating(false);
        animationRef.current = null;
      }
    };

    if (typeof window !== "undefined") {
      animationRef.current = window.requestAnimationFrame(animate);
    }

    return () => {
      if (animationRef.current && typeof window !== "undefined") {
        window.cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isAnimating, targetRotation, reduceMotion, rotation]);

  // Shortest way round from `cur` to an equivalent angle of `target` (the
  // auto-rotation accumulates far past 360, so a plain tween would spin back).
  const nearestAngle = (cur: number, target: number) =>
    cur + ((((target - cur) % 360) + 540) % 360) - 180;

  // Hover a face button: turn the cube to that face. Leave: ease back to the
  // resting tilt and let the slow auto-rotation resume. Ignored once a chat
  // or Explore is open (selectFace owns the rotation then).
  const previewFaceHover = useCallback((index: number | null) => {
    if (!isDefaultViewRef.current) return;
    setPreviewFace(index);
    const cur = rotation.get();
    const base = index === null ? REST_ROTATION : getRotationForFace(index);
    setTargetRotation({ x: base.x, y: nearestAngle(cur.y, base.y) });
    setIsAnimating(true);
  }, []);

  const selectFace = useCallback((index: number) => {
    const face = CUBE_FACES[index];
    if (!face) return;
    setPreviewFace(null);

    // Set focused face and clear core/general chat
    setFocusedFaceIndex(index);
    setIsCoreSelected(false);
    setIsGeneralChatActive(false);

    // Rotate cube to bring selected face to FRONT
    const targetRot = getRotationForFace(index);

    setTargetRotation({ x: targetRot.x, y: nearestAngle(rotation.get().y, targetRot.y) });
    setIsAnimating(true);
  }, []);

  const focusCore = useCallback(() => {
    // Stay in default mode, show core panel
    // DO NOT call onCoreClick here - that opens the sidebar
    // Sidebar should only open via "Configure" button or double-click
    setFocusedFaceIndex(null);
    setIsCoreSelected(true);
    setIsGeneralChatActive(false);
    setIsAnimating(true);
    setTargetRotation(REST_ROTATION);
  }, []);

  const returnToDefault = useCallback(() => {
    // Clear selection, return to auto-rotating cube
    setInteractionMode("default");
    setFocusedFaceIndex(null);
    setIsCoreSelected(false);
    setIsGeneralChatActive(false);
    setIsAnimating(true);
    setTargetRotation(REST_ROTATION);
  }, []);

  // Turn the cube to a face the proposal would change, unless the one in front
  // already is. Once it is settled, linger on the result, then turn back.
  const firstLit = litFaces.length === 0 || (focusedFaceIndex !== null && litFaces.includes(CUBE_FACES[focusedFaceIndex].id)) ? null : litFaces[0];
  const turnedForPreviewRef = useRef(false);
  useEffect(() => {
    const turnTo = (index: number | null) => {
      const target = index === null ? REST_ROTATION : getRotationForFace(index);
      setTargetRotation({ x: target.x, y: nearestAngle(rotation.get().y, target.y) });
      setIsAnimating(true);
    };
    if (firstLit) {
      turnedForPreviewRef.current = true;
      turnTo(CUBE_FACES.findIndex((f) => f.id === firstLit));
      return;
    }
    if (!turnedForPreviewRef.current) return;
    turnedForPreviewRef.current = false;
    // Closing the chat already sends the cube back to rest.
    if (interactionMode !== "default" || (focusedFaceIndex === null && !isCoreSelected && !isGeneralChatActive)) return;
    const timer = setTimeout(() => turnTo(focusedFaceIndex), SHOW_CHANGE_MS);
    return () => clearTimeout(timer);
  }, [firstLit, focusedFaceIndex, isCoreSelected, isGeneralChatActive, interactionMode, rotation]);

  // Get the current chat key (face id, 'core', or 'general')
  const currentChatKey = useMemo(() => {
    if (isGeneralChatActive) return "general";
    if (isCoreSelected) return "core";
    if (focusedFaceIndex !== null) return CUBE_FACES[focusedFaceIndex].id;
    return null;
  }, [isGeneralChatActive, isCoreSelected, focusedFaceIndex]);

  // Layer 2: Handle insight click from diagnostic panel - populate chat with enriched context
  const handleInsightClick = useCallback((chatContext: EnrichedDiagnostic['chatContext']) => {
    setPendingInsightContext(chatContext);
  }, []);

  // Open general AI chat
  const openGeneralChat = useCallback(() => {
    setFocusedFaceIndex(null);
    setIsCoreSelected(false);
    setIsGeneralChatActive(true);
  }, []);

  // The assistant's view of where the designer is looking.
  const focusFaceId = focusedFaceIndex !== null ? CUBE_FACES[focusedFaceIndex].id : undefined;
  const focusStageId = selectedStage?.id;
  const focusStageName = selectedStage?.name;
  const assistantOps = useMemo(() => {
    const focus: AssistantFocus = {
      surface: "map",
      ...(focusFaceId ? { faceId: focusFaceId } : {}),
      ...(focusStageId ? { stage: { id: focusStageId, name: focusStageName || "Stage" } } : {}),
    };
    return { selectedElementIds: NO_SELECTION, focus };
  }, [focusFaceId, focusStageId, focusStageName]);

  // Insight buttons: a proposal from the assistant, or a task in Plan.
  const { syncAddElement } = useCollaborationContext();
  const [changeRequest, setChangeRequest] = useState<AssistantChangeRequest | undefined>();
  const handleFixInsight = useCallback((diagnostic: EnrichedDiagnostic) => {
    // Insights read the whole experience, so the fix does too.
    setSelectedStageId(null);
    const faceIndex = CUBE_FACES.findIndex((f) => f.id === insightFace(diagnostic));
    if (faceIndex !== -1) selectFace(faceIndex);
    else openGeneralChat();
    setChangeRequest({ id: uuidv4(), label: `${fixLabel(diagnostic)}: ${diagnostic.message}`, instruction: fixInstruction(diagnostic) });
  }, [selectFace, openGeneralChat]);
  const handleAddInsightTask = useCallback((diagnostic: EnrichedDiagnostic) => {
    void createTasksFromAI([insightTask(diagnostic)], { chatMessageId: "map-insight", sourceInsightId: diagnostic.id }, syncAddElement);
  }, [syncAddElement]);
  // Read from the tasks themselves, so the card still knows after a reload or
  // when a teammate added it, and offers the button again once it is done.
  const taskedInsightIds = useMemo(() => {
    const ids = new Set<string>();
    for (const el of project?.canvasLayout?.elements || []) {
      const meta = el.taskMetadata;
      const source = meta?.customProperties?.source;
      if (typeof source !== "string" || meta.isArchived || meta.status === "completed") continue;
      try {
        const id = JSON.parse(source).sourceInsightId;
        if (typeof id === "string") ids.add(id);
      } catch {
        // Not provenance this view wrote.
      }
    }
    return ids;
  }, [project]);

  // Handle question chip click - send question to chat with diagnostic context
  const handleSendQuestionToChat = useCallback((question: string, diagnostic: EnrichedDiagnostic) => {
    // First, ensure the appropriate chat is open
    if (diagnostic.relatedFaces.length > 0) {
      const primaryFace = diagnostic.relatedFaces[0];
      const faceIndex = CUBE_FACES.findIndex(f => f.id === primaryFace);
      if (faceIndex !== -1) {
        selectFace(faceIndex);
      }
    } else {
      // Open general chat if no specific face
      openGeneralChat();
    }

    // Create a modified context that shows only the question to the user
    // but provides the full diagnostic context to the AI
    setPendingInsightContext({
      issueSummary: diagnostic.chatContext.issueSummary,
      dataPoints: diagnostic.chatContext.dataPoints,
      suggestedQuestions: [question], // Only the clicked question
      relatedFaceIds: diagnostic.chatContext.relatedFaceIds,
      // Flag to indicate this is a direct question, not the full diagnostic
      userQuestion: question
    });
  }, [selectFace, openGeneralChat]);

  // Generate contextual questions using AI
  const handleGenerateQuestions = useCallback(async (): Promise<string[]> => {
    // Build comprehensive context from the entire project
    const intensities = calculateFaceIntensities(project, project?.canvasLayout?.elements || []);
    const elements = project?.canvasLayout?.elements || [];

    // Create a rich context description
    const contextParts = [
      `Project: ${project.title || 'Untitled Experience'}`,
      `\nCurrent State:`,
      `- ${elements.length} canvas elements`,
      `- ${elements.filter((e: CanvasElement) => !isFaceWindow(e) && e.hypercubeTags?.length).length} tagged elements`,
      `- ${Object.values(intensities).filter((i: any) => i.completion > 0.25).length}/6 active faces`,
    ];

    // Add face-specific context
    Object.entries(intensities).forEach(([faceKey, intensity]) => {
      if (intensity.completion > 0.1) {
        const faceName = getFaceName(faceKey);
        contextParts.push(
          `\n${faceName}: ${Math.round(intensity.completion * 100)}% complete, ${intensity.elementCount} elements`
        );
      }
    });

    // Add experience framing context
    if (project.intentionCore) {
      contextParts.push(`\nIntention: ${project.intentionCore}`);
    }
    if (project.desiredChange) {
      contextParts.push(`\nDesired Change: ${project.desiredChange}`);
    }

    const contextDescription = contextParts.join('');

    // This would call the AI API - for now, return mock questions
    // In production, this would use the AI chat service
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          "How can I strengthen the connection between my intention core and the canvas elements?",
          "What aspects of sensory experience am I overlooking in my current design?",
          "How do the reality planes I've defined relate to the desired change?",
          "What patterns emerge when I look at all my tagged elements together?",
          "How can I make the user's journey through this experience more coherent?"
        ]);
      }, 1000);
    });
  }, [project]);

  // Handle generated question click
  const handleGeneratedQuestionClick = useCallback((question: string) => {
    // Open general chat and set the question
    openGeneralChat();
    setPendingInsightContext({
      issueSummary: "User generated contextual question",
      dataPoints: {},
      suggestedQuestions: [question],
      relatedFaceIds: [],
      userQuestion: question
    } as any); // Cast to any since we're adding userQuestion field
  }, [openGeneralChat]);

  // Geometric Resonance: from a zero-resonance edge, open the Wizard chat
  // pre-seeded with a bridge question naming both faces. Reuses the same
  // insightContext/openGeneralChat mechanism the diagnostic questions use —
  // NO new AI route. Switches to default mode because the chat only mounts there.
  const openBridgeChat = useCallback(
    (faceA: number, faceB: number) => {
      const a = CUBE_FACES[faceA];
      const b = CUBE_FACES[faceB];
      if (!a || !b) return;
      const question = `Nothing connects ${a.label} to ${b.label} yet. Suggest a bridge — a single element or idea that ties ${a.label} (${a.semanticRole.toLowerCase()}) to ${b.label} (${b.semanticRole.toLowerCase()}) together in this experience.`;
      setSelectedEdgeIndex(null);
      setInteractionMode("default");
      openGeneralChat();
      setPendingInsightContext({
        issueSummary: `No elements bridge ${a.label} and ${b.label}.`,
        dataPoints: {},
        suggestedQuestions: [question],
        relatedFaceIds: [a.id, b.id],
        userQuestion: question,
      } as EnrichedDiagnostic["chatContext"]);
    },
    [openGeneralChat],
  );

  // v3: a question from the edge analysis opens the Wizard chat pre-seeded with
  // that question (same openGeneralChat + pendingInsightContext hand-off the
  // bridge button uses). No new AI route; the chat only mounts in default mode.
  const openQuestionInChat = useCallback(
    (question: string, faceA: number, faceB: number) => {
      const a = CUBE_FACES[faceA];
      const b = CUBE_FACES[faceB];
      if (!a || !b) return;
      setSelectedEdgeIndex(null);
      setInteractionMode("default");
      openGeneralChat();
      setPendingInsightContext({
        issueSummary: `Exploring the relationship between ${a.label} and ${b.label}.`,
        dataPoints: {},
        suggestedQuestions: [question],
        relatedFaceIds: [a.id, b.id],
        userQuestion: question,
      } as EnrichedDiagnostic["chatContext"]);
    },
    [openGeneralChat],
  );

  // v3: "Place on canvas" — turn the edge analysis into a single note card,
  // tagged with BOTH faces, sent to the canvas Inbox (inInbox: true) exactly
  // like the AI chat's place-on-canvas flow. Uses the store's batched
  // (freeze-proof) addCanvasElements path. No viewport positioning and no
  // fit-bounds: the user is in the Map view, so the card waits in the Inbox
  // for them to place it when they return to the canvas. No AI call.
  const placeEdgeAnalysisInInbox = useCallback(
    (faceA: number, faceB: number, insight: EdgeInsight) => {
      const a = CUBE_FACES[faceA];
      const b = CUBE_FACES[faceB];
      if (!a || !b) return;
      const store = useCXDStore.getState();
      const proj = store.getCurrentProject();
      if (!proj) return;

      const tagA = SECTION_TO_TAG[a.id];
      const tagB = SECTION_TO_TAG[b.id];
      const tags = Array.from(new Set([tagA, tagB].filter(Boolean)));

      // Build a compact HTML body (same rich-note shape as note-creation-service).
      const esc = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const parts: string[] = [];
      if (insight.keyObservations.length > 0) {
        parts.push("<p><strong>Observations</strong></p>");
        parts.push(
          "<ul>" +
            insight.keyObservations.map((o) => `<li>${esc(o)}</li>`).join("") +
            "</ul>",
        );
      }
      if (insight.tension) {
        parts.push("<p><strong>Tension</strong></p>");
        parts.push(`<p>${esc(insight.tension)}</p>`);
      }
      const noteBody = parts.join("");

      // Inbox item — position is irrelevant until the user drops it on the
      // canvas, so x/y are 0 and width/height match a regular note.
      const card: FreeformElement = {
        id: uuidv4(),
        type: "freeform",
        cardType: "note",
        noteTitle: `${a.label} ↔ ${b.label}`,
        noteBody,
        content: "",
        x: 0,
        y: 0,
        width: 300,
        height: 300,
        zIndex: Date.now() + Math.random(),
        emoji: "🔗",
        hypercubeTags: tags,
        inInbox: true,
        style: {
          bgColor:
            "linear-gradient(135deg, #2A0A3D 0%, #4B1B6B 50%, #0B2C5A 100%)",
          textColor: "#ffffff",
        },
      };

      store.addCanvasElements([card]);
      setEdgeDraftPlaced(true);
      setTimeout(() => setEdgeDraftPlaced(false), 2500);
    },
    [],
  );

  function getFaceName(faceKey: string): string {
    const names: Record<string, string> = {
      realityPlanes: "Reality Planes",
      sensoryDomains: "Sensory Domains",
      presence: "Presence",
      stateMapping: "State Mapping",
      traitMapping: "Trait Mapping",
      contextAndMeaning: "Meaning Architecture"
    };
    return names[faceKey] || faceKey;
  }

  // Navigate to a face by faceKey (used by history panel)
  const navigateToFace = useCallback((targetFaceKey: string, e?: React.MouseEvent) => {
    if (targetFaceKey === "general") {
      openGeneralChat();
      return;
    }
    if (targetFaceKey === "core") {
      focusCore();
      return;
    }
    const faceIndex = CUBE_FACES.findIndex((f) => f.id === targetFaceKey);
    if (faceIndex !== -1) {
      selectFace(faceIndex);
    }
  }, [openGeneralChat, focusCore, selectFace]);

  const enterExploreMode = useCallback(() => {
    // Explicit toggle to explore mode
    setInteractionMode("explore");
    // Clear face selection when entering explore
    setFocusedFaceIndex(null);
    setIsCoreSelected(false);
    setIsGeneralChatActive(false);
    setSelectedEdgeIndex(null);
    // Auto-expand the cube to fill most of the central area (animated via the
    // SVG scale transition) so the user sees it can be manipulated.
    setExploreZoom(EXPLORE_INITIAL_ZOOM);
    // Surface the one-time "click each edge" coaching note.
    setShowEdgeHint(true);
  }, []);

  const exitExploreMode = useCallback(() => {
    // Exit explore mode, return to default orientation
    setInteractionMode("default");
    setIsAnimating(true);
    setTargetRotation(REST_ROTATION);
    setExploreZoom(1.0); // Restore zoom when exiting explore mode
    setSelectedEdgeIndex(null); // close any open edge-resonance panel
    setShowEdgeHint(false);
  }, []);

  // Wheel handler for zoom in explore mode
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (interactionMode !== "explore") return;

      e.preventDefault();
      const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
      setExploreZoom((prev) =>
        Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev + zoomDelta)),
      );
    },
    [interactionMode],
  );

  // Arrow navigation - rotates cube 90 degrees in the specified direction
  // These are TRUE rotations that change which face is front
  const rotateLeft = useCallback(() => {
    // Rotate cube 90 degrees around Y axis (clockwise from above)
    // This brings the RIGHT face to FRONT
    const currentX = targetRotation.x;
    const currentY = targetRotation.y;
    const newY = Math.round(currentY / 90) * 90 + 90;
    setTargetRotation({ x: currentX, y: newY });
    setIsAnimating(true);
    const newFrontFace = getFrontFaceFromRotation(currentX, newY);
    setFocusedFaceIndex(newFrontFace);
    setIsCoreSelected(false);
  }, [targetRotation]);

  const rotateRight = useCallback(() => {
    // Rotate cube 90 degrees around Y axis (counter-clockwise from above)
    // This brings the LEFT face to FRONT
    const currentX = targetRotation.x;
    const currentY = targetRotation.y;
    const newY = Math.round(currentY / 90) * 90 - 90;
    setTargetRotation({ x: currentX, y: newY });
    setIsAnimating(true);
    const newFrontFace = getFrontFaceFromRotation(currentX, newY);
    setFocusedFaceIndex(newFrontFace);
    setIsCoreSelected(false);
  }, [targetRotation]);

  const rotateUp = useCallback(() => {
    // Rotate cube 90 degrees around X axis
    // This brings the BOTTOM face to FRONT
    const currentX = targetRotation.x;
    const currentY = targetRotation.y;
    const newX = Math.round(currentX / 90) * 90 + 90;
    setTargetRotation({ x: newX, y: currentY });
    setIsAnimating(true);
    const newFrontFace = getFrontFaceFromRotation(newX, currentY);
    setFocusedFaceIndex(newFrontFace);
    setIsCoreSelected(false);
  }, [targetRotation]);

  const rotateDown = useCallback(() => {
    // Rotate cube 90 degrees around X axis (opposite)
    // This brings the TOP face to FRONT
    const currentX = targetRotation.x;
    const currentY = targetRotation.y;
    const newX = Math.round(currentX / 90) * 90 - 90;
    setTargetRotation({ x: newX, y: currentY });
    setIsAnimating(true);
    const newFrontFace = getFrontFaceFromRotation(newX, currentY);
    setFocusedFaceIndex(newFrontFace);
    setIsCoreSelected(false);
  }, [targetRotation]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Only allow dragging in explore mode - cube is NOT interactive in default mode
      if (interactionMode !== "explore") return;
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (target.closest(".hypercube-ui-panel")) return;

      setMouseDownPos({ x: e.clientX, y: e.clientY });
      setDragStart({ x: e.clientX, y: e.clientY });
      setHasDragged(false);
    },
    [interactionMode],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // Only allow rotation in explore mode
      if (interactionMode !== "explore") return;
      if (!mouseDownPos) return;

      const deltaX = e.clientX - dragStart.x;
      const deltaY = e.clientY - dragStart.y;
      const totalDeltaX = e.clientX - mouseDownPos.x;
      const totalDeltaY = e.clientY - mouseDownPos.y;
      const totalDistance = Math.sqrt(
        totalDeltaX * totalDeltaX + totalDeltaY * totalDeltaY,
      );

      if (totalDistance > DRAG_THRESHOLD) {
        if (!hasDragged) {
          setHasDragged(true);
          setIsDragging(true);
        }

        const sensitivity = 0.4;
        const newX = clampRotationX(rotation.get().x - deltaY * sensitivity);
        const newY = rotation.get().y + deltaX * sensitivity;

        rotation.set({ x: newX, y: newY });
        setTargetRotation({ x: newX, y: newY });
        setDragStart({ x: e.clientX, y: e.clientY });
      }
    },
    [interactionMode, mouseDownPos, dragStart, rotation, hasDragged],
  );

  const handleMouseUp = useCallback(() => {
    setMouseDownPos(null);
    setIsDragging(false);
    setTimeout(() => setHasDragged(false), 50);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.contentEditable === "true"
      ) {
        return;
      }

      if (e.key >= "1" && e.key <= "6") {
        e.preventDefault();
        selectFace(parseInt(e.key) - 1);
        return;
      }

      if (e.key === "0") {
        e.preventDefault();
        focusCore();
        return;
      }

      if (e.key === "Escape") {
        if (interactionMode === "explore") {
          // Exit explore mode, return to default orientation
          exitExploreMode();
        } else if (selectedStar) {
          setSelectedStar(null);
          setReflecting(false);
        } else if (focusedFaceIndex !== null || isCoreSelected) {
          // Clear selection in default mode
          returnToDefault();
        }
        return;
      }
    };

    // Guard for SSR / environments without window
    if (typeof window === "undefined") return;

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    selectFace,
    focusCore,
    interactionMode,
    returnToDefault,
    exitExploreMode,
    focusedFaceIndex,
    isCoreSelected,
    selectedStar,
  ]);

  const getTaggedElementsForFace = useMemo(() => {
    const allElements = project?.canvasLayout?.elements || [];
    // Prebuilt id→element index so container-tag inheritance is O(1) per lookup:
    // a tagged container surfaces its (untagged) children under the face.
    const byId = new Map<string, CanvasElement>(
      allElements.map((el: CanvasElement) => [el.id, el] as [string, CanvasElement]),
    );
    return (faceTag: HypercubeFaceTag) => {
      return allElements.filter((el: CanvasElement) =>
        elementMatchesFace(el, faceTag, byId),
      );
    };
  }, [project?.canvasLayout?.elements]);

  // ─── Geometric Resonance ──────────────────────────────────────────────
  // Each of the 12 cube edges is the relationship between its two adjacent
  // faces. resonance = elements whose EFFECTIVE tags (own + inherited from any
  // ancestor container, so container contents count through their parent)
  // include BOTH faces' tags. Same element pool the face views use (all canvas
  // elements incl. board nodes). Memoized on the element list, NOT per frame —
  // effective tag sets are computed once, then reused across all 12 edges.
  const resonance = useMemo(() => {
    const allElements: CanvasElement[] = project?.canvasLayout?.elements || [];
    const byId = new Map<string, CanvasElement>(
      allElements.map((el) => [el.id, el] as [string, CanvasElement]),
    );
    // One effective-tag Set per element (walks container inheritance once).
    const effTags = allElements.map(
      (el) => new Set<HypercubeFaceTag>(getEffectiveHypercubeTags(el, byId)),
    );
    // How many elements sit on each face (drives the "unexamined" dashed hint).
    const faceCount = CUBE_FACES.map((face) => {
      const tag = SECTION_TO_TAG[face.id];
      return effTags.reduce((n, t) => (t.has(tag) ? n + 1 : n), 0);
    });

    const edges = EDGE_ADJACENT_FACES.map(([faceA, faceB]) => {
      const tagA = SECTION_TO_TAG[CUBE_FACES[faceA].id];
      const tagB = SECTION_TO_TAG[CUBE_FACES[faceB].id];
      const shared: CanvasElement[] = [];
      allElements.forEach((el, i) => {
        const t = effTags[i];
        if (t.has(tagA) && t.has(tagB)) shared.push(el);
      });
      return {
        faceA,
        faceB,
        count: shared.length,
        shared,
        aCount: faceCount[faceA],
        bCount: faceCount[faceB],
        bothNonEmpty: faceCount[faceA] > 0 && faceCount[faceB] > 0,
        hue: blendHue(CUBE_FACES[faceA].tint.hue, CUBE_FACES[faceB].tint.hue),
      };
    });

    const maxCount = edges.reduce((m, e) => Math.max(m, e.count), 0);
    return { edges, maxCount };
  }, [project?.canvasLayout?.elements]);

  // Edge Resonance: select an edge and swing the cube so that edge is centered
  // toward the viewer (both faces angled like an opened book). Targets are
  // normalized to the nearest coterminal angle so the turn never exceeds 180°.
  const selectEdge = useCallback(
    (idx: number) => {
      // First edge click dismisses the coaching note.
      setShowEdgeHint(false);
      if (selectedEdgeIndex === idx) {
        setSelectedEdgeIndex(null);
        return;
      }
      setSelectedEdgeIndex(idx);
      const rot = getRotationForEdge(idx);
      const current = rotation.get();
      setTargetRotation({
        x: current.x + normalizeAngle(rot.x - current.x),
        y: current.y + normalizeAngle(rot.y - current.y),
      });
      setIsAnimating(true);
    },
    [selectedEdgeIndex, rotation],
  );

  // Call /api/ai/edge-insight for the open edge. The user's hypothesis (if
  // written) rides along in every mode and is echoed back in the results.
  const runEdgeInsight = useCallback(
    async (mode: EdgeInsightMode) => {
      const edge = selectedEdgeIndex !== null ? resonance.edges[selectedEdgeIndex] : null;
      if (!edge || edgeInsightLoading) return;
      setEdgeInsightLoading(true);
      setEdgeInsightError(null);
      setEdgeInsightMode(mode);
      try {
        const res = await requestEdgeInsight({
          faceA: CUBE_FACES[edge.faceA].label,
          faceB: CUBE_FACES[edge.faceB].label,
          aCount: edge.aCount,
          bCount: edge.bCount,
          shared: edge.shared,
          hypothesis: edgeHypothesis.trim() || undefined,
          mode,
        });
        if (res.success && res.insight) {
          setEdgeInsight(res.insight);
          setRevealedHypothesis(edgeHypothesis.trim());
        } else {
          setEdgeInsightError(res.error || "Analysis failed. Try again.");
        }
      } finally {
        setEdgeInsightLoading(false);
      }
    },
    [selectedEdgeIndex, resonance.edges, edgeHypothesis, edgeInsightLoading],
  );

  const focusedFace =
    focusedFaceIndex !== null ? CUBE_FACES[focusedFaceIndex] : null;
  // Geometric Resonance: the edge whose panel is open (null-safe index access).
  const selectedEdge =
    selectedEdgeIndex !== null ? resonance.edges[selectedEdgeIndex] : null;
  const chatAccentHue = focusedFace?.tint.hue ?? (isCoreSelected ? 195 : 220);
  const focusedFaceTag = focusedFace ? SECTION_TO_TAG[focusedFace.id] : null;
  const coreFaceTag: HypercubeFaceTag = "Core";
  const activeFaceTag = focusedFaceTag ?? (isCoreSelected ? coreFaceTag : null);
  const focusedTaggedElements = focusedFaceTag
    ? getTaggedElementsForFace(focusedFaceTag)
    : [];
  const coreTaggedElements = isCoreSelected
    ? getTaggedElementsForFace(coreFaceTag)
    : [];
  const activeTaggedElements = focusedFaceTag ? focusedTaggedElements : coreTaggedElements;

  // Generate rich previews for tagged elements
  const focusedElementPreviews = useMemo(() => {
    return activeTaggedElements.map((el: any) =>
      getElementPreview(el, project),
    );
  }, [activeTaggedElements, project]);

  useEffect(() => {
    if ((!focusedFace && !isCoreSelected) || focusedElementPreviews.length === 0) {
      setIsTaggedListOpen(false);
    }
  }, [focusedFace, isCoreSelected, focusedElementPreviews.length]);

  // Generate face summary
  const faceSummary = useMemo(() => {
    if (!focusedFace) return "";
    return generateFaceSummary(focusedFace, project, focusedTaggedElements);
  }, [focusedFace, project, focusedTaggedElements]);

  const isDefaultView =
    interactionMode === "default" && focusedFaceIndex === null && !isCoreSelected && !isGeneralChatActive;
  const isDefaultViewRef = useRef(isDefaultView);
  isDefaultViewRef.current = isDefaultView;

  // The insights drawer and chat open with the click; the cube docks behind them.
  const hasSelection = focusedFaceIndex !== null || isCoreSelected || isGeneralChatActive;

  const layout = useMemo(() => workLayout(sceneSize.width, sceneSize.height, isPanelOpen), [sceneSize, isPanelOpen]);
  const isWorking = hasSelection && interactionMode === "default";

  const cubePosition = useMemo(() => {
    // Beside the chat: as large as the space between the rail and the chat allows.
    if (isWorking) {
      if (!layout.roomy) return { scale: 0.4, x: "calc(100% - 180px)", y: "140px" };
      // At its resting tilt the cube is wider corner to corner than a face seen straight on.
      const faceOn = focusedFaceIndex !== null || firstLit !== null;
      return faceOn ? layout.cube : { ...layout.cube, scale: Math.round(layout.cube.scale * 72) / 100 };
    }
    const scale = interactionMode === "explore" ? 0.85 * exploreZoom : defaultCubeScale(sceneSize.height);
    return { scale, x: "50%", y: "50%" };
  }, [isWorking, layout, focusedFaceIndex, firstLit, interactionMode, exploreZoom, sceneSize.height]);

  // What the design is made of, in 3D. The drawn cube is complete without it, so it
  // arrives when it is ready and leaves if the device can't keep up.
  const [LivingFace, setLivingFace] = useState<React.ComponentType<LivingFaceProps> | null>(null);
  useEffect(() => {
    if (livingFaceRuledOut) return;
    let wanted = true;
    import("./living-face/living-face").then((m) => wanted && setLivingFace(() => m.default)).catch(() => {});
    return () => {
      wanted = false;
    };
  }, []);
  const dropLivingFace = useCallback(() => {
    livingFaceRuledOut = true;
    setLivingFace(null);
  }, []);
  const [assistantWorking, setAssistantWorking] = useState(false);
  // Inside the open face, or the one a proposal has turned to; otherwise the whole cube.
  const insideFace = !isWorking || !layout.roomy ? null : firstLit ? CUBE_FACES.findIndex((f) => f.id === firstLit) : focusedFaceIndex;
  const constellation = useMemo(
    () => (project ? buildConstellation(project, { face: insideFace, proposed: preview?.project, stageId: selectedStageId }) : null),
    [project, preview, insideFace, selectedStageId],
  );
  const workingOn = useMemo(() => (focusedFaceIndex !== null ? [focusedFaceIndex] : ALL_FACES), [focusedFaceIndex]);
  useEffect(() => {
    setSelectedStar(null);
    setPointedStar(null);
    setShowLoose(false);
    setReflecting(false);
    setListQuery("");
  }, [insideFace, currentChatKey]);
  // Selected things can be deleted, or folded away, while they are selected.
  const selected = useMemo(() => (LivingFace && constellation && selectedStar && focusOn(constellation, selectedStar) ? selectedStar : null), [LivingFace, constellation, selectedStar]);
  // A card folded into its container is pointed at there.
  const pointed = isTaggedListOpen && !selected && pointedStar
    ? constellation?.stars.find((s) => s.id === pointedStar || s.holds.some((h) => h.id === pointedStar))?.id
    : undefined;
  const openElement = (id: string) => {
    const element = project?.canvasLayout?.elements?.find((el: CanvasElement) => el.id === id);
    if (element && onPreviewElement) onPreviewElement(element);
    else onNavigateToElement?.(id);
  };
  const openStar = (star: Star) => {
    if (star.kind === "element") openElement(star.id);
    else if (star.id === CORE_ID) onCoreClick();
    else onSelectSection(CUBE_FACES[star.face].id);
  };
  const [draft, setDraft] = useState<(AssistantDraft & { id: string }) | undefined>();
  const askStar = (star: Star) => setDraft({ id: uuidv4(), ...askAboutStar(star, project?.canvasLayout?.elements || []) });
  const askLink = (link: StarLink) => setDraft({ id: uuidv4(), ...askAboutLink(link, constellation!.stars, project?.canvasLayout?.elements || []) });
  const { access: canvasAccess } = useCanvasPermissions(project?.id ?? null);
  const canReflect = canvasAccess?.canEdit ?? true;
  const core = project ? coreText(project) : "";
  const toReflect = constellation?.toReflect ?? [];
  const reflectOn = (id: string) => {
    setShowLoose(false);
    // Without a core there is nothing to connect to yet.
    if (!core) {
      onCoreClick();
      return;
    }
    setSelectedStar(id);
    setReflecting(true);
  };
  const reflectStar = reflecting ? constellation?.stars.find((s) => s.id === selectedStar && s.kind === "element") : undefined;
  const selectStar = (id: string | null) => {
    setReflecting(false);
    setSelectedStar(id);
  };
  const keepWhy = (id: string, why: string) =>
    useCXDStore.getState().updateCanvasElement(id, { coreLink: { why, core, at: new Date().toISOString() } });
  const listed = listQuery.trim()
    ? focusedElementPreviews.filter((p: ElementPreview) => p.title.toLowerCase().includes(listQuery.trim().toLowerCase()))
    : focusedElementPreviews;

  // One suggestion for where to start, shown while nothing is open.
  const projectId = project?.id;
  const step = useMemo(
    () => (isDefaultView && project ? nextStep(project, diagnostics, faceCompletions, loadDismissedInsights(projectId)) : null),
    [isDefaultView, project, diagnostics, faceCompletions, projectId],
  );
  const workOnStep = () => {
    if (!step) return;
    if (!step.ask) {
      enterExploreMode();
      return;
    }
    setSelectedStageId(step.stageId ?? null);
    const faceIndex = CUBE_FACES.findIndex((f) => f.id === step.faceId);
    if (faceIndex !== -1) selectFace(faceIndex);
    else openGeneralChat();
    setPendingInsightContext({ issueSummary: step.text, dataPoints: {}, suggestedQuestions: [step.ask], relatedFaceIds: [], userQuestion: step.ask } as EnrichedDiagnostic["chatContext"]);
  };

  // Keep directional arrows aligned with the projected minimap cube center.
  const minimapVisualCenterOffset = useMemo(() => {
    if (
      interactionMode !== "default" ||
      (focusedFaceIndex === null && !isCoreSelected)
    ) {
      return { x: 0, y: 0 };
    }

    // Measured where the cube settles, so the arrows don't track every frame.
    const corners = projectCorners(OUTER_SIZE, targetRotation);
    const centroid = corners.reduce(
      (acc, corner) => ({ x: acc.x + corner.x, y: acc.y + corner.y }),
      { x: 0, y: 0 },
    );
    const centerX = centroid.x / corners.length;
    const centerY = centroid.y / corners.length;

    return {
      x: (centerX - 400) * cubePosition.scale,
      y: (centerY - 400) * cubePosition.scale,
    };
  }, [
    interactionMode,
    focusedFaceIndex,
    isCoreSelected,
    targetRotation,
    cubePosition.scale,
  ]);

  // Default view = nothing selected and not exploring: the cube is large and
  // centred, the face rail hugs it, and the two primary actions sit above it.
  // Opening any chat (or Explore) docks them back into the rail.
  const renderGeneralButton = (pill: boolean) => (
    <button
            data-tour-id="map-cyberdelic-tab"
            onClick={(e) => {
              e.stopPropagation();
              if (hasDragged) return;
              openGeneralChat();
            }}
            className={cn(
              "group relative flex items-center h-12 rounded-full border transition-all duration-300",
              isGeneralChatActive && "z-10",
              !isGeneralChatActive && focusedFaceIndex !== null && "opacity-50",
              "hover:opacity-100 hover:z-10",
            )}
            style={{
              background: "linear-gradient(135deg, hsl(220 30% 12%) 0%, hsl(220 25% 8%) 50%, hsl(220 20% 5%) 100%)",
              borderColor: isGeneralChatActive
                ? "hsl(220 60% 60%)"
                : "hsl(220 20% 25%)",
              boxShadow: isGeneralChatActive
                ? "0 0 25px hsl(220 60% 60% / 0.5), 0 0 50px hsl(220 60% 60% / 0.25), inset 0 1px 1px hsl(220 60% 60% / 0.2)"
                : "inset 0 1px 1px hsl(220 20% 20% / 0.3)",
            }}
            title="Cyberdelic Assistant"
          >
            <span className="w-12 h-12 shrink-0 flex items-center justify-center">
              <NextImage
                src="/images/CXD Logo 2.png"
                alt="AI"
                width={28}
                height={28}
                className={cn(
                  "w-7 h-7 object-contain transition-all duration-300",
                  isGeneralChatActive ? "opacity-100" : "opacity-85",
                )}
              />
            </span>
            <span
              className={cn(
                "overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-out",
                pill
                  ? "max-w-[240px] pr-4 opacity-100"
                  : "max-w-0 opacity-0 group-hover:max-w-[160px] group-hover:pr-4 group-hover:opacity-100",
              )}
              style={{ color: "hsl(220 60% 72%)" }}
            >
              {pill ? "Cyberdelic Assistant" : "Assistant"}
            </span>
          </button>
  );
  const renderExploreButton = (pill: boolean) => (
    <button
              onClick={enterExploreMode}
              className="group relative flex items-center h-12 rounded-full border transition-all duration-300 hover:z-10"
              style={{
                background:
                  "linear-gradient(135deg, hsl(35 40% 12%) 0%, hsl(35 35% 8%) 50%, hsl(35 30% 5%) 100%)",
                borderColor: "hsl(35 40% 25%)",
                boxShadow: "inset 0 1px 1px hsl(35 40% 20% / 0.3)",
              }}
              title="Enter Edge Resonance to rotate the cube and explore face relationships"
            >
              <span className="w-12 h-12 shrink-0 flex items-center justify-center">
                <Compass className="w-5 h-5 text-amber-400/70 group-hover:text-amber-300 transition-all duration-300 group-hover:scale-110" />
              </span>
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-out",
                  pill
                    ? "max-w-[220px] pr-4 opacity-100 text-amber-300"
                    : "max-w-0 opacity-0 group-hover:max-w-[220px] group-hover:pr-4 group-hover:opacity-100 text-amber-400/70 group-hover:text-amber-300",
                )}
                style={{
                  textShadow: "0 0 10px hsl(35 60% 50% / 0.5)",
                }}
              >
                {pill ? "Explore" : "Edge Resonance"}
              </span>
            </button>
  );

  // Dynamic background based on canvas background preference
  const canvasBackground = project?.canvasBackground || 'radial-gradient(circle at center, #1a0b2e 0%, #000000 100%)';
  const centerColor = extractCenterColor(canvasBackground);

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* 1. Underlying Radial Gradient */}
      <div
        className="absolute inset-0 -z-20"
        style={{ background: canvasBackground }}
      />

      {/* 2. Shimmer Grid on top of the gradient */}
      <ShimmerGrid className="absolute inset-0 -z-10 opacity-40" />
      {/* Diagnostic Panel - Left side, visible when face is selected */}
      <DiagnosticPanelRedesign
        diagnostics={diagnostics}
        faceCompletions={faceCompletions}
        onFaceReference={handleFaceReference}
        onSendQuestionToChat={handleSendQuestionToChat}
        onGenerateQuestions={handleGenerateQuestions}
        onGeneratedQuestionClick={handleGeneratedQuestionClick}
        onFix={handleFixInsight}
        fixCost={creditCostFor("canvasOperations")}
        onAddTask={handleAddInsightTask}
        taskedInsightIds={taskedInsightIds}
        isOpen={isPanelOpen && hasSelection}
        onToggle={() => setIsPanelOpen(!isPanelOpen)}
      />
      {/* 3D Scene Container */}
      <div
        ref={sceneRef}
        className={cn(
          "absolute inset-0 overflow-hidden",
          interactionMode === "explore"
            ? isDragging
              ? "cursor-grabbing"
              : "cursor-grab"
            : "cursor-default",
        )}
        style={{
          //  background: canvasBackground,
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        <HypercubeScene
          rotationStore={rotation}
          position={cubePosition}
          dockMs={dockMs}
          interactionMode={interactionMode}
          previewFace={previewFace}
          focusedFaceIndex={focusedFaceIndex}
          isCoreSelected={isCoreSelected}
          selectedEdgeIndex={selectedEdgeIndex}
          resonance={resonance}
          faceVisuals={interactionMode === "explore" ? faceVisuals : preview?.visuals ?? shownVisuals}
          litFaces={litFaces}
          glass={!!LivingFace}
          onSelectEdge={selectEdge}
        />
        {LivingFace && constellation && project && (
          <LivingFace
            rotationStore={rotation}
            position={cubePosition}
            dockMs={dockMs}
            still={reduceMotion}
            constellation={constellation}
            interactive={isWorking && layout.roomy}
            completion={insideFace === null ? 0.5 : (preview?.visuals ?? shownVisuals)[CUBE_FACES[insideFace].id].completion}
            core={coreWeight(project)}
            working={assistantWorking}
            workingOn={workingOn}
            focusId={pointed ?? selected ?? (showLoose ? LOOSE : null)}
            onSelect={selectStar}
            onOpenStar={openStar}
            onGoToFace={selectFace}
            onUnavailable={dropLivingFace}
          />
        )}

        {/* Hover preview: a reminder of what the hovered face is about, in the
            free space to the right of the cube. */}
        <AnimatePresence mode="wait">
          {isDefaultView && previewFace !== null && CUBE_FACES[previewFace] && (() => {
            const face = CUBE_FACES[previewFace];
            const blurb = FACE_BLURBS[face.id];
            const hue = face.id === "realityPlanes" ? 286 : face.tint.hue;
            const Icon = FACE_ICONS[face.id] || Box;
            const count = faceVisuals[face.id].elementCount;
            return (
              // Static wrapper centres vertically; framer owns only the inner slide/fade
              // (its transform would otherwise override a centring translate).
              <div
                key={face.id}
                className="absolute z-20 top-1/2 -translate-y-1/2 pointer-events-none"
                // Just right of the cube: same breathing room as the face rail on its left.
                style={{ left: `calc(50% + ${Math.round(cubePosition.scale * 122 + 120)}px)`, width: "clamp(210px, calc(50% - 340px), 300px)" }}
              >
              <motion.div
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <div
                  className="rounded-2xl border p-5 backdrop-blur-md"
                  style={{
                    background: `linear-gradient(160deg, hsl(${hue} 35% 12% / 0.85), hsl(${hue} 30% 5% / 0.85))`,
                    borderColor: `hsl(${hue} 55% 55% / 0.45)`,
                    boxShadow: `0 0 40px hsl(${hue} 70% 55% / 0.18), inset 0 1px 1px hsl(${hue} 70% 70% / 0.15)`,
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-12 h-12 rounded-full flex items-center justify-center border"
                      style={{ borderColor: `hsl(${hue} 55% 55% / 0.6)`, background: `hsl(${hue} 40% 10%)`, boxShadow: `0 0 20px hsl(${hue} 70% 55% / 0.35)` }}
                    >
                      <Icon className="w-5 h-5" style={{ color: `hsl(${hue} 80% 75%)` } as React.CSSProperties} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold leading-tight" style={{ color: `hsl(${hue} 70% 88%)` }}>{face.label}</h3>
                      <p className="text-[11px] uppercase tracking-[0.14em] mt-0.5" style={{ color: `hsl(${hue} 50% 65%)` }}>{face.semanticRole}</p>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-white/80">{blurb?.essence}</p>
                  <div className="mt-4 pt-3 border-t" style={{ borderColor: `hsl(${hue} 40% 40% / 0.3)` }}>
                    <p className="text-[10px] uppercase tracking-[0.16em] mb-1.5" style={{ color: `hsl(${hue} 50% 65%)` }}>How it shapes the whole</p>
                    <p className="text-sm leading-relaxed text-white/65">{blurb?.impact}</p>
                  </div>
                  <p className="mt-4 text-[11px] text-white/45">
                    {selectedStage && activeStageFaces?.[face.id as StageFaceId]
                      ? `${selectedStage.name}: ${activeStageFaces[face.id as StageFaceId].summary}`
                      : `${Math.round(faceVisuals[face.id].completion * 100)}% developed`} · {count > 0 ? `${count} tagged element${count === 1 ? "" : "s"}` : "nothing tagged yet"}
                  </p>
                </div>
              </motion.div>
              </div>
            );
          })()}
        </AnimatePresence>

        {/* The selected stage takes the hover card's place while no face is hovered. */}
        {isDefaultView && previewFace === null && selectedStage && activeStageFaces && (
          <div
            className="hypercube-ui-panel chat-scrollbar absolute z-20 top-1/2 max-h-[calc(100%-96px)] -translate-y-1/2 overflow-y-auto"
            style={{ left: `calc(50% + ${Math.round(cubePosition.scale * 122 + 120)}px)`, width: "clamp(230px, calc(50% - 340px), 300px)" }}
          >
            <StageCard
              stage={selectedStage}
              faces={activeStageFaces}
              onClose={() => setSelectedStageId(null)}
              onAskAssistant={openGeneralChat}
            />
          </div>
        )}

        {interactionMode === "default" && stages.length > 0 && (
          <div
            className={cn(
              "hypercube-ui-panel pointer-events-none absolute bottom-2 z-30 flex justify-center",
              isWorking && !layout.roomy && "hidden",
            )}
            style={isWorking ? { left: layout.left - 48, width: layout.right - layout.left + 48 } : { left: 16, right: 16 }}
          >
            <div className="pointer-events-auto min-w-0 max-w-full">
              <StageScrubber stages={stages} faces={preview?.stageFaces ?? stageFaces} selectedId={selectedStage?.id ?? null} onSelect={setSelectedStageId} />
            </div>
          </div>
        )}

        {/* Where to start. A selected stage has its own card with the same offer. */}
        {step && !selectedStage && (
          <div
            className="hypercube-ui-panel absolute left-1/2 z-30 flex w-max max-w-[min(560px,calc(100%-32px))] -translate-x-1/2 items-center gap-3 rounded-full border border-white/12 bg-black/60 py-1.5 pl-5 pr-1.5 shadow-xl backdrop-blur-md"
            style={{ top: `min(calc(50% + ${Math.round(cubePosition.scale * 150 + 24)}px), calc(100% - 112px))` }}
            data-tour-id="map-next-step"
          >
            <p className="text-sm leading-snug text-white/90">{step.text}</p>
            <button
              type="button"
              onClick={workOnStep}
              title={step.ask ? "Opens this face with a request you can edit before sending" : "Opens Edge Resonance"}
              className="flex-shrink-0 whitespace-nowrap rounded-full bg-violet-500/80 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            >
              {step.ask ? "Work on it" : "Explore"}
            </button>
          </div>
        )}

        {/* Default view: assistant + Explore, side by side above the cube */}
        {isDefaultView && (
          <div className="absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-3" style={{ top: "max(24px, calc(50% - 330px))" }}>
            <motion.div layoutId="hc-general" layout="position" transition={{ type: "spring", stiffness: 260, damping: 30 }}>
              {renderGeneralButton(true)}
            </motion.div>
            <motion.div layoutId="hc-explore" layout="position" transition={{ type: "spring", stiffness: 260, damping: 30 }}>
              {renderExploreButton(true)}
            </motion.div>
          </div>
        )}

        {/* Face selector — compact vertical rail of icon circles that expand
            on hover (or while selected) to reveal their label. */}
        <div
          // overflow must be fully visible: with overflow-y-auto the browser
          // forces overflow-x to auto too, clipping the Wizard button's glow.
          className="absolute top-1/2 -translate-y-1/2 flex flex-col gap-2 z-30 items-start p-2 transition-[left] duration-[900ms] ease-[cubic-bezier(0.55,0,0.2,1)] overflow-visible"
          style={{
            // Always visible. Sits just right of the System Insights drawer when
            // it's open; keeps a small left margin (not flush) when it's hidden.
            left:
              // On selecting, the rail glides ONCE to where it will sit beside the
              // System Insights drawer; the drawer then slides in to meet it.
              hasSelection
                ? layout.railLeft - 8
                : // Default view and Explore: hug the cube (its half-width grows
                  // with the scale), leaving room for the labels.
                  `max(12px, calc(50% - ${Math.round(cubePosition.scale * 150 + (isDefaultView ? 250 : 210))}px))`,
          }}
          data-tour-id="map-face-selector"
        >
          {/* General AI Chat button: in the rail only while a chat/explore view is
              active; in the default view it lives in the top bar. layoutId lets
              framer animate it between the two places. */}
          {!isDefaultView && (
            <motion.div layoutId="hc-general" layout="position" transition={{ type: "spring", stiffness: 260, damping: 30 }}>
              {renderGeneralButton(false)}
            </motion.div>
          )}

          {/* Face buttons */}
          {CUBE_FACES.map((face, index) => {
            const isFocused = focusedFaceIndex === index;
            const isDimmed =
              (focusedFaceIndex !== null && focusedFaceIndex !== index) || isGeneralChatActive;
            const intensity = shownVisuals[face.id];

            const { hue, satBase, lightBase } = face.tint;
            // Clamp visual drivers so unusual data values do not distort button colors.
            const visualCompletion = Math.max(0, Math.min(intensity.completion, 1));
            const visualGlow = Math.max(0, Math.min(intensity.glowIntensity, 1));
            const saturation = satBase + visualCompletion * 20;
            const lightness = lightBase + visualGlow * 15;
            const buttonHue = face.id === "realityPlanes" ? 286 : hue;

            // Dark gradient colors for the button
            const gradientStart = `hsl(${buttonHue} ${Math.min(saturation + 10, 50)}% 12%)`;
            const gradientMid = `hsl(${buttonHue} ${Math.min(saturation + 5, 45)}% 8%)`;
            const gradientEnd = `hsl(${buttonHue} ${Math.min(saturation, 42)}% 5%)`;
            const glowColor = `hsl(${buttonHue} ${Math.min(saturation + 20, 70)}% ${Math.min(lightness + 30, 65)}%)`;
            const textColor = `hsl(${buttonHue} ${Math.min(saturation + 25, 80)}% ${Math.min(lightness + 35, 75)}%)`;

            const FaceIcon = FACE_ICONS[face.id] || Box;
            const developed = Math.round(visualCompletion * 100);
            const change = faceChanges.find((c) => c.faceId === face.id);
            const delta = change ? change.after - change.before : 0;
            const tagged = intensity.elementCount > 0 ? `, ${intensity.elementCount} tagged element${intensity.elementCount === 1 ? "" : "s"}` : "";

            return (
              <button
                key={face.id}
                onMouseEnter={() => previewFaceHover(index)}
                onMouseLeave={() => previewFaceHover(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasDragged) return;
                  if (focusedFaceIndex === index) {
                    onSelectSection(face.id);
                  } else {
                    selectFace(index);
                  }
                }}
                className={cn(
                  "group relative flex items-center h-12 rounded-full border transition-all duration-300",
                  isDefaultView && "w-[184px]",
                  isFocused && "z-10",
                  isDimmed && !change && "opacity-50",
                  "hover:opacity-100 hover:z-10",
                )}
                style={{
                  background: `linear-gradient(135deg, ${gradientStart} 0%, ${gradientMid} 50%, ${gradientEnd} 100%)`,
                  borderColor: isFocused
                    ? glowColor
                    : `hsl(${hue} ${saturation}% 25%)`,
                  boxShadow: isFocused
                    ? `0 0 25px ${glowColor}80, 0 0 50px ${glowColor}40, inset 0 1px 1px ${glowColor}30`
                    : isDimmed
                      ? "none"
                      : `inset 0 1px 1px hsl(${hue} ${saturation}% 20% / 0.3)`,
                }}
                title={`${face.label}: ${face.semanticRole}. ${developed}% developed${tagged}`}
              >
                {/* Icon zone (fixed circle) */}
                <span className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                  <FaceIcon
                    className="w-5 h-5 transition-transform duration-300 group-hover:scale-110"
                    style={{ color: isFocused ? glowColor : textColor } as React.CSSProperties}
                  />
                  {/* How developed the face is, as a ring filling round the icon */}
                  <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute -left-px -top-px h-12 w-12 -rotate-90">
                    <circle
                      cx="24" cy="24" r="22.5" fill="none" stroke={glowColor} strokeWidth="2.5" strokeLinecap="round"
                      pathLength={100} strokeDasharray={`${developed} 100`} opacity={developed > 0 ? 0.9 : 0}
                      style={{ transition: "stroke-dasharray 0.5s ease" }}
                    />
                  </svg>
                  {change && (
                    <span
                      className="absolute -right-1.5 -top-1 z-20 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums text-black shadow-lg"
                      style={{ backgroundColor: glowColor }}
                    >
                      {delta === 0 ? "•" : delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                </span>
                {/* Name, always shown until a face is open; then on hover */}
                <span
                  className={cn(
                    "overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-out",
                    isDefaultView
                      ? "max-w-[160px] pl-2 opacity-100"
                      : "max-w-0 opacity-0 group-hover:max-w-[160px] group-hover:pr-4 group-hover:opacity-100",
                  )}
                  style={{
                    color: isFocused ? glowColor : textColor,
                    textShadow: isFocused
                      ? `0 0 20px ${glowColor}`
                      : `0 0 10px ${glowColor}50`,
                  }}
                >
                  {face.shortLabel}
                </span>
                {isDefaultView && <span className="ml-auto pr-4 text-xs tabular-nums text-white/60">{developed}%</span>}
              </button>
            );
          })}

          {/* Core button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (hasDragged) return;
              focusCore();
            }}
            className={cn(
              "group relative flex items-center h-12 rounded-full border transition-all duration-300",
              isDefaultView && "w-[184px]",
              isCoreSelected && "z-10",
              "hover:opacity-100 hover:z-10",
            )}
            style={{
              background: isCoreSelected
                ? "linear-gradient(135deg, hsl(270 60% 15%) 0%, hsl(270 50% 10%) 50%, hsl(270 40% 5%) 100%)"
                : "linear-gradient(135deg, hsl(270 40% 12%) 0%, hsl(270 35% 8%) 50%, hsl(270 30% 5%) 100%)",
              borderColor: isCoreSelected
                ? "hsl(270 80% 65%)"
                : "hsl(270 40% 25%)",
              boxShadow: isCoreSelected
                ? "0 0 25px hsl(270 80% 60% / 0.6), 0 0 50px hsl(270 80% 60% / 0.3), inset 0 1px 1px hsl(270 80% 70% / 0.3)"
                : "inset 0 1px 1px hsl(270 40% 20% / 0.3)",
            }}
            title="Focus Core - The inner experience structure"
          >
            <span className="w-12 h-12 shrink-0 flex items-center justify-center">
              <Target
                className="w-5 h-5 transition-transform duration-300 group-hover:scale-110"
                style={{ color: isCoreSelected ? "hsl(270 80% 75%)" : "hsl(270 60% 70%)" }}
              />
            </span>
            <span
              className={cn(
                "overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-out",
                isDefaultView
                  ? "max-w-[160px] pl-2 pr-4 opacity-100"
                  : "max-w-0 opacity-0 group-hover:max-w-[160px] group-hover:pr-4 group-hover:opacity-100",
              )}
              style={{
                color: isCoreSelected ? "hsl(270 80% 75%)" : "hsl(270 60% 70%)",
                textShadow: isCoreSelected
                  ? "0 0 20px hsl(270 80% 60%)"
                  : "0 0 10px hsl(270 60% 60% / 0.5)",
              }}
            >
              Core
            </span>
          </button>

          {/* Explore mode toggle - moved to end */}
          {interactionMode !== "explore" ? (
            isDefaultView ? null : (
              <motion.div layoutId="hc-explore" layout="position" transition={{ type: "spring", stiffness: 260, damping: 30 }}>
                {renderExploreButton(false)}
              </motion.div>
            )
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                onClick={exitExploreMode}
                className="group relative flex items-center h-12 rounded-full border transition-all duration-300"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(35 50% 15%) 0%, hsl(35 45% 10%) 50%, hsl(35 40% 6%) 100%)",
                  borderColor: "hsl(35 70% 50%)",
                  boxShadow:
                    "0 0 15px hsl(35 70% 50% / 0.4), inset 0 1px 1px hsl(35 70% 60% / 0.3)",
                }}
                title="Exit explore mode (Esc)"
              >
                <span className="w-12 h-12 shrink-0 flex items-center justify-center">
                  <X className="w-5 h-5 text-amber-300" />
                </span>
                <span className="max-w-0 opacity-0 group-hover:max-w-[160px] group-hover:pr-4 group-hover:opacity-100 overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide text-amber-300 transition-all duration-300 ease-out">
                  Exit
                </span>
              </button>

              {/* Zoom controls */}
              <div className="flex flex-col gap-0.5">
                <button
                  onClick={() =>
                    setExploreZoom((prev) => Math.min(MAX_ZOOM, prev + 0.2))
                  }
                  className="p-1.5 rounded bg-amber-500/20 border border-amber-400/30 text-amber-300 hover:bg-amber-500/30 hover:scale-110 transition-all"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
                <span className="text-[9px] text-amber-300/70 text-center font-medium">
                  {Math.round(exploreZoom * 100)}%
                </span>
                <button
                  onClick={() =>
                    setExploreZoom((prev) => Math.max(MIN_ZOOM, prev - 0.2))
                  }
                  className="p-1.5 rounded bg-amber-500/20 border border-amber-400/30 text-amber-300 hover:bg-amber-500/30 hover:scale-110 transition-all"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* v3 Edge Resonance coaching note — centered ABOVE the cube on entering
            Explore, dismissed on the first edge click (or on exit). */}
        {interactionMode === "explore" && showEdgeHint && selectedEdgeIndex === null && (
          <div
            className="hypercube-ui-panel absolute z-40 left-1/2 top-[12%] -translate-x-1/2 max-w-[280px] pointer-events-none"
          >
            <div className="rounded-xl border border-amber-400/40 bg-black/70 backdrop-blur-md px-4 py-2.5 shadow-xl text-center">
              <div className="flex items-center justify-center gap-1.5 text-amber-300 text-[10px] uppercase tracking-wider font-semibold">
                <Compass className="w-3 h-3" /> Edge Resonance
              </div>
              <p className="mt-1 text-xs text-foreground/90 leading-relaxed">
                Click each edge to discover the relationship between faces.
              </p>
            </div>
          </div>
        )}

        {/* Directional Navigation Arrows - TRUE 90° cube rotations */}
        {isWorking && layout.roomy &&
          (focusedFaceIndex !== null || isCoreSelected) && (
            <div
              className="absolute pointer-events-none z-10"
              style={{
                width: cubePosition.scale * CUBE_SIZE + 72,
                height: cubePosition.scale * CUBE_SIZE + 72,
                transition: ["left", "top"].map((prop) => `${prop} ${dockMs}ms cubic-bezier(0.55,0,0.2,1)`).join(", "),
                left: cubePosition.x,
                top: cubePosition.y,
                transform: `translate(calc(-50% + ${minimapVisualCenterOffset.x}px), calc(-50% + ${minimapVisualCenterOffset.y}px))`,
              }}
            >
              <div className="relative w-full h-full flex items-center justify-center">
                {/* Arrow Up - rotates cube to bring TOP face to front */}
                <button
                  onClick={rotateUp}
                  className="pointer-events-auto absolute top-[-10px] left-1/2 -translate-x-1/2 p-2 rounded-lg backdrop-blur-sm border transition-all bg-card/80 border-border/50 hover:bg-card hover:border-primary/40 hover:scale-110"
                  title="Rotate Up (bring bottom face forward)"
                >
                  <ChevronUp className="w-5 h-5 text-foreground/80" />
                </button>

                {/* Arrow Down - rotates cube to bring BOTTOM face to front */}
                <button
                  onClick={rotateDown}
                  // The open card takes its place.
                  className={cn("pointer-events-auto absolute bottom-[-10px] left-1/2 -translate-x-1/2 p-2 rounded-lg backdrop-blur-sm border transition-all bg-card/80 border-border/50 hover:bg-card hover:border-primary/40 hover:scale-110", selected && "invisible")}
                  title="Rotate Down (bring top face forward)"
                >
                  <ChevronDown className="w-5 h-5 text-foreground/80" />
                </button>

                {/* Arrow Left - rotates cube 90° left (brings right face to front) */}
                <button
                  onClick={rotateLeft}
                  className="pointer-events-auto absolute left-[-10px] top-1/2 -translate-y-1/2 p-2 rounded-lg backdrop-blur-sm border transition-all bg-card/80 border-border/50 hover:bg-card hover:border-primary/40 hover:scale-110"
                  title="Rotate Left"
                >
                  <ChevronLeft className="w-5 h-5 text-foreground/80" />
                </button>

                {/* Arrow Right - rotates cube 90° right (brings left face to front) */}
                <button
                  onClick={rotateRight}
                  className="pointer-events-auto absolute right-[-10px] top-1/2 -translate-y-1/2 p-2 rounded-lg backdrop-blur-sm border transition-all bg-card/80 border-border/50 hover:bg-card hover:border-primary/40 hover:scale-110"
                  title="Rotate Right"
                >
                  <ChevronRight className="w-5 h-5 text-foreground/80" />
                </button>
              </div>
            </div>
          )}

        {isWorking && layout.roomy && (
          <div
            className={cn("pointer-events-none absolute z-10 flex justify-center px-2", selected && "invisible")}
            // Just below the lower turn arrow, where the open card goes too.
            style={{ left: layout.left, width: layout.right - layout.left, top: `calc(${layout.cube.y} + ${Math.round((layout.cube.scale * CUBE_SIZE) / 2 + 54)}px)` }}
          >
            <MapReadout
              title={focusedFace ? focusedFace.label : isCoreSelected ? "Core" : "Whole experience"}
              detail={
                focusedFace
                  ? `${Math.round(shownVisuals[focusedFace.id].completion * 100)}% developed${selectedStage && focusedFace.id in (activeStageFaces ?? {}) ? ` in ${selectedStage.name}` : ""}${constellation?.total ? ` · ${heldText(constellation.total, constellation.held)}` : ""}`
                  : [selectedStage?.name, constellation && heldText(constellation.total, constellation.held)].filter(Boolean).join(" · ")
              }
              changes={faceChanges}
            />
          </div>
        )}

        {/* Keyboard hints */}
        <div
          className={cn(
            "hypercube-ui-panel absolute bottom-4 z-10 text-xs text-muted-foreground/60",
            // Clear of the insights drawer when it is open
            isPanelOpen && hasSelection ? "left-[340px]" : "left-4",
            // The stage bar has this row; the hint shows only where both fit.
            interactionMode === "default" && stages.length > 0 && (hasSelection ? "hidden" : "hidden 2xl:block"),
          )}
        >
          <div className="flex items-center gap-4">
            {interactionMode === "explore" ? (
              <>
                <span className="text-amber-400/70">🔄 Explore Mode</span>
                <span className="text-muted-foreground/40">|</span>
                <span>Drag to rotate</span>
                <span className="text-muted-foreground/40">|</span>
                <span>Scroll to zoom ({Math.round(exploreZoom * 100)}%)</span>
                <span className="text-muted-foreground/40">|</span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground text-[10px]">
                    Esc
                  </kbd>{" "}
                  exit
                </span>
              </>
            ) : focusedFaceIndex !== null || isCoreSelected ? (
              <>
                <span className="text-cyan-400/70">📊 Sensemaking</span>
                <span className="text-muted-foreground/40">|</span>
                <span>Switch faces from the buttons on the left</span>
                <span className="text-muted-foreground/40">|</span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground text-[10px]">
                    Esc
                  </kbd>{" "}
                  return to default
                </span>
              </>
            ) : (
              <>
                <span>
                  {Object.values(faceVisuals).every((face) => face.completion === 0)
                    ? "Faces fill in as you answer Framing questions and tag canvas elements"
                    : "Pick a face on the left to work on it"}
                </span>
                <span className="text-muted-foreground/40">|</span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground text-[10px]">
                    1-6
                  </kbd>{" "}
                  faces
                </span>
              </>
            )}
          </div>
        </div>

        {/* EDGE RESONANCE PANEL — Geometric Resonance. Opens when a cube edge is
            clicked in Explore mode: names the two adjacent faces, lists the
            elements that resonate across both, or (when both faces are populated
            yet nothing bridges them) offers a bridge prompt + Wizard hand-off. */}
        {interactionMode === "explore" &&
          selectedEdge &&
          (() => {
            const edge = selectedEdge;
            const fa = CUBE_FACES[edge.faceA];
            const fb = CUBE_FACES[edge.faceB];
            const hue = Math.round(edge.hue);
            // Same icon set as the left face-selector rail, so a face reads
            // identically in the rail and in this panel.
            const faceChip = (face: CubeFace) => {
              const ChipIcon = FACE_ICONS[face.id] || Box;
              return (
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border"
                  style={{
                    borderColor: `hsl(${face.tint.hue} 45% 50% / 0.4)`,
                    background: `hsl(${face.tint.hue} 45% 22% / 0.3)`,
                  }}
                >
                  <ChipIcon
                    className="w-3.5 h-3.5 flex-shrink-0"
                    style={{ color: `hsl(${face.tint.hue} 60% 70%)` }}
                  />
                  <span
                    className="text-[11px] font-medium whitespace-nowrap"
                    style={{ color: `hsl(${face.tint.hue} 45% 72%)` }}
                  >
                    {face.shortLabel}
                  </span>
                </span>
              );
            };
            const emptyFace = edge.aCount === 0 ? fa : fb;
            return (
              <aside
                // right offset gives a comfortable margin from the window edge
                // while pulling the panel in closer to the (now expanded) cube.
                // onWheel is stopped here so scrolling the analysis never leaks
                // through to the canvas zoom handler on the scene container.
                className="hypercube-ui-panel pointer-events-auto absolute right-12 top-1/2 -translate-y-1/2 z-30 w-[460px] max-h-[76vh] flex flex-col rounded-2xl border backdrop-blur-md bg-black/30 overflow-hidden shadow-2xl"
                style={{
                  borderColor: `hsl(${hue} 45% 50% / 0.4)`,
                  boxShadow: `0 0 0 1px hsl(${hue} 55% 55% / 0.18) inset, 0 8px 40px hsl(${hue} 60% 20% / 0.4)`,
                }}
                onWheel={(e) => e.stopPropagation()}
              >
                {/* Header — the relationship */}
                <div className="px-4 py-3 border-b border-white/10 flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div
                      className="text-[10px] uppercase tracking-wider font-semibold flex items-center gap-1.5"
                      style={{ color: `hsl(${hue} 45% 65%)` }}
                    >
                      <Zap className="w-3 h-3" /> Edge Resonance
                    </div>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      {faceChip(fa)}
                      <span className="text-muted-foreground/50 text-xs">×</span>
                      {faceChip(fb)}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedEdgeIndex(null)}
                    className="p-1 rounded-md hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                    title="Close"
                    aria-label="Close edge panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Resonance summary */}
                <div className="px-4 py-2.5 border-b border-white/10 text-xs">
                  {edge.count > 0 ? (
                    <span className="text-foreground/90">
                      Where these two dimensions meet in your design.
                    </span>
                  ) : edge.bothNonEmpty ? (
                    <span className="text-muted-foreground">
                      No elements connect these faces yet.
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {emptyFace.label} has no elements yet.
                    </span>
                  )}
                </div>

                {/* Body */}
                {edge.count > 0 ? (
                  <div
                    className="chat-scrollbar overflow-y-auto p-3 space-y-3"
                    style={{ "--chat-scrollbar-hue": hue } as React.CSSProperties}
                  >
                    {/* Shared elements: reference material, collapsed by default.
                        The sense-making below is the point of this panel. */}
                    <div>
                      <button
                        onClick={() => setEdgeElementsExpanded((prev) => !prev)}
                        className="w-full flex items-center gap-1.5 px-1 py-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors"
                        aria-expanded={edgeElementsExpanded}
                      >
                        <ChevronRight
                          className={cn(
                            "w-3.5 h-3.5 transition-transform",
                            edgeElementsExpanded && "rotate-90",
                          )}
                        />
                        {edge.count} shared element{edge.count !== 1 ? "s" : ""}
                      </button>
                      {edgeElementsExpanded && (
                        <div className="mt-1.5 space-y-2 max-h-[26vh] overflow-y-auto chat-scrollbar pr-0.5">
                          {edge.shared.map((el: CanvasElement) => {
                            const preview = getElementPreview(el, project);
                            const Icon = ELEMENT_TYPE_ICONS[preview.type] || Box;
                            return (
                              <div
                                key={el.id}
                                className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-white/15 hover:border-white/30 transition-all group"
                                style={{
                                  borderLeftColor: `hsl(${hue} 45% 52%)`,
                                  borderLeftWidth: "2px",
                                }}
                              >
                                <Icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                                <span className="text-xs text-foreground truncate">
                                  {preview.title}
                                </span>
                                <div className="flex items-center gap-1 flex-shrink-0 ml-auto">
                                  {onPreviewElement && (
                                    <button
                                      onClick={() => onPreviewElement(el)}
                                      className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
                                      title="Quick View"
                                    >
                                      <Eye className="w-3 h-3" />
                                    </button>
                                  )}
                                  {onNavigateToElement && (
                                    <button
                                      onClick={() => onNavigateToElement(el.id)}
                                      className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
                                      title="View on Canvas"
                                    >
                                      <MapPin className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* v3 orientation-first flow: a static one-line description
                        of the relationship, then the three exploration modes as
                        up-front orientation options (pick one before revealing).
                        The hypothesis is retained but secondary. "Reveal
                        analysis" runs the chosen mode. */}
                    {!edgeInsight && !edgeInsightLoading && (
                      <div
                        className="rounded-xl border p-3"
                        style={{
                          borderColor: `hsl(${hue} 45% 45% / 0.35)`,
                          background: `hsl(${hue} 45% 20% / 0.15)`,
                        }}
                      >
                        <p className="text-xs text-foreground/90 leading-relaxed">
                          {getEdgeRelationshipDescription(fa, fb)}
                        </p>

                        <p
                          className="mt-3 text-[10px] uppercase tracking-wider font-semibold"
                          style={{ color: `hsl(${hue} 45% 62%)` }}
                        >
                          Choose a lens to explore
                        </p>
                        <div className="mt-1.5 flex flex-col gap-1.5">
                          {(
                            [
                              { mode: "tensions", label: "Find tensions", hint: "Surface the frictions between them" },
                              { mode: "bridge", label: "Bridge ideas", hint: "Propose links that tie them together" },
                              { mode: "deepen", label: "Deepen questions", hint: "Open the space with sharper questions" },
                            ] as { mode: EdgeInsightMode; label: string; hint: string }[]
                          ).map(({ mode, label, hint }) => {
                            const active = selectedOrientation === mode;
                            return (
                              <button
                                key={mode}
                                onClick={() => setSelectedOrientation(mode)}
                                className={cn(
                                  "text-left px-2.5 py-2 rounded-lg border transition-colors",
                                  !active &&
                                  "text-muted-foreground hover:text-foreground hover:bg-white/5",
                                )}
                                style={{
                                  borderColor: active
                                    ? `hsl(${hue} 55% 55% / 0.6)`
                                    : "hsl(0 0% 100% / 0.15)",
                                  background: active
                                    ? `hsl(${hue} 55% 45% / 0.18)`
                                    : "transparent",
                                  color: active ? `hsl(${hue} 55% 82%)` : undefined,
                                }}
                              >
                                <span className="block text-xs font-medium">{label}</span>
                                <span className="block text-[10px] text-muted-foreground/80 leading-tight mt-0.5">
                                  {hint}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Optional, secondary: the user's own reading. Rides along
                            with whichever lens is revealed. */}
                        <details className="mt-3 group">
                          <summary className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer select-none list-none flex items-center gap-1">
                            <ChevronRight className="w-3 h-3 transition-transform group-open:rotate-90" />
                            Add your own reading (optional)
                          </summary>
                          <textarea
                            value={edgeHypothesis}
                            onChange={(e) => setEdgeHypothesis(e.target.value)}
                            rows={3}
                            maxLength={600}
                            placeholder="Your hunch about what connects them, in a sentence or two"
                            className="mt-2 w-full rounded-lg border bg-black/30 px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none resize-none"
                            style={{ borderColor: `hsl(${hue} 40% 45% / 0.4)` }}
                          />
                        </details>

                        <button
                          onClick={() => selectedOrientation && runEdgeInsight(selectedOrientation)}
                          disabled={!selectedOrientation}
                          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{
                            borderColor: `hsl(${hue} 55% 55% / 0.5)`,
                            background: `hsl(${hue} 55% 45% / 0.18)`,
                            color: `hsl(${hue} 55% 80%)`,
                          }}
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Reveal analysis
                        </button>
                      </div>
                    )}

                    {edgeInsightLoading && (
                      <div className="flex items-center gap-2 px-1 py-3 text-xs text-muted-foreground">
                        <Loader2
                          className="w-4 h-4 animate-spin"
                          style={{ color: `hsl(${hue} 55% 65%)` }}
                        />
                        Reading what sits on both faces...
                      </div>
                    )}

                    {edgeInsightError && !edgeInsightLoading && (
                      <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                        {edgeInsightError}
                      </div>
                    )}

                    {edgeInsight && !edgeInsightLoading && (
                      <div className="space-y-3">
                        {/* The user's hypothesis stays on top: the AI responds
                            to it, it does not overwrite it. */}
                        {revealedHypothesis && (
                          <div
                            className="rounded-lg border-l-2 pl-2.5 pr-1 py-1.5"
                            style={{ borderColor: `hsl(${hue} 55% 60%)` }}
                          >
                            <p
                              className="text-[10px] uppercase tracking-wider font-semibold"
                              style={{ color: `hsl(${hue} 45% 62%)` }}
                            >
                              Your read
                            </p>
                            <p className="mt-0.5 text-xs text-foreground/85 italic leading-relaxed">
                              &quot;{revealedHypothesis}&quot;
                            </p>
                          </div>
                        )}

                        {edgeInsight.keyObservations.length > 0 && (
                          <div>
                            <p
                              className="text-[10px] uppercase tracking-wider font-semibold"
                              style={{ color: `hsl(${hue} 45% 62%)` }}
                            >
                              Observations
                            </p>
                            {/* Each observation gets its own call-out box (same
                                visual treatment as the tension box below). */}
                            <div className="mt-1 space-y-1.5">
                              {edgeInsight.keyObservations.map((obs, i) => (
                                <div
                                  key={i}
                                  className="rounded-lg border px-2.5 py-2"
                                  style={{
                                    borderColor: `hsl(${hue} 50% 50% / 0.35)`,
                                    background: `hsl(${hue} 50% 22% / 0.18)`,
                                  }}
                                >
                                  <p className="text-xs text-foreground/90 leading-relaxed">
                                    {obs}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {edgeInsight.tension && (
                          <div
                            className="rounded-lg border px-2.5 py-2"
                            style={{
                              borderColor: `hsl(${hue} 50% 50% / 0.35)`,
                              background: `hsl(${hue} 50% 22% / 0.18)`,
                            }}
                          >
                            <p
                              className="text-[10px] uppercase tracking-wider font-semibold"
                              style={{ color: `hsl(${hue} 45% 62%)` }}
                            >
                              Tension
                            </p>
                            <p className="mt-0.5 text-xs text-foreground/90 leading-relaxed">
                              {edgeInsight.tension}
                            </p>
                          </div>
                        )}

                        {edgeInsight.questions.length > 0 && (
                          <div>
                            <p
                              className="text-[10px] uppercase tracking-wider font-semibold"
                              style={{ color: `hsl(${hue} 45% 62%)` }}
                            >
                              Take one into the Wizard
                            </p>
                            {/* Clickable chips: sends the question into the map
                                Wizard chat (openGeneralChat + pre-seeded context,
                                same hand-off the bridge button uses). */}
                            <div className="mt-1 flex flex-col gap-1.5">
                              {edgeInsight.questions.map((q, i) => (
                                <button
                                  key={i}
                                  onClick={() => openQuestionInChat(q, edge.faceA, edge.faceB)}
                                  className="group text-left flex items-start gap-1.5 px-2.5 py-2 rounded-lg border border-white/15 hover:border-white/30 hover:bg-white/5 transition-colors"
                                  title="Ask this in the Wizard chat"
                                >
                                  <MessageSquarePlus
                                    className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
                                    style={{ color: `hsl(${hue} 55% 65%)` }}
                                  />
                                  <span className="text-xs text-foreground/85 leading-snug">
                                    {q}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* v3: send the analysis to the canvas Inbox as a tagged
                            note card (no AI call), same flow as the chat's
                            place-on-canvas action. */}
                        <button
                          onClick={() => placeEdgeAnalysisInInbox(edge.faceA, edge.faceB, edgeInsight)}
                          disabled={edgeDraftPlaced}
                          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors hover:bg-white/5 disabled:opacity-100"
                          style={{
                            borderColor: `hsl(${hue} 45% 50% / 0.4)`,
                            color: `hsl(${hue} 45% 78%)`,
                          }}
                          title="Send this analysis to the canvas Inbox as a card tagged with both faces"
                        >
                          <StickyNote className="w-3.5 h-3.5" />
                          {edgeDraftPlaced ? "Saved to Inbox" : "Place on canvas"}
                        </button>

                        {/* Go deeper: same route, different lens. The user's
                            hypothesis rides along with every mode. */}
                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          {(
                            [
                              { mode: "tensions", label: "Find tensions" },
                              { mode: "bridge", label: "Bridge ideas" },
                              { mode: "deepen", label: "Deepen questions" },
                            ] as { mode: EdgeInsightMode; label: string }[]
                          ).map(({ mode, label }) => (
                            <button
                              key={mode}
                              onClick={() => runEdgeInsight(mode)}
                              disabled={edgeInsightLoading}
                              className={cn(
                                "px-1.5 py-1.5 rounded-lg text-[10px] font-medium border transition-colors leading-tight disabled:opacity-60",
                                edgeInsightMode !== mode &&
                                "text-muted-foreground hover:text-foreground hover:bg-white/5",
                              )}
                              style={{
                                borderColor:
                                  edgeInsightMode === mode
                                    ? `hsl(${hue} 55% 55% / 0.6)`
                                    : "hsl(0 0% 100% / 0.15)",
                                background:
                                  edgeInsightMode === mode
                                    ? `hsl(${hue} 55% 45% / 0.18)`
                                    : "transparent",
                                color:
                                  edgeInsightMode === mode
                                    ? `hsl(${hue} 55% 80%)`
                                    : undefined,
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : edge.bothNonEmpty ? (
                  <div className="p-3">
                    <div
                      className="rounded-xl border p-3"
                      style={{
                        borderColor: `hsl(${hue} 45% 45% / 0.35)`,
                        background: `hsl(${hue} 45% 20% / 0.15)`,
                      }}
                    >
                      <p className="text-xs text-foreground/85 leading-relaxed">
                        Nothing connects{" "}
                        <span className="font-semibold" style={{ color: `hsl(${fa.tint.hue} 55% 70%)` }}>
                          {fa.label}
                        </span>{" "}
                        to{" "}
                        <span className="font-semibold" style={{ color: `hsl(${fb.tint.hue} 55% 70%)` }}>
                          {fb.label}
                        </span>{" "}
                        yet — create a bridge card that ties them together.
                      </p>
                      <button
                        onClick={() => openBridgeChat(edge.faceA, edge.faceB)}
                        className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors"
                        style={{
                          borderColor: `hsl(${hue} 55% 55% / 0.5)`,
                          background: `hsl(${hue} 55% 45% / 0.18)`,
                          color: `hsl(${hue} 55% 80%)`,
                        }}
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Ask the Wizard to bridge them
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3">
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Tag elements to{" "}
                      <span className="font-medium text-foreground/80">{emptyFace.label}</span>{" "}
                      to reveal how it relates to {emptyFace === fa ? fb.label : fa.label}. Once
                      both sides have elements, this edge will surface a bridge prompt.
                    </p>
                  </div>
                )}
              </aside>
            );
          })()}

        {/* The assistant, docked right so the cube stays in view beside it */}
        {interactionMode === "default" && (focusedFace || isGeneralChatActive || isCoreSelected) && currentChatKey && (
          <motion.div
            className="absolute bottom-4 right-4 top-4 z-20"
            style={{ width: layout.chatWidth }}
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <div className="h-full" data-tour-id="map-chat-panel">
              <AIChatPanel
                faceKey={currentChatKey}
                projectId={project?.id || ""}
                accentHue={chatAccentHue}
                faceName={focusedFace ? focusedFace.label : isCoreSelected ? "Core" : "Cyberdelic Assistant"}
                semanticRole={focusedFace ? focusedFace.semanticRole : isCoreSelected ? "Holistic integration across all dimensions" : "General experience design guidance"}
                faceGlyph={focusedFace ? focusedFace.glyph : isCoreSelected ? GLYPHS.core : null}
                faceSummary={focusedFace ? faceSummary : undefined}
                onClose={returnToDefault}
                onConfigure={
                  focusedFace
                    ? () => onSelectSection(focusedFace.id)
                    : isCoreSelected
                      ? onCoreClick
                      : undefined
                }
                onGenerateERD={
                  (isGeneralChatActive || isCoreSelected)
                    ? () => setIsERDOpen(true)
                    : undefined
                }
                insightContext={pendingInsightContext}
                onInsightConsumed={() => setPendingInsightContext(undefined)}
                onNavigateToFace={navigateToFace}
                canvasOps={assistantOps}
                docked
                onPreviewProposal={handlePreviewProposal}
                onWorkingChange={setAssistantWorking}
                changeRequest={changeRequest}
                onChangeRequestTaken={() => setChangeRequest(undefined)}
                draft={draft}
                onDraftTaken={() => setDraft(undefined)}
                sizeVariant={
                  isGeneralChatActive && !focusedFace && !isCoreSelected
                    ? "assistant"
                    : "default"
                }
              />
            </div>
          </motion.div>
        )}

        {/* Under the cube: what is tagged to this face, and tagging what is not */}
        {isWorking && layout.roomy && (
          <div
            className="hypercube-ui-panel pointer-events-none absolute z-20 flex flex-col items-center gap-2"
            style={{ left: layout.left, width: layout.right - layout.left, bottom: 62 }}
          >
            {suggestNote && (
              <div role="status" className="max-w-[280px] rounded-lg border border-border bg-card/95 px-3 py-2 text-xs text-muted-foreground shadow-lg">
                {suggestNote}
              </div>
            )}
            {reflectStar && project && (
              <ReflectionCard
                key={reflectStar.id}
                projectId={project.id}
                star={reflectStar}
                core={core}
                elementText={getElementBody(project.canvasLayout?.elements?.find((el: CanvasElement) => el.id === reflectStar.id)!, 1200)}
                next={toReflect.find((t) => t.id !== reflectStar.id) ?? null}
                onKeep={(why) => keepWhy(reflectStar.id, why)}
                onNext={reflectOn}
                onClose={() => setReflecting(false)}
              />
            )}
            {selected && !reflectStar && constellation && (
              <StarCard
                constellation={constellation}
                selected={selected}
                onSelect={selectStar}
                onGoToFace={selectFace}
                onOpenElement={openElement}
                onOpenStar={openStar}
                onAskStar={askStar}
                onAskLink={askLink}
                onReflect={canReflect ? reflectOn : undefined}
              />
            )}
            {!selected && !reflectStar && isTaggedListOpen && focusedElementPreviews.length > 0 && (() => {
              const railHue = focusedFace ? focusedFace.tint.hue : 270; // Purple for core
              return (
                <div
                  id="map-tagged-list"
                  className="chat-scrollbar pointer-events-auto max-h-[min(44vh,360px)] w-[min(300px,100%)] space-y-2 overflow-y-auto rounded-2xl border bg-card/95 p-2 shadow-2xl backdrop-blur-xl"
                  style={{
                    "--chat-scrollbar-hue": railHue,
                    borderColor: `hsl(${railHue} 40% 45% / 0.35)`,
                  } as React.CSSProperties}
                >
                  {focusedElementPreviews.length >= FILTER_FROM && (
                    <input
                      type="search"
                      value={listQuery}
                      onChange={(e) => setListQuery(e.target.value)}
                      placeholder="Find an element"
                      aria-label="Find an element"
                      className="sticky top-0 z-10 h-8 w-full rounded-lg border border-white/15 bg-[#140f1f] px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-white/40"
                    />
                  )}
                  {listed.length === 0 && <p className="px-2.5 py-2 text-xs text-muted-foreground">Nothing here is called that</p>}
                  {listed.map((preview: ElementPreview) => {
                    const Icon = ELEMENT_TYPE_ICONS[preview.type] || Box;
                    const element = activeTaggedElements.find(
                      (el: CanvasElement) => el.id === preview.id,
                    );
                    return (
                      <div
                        key={preview.id}
                        onMouseEnter={() => setPointedStar(preview.id)}
                        onMouseLeave={() => setPointedStar(null)}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-white/15 bg-transparent hover:border-white/30 transition-all group"
                        style={{
                          borderLeftColor: `hsl(${railHue} 45% 52%)`,
                          borderLeftWidth: "2px",
                        }}
                      >
                        <Icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        <span className="text-xs text-foreground truncate">
                          {preview.title}
                        </span>
                        <div className="flex items-center gap-1 flex-shrink-0 ml-auto">
                          {element && onPreviewElement && (
                            <button
                              onClick={() => onPreviewElement(element)}
                              className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
                              title="Quick View"
                            >
                              <Eye className="w-3 h-3" />
                            </button>
                          )}
                          {onNavigateToElement && (
                            <button
                              onClick={() => onNavigateToElement(preview.id)}
                              className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
                              title="View on Canvas"
                            >
                              <MapPin className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            <div className={cn("flex items-center gap-2", (selected || reflectStar) && "hidden")}>
              {canReflect && toReflect.length > 0 && (
                <button
                  type="button"
                  onClick={() => reflectOn(toReflect[0].id)}
                  onPointerEnter={() => setShowLoose(true)}
                  onPointerLeave={() => setShowLoose(false)}
                  title="Find out, one question at a time, how each element serves the core"
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-violet-300/50 bg-violet-500/25 px-3.5 text-xs font-medium text-violet-50 shadow-lg backdrop-blur transition-colors hover:bg-violet-500/40"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Find connections · {toReflect.length}
                </button>
              )}
              {focusedElementPreviews.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsTaggedListOpen((open) => !open)}
                  aria-expanded={isTaggedListOpen}
                  aria-controls="map-tagged-list"
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-card/85 px-3.5 text-xs font-medium text-foreground/85 shadow-lg backdrop-blur transition-colors hover:bg-white/10"
                >
                  <Layers className="h-3.5 w-3.5" /> {focusedElementPreviews.length} tagged
                  <ChevronUp className={cn("h-3.5 w-3.5 transition-transform", isTaggedListOpen && "rotate-180")} />
                </button>
              )}
              {!tagSuggestions && (
                <button
                  type="button"
                  onClick={handleSuggestTags}
                  disabled={suggesting}
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-fuchsia-500/30 bg-card/85 px-3.5 text-xs font-medium text-fuchsia-300 shadow-lg backdrop-blur transition-colors hover:border-fuchsia-500/50 hover:bg-fuchsia-500/15 hover:text-fuchsia-200 disabled:cursor-wait disabled:opacity-70"
                  title="Suggest hypercube tags for untagged canvas elements"
                >
                  {suggesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Tag className="h-3.5 w-3.5" />}
                  {suggesting ? "Analyzing…" : "Suggest tags"}
                </button>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Tag suggestion review panel (propose-only) */}
      {tagSuggestions && (
        <TagSuggestionPanel
          suggestions={tagSuggestions}
          considered={suggestConsidered}
          onApply={handleApplyTagSuggestions}
          onClose={() => setTagSuggestions(null)}
        />
      )}

      {/* ERD Generator Modal */}
      <ERDGenerator
        projectId={project?.id || ""}
        isOpen={isERDOpen}
        onClose={() => setIsERDOpen(false)}
      />
    </div>
  );
}
