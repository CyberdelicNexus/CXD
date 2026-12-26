// What each face of the Hypercube is doing at one stage of the experience.
// Four faces are answered per stage. States and traits are not: they are
// Framing answers about the whole experience, and are shown as such.

import {
  DEFAULT_STAGE_PRESENCE_TYPES,
  PRESENCE_TYPES,
  REALITY_PLANES,
  SENSORY_DOMAINS,
  type CXDProject,
  type ExperienceFlowStageV2,
} from "@/types/cxd-schema";

export interface StageFace {
  /** 0-1 share of what the experience uses that is in play at this stage; 0 when not decided. */
  strength: number;
  decided: boolean;
  summary: string;
}

export type StageFaceId = "realityPlanes" | "sensoryDomains" | "presence" | "contextAndMeaning";
export const STAGE_FACE_IDS: StageFaceId[] = ["realityPlanes", "sensoryDomains", "presence", "contextAndMeaning"];

const SCRIPT_TARGET_WORDS = 40;

const labels = (list: readonly { code: string; label: string }[], codes: string[]) =>
  list.filter((i) => codes.includes(i.code)).map((i) => i.label).join(", ");

const planesOf = (stage: ExperienceFlowStageV2): string[] =>
  stage.realityPlanes ? Object.entries(stage.realityPlanes).filter(([, on]) => on).map(([code]) => code) : ["PR"];
const onlyPhysical = (planes: string[]) => planes.length === 1 && planes[0] === "PR";

const activeOf = (values: object | undefined): [string, number][] =>
  Object.entries(values || {}).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0);

/** A new stage starts at mental and emotional 50. Left alone, that is not a decision. */
const presenceTouched = (stage: ExperienceFlowStageV2): boolean =>
  !!stage.presenceTypes &&
  Object.entries(DEFAULT_STAGE_PRESENCE_TYPES).some(([code, v]) => ((stage.presenceTypes as unknown as Record<string, number>)[code] ?? 0) !== v);

const union = (lists: string[][]) => new Set(lists.reduce<string[]>((all, l) => all.concat(l), []));
const share = (active: [string, number][], palette: Set<string>) =>
  palette.size === 0 ? 0 : Math.min(active.reduce((sum, [, v]) => sum + v, 0) / (100 * palette.size), 1);

export function calculateStageFaces(project: CXDProject, stageId: string): Record<StageFaceId, StageFace> | null {
  const stages = project.experienceFlowStages || [];
  const stage = stages.find((s) => s.id === stageId);
  if (!stage) return null;

  const planes = planesOf(stage);
  // Every stage happens somewhere physical by default, so "physical only" is an
  // answer once planes have been set anywhere in the flow, and a blank before.
  const planesDecided = stages.some((s) => !onlyPhysical(planesOf(s)));
  const planePalette = union(stages.map(planesOf));

  const senses = activeOf(stage.sensoryDomains);
  const sensePalette = union(stages.map((s) => activeOf(s.sensoryDomains).map(([c]) => c)));

  const presence = activeOf(stage.presenceTypes);
  const presenceDecided = presenceTouched(stage);
  const presencePalette = union(stages.filter(presenceTouched).map((s) => activeOf(s.presenceTypes).map(([c]) => c)));

  const words = (stage.narrativeNotes || "").trim().split(/\s+/).filter(Boolean).length;

  return {
    realityPlanes: {
      strength: planesDecided && planePalette.size > 0 ? planes.length / planePalette.size : 0,
      decided: planesDecided,
      summary: planesDecided ? labels(REALITY_PLANES, planes) || "No plane chosen" : "Not decided",
    },
    sensoryDomains: {
      strength: share(senses, sensePalette),
      decided: senses.length > 0,
      summary: labels(SENSORY_DOMAINS, senses.map(([c]) => c)) || "Not decided",
    },
    presence: {
      strength: presenceDecided ? share(presence, presencePalette) : 0,
      decided: presenceDecided,
      summary: presenceDecided ? labels(PRESENCE_TYPES, presence.map(([c]) => c)) || "None" : "Not decided",
    },
    contextAndMeaning: {
      strength: words === 0 ? 0 : Math.min(0.3 + (words / SCRIPT_TARGET_WORDS) * 0.7, 1),
      decided: words > 0,
      summary: words > 0 ? `${words} word${words === 1 ? "" : "s"} of script` : "No script yet",
    },
  };
}
