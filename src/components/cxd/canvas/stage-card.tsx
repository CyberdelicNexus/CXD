"use client";

// The selected stage, beside the cube: what each face is doing here, and the
// switches to change it. Same fields as the Canvas's Experience Flow drawer.

import { X, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCXDStore } from "@/store/cxd-store";
import {
  DEFAULT_STAGE_PRESENCE_TYPES,
  DEFAULT_STAGE_SENSORY_DOMAINS,
  REALITY_PLANES,
  SENSORY_DOMAINS,
  STAGE_PRESENCE_TYPES,
  type ExperienceFlowStageV2,
} from "@/types/cxd-schema";
import { getFaceDisplayName } from "@/lib/display-utils";
import type { StageFace, StageFaceId } from "@/utils/stage-scoring";
import { stageFaceColor } from "./stage-scrubber";

interface StageCardProps {
  stage: ExperienceFlowStageV2;
  faces: Record<StageFaceId, StageFace>;
  onClose: () => void;
  onAskAssistant: () => void;
}

interface Option {
  code: string;
  label: string;
  value: number;
  toggle: () => void;
}

export function StageCard({ stage, faces, onClose, onAskAssistant }: StageCardProps) {
  const updatePresence = useCXDStore((s) => s.updateExperienceFlowStagePresence);
  const updateSensory = useCXDStore((s) => s.updateExperienceFlowStageSensory);
  const updateNarrative = useCXDStore((s) => s.updateExperienceFlowStageNarrative);
  const updateTime = useCXDStore((s) => s.updateExperienceFlowStageTime);
  const togglePlane = useCXDStore((s) => s.toggleExperienceFlowStageRealityPlane);

  const senses = { ...DEFAULT_STAGE_SENSORY_DOMAINS, ...stage.sensoryDomains };
  const presence = { ...DEFAULT_STAGE_PRESENCE_TYPES, ...stage.presenceTypes };

  const rows: { faceId: StageFaceId; options: Option[] }[] = [
    {
      faceId: "realityPlanes",
      options: REALITY_PLANES.map((p) => ({
        code: p.code,
        label: p.code,
        value: (stage.realityPlanes ? stage.realityPlanes[p.code] : p.code === "PR") ? 100 : 0,
        toggle: () => togglePlane(stage.id, p.code),
      })),
    },
    {
      faceId: "sensoryDomains",
      options: SENSORY_DOMAINS.map((d) => ({
        code: d.code,
        label: d.label,
        value: senses[d.code],
        toggle: () => updateSensory(stage.id, { ...senses, [d.code]: senses[d.code] > 0 ? 0 : 100 }),
      })),
    },
    {
      faceId: "presence",
      options: STAGE_PRESENCE_TYPES.map((t) => ({
        code: t.code,
        label: t.label,
        value: presence[t.code],
        toggle: () => updatePresence(stage.id, { ...presence, [t.code]: presence[t.code] > 0 ? 0 : 100 }),
      })),
    },
  ];

  return (
    <div className="rounded-2xl border border-violet-300/25 bg-[linear-gradient(160deg,rgba(32,20,54,0.92),rgba(12,8,24,0.92))] p-4 shadow-2xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-base font-semibold leading-tight text-white">{stage.name}</h3>
        <button type="button" onClick={onClose} aria-label="Back to the whole experience" className="-mr-1 -mt-1 rounded-md p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-white/60">
        <input
          type="number"
          min={0}
          max={999}
          value={stage.estimatedMinutes ?? ""}
          placeholder="0"
          onChange={(e) => updateTime(stage.id, e.target.value === "" ? null : Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 0)))}
          className="h-6 w-14 rounded-md border border-white/12 bg-black/30 px-1.5 text-center text-xs tabular-nums text-white focus:outline-none focus:ring-1 focus:ring-violet-400/60"
        />
        minutes
      </label>

      <div className="mt-3 space-y-3">
        {rows.map(({ faceId, options }) => {
          const color = stageFaceColor(faceId);
          return (
            <fieldset key={faceId}>
              <legend className="mb-1.5 flex w-full items-baseline justify-between gap-2 text-[11px]">
                <span className="font-medium" style={{ color }}>{getFaceDisplayName(faceId)}</span>
                {!faces[faceId].decided && <span className="text-white/45">{options.some((o) => o.value > 0) ? "Starting values" : "Not decided"}</span>}
              </legend>
              <div className="flex flex-wrap gap-1">
                {options.map((o) => {
                  const on = o.value > 0;
                  return (
                    <button
                      key={o.code}
                      type="button"
                      aria-pressed={on}
                      onClick={o.toggle}
                      title={on && o.value < 100 ? `${o.label}, ${o.value}%` : o.label}
                      className={cn(
                        "rounded-full border px-2 py-1 text-[11px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70",
                        on ? "text-white" : "border-white/10 text-white/50 hover:border-white/25 hover:text-white/80",
                      )}
                      style={on ? { borderColor: `${color}99`, backgroundColor: `${color}${faces[faceId].decided ? "33" : "14"}` } : undefined}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
        <div>
          <label htmlFor={`stage-script-${stage.id}`} className="mb-1.5 block text-[11px] font-medium" style={{ color: stageFaceColor("contextAndMeaning") }}>
            Script
          </label>
          <textarea
            id={`stage-script-${stage.id}`}
            value={stage.narrativeNotes || ""}
            onChange={(e) => updateNarrative(stage.id, e.target.value)}
            placeholder={`What happens during ${(stage.name || "this stage").toLowerCase()}?`}
            rows={3}
            className="chat-scrollbar w-full resize-none rounded-lg border border-white/12 bg-black/30 px-2 py-1.5 text-xs leading-relaxed text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-violet-400/60"
          />
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-snug text-white/45">States and Traits describe the whole experience, so they do not change with the stage.</p>
      <button
        type="button"
        onClick={onAskAssistant}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/20 px-3 py-2 text-xs font-medium text-violet-100 transition-colors hover:bg-violet-500/30"
      >
        <Sparkles className="h-3.5 w-3.5" /> Work on this stage with the assistant
      </button>
    </div>
  );
}
