// How the Framing answers are written into AI prompts. Reads the request's
// framing context defensively: a tab opened before a deploy can still post the
// older, smaller shape.

import type { FramingContext } from "@/types/ai-types";

const quote = (value: string | undefined) => (value && value.trim() ? JSON.stringify(value.trim().slice(0, 2000)) : "(empty)");
const pairs = (values: Record<string, number> | undefined) =>
  Object.entries(values || {}).map(([k, v]) => `${k} ${Number(v) || 0}`).join(", ");
const planesOn = (values: Record<string, boolean> | undefined) =>
  Object.entries(values || {}).filter(([, on]) => on).map(([k]) => k).join(", ") || "none";

/** Stage ids the request's project really has. */
export function framingStages(framing: FramingContext | undefined): { id: string; name: string }[] {
  const stages = framing?.experienceFlow?.stages;
  return Array.isArray(stages) ? stages.filter((s) => typeof s?.id === "string").map((s) => ({ id: s.id, name: String(s.name || "Stage") })) : [];
}

/** Every changeable field by path, with its current value. */
export function formatFramingFields(framing: FramingContext | undefined): string {
  if (!framing) return "";
  const lines: string[] = [];
  const text = (section: string, values: object | undefined, keys: string[]) =>
    keys.forEach((k) => lines.push(`${section}.${k} = ${quote((values as Record<string, string> | undefined)?.[k])}`));
  text("intentionCore", framing.intentionCore, ["mainConcept", "coreMessage"]);
  text("desiredChange", framing.desiredChange, ["insights", "feelings", "states", "knowledge"]);
  text("humanContext", framing.humanContext, ["audienceNeeds", "audienceDesires", "userRole"]);
  text("contextAndMeaning", framing.contextAndMeaning, ["world", "story", "magic"]);
  if (framing.stateMapping) text("stateMapping", framing.stateMapping, ["cognitive", "emotional", "somatic", "relational"]);
  if (framing.traitMapping) text("traitMapping", framing.traitMapping, ["cognitive", "emotional", "somatic", "relational"]);
  Object.entries(framing.sensoryDomains || {}).forEach(([k, v]) => lines.push(`sensoryDomains.${k} = ${v} (percent)`));
  Object.entries(framing.presenceTypes || {}).forEach(([k, v]) => lines.push(`presenceTypes.${k} = ${v} (percent)`));
  (framing.realityPlanes || []).forEach((p) => {
    lines.push(`realityPlanes.${p.code} = ${p.enabled ? "on" : "off"}`);
    if (p.enabled) lines.push(`realityPlanes.${p.code}.interface = ${quote(p.interfaceModality)}`);
  });
  for (const s of framing.experienceFlow?.stages || []) {
    const at = `stages.${s.id}`;
    lines.push(
      `${at} is the stage "${s.name}":`,
      `  ${at}.narrativeNotes = ${quote(s.narrativeNotes)}`,
      `  ${at}.minutes = ${s.estimatedMinutes ?? "(not set)"}`,
      `  ${at}.reality.<PR|VR|AR|MR|GR|BR|CR> (on/off), on now: ${s.realityPlanes && Object.keys(s.realityPlanes).length ? planesOn(s.realityPlanes) : "PR"}`,
      `  ${at}.presence.<type> (percent), now: ${pairs(s.presenceTypes)}`,
      `  ${at}.sensory.<visual|auditory|olfactory|gustatory|haptic> (percent), now: ${s.sensoryDomains ? pairs(s.sensoryDomains) : "not decided"}`,
    );
  }
  return lines.join("\n");
}

/** The dimensions the general prompt used to leave out, in readable form. */
export function formatDesignDimensions(framing: FramingContext): string {
  const written = (values: Record<string, string> | undefined) =>
    Object.entries(values || {}).filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join("; ") || "(not defined)";
  const planes = (framing.realityPlanes || []).filter((p) => p.enabled).map((p) => (p.interfaceModality ? `${p.code} (${p.interfaceModality})` : p.code));
  return [
    `- **States**: ${written(framing.stateMapping)}`,
    `- **Traits**: ${written(framing.traitMapping)}`,
    `- **Senses (0-100)**: ${pairs(framing.sensoryDomains) || "(not defined)"}`,
    `- **Presence (0-100)**: ${pairs(framing.presenceTypes) || "(not defined)"}`,
    `- **Reality planes in use**: ${planes.join(", ") || "(not defined)"}`,
  ].join("\n");
}

/** One stage's settings on a line, after its notes. */
export function formatStageSettings(stage: FramingContext["experienceFlow"]["stages"][number]): string {
  const active = (values: Record<string, number> | undefined) =>
    Object.entries(values || {}).filter(([, v]) => v > 0).map(([k]) => k).join(", ");
  const parts = [
    Object.values(stage.realityPlanes || {}).some(Boolean) ? `planes ${planesOn(stage.realityPlanes)}` : "",
    active(stage.sensoryDomains) ? `senses ${active(stage.sensoryDomains)}` : "",
    active(stage.presenceTypes) ? `presence ${active(stage.presenceTypes)}` : "",
  ].filter(Boolean);
  return parts.length ? ` [${parts.join("; ")}]` : "";
}
