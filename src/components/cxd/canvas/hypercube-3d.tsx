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
  elementMatchesFace,
  isFaceWindow,
} from "@/types/canvas-elements";
import {
  Layout,
  Box,
  Type,
  Link2,
  Image,
  Layers,
  ChevronUp,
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
import { CUBE_REACH, CUBE_SIZE, homeLayout, workLayout } from "@/lib/map-layout";
import { nextStep } from "@/lib/map-next-step";
import { CORE_ID, LOOSE, buildConstellation, coreWeight, faceId, focusOn, readSupport, type Star, type StarLink } from "@/lib/living-face/constellation";
import { askAboutLink, askAboutPair, askAboutStar, heldText, type AssistantDraft } from "@/lib/living-face/glance";
import { elementName } from "@/lib/living-face/element-says";
import { pairKey, relationOf, weakestPair, type FacePair } from "@/lib/living-face/face-pairs";
import { wayTo } from "@/lib/living-face/face-space";
import type { LivingFaceProps } from "./living-face/living-face";
import { StarCard } from "./living-face/star-card";
import { ElementConnection, FaceConnection } from "./living-face/connection-panel";
import { SupportRing, faceColor } from "./living-face/support-ring";
import { coreText } from "@/lib/living-face/core-link";
import { useCanvasPermissions } from "@/hooks/use-canvas-permissions";
import { createTasksFromAI } from "@/lib/ai/task-creation-service";
import type { AssistantFocus } from "@/lib/ai/assistant-focus";
import { creditCostFor } from "@/lib/ai-credit-config";
import { useCollaborationContext } from "@/contexts/collaboration-context";
import { StageScrubber, stageFaceColor } from "./stage-scrubber";
import { MapHelper, type Suggestion } from "./map-helper";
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
  REST_ROTATION,
  blendHue,
  clampRotationX,
  createRotationStore,
  getFrontFaceFromRotation,
  getRotationForEdge,
  getRotationForFace,
  hitCube,
  type CubeFace,
  type CubeHit,
} from "./hypercube-geometry";
import {
  requestTagSuggestions,
  applyTagSuggestions,
  type EnrichedSuggestion,
} from "@/lib/ai/tag-suggestion-service";

// The cube is always in the designer's hands: drag it to turn it, click a face
// to open it, click an edge to see what its two faces share. With nothing open
// it turns slowly by itself. Opening something docks it between the insights
// and the panel, with that face to the front.

const ALL_FACES = CUBE_FACES.map((_, i) => i);
/** A list this long is quicker to search than to read. */
const FILTER_FROM = 8;
// Remembered while the app is open, so a slow device is not tested on every visit.
let livingFaceRuledOut = false;

const NO_SELECTION: string[] = [];
const NO_STAGES: ExperienceFlowStageV2[] = [];
const NO_CHANGES: FaceChange[] = [];
const NO_ELEMENTS: CanvasElement[] = [];
const NO_ONE: { id: string }[] = [];

const SECTION_TO_TAG: Record<string, HypercubeFaceTag> = {
  realityPlanes: "Reality Planes",
  sensoryDomains: "Sensory Domains",
  presence: "Presence Types",
  stateMapping: "State Mapping",
  traitMapping: "Trait Mapping",
  contextAndMeaning: "Meaning Architecture",
  intentionCore: "Core",
};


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

const edgeOf = ([a, b]: FacePair): number | null => {
  const edge = EDGE_ADJACENT_FACES.findIndex((faces) => faces.includes(a) && faces.includes(b));
  return edge === -1 ? null : edge;
};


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
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 1.4;
const DRAG_THRESHOLD = 5;
/** Degrees for each pixel dragged. */
const TURN_SPEED = 0.4;
/** How long the cube stays where it was turned to before it moves on by itself. */
const REST_MS = 5000;
const TURNED_KEY = "cxd-map-turned";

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
  const [previewCore, setPreviewCore] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  /** What is under the pointer on the cube. */
  const [hover, setHover] = useState<CubeHit | null>(null);
  /** Just turned by hand: it stays put for a while. */
  const [resting, setResting] = useState(false);
  /** Where the cube was before it was turned to show something. */
  const homeRotationRef = useRef(REST_ROTATION);
  const [hasTurned, setHasTurned] = useState(true);
  useEffect(() => {
    try {
      setHasTurned(localStorage.getItem(TURNED_KEY) === "1");
    } catch { /* private window: no hint either */ }
  }, []);
  const noteTurned = () => {
    setHasTurned(true);
    try {
      localStorage.setItem(TURNED_KEY, "1");
    } catch { /* shown again next time */ }
  };
  /** null until the insights drawer is opened or closed by hand. */
  const [drawerChoice, setDrawerChoice] = useState<boolean | null>(null);
  const [openList, setOpenList] = useState<"tagged" | "reasons" | null>(null);
  const [listQuery, setListQuery] = useState("");
  // In the constellation: what is selected, what a list row points at, and
  // whether the elements with no way to the core are being shown.
  const [selectedStar, setSelectedStar] = useState<string | null>(null);
  const [pointedStar, setPointedStar] = useState<string | null>(null);
  const [showLoose, setShowLoose] = useState(false);

  // The element whose reason is being looked for, or the two faces being compared.
  const [connecting, setConnecting] = useState<string | null>(null);
  const [pair, setPair] = useState<FacePair | null>(null);
  const pairRef = useRef(pair);
  pairRef.current = pair;

  // How much closer than usual the cube is held, by the wheel, while nothing is open.
  const [zoom, setZoom] = useState(1);
  const [zooming, setZooming] = useState(false);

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

  // With nothing open the cube turns slowly by itself, until it is pointed at,
  // turned by hand, or a face is looked at from the rail.
  const isTurningFree = focusedFaceIndex === null && !isCoreSelected && !isGeneralChatActive;
  useEffect(() => {
    const shouldAutoRotate =
      !reduceMotion && isTurningFree && !pair && !hover && !isDragging && !resting && previewFace === null && !previewCore && !isAnimating;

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
      const next = { x: current.x, y: current.y + AUTO_ROTATION_SPEED * deltaTime };
      rotation.set(next);
      homeRotationRef.current = next;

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
  }, [isAnimating, isTurningFree, pair, hover, isDragging, resting, previewFace, previewCore, reduceMotion, rotation]);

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

  // Hover a face button: turn the cube to that face. Leave: ease back to where
  // it was and let the slow auto-rotation resume. Ignored once something is
  // open (selectFace owns the rotation then).
  const previewFaceHover = useCallback((index: number | null) => {
    if (!isDefaultViewRef.current || pairRef.current) return;
    setPreviewFace(index);
    const cur = rotation.get();
    const base = index === null ? homeRotationRef.current : getRotationForFace(index);
    setTargetRotation({ x: base.x, y: nearestAngle(cur.y, base.y) });
    setIsAnimating(true);
  }, [rotation]);

  const selectFace = useCallback((index: number) => {
    const face = CUBE_FACES[index];
    if (!face) return;
    setPreviewFace(null);
    setPreviewCore(false);
    setConnecting(null);
    setPair(null);

    // Set focused face and clear core/general chat
    setFocusedFaceIndex(index);
    setIsCoreSelected(false);
    setIsGeneralChatActive(false);

    // Rotate cube to bring selected face to FRONT
    const targetRot = getRotationForFace(index);

    setTargetRotation({ x: targetRot.x, y: nearestAngle(rotation.get().y, targetRot.y) });
    setIsAnimating(true);
  }, [rotation]);

  /** Back to the resting tilt, the short way round. */
  const settle = useCallback(() => {
    homeRotationRef.current = REST_ROTATION;
    setTargetRotation({ x: REST_ROTATION.x, y: nearestAngle(rotation.get().y, REST_ROTATION.y) });
    setIsAnimating(true);
  }, [rotation]);

  const focusCore = useCallback(() => {
    // DO NOT call onCoreClick here - that opens the sidebar
    // Sidebar should only open via "Configure" button or double-click
    setPreviewCore(false);
    setConnecting(null);
    setPair(null);
    setFocusedFaceIndex(null);
    setIsCoreSelected(true);
    setIsGeneralChatActive(false);
    settle();
  }, [settle]);

  const returnToDefault = useCallback(() => {
    // Clear selection, return to auto-rotating cube
    setConnecting(null);
    setPair(null);
    setFocusedFaceIndex(null);
    setIsCoreSelected(false);
    setIsGeneralChatActive(false);
    settle();
  }, [settle]);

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
    if (focusedFaceIndex === null && !isCoreSelected && !isGeneralChatActive) return;
    const timer = setTimeout(() => turnTo(focusedFaceIndex), SHOW_CHANGE_MS);
    return () => clearTimeout(timer);
  }, [firstLit, focusedFaceIndex, isCoreSelected, isGeneralChatActive, rotation]);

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
    setPreviewCore(false);
    setConnecting(null);
    setPair(null);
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

  /** Two faces, side by side in the panel. With no face open the cube turns their shared edge to the front, like an open book. */
  const openPair = (a: number, b: number) => {
    setConnecting(null);
    setSelectedStar(null);
    setOpenList(null);
    setPreviewFace(null);
    setPair([a, b]);
    if (focusedFaceIndex !== null) return;
    const edge = edgeOf([a, b]);
    const to = edge === null ? REST_ROTATION : getRotationForEdge(edge);
    const now = rotation.get();
    setTargetRotation({ x: to.x, y: nearestAngle(now.y, to.y) });
    setIsAnimating(true);
  };
  const closePair = () => {
    setPair(null);
    if (focusedFaceIndex !== null) return;
    homeRotationRef.current = REST_ROTATION;
    setTargetRotation({ x: REST_ROTATION.x, y: nearestAngle(rotation.get().y, REST_ROTATION.y) });
    setIsAnimating(true);
  };
  const closePairRef = useRef(closePair);
  closePairRef.current = closePair;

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

      // One step back at a time.
      if (e.key === "Escape") {
        if (connecting) setConnecting(null);
        else if (pair) closePairRef.current();
        else if (selectedStar) setSelectedStar(null);
        else if (focusedFaceIndex !== null || isCoreSelected) returnToDefault();
      }
    };

    // Guard for SSR / environments without window
    if (typeof window === "undefined") return;

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectFace, focusCore, returnToDefault, focusedFaceIndex, isCoreSelected, selectedStar, connecting, pair]);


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

  // What holds the core up, and what each two faces have in common.
  const elements: CanvasElement[] = project?.canvasLayout?.elements || NO_ELEMENTS;
  const support = useMemo(() => (project ? readSupport(project) : null), [project]);
  const resonance = useMemo(() => {
    const edges = EDGE_ADJACENT_FACES.map(([faceA, faceB]) => ({
      faceA,
      faceB,
      count: support?.shared.get(pairKey(faceA, faceB))?.length ?? 0,
      hue: blendHue(CUBE_FACES[faceA].tint.hue, CUBE_FACES[faceB].tint.hue),
    }));
    return { edges, maxCount: Math.max(0, ...edges.map((e) => e.count)) };
  }, [support]);
  const onFace = support?.faces.map((f) => f.total) ?? [];
  const weakest = support ? weakestPair(onFace, support.shared) : null;
  const weakestAfter = support && pair ? weakestPair(onFace, support.shared, pairKey(pair[0], pair[1])) : null;

  const focusedFace =
    focusedFaceIndex !== null ? CUBE_FACES[focusedFaceIndex] : null;
  const chatAccentHue = focusedFace?.tint.hue ?? (isCoreSelected ? 195 : 220);
  const focusedFaceTag = focusedFace ? SECTION_TO_TAG[focusedFace.id] : null;
  const focusedTaggedElements: CanvasElement[] = focusedFaceTag ? getTaggedElementsForFace(focusedFaceTag) : NO_ELEMENTS;
  const coreTaggedElements: CanvasElement[] = isCoreSelected ? getTaggedElementsForFace("Core") : NO_ELEMENTS;
  const activeTaggedElements: CanvasElement[] = focusedFaceTag ? focusedTaggedElements : coreTaggedElements;
  const taggedNames = activeTaggedElements.map((element) => ({ element, name: elementName(element) }));


  // Generate face summary
  const faceSummary = useMemo(() => {
    if (!focusedFace) return "";
    return generateFaceSummary(focusedFace, project, focusedTaggedElements);
  }, [focusedFace, project, focusedTaggedElements]);

  const isDefaultView = focusedFaceIndex === null && !isCoreSelected && !isGeneralChatActive;
  const isDefaultViewRef = useRef(isDefaultView);
  isDefaultViewRef.current = isDefaultView;

  // The insights drawer and chat open with the click; the cube docks behind them.
  const hasSelection = !isDefaultView;

  // By itself the drawer only opens where it leaves room for the cube.
  const isPanelOpen = drawerChoice ?? workLayout(sceneSize.width, sceneSize.height, true).roomy;
  const layout = useMemo(() => workLayout(sceneSize.width, sceneSize.height, isPanelOpen), [sceneSize, isPanelOpen]);
  const home = useMemo(() => homeLayout(sceneSize.width, sceneSize.height, pair !== null), [sceneSize, pair]);
  const isWorking = hasSelection;
  const namesShown = isDefaultView && !home.compact;
  // On a phone the open panel covers the cube.
  const canTurn = isWorking ? layout.roomy : !(home.phone && pair);

  const cubePosition = useMemo(() => {
    if (!isWorking) return { ...home.cube, scale: Math.round(home.cube.scale * zoom * 100) / 100 };
    // Beside the chat: as large as the space between the rail and the chat allows.
    if (!layout.roomy) return { scale: 0.4, x: "calc(100% - 180px)", y: "140px" };
    // At its resting tilt the cube is wider corner to corner than a face seen straight on.
    const faceOn = focusedFaceIndex !== null || firstLit !== null;
    return faceOn ? layout.cube : { ...layout.cube, scale: Math.round(layout.cube.scale * 78) / 100 };
  }, [isWorking, layout, home, zoom, focusedFaceIndex, firstLit]);
  // Zooming follows the wheel; everything else glides.
  const moveMs = zooming ? Math.min(dockMs, 120) : dockMs;

  // ── Turning the cube, and choosing on it ──
  const pointOn = (e: { clientX: number; clientY: number }) => {
    const box = sceneRef.current!.getBoundingClientRect();
    const at = (from: number, middle: string) => (from - parseFloat(middle)) / cubePosition.scale + 400;
    return { x: at(e.clientX - box.left, cubePosition.x), y: at(e.clientY - box.top, cubePosition.y) };
  };
  const hitAt = (e: { clientX: number; clientY: number }, touch: boolean) => {
    const { x, y } = pointOn(e);
    return hitCube(rotation.get(), x, y, (touch ? 16 : 8) / cubePosition.scale);
  };
  const onPanel = (e: { target: EventTarget }) => !!(e.target as HTMLElement).closest(".hypercube-ui-panel, input, textarea");
  const dragRef = useRef<{ id: number; startX: number; startY: number; x: number; y: number; moved: boolean } | null>(null);
  // Letting go after a turn also clicks whatever is there.
  const justTurnedRef = useRef(false);

  const startTurn = (e: React.PointerEvent) => {
    justTurnedRef.current = false;
    if (!canTurn || e.button !== 0 || !e.isPrimary || onPanel(e)) return;
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: false };
  };
  const turn = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) {
      if (e.pointerType === "touch") return;
      // With a face open, the stars in it are what is pointed at.
      const hit = !canTurn || focusedFaceIndex !== null || onPanel(e) || previewFace !== null ? null : hitAt(e, false);
      setHover((was) => (JSON.stringify(was) === JSON.stringify(hit) ? was : hit));
      return;
    }
    if (drag.id !== e.pointerId) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
      drag.moved = true;
      sceneRef.current?.setPointerCapture(e.pointerId);
      setIsDragging(true);
      setIsAnimating(false);
      setHover(null);
      noteTurned();
    }
    const now = rotation.get();
    const next = { x: clampRotationX(now.x - (e.clientY - drag.y) * TURN_SPEED), y: now.y + (e.clientX - drag.x) * TURN_SPEED };
    rotation.set(next);
    homeRotationRef.current = next;
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const endTurn = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;
    justTurnedRef.current = true;
    setIsDragging(false);
    // An open face gives way to whichever one was turned to the front.
    if (focusedFaceIndex !== null) selectFace(getFrontFaceFromRotation(rotation.get().x, rotation.get().y));
    else setResting(true);
  };
  const clickCube = (e: React.MouseEvent) => {
    if (justTurnedRef.current) {
      justTurnedRef.current = false;
      return;
    }
    if (!canTurn || onPanel(e)) return;
    if (selectedStar || focusedFaceIndex !== null) {
      setSelectedStar(null);
      setOpenList(null);
      return;
    }
    const hit = hitAt(e, (e.nativeEvent as PointerEvent).pointerType === "touch");
    if (!hit) return;
    noteTurned();
    if (hit.kind === "face") selectFace(hit.face);
    else openPair(EDGE_ADJACENT_FACES[hit.edge][0], EDGE_ADJACENT_FACES[hit.edge][1]);
  };
  // It rests where it was left before it starts turning by itself again.
  useEffect(() => {
    if (!resting || hover) return;
    const timer = setTimeout(() => setResting(false), REST_MS);
    return () => clearTimeout(timer);
  }, [resting, hover]);
  useEffect(() => setHover(null), [focusedFaceIndex, isCoreSelected, isGeneralChatActive, pair]);

  // Not a React handler, because those can't keep the page from zooming on a trackpad pinch.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !isDefaultView) return;
    let timer: ReturnType<typeof setTimeout>;
    const onWheel = (e: WheelEvent) => {
      if (onPanel(e as unknown as { target: EventTarget })) return;
      e.preventDefault();
      setZooming(true);
      setZoom((was) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, was - Math.sign(e.deltaY) * 0.06)));
      clearTimeout(timer);
      timer = setTimeout(() => setZooming(false), 250);
    };
    scene.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(timer);
      setZooming(false);
      scene.removeEventListener("wheel", onWheel);
    };
  }, [isDefaultView]);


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
    setOpenList(null);
    setListQuery("");
  }, [insideFace, currentChatKey]);
  // Selected things can be deleted, or folded away, while they are selected.
  const selected = useMemo(() => (LivingFace && constellation && selectedStar && focusOn(constellation, selectedStar) ? selectedStar : null), [LivingFace, constellation, selectedStar]);
  // A card folded into its container is pointed at there.
  const starFor = (id: string | null) => (id ? constellation?.stars.find((s) => s.id === id || s.holds.some((h) => h.id === id))?.id : undefined);
  const pointed = openList === "tagged" && !selected ? starFor(pointedStar) : undefined;
  const connectedStar = starFor(connecting);
  const pairStar = !pair || !constellation ? undefined
    : constellation.face === null ? constellation.links.find((l) => l.id === `bridge|${pairKey(pair[0], pair[1])}`)?.id
    : starFor(faceId(pair[0] === constellation.face ? pair[1] : pair[0]));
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
  const [draft, setDraft] = useState<(AssistantDraft & { id: string; send?: boolean }) | undefined>();
  const askStar = (star: Star) => setDraft({ id: uuidv4(), ...askAboutStar(star, project?.canvasLayout?.elements || []) });
  const askLink = (link: StarLink) => setDraft({ id: uuidv4(), ...askAboutLink(link, constellation!.stars, project?.canvasLayout?.elements || []) });
  const { access: canvasAccess } = useCanvasPermissions(project?.id ?? null);
  const canConnect = canvasAccess?.canEdit ?? true;
  const core = project ? coreText(project) : "";
  const toConnect = (insideFace !== null ? constellation?.toReflect : support?.toReflect) ?? NO_ONE;
  const connect = (id: string) => {
    const faces = support?.standing.get(id)?.faces ?? [];
    if (faces.length === 0) return;
    // Seen on the open face when it is there, else on its own.
    if (focusedFaceIndex === null || !faces.includes(focusedFaceIndex)) selectFace(faces[0]);
    setPair(null);
    setShowLoose(false);
    setOpenList(null);
    setSelectedStar(null);
    setConnecting(id);
  };
  const selectStar = (id: string | null) => {
    const star = constellation?.stars.find((s) => s.id === id);
    const link = constellation?.links.find((l) => l.id === id);
    const from = link && constellation!.stars.find((s) => s.id === link.from);
    const to = link && constellation!.stars.find((s) => s.id === link.to);
    if (star?.kind === "element") return connect(star.id);
    if (star?.kind === "face" && focusedFaceIndex !== null) return openPair(focusedFaceIndex, star.toFace!);
    if (from?.kind === "element" && to?.id === CORE_ID) return connect(from.id);
    if (link?.kind === "bridge") return openPair(from!.toFace!, to!.toFace!);
    if (link?.kind === "face" && focusedFaceIndex !== null) return openPair(focusedFaceIndex, to!.toFace!);
    setConnecting(null);
    setPair(null);
    setOpenList(null);
    setSelectedStar(id);
  };
  const keepWhy = (id: string, why: string) =>
    useCXDStore.getState().updateCanvasElement(id, { coreLink: { why, core, at: new Date().toISOString() } });
  const keepPair = (a: number, b: number, words: string) => {
    const escaped = words.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const between = `${CUBE_FACES[a].label} ↔ ${CUBE_FACES[b].label}`;
    // Short enough, the thought is its own title.
    const short = words.length <= 80 && !words.includes("\n");
    // It sits on both faces, so the thought is itself what joins them.
    const card: FreeformElement = {
      id: uuidv4(),
      type: "freeform",
      cardType: "note",
      noteTitle: short ? words : between,
      noteBody: short ? `<p>${between}</p>` : `<p>${escaped.replace(/\n+/g, "</p><p>")}</p>`,
      content: "",
      // Waits in the Inbox, so the place is decided when it is taken out.
      x: 0,
      y: 0,
      width: 300,
      height: 300,
      zIndex: Date.now() + Math.random(),
      emoji: "🔗",
      hypercubeTags: [SECTION_TO_TAG[CUBE_FACES[a].id], SECTION_TO_TAG[CUBE_FACES[b].id]],
      inInbox: true,
      style: { bgColor: "linear-gradient(135deg, #2A0A3D 0%, #4B1B6B 50%, #0B2C5A 100%)", textColor: "#ffffff" },
    };
    useCXDStore.getState().addCanvasElements([card]);
  };
  const askHere = (text: string) => {
    openGeneralChat();
    setDraft({ id: uuidv4(), text, tags: [], send: true });
  };
  const listed = listQuery.trim() ? taggedNames.filter((t) => t.name.toLowerCase().includes(listQuery.trim().toLowerCase())) : taggedNames;
  const listHue = focusedFace ? focusedFace.tint.hue : 270;
  const heldShare = support && support.total > 0 ? Math.round((support.held / support.total) * 100) : 0;

  // One suggestion for where to start, shown while nothing is open.
  const projectId = project?.id;
  const step = useMemo(
    () => (isDefaultView && project ? nextStep(project, diagnostics, faceCompletions, loadDismissedInsights(projectId)) : null),
    [isDefaultView, project, diagnostics, faceCompletions, projectId],
  );
  const workOnStep = () => {
    if (!step) return;
    if (!step.ask) {
      if (canConnect && core && toConnect.length > 0) connect(toConnect[0].id);
      else if (weakest) openPair(weakest[0], weakest[1]);
      else focusCore();
      return;
    }
    setSelectedStageId(step.stageId ?? null);
    const faceIndex = CUBE_FACES.findIndex((f) => f.id === step.faceId);
    if (faceIndex !== -1) selectFace(faceIndex);
    else openGeneralChat();
    setPendingInsightContext({ issueSummary: step.text, dataPoints: {}, suggestedQuestions: [step.ask], relatedFaceIds: [], userQuestion: step.ask } as EnrichedDiagnostic["chatContext"]);
  };


  // Where to begin: the next step, what has no reason yet, and the two faces with least between them.
  const suggestions: Suggestion[] = [];
  if (step && !selectedStage && (step.ask || !weakest)) {
    suggestions.push({
      id: "step", text: step.text, action: step.ask ? "Work on it" : "Show me", color: step.faceId ? stageFaceColor(step.faceId) : "#ffffff",
      title: step.ask ? "Opens this face with a request you can edit before sending" : "Opens a connection to think about", onClick: workOnStep,
    });
  }
  if (isDefaultView && canConnect && toConnect.length > 0) {
    suggestions.push(core
      ? { id: "connect", text: `${toConnect.length === 1 ? "1 element isn't" : `${toConnect.length} elements aren't`} tied to your core`, action: "Connect", color: stageFaceColor("intentionCore"), title: "One question at a time, in your own words", onClick: () => connect(toConnect[0].id) }
      : { id: "core", text: "Your core isn't written yet", action: "Write it", color: stageFaceColor("intentionCore"), title: "The one thing everything here should serve", onClick: onCoreClick });
  }
  if (isDefaultView && weakest) {
    const [a, b] = weakest;
    const count = support?.shared.get(pairKey(a, b))?.length ?? 0;
    suggestions.push({
      id: "pair", text: `${CUBE_FACES[a].shortLabel} and ${CUBE_FACES[b].shortLabel} share ${count === 0 ? "nothing yet" : count === 1 ? "1 element" : `${count} elements`}`,
      action: "Look", color: `linear-gradient(90deg, ${faceColor(a)}, ${faceColor(b)})`, title: "How these two faces shape each other", onClick: () => openPair(a, b),
    });
  }

  const askPair = (a: number, b: number) => {
    const shared = support?.shared.get(pairKey(a, b)) ?? [];
    if (!hasSelection) openGeneralChat();
    setPair(null);
    setDraft({ id: uuidv4(), ...askAboutPair([a, b], shared, elements) });
  };
  const connectedElement = connecting ? elements.find((el) => el.id === connecting) : undefined;
  const others = toConnect.filter((t) => t.id !== connecting);
  const panel = !project || !support ? null : connectedElement ? {
    key: "element",
    content: (
      <ElementConnection
        project={project}
        element={connectedElement}
        face={focusedFaceIndex ?? support.standing.get(connectedElement.id)?.faces[0] ?? 0}
        support={support}
        canEdit={canConnect}
        next={others.length > 0 ? { id: others[0].id, left: others.length } : null}
        onKeep={(why) => keepWhy(connectedElement.id, why)}
        onNext={connect}
        onClose={() => setConnecting(null)}
        onOpen={() => openElement(connectedElement.id)}
        onEditCore={onCoreClick}
        onAsk={() => {
          setConnecting(null);
          const star = constellation?.stars.find((s) => s.id === connectedElement.id);
          setDraft({ id: uuidv4(), ...(star ? askAboutStar(star, elements) : { text: `About ${elementName(connectedElement)}: `, tags: [] }) });
        }}
      />
    ),
  } : pair ? {
    key: "pair",
    content: (
      <FaceConnection
        key={pairKey(pair[0], pair[1])}
        project={project}
        pair={pair}
        essence={(f) => FACE_BLURBS[CUBE_FACES[f].id].essence}
        summary={(f) => generateFaceSummary(CUBE_FACES[f], project, getTaggedElementsForFace(SECTION_TO_TAG[CUBE_FACES[f].id]))}
        support={support}
        canEdit={canConnect}
        onKeep={(words) => keepPair(pair[0], pair[1], words)}
        onNext={weakestAfter ? () => openPair(weakestAfter[0], weakestAfter[1]) : null}
        onGoToFace={selectFace}
        onOpenElement={openElement}
        onAsk={() => askPair(pair[0], pair[1])}
        onClose={closePair}
      />
    ),
  } : null;

  // Pointed at from the rail or on the cube itself: a face, an edge or the core.
  const asideFace = previewFace ?? (hover?.kind === "face" ? hover.face : null);
  const asideFor = previewCore ? "core" : asideFace !== null ? CUBE_FACES[asideFace].id : hover?.kind === "edge" ? `edge-${hover.edge}` : null;
  const renderAside = () => {
    const cardStyle = (hue: number): React.CSSProperties => ({
      background: `linear-gradient(160deg, hsl(${hue} 35% 12% / 0.88), hsl(${hue} 30% 5% / 0.88))`,
      borderColor: `hsl(${hue} 55% 55% / 0.45)`,
      boxShadow: `0 0 40px hsl(${hue} 70% 55% / 0.18), inset 0 1px 1px hsl(${hue} 70% 70% / 0.15)`,
    });
    const card = "rounded-2xl border p-5 backdrop-blur-md";
    if (previewCore) {
      return (
        <div className={card} style={cardStyle(270)}>
          <h3 className="text-base font-semibold leading-tight text-violet-100">Core</h3>
          <p className="mt-2 line-clamp-6 whitespace-pre-line text-sm leading-relaxed text-white/85">{core.split(" / ").join("\n") || "Not written yet. It is the one thing everything here should serve."}</p>
          {support && support.total > 0 && (
            <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-4">
              <SupportRing support={support} size={72} />
              <p className="text-xs leading-relaxed text-white/75">{heldText(support.total, support.held)}. Each arc is a face.</p>
            </div>
          )}
        </div>
      );
    }
    if (asideFace === null) {
      if (hover?.kind !== "edge") return null;
      const [a, b] = EDGE_ADJACENT_FACES[hover.edge];
      const shared = support?.shared.get(pairKey(a, b)) ?? [];
      return (
        <div className={card} style={cardStyle(Math.round(blendHue(CUBE_FACES[a].tint.hue, CUBE_FACES[b].tint.hue)))}>
          <h3 className="text-base font-semibold leading-snug">
            <span style={{ color: faceColor(a) }}>{CUBE_FACES[a].shortLabel}</span> <span className="font-normal text-white/60">and</span> <span style={{ color: faceColor(b) }}>{CUBE_FACES[b].shortLabel}</span>
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-white/80">{relationOf(a, b)}</p>
          <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-white/65">
            {shared.length === 0 ? "Nothing sits on both yet." : `${shared.length} on both: ${shared.slice(0, 2).map((s) => s.label).join(", ")}${shared.length > 2 ? ` and ${shared.length - 2} more` : ""}.`}
          </p>
        </div>
      );
    }
    const face = CUBE_FACES[asideFace];
    const blurb = FACE_BLURBS[face.id];
    const hue = face.id === "realityPlanes" ? 286 : face.tint.hue;
    const Icon = FACE_ICONS[face.id] || Box;
    const count = faceVisuals[face.id].elementCount;
    return (
      <div className={card} style={cardStyle(hue)}>
        <div className="flex items-center gap-3">
          <span
            className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full border"
            style={{ borderColor: `hsl(${hue} 55% 55% / 0.6)`, background: `hsl(${hue} 40% 10%)`, boxShadow: `0 0 20px hsl(${hue} 70% 55% / 0.35)` }}
          >
            <Icon className="h-5 w-5" style={{ color: `hsl(${hue} 80% 75%)` }} />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-semibold leading-tight" style={{ color: `hsl(${hue} 70% 88%)` }}>{face.label}</h3>
            <p className="mt-0.5 text-xs" style={{ color: `hsl(${hue} 50% 70%)` }}>{face.semanticRole}</p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-white/80">{blurb?.essence}</p>
        <p className="mt-3 border-t pt-3 text-sm leading-relaxed text-white/65" style={{ borderColor: `hsl(${hue} 40% 40% / 0.3)` }}>{blurb?.impact}</p>
        <p className="mt-3 text-xs text-white/60">
          {selectedStage && activeStageFaces?.[face.id as StageFaceId]
            ? `${selectedStage.name}: ${activeStageFaces[face.id as StageFaceId].summary}`
            : `${Math.round(faceVisuals[face.id].completion * 100)}% developed`} · {count > 0 ? `${count} tagged element${count === 1 ? "" : "s"}` : "nothing tagged yet"}
        </p>
      </div>
    );
  };

  const renderAssistantButton = () => (
    <button
      data-tour-id="map-cyberdelic-tab"
      onClick={(e) => {
        e.stopPropagation();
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
        borderColor: isGeneralChatActive ? "hsl(220 60% 60%)" : "hsl(220 20% 25%)",
        boxShadow: isGeneralChatActive
          ? "0 0 25px hsl(220 60% 60% / 0.5), 0 0 50px hsl(220 60% 60% / 0.25), inset 0 1px 1px hsl(220 60% 60% / 0.2)"
          : "inset 0 1px 1px hsl(220 20% 20% / 0.3)",
      }}
      title="Cyberdelic Assistant"
    >
      <span className="w-12 h-12 shrink-0 flex items-center justify-center">
        <NextImage src="/images/CXD Logo 2.png" alt="AI" width={28} height={28} className={cn("w-7 h-7 object-contain transition-all duration-300", isGeneralChatActive ? "opacity-100" : "opacity-85")} />
      </span>
      <span
        className="overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-out max-w-0 opacity-0 group-hover:max-w-[160px] group-hover:pr-4 group-hover:opacity-100"
        style={{ color: "hsl(220 60% 72%)" }}
      >
        Assistant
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
        onToggle={() => {
          setDrawerChoice(!(isPanelOpen && hasSelection));
          // Insights are read with something open; from the whole cube, that is the assistant.
          if (!hasSelection) openGeneralChat();
        }}
      />
      {/* 3D Scene Container */}
      <div
        ref={sceneRef}
        className={cn(
          "absolute inset-0 touch-none select-none overflow-hidden [&_.hypercube-ui-panel]:select-text",
          isDragging ? "cursor-grabbing" : hover ? "cursor-pointer" : canTurn ? "cursor-grab" : "cursor-default",
        )}
        onPointerDown={startTurn}
        onPointerMove={turn}
        onPointerUp={endTurn}
        onPointerCancel={endTurn}
        onPointerLeave={() => setHover(null)}
        onClick={clickCube}
      >
        <HypercubeScene
          rotationStore={rotation}
          position={cubePosition}
          dockMs={moveMs}
          atHome={isDefaultView}
          named={isDefaultView && !pair && previewFace === null && (hover !== null || isDragging || resting)}
          previewFace={previewFace ?? (isDefaultView && hover?.kind === "face" ? hover.face : null)}
          hoveredEdge={hover?.kind === "edge" ? hover.edge : null}
          focusedFaceIndex={focusedFaceIndex}
          isCoreSelected={isCoreSelected}
          selectedEdgeIndex={pair && focusedFaceIndex === null ? edgeOf(pair) : null}
          resonance={resonance}
          faceVisuals={preview?.visuals ?? shownVisuals}
          litFaces={litFaces}
          glass={!!LivingFace}
        />
        {LivingFace && constellation && project && (
          <LivingFace
            rotationStore={rotation}
            position={cubePosition}
            dockMs={moveMs}
            still={reduceMotion}
            constellation={constellation}
            interactive={isWorking && layout.roomy && !isDragging}
            completion={insideFace === null ? 0.5 : (preview?.visuals ?? shownVisuals)[CUBE_FACES[insideFace].id].completion}
            core={coreWeight(project)}
            working={assistantWorking}
            workingOn={workingOn}
            focusId={pointed ?? connectedStar ?? pairStar ?? selected ?? (showLoose ? LOOSE : null)}
            onSelect={selectStar}
            onOpenStar={openStar}
            onGoToFace={selectFace}
            onUnavailable={dropLivingFace}
          />
        )}


        {/* What is pointed at, in the free space beside the cube. */}
        <AnimatePresence mode="wait">
          {isDefaultView && !pair && home.aside && asideFor && (
            // Static wrapper centres vertically; framer owns only the inner slide/fade
            // (its transform would otherwise override a centring translate).
            <div key={asideFor} className="pointer-events-none absolute z-20 -translate-y-1/2" style={{ ...home.aside, top: home.cube.y }}>
              <motion.div
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {renderAside()}
              </motion.div>
            </div>
          )}
        </AnimatePresence>


        {/* The selected stage takes the hover card's place while no face is hovered. */}
        {isDefaultView && !pair && !asideFor && selectedStage && activeStageFaces && (
          <div
            className="hypercube-ui-panel chat-scrollbar absolute z-30 max-h-[calc(100%-96px)] overflow-y-auto"
            style={home.aside ? { ...home.aside, top: home.cube.y, transform: "translateY(-50%)" } : { right: 12, top: 76, width: 280 }}
          >
            <StageCard
              stage={selectedStage}
              faces={activeStageFaces}
              onClose={() => setSelectedStageId(null)}
              onAskAssistant={openGeneralChat}
            />
          </div>
        )}

        {stages.length > 0 && (
          <div
            className={cn(
              "hypercube-ui-panel pointer-events-none absolute top-4 z-[35] flex justify-center",
              isWorking && !layout.roomy && "hidden",
            )}
            style={isWorking ? { left: layout.left - 36, width: layout.right - layout.left + 36 } : { left: 44, width: home.free - 88 }}
          >
            <div className="pointer-events-auto min-w-0 max-w-full">
              <StageScrubber stages={stages} faces={preview?.stageFaces ?? stageFaces} faceId={focusedFace?.id} selectedId={selectedStage?.id ?? null} onSelect={setSelectedStageId} />
            </div>
          </div>
        )}

        {/* Said once, until it has been done once. */}
        {isDefaultView && !pair && !hasTurned && (
          <p
            className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap text-xs text-white/60"
            style={{ left: home.cube.x, top: `calc(${home.cube.y} + ${Math.round(CUBE_REACH * home.cube.scale + 8)}px)` }}
          >
            Drag to turn. Click a face or an edge to open it.
          </p>
        )}

        {isDefaultView && !(home.phone && pair) && (
          <div className="hypercube-ui-panel pointer-events-none absolute bottom-4 z-30 flex justify-center" style={{ left: 16, width: home.free - 32 }}>
            <MapHelper
              suggestions={suggestions.slice(0, home.free >= 1040 ? 3 : home.phone || home.free >= 700 ? 2 : 1)}
              placeholder={home.phone ? "Ask about your design" : selectedStage ? `Ask about ${selectedStage.name}, or say what to change` : "Ask about your design, or say what to change"}
              onAsk={askHere}
              onOpen={openGeneralChat}
            />
          </div>
        )}


        {/* Face selector — compact vertical rail of icon circles that expand
            on hover (or while selected) to reveal their label. */}
        <div
          // overflow must be fully visible: with overflow-y-auto the browser
          // forces overflow-x to auto too, clipping the buttons' glow.
          className="hypercube-ui-panel absolute -translate-y-1/2 flex flex-col gap-2 z-30 items-start p-2 transition-[left,top] duration-[900ms] ease-[cubic-bezier(0.55,0,0.2,1)] overflow-visible"
          // Beside the insights drawer once something is open; the drawer slides in to meet it.
          style={hasSelection ? { left: layout.railLeft - 8, top: "50%" } : { left: home.railLeft - 8, top: home.cube.y }}
          data-tour-id="map-face-selector"
        >
          {/* The assistant: the bar under the cube until something is open, then here. */}
          {hasSelection && renderAssistantButton()}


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
                  if (focusedFaceIndex === index) {
                    onSelectSection(face.id);
                  } else {
                    selectFace(index);
                  }
                }}
                className={cn(
                  "group relative flex items-center h-12 rounded-full border transition-all duration-300",
                  namesShown && "w-[184px]",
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
                    namesShown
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
                {namesShown && <span className="ml-auto pr-4 text-xs tabular-nums text-white/60">{developed}%</span>}
              </button>
            );
          })}

          {/* Core: its ring is how much of the design says how it serves it. */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              focusCore();
            }}
            onMouseEnter={() => isDefaultView && setPreviewCore(true)}
            onMouseLeave={() => setPreviewCore(false)}
            className={cn(
              "group relative flex items-center h-12 rounded-full border transition-all duration-300",
              namesShown && "w-[184px]",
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
            title={`Focus Core. ${support ? heldText(support.total, support.held) : ""}`}
          >
            <span className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <Target
                className="w-5 h-5 transition-transform duration-300 group-hover:scale-110"
                style={{ color: isCoreSelected ? "hsl(270 80% 75%)" : "hsl(270 60% 70%)" }}
              />
              <svg aria-hidden viewBox="0 0 48 48" className="pointer-events-none absolute -left-px -top-px h-12 w-12 -rotate-90">
                <circle
                  cx="24" cy="24" r="22.5" fill="none" stroke="hsl(270 80% 75%)" strokeWidth="2.5" strokeLinecap="round"
                  pathLength={100} strokeDasharray={`${heldShare} 100`} opacity={heldShare > 0 ? 0.9 : 0}
                  style={{ transition: "stroke-dasharray 0.5s ease" }}
                />
              </svg>
            </span>
            <span
              className={cn(
                "overflow-hidden whitespace-nowrap text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-out",
                namesShown
                  ? "max-w-[160px] pl-2 opacity-100"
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
            {namesShown && support && support.total > 0 && <span className="ml-auto pr-4 text-xs tabular-nums text-white/60">{support.held}/{support.total}</span>}
          </button>


        </div>

        {/* The four faces next to the open one, on the sides they really are. */}
        {isWorking && layout.roomy && focusedFaceIndex !== null && firstLit === null && (
          <nav
            aria-label="Neighbouring faces"
            className={cn("hypercube-ui-panel pointer-events-none absolute z-20 transition-opacity duration-300", (isDragging || isAnimating) && "opacity-0")}
            style={{ left: cubePosition.x, top: cubePosition.y }}
          >
            {CUBE_FACES.map((face, index) => {
              const { u, v } = wayTo(focusedFaceIndex, index);
              // The face itself, and the one on the far side.
              if (index === focusedFaceIndex || (u !== 0 && v !== 0)) return null;
              const half = (cubePosition.scale * CUBE_SIZE) / 2;
              const beside = u !== 0;
              const FaceIcon = FACE_ICONS[face.id] || Box;
              const count = support?.shared.get(pairKey(focusedFaceIndex, index))?.length ?? 0;
              const color = faceColor(index);
              return (
                <button
                  key={face.id}
                  type="button"
                  onClick={() => selectFace(index)}
                  title={`Go to ${face.label}. ${count === 0 ? "Nothing shared with it yet" : `${count} shared with it`}`}
                  className={cn(
                    "pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-white/80 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                    beside ? "w-[62px] flex-col rounded-2xl py-1" : "h-8 rounded-full border border-white/[0.12] bg-black/45 px-3 hover:border-white/35",
                    // The open card takes its place.
                    v > 0 && ((selected && !panel) || openList) && "invisible",
                  )}
                  style={{ left: Math.sign(u) * (half + 38), top: Math.sign(v) * (half + 20) }}
                >
                  <span className={cn("flex items-center justify-center", beside && "h-9 w-9 rounded-full border border-white/15 bg-black/45")}>
                    <FaceIcon className="h-4 w-4" style={{ color }} />
                  </span>
                  {face.shortLabel}
                  {count > 0 && <span className="text-[11px] tabular-nums text-white/60">{count}</span>}
                </button>
              );
            })}
          </nav>
        )}


        {isWorking && layout.roomy && (
          <div
            className={cn("pointer-events-none absolute z-10 flex justify-center px-2", ((selected && !panel) || openList) && "invisible")}
            // Below the way to the face under this one, where the open card goes too.
            style={{ left: layout.left, width: layout.right - layout.left, top: `calc(${layout.cube.y} + ${Math.round((layout.cube.scale * CUBE_SIZE) / 2 + 42)}px)` }}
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

        {/* The assistant, docked right so the cube stays in view beside it */}
        {(focusedFace || isGeneralChatActive || isCoreSelected) && currentChatKey && (
          <motion.div
            className="hypercube-ui-panel absolute bottom-4 right-4 top-4 z-20"
            style={{ width: layout.chatWidth }}
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <div className={cn("h-full", panel && "invisible")} data-tour-id="map-chat-panel">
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

        {/* A connection being looked at takes the chat's place; the chat waits behind it. */}
        {panel && (
          <motion.div
            key={panel.key}
            className={cn("hypercube-ui-panel absolute", home.phone ? "z-[60]" : "z-40")}
            style={isWorking && layout.roomy ? { top: 16, bottom: 16, right: 16, width: layout.chatWidth } : home.phone ? { top: 8, bottom: 8, left: 8, right: 8 } : { top: 16, bottom: 16, right: 16, width: home.panelWidth }}
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {panel.content}
          </motion.div>
        )}

        {/* Under the cube: what is tagged to this face, and tagging what is not */}
        {isWorking && layout.roomy && (
          <div
            className="hypercube-ui-panel pointer-events-none absolute z-20 flex flex-col items-center gap-2"
            style={{ left: layout.left, width: layout.right - layout.left, bottom: 16 }}
          >
            {suggestNote && (
              <div role="status" className="max-w-[280px] rounded-lg border border-border bg-card/95 px-3 py-2 text-xs text-muted-foreground shadow-lg">
                {suggestNote}
              </div>
            )}
            {selected && constellation && !panel && (
              <StarCard
                constellation={constellation}
                selected={selected}
                onSelect={selectStar}
                onGoToFace={selectFace}
                onOpenElement={openElement}
                onOpenStar={openStar}
                onAskStar={askStar}
                onAskLink={askLink}
              />
            )}
            {!selected && openList === "tagged" && taggedNames.length > 0 && (
              <div
                id="map-tagged-list"
                className="chat-scrollbar pointer-events-auto max-h-[min(48vh,400px)] w-[min(340px,100%)] space-y-1.5 overflow-y-auto rounded-2xl border bg-card/95 p-2 shadow-2xl backdrop-blur-xl"
                style={{ "--chat-scrollbar-hue": listHue, borderColor: `hsl(${listHue} 40% 45% / 0.35)` } as React.CSSProperties}
              >
                {taggedNames.length >= FILTER_FROM && (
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
                {listed.map(({ element, name }) => {
                  const Icon = ELEMENT_TYPE_ICONS[element.type] || Box;
                  const standing = support?.standing.get(element.id);
                  const isHeld = standing?.bond === "held";
                  return (
                    <div
                      key={element.id}
                      onMouseEnter={() => setPointedStar(element.id)}
                      onMouseLeave={() => setPointedStar(null)}
                      className="group flex items-start gap-1 rounded-lg border border-white/[0.12] pr-1.5 transition-colors hover:border-white/35"
                    >
                      <button
                        type="button"
                        onClick={() => (standing ? connect(element.id) : openElement(element.id))}
                        title={standing ? (isHeld ? "See how it serves your core" : "Say how it serves your core") : "Open"}
                        className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        <Icon className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block text-xs leading-snug text-foreground [overflow-wrap:anywhere]">{name}</span>
                          {standing && (
                            <span className={cn("mt-0.5 block text-[11px] leading-snug", isHeld ? "text-sky-200" : "text-white/55")}>
                              {isHeld ? "Serves your core" : standing.bond === "moved" ? "Your core changed since" : "Not tied to your core yet"}
                            </span>
                          )}
                        </span>
                      </button>
                      {onPreviewElement && (
                        <button type="button" onClick={() => onPreviewElement(element)} className="mt-1.5 rounded p-1 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground" title="Quick View">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onNavigateToElement && (
                        <button type="button" onClick={() => onNavigateToElement(element.id)} className="mt-1.5 rounded p-1 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground" title="View on Canvas">
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {!selected && openList === "reasons" && support && (
              <ul
                id="map-reasons-list"
                className="chat-scrollbar pointer-events-auto max-h-[min(48vh,400px)] w-[min(380px,100%)] space-y-1.5 overflow-y-auto rounded-2xl border border-violet-300/25 bg-card/95 p-2 shadow-2xl backdrop-blur-xl"
              >
                {support.reasons.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => connect(r.id)} className="block w-full rounded-lg border border-white/[0.12] px-3 py-2 text-left transition-colors hover:border-white/35">
                      <span className="block text-[13px] leading-relaxed text-white [overflow-wrap:anywhere]">“{r.why}”</span>
                      <span className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-white/65">
                        <span aria-hidden className="mt-[5px] h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ backgroundColor: faceColor(r.faces[0]) }} />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{r.label}{r.moved ? ". Your core has changed since" : ""}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className={cn("flex flex-wrap items-center justify-center gap-2", selected && !panel && "hidden")}>
              {canConnect && toConnect.length > 0 && (
                <button
                  type="button"
                  onClick={() => connect(toConnect[0].id)}
                  onPointerEnter={() => setShowLoose(true)}
                  onPointerLeave={() => setShowLoose(false)}
                  title="Find out, one question at a time, how each element serves the core"
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-violet-300/50 bg-violet-500/25 px-3.5 text-xs font-medium text-violet-50 shadow-lg backdrop-blur transition-colors hover:bg-violet-500/40"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Find connections · {toConnect.length}
                </button>
              )}
              {isCoreSelected && support && support.reasons.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpenList((was) => (was === "reasons" ? null : "reasons"))}
                  aria-expanded={openList === "reasons"}
                  aria-controls="map-reasons-list"
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-card/85 px-3.5 text-xs font-medium text-foreground/85 shadow-lg backdrop-blur transition-colors hover:bg-white/10"
                >
                  <Target className="h-3.5 w-3.5" /> {support.reasons.length} {support.reasons.length === 1 ? "reason" : "reasons"}
                  <ChevronUp className={cn("h-3.5 w-3.5 transition-transform", openList === "reasons" && "rotate-180")} />
                </button>
              )}
              {taggedNames.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpenList((was) => (was === "tagged" ? null : "tagged"))}
                  aria-expanded={openList === "tagged"}
                  aria-controls="map-tagged-list"
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-card/85 px-3.5 text-xs font-medium text-foreground/85 shadow-lg backdrop-blur transition-colors hover:bg-white/10"
                >
                  <Layers className="h-3.5 w-3.5" /> {taggedNames.length} tagged
                  <ChevronUp className={cn("h-3.5 w-3.5 transition-transform", openList === "tagged" && "rotate-180")} />
                </button>
              )}
              {!tagSuggestions && (
                <button
                  type="button"
                  onClick={handleSuggestTags}
                  disabled={suggesting}
                  className="pointer-events-auto flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-fuchsia-500/30 bg-card/85 px-3.5 text-xs font-medium text-fuchsia-300 shadow-lg backdrop-blur transition-colors hover:border-fuchsia-500/50 hover:bg-fuchsia-500/15 hover:text-fuchsia-200 disabled:cursor-wait disabled:opacity-70"
                  title="Suggest hypercube tags for untagged canvas elements"
                  aria-label="Suggest tags"
                >
                  {suggesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Tag className="h-3.5 w-3.5" />}
                  {layout.right - layout.left >= 420 && (suggesting ? "Analyzing…" : "Suggest tags")}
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
