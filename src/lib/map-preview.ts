// What a pending proposal would do to the Hypercube, so the cube can show it
// before anything is applied. Pure: nothing here writes to the project.

import { SECTION_TO_FACE_TAG, type CanvasElement } from "@/types/canvas-elements";
import type { CXDProject } from "@/types/cxd-schema";
import type { SanitizedProposal } from "@/types/ai-operations";
import { translateForApply } from "@/lib/ai/canvas-operations-executor";
import {
  projectWithFramingEdits,
  resolveFramingField,
  revalidateFramingEdits,
  type FramingEdit,
} from "@/lib/framing/framing-fields";

/** A proposal card's current state: what it proposes and which rows are switched on. */
export interface PendingPreview {
  entryId: string;
  proposal: SanitizedProposal;
  selectedRowIds: Set<string>;
}

export interface ProjectPreview {
  project: CXDProject;
  edits: FramingEdit[];
}

/** The project as it would be after Apply, following the same steps Apply takes. */
export function previewProposal(project: CXDProject, proposal: SanitizedProposal, selectedRowIds: Set<string>): ProjectPreview {
  const live = project.canvasLayout?.elements || [];
  const plan = translateForApply(proposal, selectedRowIds, live, project.canvasLayout?.edges || []);
  const removed = new Set(plan.batch.removeElementIds);
  const updates = new Map(plan.batch.updates.map((u) => [u.id, u.updates] as [string, Partial<CanvasElement>]));
  const tasks = plan.tasks.map((task, i) => ({
    id: `preview-task-${i}`,
    type: "freeform",
    hypercubeTags: task.suggestedFaces.map((face) => SECTION_TO_FACE_TAG[face]).filter(Boolean),
  }) as unknown as CanvasElement);

  const elements = [
    ...live.filter((el) => !removed.has(el.id)).map((el) => (updates.has(el.id) ? ({ ...el, ...updates.get(el.id) } as CanvasElement) : el)),
    ...plan.batch.addElements,
    ...tasks,
  ];
  const cut = new Set(plan.batch.removeEdgeIds);
  const edges = [...(project.canvasLayout?.edges || []).filter((e) => !cut.has(e.id)), ...plan.batch.addEdges];
  const { fresh } = revalidateFramingEdits(project, plan.framing);
  const next = projectWithFramingEdits(project, fresh);
  return { project: { ...next, canvasLayout: { ...next.canvasLayout, elements, edges } } as CXDProject, edits: fresh };
}

export interface FaceScore {
  completion: number;
  elementCount: number;
}

export interface FaceChange {
  faceId: string;
  /** Whole percentages, as they are shown. */
  before: number;
  after: number;
  /** Stages the change belongs to, when it is about particular ones. */
  stages: string[];
}

/** Every face the preview touches, in cube order. */
export function changedFaces(
  before: Record<string, FaceScore>,
  after: Record<string, FaceScore>,
  edits: FramingEdit[],
  stages: { id: string; name: string }[],
): FaceChange[] {
  const touched = new Map<string, Set<string>>();
  for (const edit of edits) {
    const field = resolveFramingField(edit.path, stages);
    if (!field?.faceId) continue;
    const names = touched.get(field.faceId) ?? new Set<string>();
    const stage = field.stageId && stages.find((s) => s.id === field.stageId);
    if (stage) names.add(stage.name);
    touched.set(field.faceId, names);
  }
  return Object.keys(before).flatMap((faceId) => {
    const from = before[faceId];
    const to = after[faceId] ?? from;
    if (!touched.has(faceId) && from.completion === to.completion && from.elementCount === to.elementCount) return [];
    return [{
      faceId,
      before: Math.round(from.completion * 100),
      after: Math.round(to.completion * 100),
      stages: Array.from(touched.get(faceId) ?? []),
    }];
  });
}
