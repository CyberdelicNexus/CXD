// Every Framing answer the assistant may propose a change to, addressed by a
// path the model can write ("sensoryDomains.haptic", "stages.journey.minutes").
// Pure except for applyFramingEdits: the server sanitizes against this list and
// the client uses the same list to show before/after, apply and undo.

import {
  DEFAULT_REALITY_PLANES_V2,
  DEFAULT_STAGE_PRESENCE_TYPES,
  DEFAULT_STAGE_SENSORY_DOMAINS,
  PRESENCE_TYPES,
  REALITY_PLANES,
  SENSORY_DOMAINS,
  STATE_QUADRANTS,
  TRAIT_QUADRANTS,
  type CXDProject,
  type ExperienceFlowStageV2,
  type RealityPlaneCode,
  type StagePresenceTypes,
  type StageSensoryDomains,
} from "@/types/cxd-schema";
import type { useCXDStore } from "@/store/cxd-store";

export type FramingValue = string | number | boolean | null;
export type FramingFieldKind = "text" | "percent" | "toggle" | "minutes";

export interface FramingField {
  path: string;
  label: string;
  kind: FramingFieldKind;
  /** Hypercube face this answer belongs to; null for the intention and audience answers. */
  faceId: string | null;
  stageId?: string;
}

export interface FramingEdit {
  path: string;
  label: string;
  kind: FramingFieldKind;
  value: FramingValue;
  /** Live value when the change was proposed. Applying checks it has not moved since. */
  before?: FramingValue;
}

const MAX_TEXT = 2000;
const MAX_INTERFACE = 200;
const MAX_MINUTES = 999;

const byCode = (list: readonly { code: string; label: string }[]) => new Map(list.map((i) => [i.code, i.label] as [string, string]));
const SENSES = byCode(SENSORY_DOMAINS);
const PRESENCE = byCode(PRESENCE_TYPES);
const PLANES = byCode(REALITY_PLANES);

const TEXT_FIELDS: Record<string, { label: string; faceId: string | null }> = {
  "intentionCore.mainConcept": { label: "Main concept", faceId: null },
  "intentionCore.coreMessage": { label: "Core message", faceId: null },
  "desiredChange.insights": { label: "Desired insights", faceId: null },
  "desiredChange.feelings": { label: "Desired feelings", faceId: null },
  "desiredChange.states": { label: "Desired states", faceId: null },
  "desiredChange.knowledge": { label: "Desired knowledge", faceId: null },
  "humanContext.audienceNeeds": { label: "Audience needs", faceId: null },
  "humanContext.audienceDesires": { label: "Audience desires", faceId: null },
  "humanContext.userRole": { label: "Participant role", faceId: null },
  "contextAndMeaning.world": { label: "World", faceId: "contextAndMeaning" },
  "contextAndMeaning.story": { label: "Story", faceId: "contextAndMeaning" },
  "contextAndMeaning.magic": { label: "Magic", faceId: "contextAndMeaning" },
  ...Object.fromEntries(STATE_QUADRANTS.map((q) => [`stateMapping.${q.code}`, { label: `${q.label} state`, faceId: "stateMapping" }])),
  ...Object.fromEntries(TRAIT_QUADRANTS.map((q) => [`traitMapping.${q.code}`, { label: `${q.label} trait`, faceId: "traitMapping" }])),
};

/** null when the path is not a Framing answer, or names a stage that does not exist. */
export function resolveFramingField(path: string, stages: { id: string; name: string }[]): FramingField | null {
  const clean = (path || "").trim();
  if (Object.prototype.hasOwnProperty.call(TEXT_FIELDS, clean)) return { path: clean, kind: "text", ...TEXT_FIELDS[clean] };

  const [section, key, sub, leaf, ...rest] = clean.split(".");
  if (rest.length > 0) return null;
  if (section === "sensoryDomains" && !sub && SENSES.has(key)) {
    return { path: clean, label: SENSES.get(key)!, kind: "percent", faceId: "sensoryDomains" };
  }
  if (section === "presenceTypes" && !sub && PRESENCE.has(key)) {
    return { path: clean, label: `${PRESENCE.get(key)} presence`, kind: "percent", faceId: "presence" };
  }
  if (section === "realityPlanes" && PLANES.has(key) && !leaf) {
    if (!sub) return { path: clean, label: PLANES.get(key)!, kind: "toggle", faceId: "realityPlanes" };
    if (sub === "interface") return { path: clean, label: `${PLANES.get(key)} interface`, kind: "text", faceId: "realityPlanes" };
    return null;
  }
  if (section === "stages") {
    const stage = stages.find((s) => s.id === key);
    if (!stage || !sub) return null;
    const base = { path: clean, stageId: stage.id };
    if (!leaf) {
      if (sub === "narrativeNotes") return { ...base, label: `${stage.name}: script`, kind: "text", faceId: "contextAndMeaning" };
      if (sub === "minutes") return { ...base, label: `${stage.name}: length`, kind: "minutes", faceId: null };
      return null;
    }
    if (sub === "sensory" && SENSES.has(leaf)) return { ...base, label: `${stage.name}: ${SENSES.get(leaf)}`, kind: "percent", faceId: "sensoryDomains" };
    if (sub === "presence" && PRESENCE.has(leaf)) return { ...base, label: `${stage.name}: ${PRESENCE.get(leaf)} presence`, kind: "percent", faceId: "presence" };
    if (sub === "reality" && PLANES.has(leaf)) return { ...base, label: `${stage.name}: ${PLANES.get(leaf)}`, kind: "toggle", faceId: "realityPlanes" };
  }
  return null;
}

/** Turn the model's string into the field's type; undefined when it cannot be. */
export function coerceFramingValue(field: FramingField, raw: string): FramingValue | undefined {
  const text = (raw || "").trim();
  if (!text) return undefined;
  if (field.kind === "text") return text.slice(0, field.path.endsWith(".interface") ? MAX_INTERFACE : MAX_TEXT);
  if (field.kind === "toggle") {
    if (/^(on|true|yes|enabled?|1)$/i.test(text)) return true;
    if (/^(off|false|no|disabled?|0)$/i.test(text)) return false;
    return undefined;
  }
  const match = /^(-?\d+(?:\.\d+)?)\s*(%|min|mins|minutes)?$/i.exec(text);
  if (!match) return undefined;
  return Math.min(Math.max(Math.round(Number(match[1])), 0), field.kind === "percent" ? 100 : MAX_MINUTES);
}

const stageOf = (project: CXDProject, id: string) => (project.experienceFlowStages || []).find((s) => s.id === id);

/** A stage saved before planes were tracked per stage is treated as physical only, like the stage editor does. */
const stagePlane = (stage: ExperienceFlowStageV2 | undefined, code: string): boolean =>
  stage?.realityPlanes ? !!stage.realityPlanes[code as RealityPlaneCode] : code === "PR";

export function readFramingValue(project: CXDProject, path: string): FramingValue {
  const [section, key, sub, leaf] = path.split(".");
  if (section === "realityPlanes") {
    const plane = (project.realityPlanesV2 || []).find((p) => p.code === key);
    return sub === "interface" ? plane?.interfaceModality || "" : !!plane?.enabled;
  }
  if (section === "stages") {
    const stage = stageOf(project, key);
    if (sub === "narrativeNotes") return stage?.narrativeNotes || "";
    if (sub === "minutes") return stage?.estimatedMinutes ?? null;
    if (sub === "reality") return stagePlane(stage, leaf);
    if (sub === "presence") return stage?.presenceTypes?.[leaf as keyof StagePresenceTypes] ?? 0;
    return stage?.sensoryDomains?.[leaf as keyof StageSensoryDomains] ?? 0;
  }
  const value = (project as unknown as Record<string, Record<string, FramingValue> | undefined>)[section]?.[key];
  return section === "sensoryDomains" || section === "presenceTypes" ? value ?? 0 : value || "";
}

export function formatFramingValue(kind: FramingFieldKind, value: FramingValue | undefined): string {
  if (value === undefined || value === null || value === "") return kind === "minutes" ? "Not set" : "Empty";
  if (kind === "toggle") return value ? "On" : "Off";
  if (kind === "percent") return `${value}%`;
  if (kind === "minutes") return `${value} min`;
  return String(value);
}

/** Edits whose field moved since they were proposed are held back, never written over someone's newer answer. */
export function revalidateFramingEdits(project: CXDProject, edits: FramingEdit[]): { fresh: FramingEdit[]; stale: FramingEdit[] } {
  const stages = project.experienceFlowStages || [];
  const fresh: FramingEdit[] = [];
  const stale: FramingEdit[] = [];
  for (const edit of edits) {
    const exists = resolveFramingField(edit.path, stages) !== null;
    const unmoved = edit.before === undefined || readFramingValue(project, edit.path) === edit.before;
    (exists && unmoved ? fresh : stale).push(edit);
  }
  return { fresh, stale };
}

/** The edits that put back what `applied` replaced. */
export function invertFramingEdits(applied: FramingEdit[]): FramingEdit[] {
  return applied.filter((e) => e.before !== undefined).map((e) => ({ ...e, value: e.before as FramingValue, before: e.value }));
}

/** A copy of the project with the edits made: what applyFramingEdits would leave behind. */
export function projectWithFramingEdits(project: CXDProject, edits: FramingEdit[]): CXDProject {
  return edits.reduce((next, edit) => {
    const [section, key, sub, leaf] = edit.path.split(".");
    if (section === "realityPlanes") {
      const change = sub === "interface" ? { interfaceModality: String(edit.value ?? "") } : { enabled: !!edit.value };
      return {
        ...next,
        realityPlanesV2: (next.realityPlanesV2 || DEFAULT_REALITY_PLANES_V2).map((p) => (p.code === key ? { ...p, ...change } : p)),
      };
    }
    if (section === "stages") {
      return {
        ...next,
        experienceFlowStages: (next.experienceFlowStages || []).map((stage) => {
          if (stage.id !== key) return stage;
          if (sub === "narrativeNotes") return { ...stage, narrativeNotes: String(edit.value ?? "") };
          if (sub === "minutes") return { ...stage, estimatedMinutes: edit.value === null ? null : Number(edit.value) };
          if (sub === "reality") {
            const planes = Object.fromEntries(REALITY_PLANES.map((p) => [p.code, stagePlane(stage, p.code)])) as Record<RealityPlaneCode, boolean>;
            return { ...stage, realityPlanes: { ...planes, [leaf]: !!edit.value } };
          }
          if (sub === "presence") return { ...stage, presenceTypes: { ...DEFAULT_STAGE_PRESENCE_TYPES, ...stage.presenceTypes, [leaf]: Number(edit.value) } };
          return { ...stage, sensoryDomains: { ...DEFAULT_STAGE_SENSORY_DOMAINS, ...stage.sensoryDomains, [leaf]: Number(edit.value) } };
        }),
      };
    }
    const current = (next as unknown as Record<string, object | undefined>)[section];
    const value = edit.kind === "percent" ? Number(edit.value) : String(edit.value ?? "");
    return { ...next, [section]: { ...current, [key]: value } } as CXDProject;
  }, project);
}

type StoreState = ReturnType<typeof useCXDStore.getState>;

/** Write edits through the store's own setters, as one undoable step. */
export function applyFramingEdits(store: StoreState, edits: FramingEdit[]): void {
  const project = store.getCurrentProject();
  if (!project || edits.length === 0) return;

  // Stage presence and senses are stored as whole objects, so several edits to
  // one stage must be merged first or the later write would drop the earlier.
  const presence = new Map<string, StagePresenceTypes>();
  const sensory = new Map<string, StageSensoryDomains>();

  const textSetters: Record<string, (value: string) => void> = {
    "desiredChange.insights": store.updateDesiredInsights,
    "desiredChange.feelings": store.updateDesiredFeelings,
    "desiredChange.states": store.updateDesiredStates,
    "desiredChange.knowledge": store.updateDesiredKnowledge,
    "humanContext.audienceNeeds": store.updateHumanAudienceNeeds,
    "humanContext.audienceDesires": store.updateHumanAudienceDesires,
    "humanContext.userRole": store.updateHumanUserRole,
    "contextAndMeaning.world": store.updateContextWorld,
    "contextAndMeaning.story": store.updateContextStory,
    "contextAndMeaning.magic": store.updateContextMagic,
  };

  const write = (edit: FramingEdit) => {
    const [section, key, sub, leaf] = edit.path.split(".");
    const text = String(edit.value ?? "");
    switch (section) {
      case "intentionCore":
        return key === "mainConcept" ? store.updateIntentionMainConcept(text) : store.updateIntentionCoreMessage(text);
      case "desiredChange":
      case "humanContext":
      case "contextAndMeaning":
        return textSetters[`${section}.${key}`]?.(text);
      case "stateMapping":
        return store.updateStateMapping(key as Parameters<StoreState["updateStateMapping"]>[0], text);
      case "traitMapping":
        return store.updateTraitMapping(key as Parameters<StoreState["updateTraitMapping"]>[0], text);
      case "sensoryDomains":
        return store.updateSensoryDomain(key as Parameters<StoreState["updateSensoryDomain"]>[0], Number(edit.value));
      case "presenceTypes":
        return store.updatePresenceType(key as Parameters<StoreState["updatePresenceType"]>[0], Number(edit.value));
      case "realityPlanes":
        if (sub === "interface") return store.updateRealityPlaneInterface(key as RealityPlaneCode, text);
        if (readFramingValue(project, edit.path) !== edit.value) store.toggleRealityPlane(key as RealityPlaneCode);
        return;
      case "stages": {
        const stage = stageOf(project, key);
        if (!stage) return;
        if (sub === "narrativeNotes") return store.updateExperienceFlowStageNarrative(key, text);
        if (sub === "minutes") return store.updateExperienceFlowStageTime(key, edit.value === null ? null : Number(edit.value));
        if (sub === "reality") {
          if (stagePlane(stage, leaf) !== edit.value) store.toggleExperienceFlowStageRealityPlane(key, leaf as RealityPlaneCode);
          return;
        }
        if (sub === "presence") {
          presence.set(key, { ...(presence.get(key) || { ...DEFAULT_STAGE_PRESENCE_TYPES, ...stage.presenceTypes }), [leaf]: Number(edit.value) });
          return;
        }
        sensory.set(key, { ...(sensory.get(key) || { ...DEFAULT_STAGE_SENSORY_DOMAINS, ...stage.sensoryDomains }), [leaf]: Number(edit.value) });
      }
    }
  };
  const run = () => {
    edits.forEach(write);
    presence.forEach((value, id) => store.updateExperienceFlowStagePresence(id, value));
    sensory.forEach((value, id) => store.updateExperienceFlowStageSensory(id, value));
  };
  if (store.yDoc) store.yDoc.transact(run, "local");
  else run();
}
