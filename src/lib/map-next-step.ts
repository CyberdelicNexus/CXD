// The one thing the Map suggests doing next. Taken from the insights and the
// stage scores already on screen: no AI call, no credits.

import type { CXDProject } from "@/types/cxd-schema";
import type { EnrichedDiagnostic } from "@/types/diagnostics";
import { calculateStageFaces, STAGE_FACE_IDS, type StageFaceId } from "@/utils/stage-scoring";
import { insightFace } from "@/lib/insight-actions";

export interface NextStep {
  text: string;
  /** null when the step is about the whole experience. */
  faceId: string | null;
  stageId?: string;
  /** Put in the message box, ready to edit and send. Empty: open a connection between two faces instead. */
  ask: string;
}

const SUBJECT: Record<string, { name: string; verb: "is" | "are" }> = {
  realityPlanes: { name: "Reality planes", verb: "are" },
  sensoryDomains: { name: "Sensory design", verb: "is" },
  presence: { name: "Presence", verb: "is" },
  stateMapping: { name: "State mapping", verb: "is" },
  traitMapping: { name: "Trait mapping", verb: "is" },
  contextAndMeaning: { name: "Meaning", verb: "is" },
};
const FACE_ORDER = Object.keys(SUBJECT);

/** A stage has to trail the strongest one by this much to be worth raising. */
const STAGE_GAP = 0.3;
const DEVELOPED = 0.6;
/** The stages an experience is remembered by come first when gaps are close. */
const STAGE_WEIGHT: Record<string, number> = { peak: 1.3, journey: 1.15 };

const midSentence = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

function stageGap(project: CXDProject): NextStep | null {
  const stages = project.experienceFlowStages || [];
  let best: { step: NextStep; weight: number } | null = null;
  const scores = stages.map((stage) => ({ stage, faces: calculateStageFaces(project, stage.id) }));
  for (const faceId of STAGE_FACE_IDS) {
    // Until a face has been worked on somewhere, no stage is behind the others.
    const strongest = Math.max(0, ...scores.map(({ faces }) => (faces?.[faceId as StageFaceId].decided ? faces[faceId as StageFaceId].strength : 0)));
    for (const { stage, faces } of scores) {
      const face = faces?.[faceId as StageFaceId];
      if (!face) continue;
      const gap = strongest - face.strength;
      const weight = gap * (STAGE_WEIGHT[stage.id] ?? 1);
      if (gap < STAGE_GAP || (best && weight <= best.weight)) continue;
      const { name, verb } = SUBJECT[faceId];
      best = {
        weight,
        step: {
          text: face.decided ? `${name} ${verb} thin in ${stage.name}.` : `${name} ${verb} not set for ${stage.name} yet.`,
          faceId,
          stageId: stage.id,
          ask: `Strengthen ${midSentence(name)} in ${stage.name}, in keeping with the rest of the experience.`,
        },
      };
    }
  }
  return best?.step ?? null;
}

export function nextStep(
  project: CXDProject,
  diagnostics: EnrichedDiagnostic[],
  completions: Record<string, number>,
  dismissed: Set<string>,
): NextStep {
  if (FACE_ORDER.every((id) => !completions[id])) {
    return {
      text: "Nothing is set yet. Start with where it happens.",
      faceId: "realityPlanes",
      ask: "Set the reality planes that suit this experience.",
    };
  }

  const open = diagnostics.filter((d) => !dismissed.has(d.id));
  const fromInsight = (severity: EnrichedDiagnostic["severity"]): NextStep | null => {
    const d = open.find((item) => item.severity === severity);
    return d ? { text: d.message, faceId: insightFace(d), ask: `Make the smallest change that settles this: ${d.message}` } : null;
  };

  const step = fromInsight("concern") ?? stageGap(project) ?? fromInsight("caution");
  if (step) return step;

  const weakest = FACE_ORDER.reduce((min, id) => ((completions[id] || 0) < (completions[min] || 0) ? id : min), FACE_ORDER[0]);
  const share = completions[weakest] || 0;
  if (share < DEVELOPED) {
    const { name, verb } = SUBJECT[weakest];
    return {
      text: share === 0 ? `${name} ${verb} still blank.` : `${name} ${verb} the least developed, at ${Math.round(share * 100)}%.`,
      faceId: weakest,
      ask: `Strengthen ${midSentence(name)}, in keeping with the rest of the experience.`,
    };
  }
  return { text: "Every face is well developed. See how they connect.", faceId: null, ask: "" };
}
