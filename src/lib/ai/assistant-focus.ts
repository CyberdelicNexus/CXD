// What the designer is looking at when they talk to the assistant. The same
// assistant is opened from Canvas, Map and Plan; this is what differs.

import { getFaceDisplayName } from "@/lib/display-utils";
import { HYPERCUBE_FACE_TAGS, type HypercubeFaceTag } from "@/types/canvas-elements";

export interface AssistantFocus {
  surface: "canvas" | "map" | "plan";
  /** Hypercube face, or undefined for the whole experience. */
  faceId?: string;
  stage?: { id: string; name: string };
  task?: { id: string; title: string };
}

export function focusFaceTag(focus: AssistantFocus | undefined): HypercubeFaceTag | null {
  if (!focus?.faceId) return null;
  const tag = getFaceDisplayName(focus.faceId) as HypercubeFaceTag;
  return HYPERCUBE_FACE_TAGS.includes(tag) ? tag : null;
}

/** One sentence for the model; "" on the Canvas, where the selection already says it. */
export function describeFocus(focus: AssistantFocus | undefined): string {
  if (!focus || focus.surface === "canvas") return "";
  if (focus.surface === "plan") {
    return focus.task
      ? `The designer is in Plan with the task "${focus.task.title}" (id ${focus.task.id}) open. "This task" means that one.`
      : "The designer is in Plan, looking at the project's tasks.";
  }
  const face = focus.faceId ? getFaceDisplayName(focus.faceId) : "";
  const stage = focus.stage ? `the stage "${focus.stage.name}" (stages.${focus.stage.id})` : "";
  if (face && stage) return `The designer is in the Map, looking at the ${face} face of ${stage}. Unless they say otherwise, changes belong to that stage where the face can be set per stage.`;
  if (face) return `The designer is in the Map, looking at the ${face} face. Unless they say otherwise, changes belong to that face.`;
  if (stage) return `The designer is in the Map, looking at ${stage}. Unless they say otherwise, changes belong to that stage.`;
  return "The designer is in the Map, looking at the whole experience.";
}

/** Short label for the panel, e.g. "Sensory Domains · Journey". */
export function focusLabel(focus: AssistantFocus | undefined): string {
  if (!focus) return "";
  if (focus.surface === "plan") return focus.task?.title || "";
  return [focus.faceId ? getFaceDisplayName(focus.faceId) : "", focus.stage?.name || ""].filter(Boolean).join(" · ");
}
