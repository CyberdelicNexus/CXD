"use client";

// The Map's time axis: pick a stage of the experience and the cube, the face
// rail and the assistant all follow it. "Whole experience" is the usual view.

import { Fragment, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { HYPERCUBE_FACE_COLORS, SECTION_TO_FACE_TAG } from "@/types/canvas-elements";
import type { ExperienceFlowStageV2 } from "@/types/cxd-schema";
import { STAGE_FACE_IDS, type StageFace, type StageFaceId } from "@/utils/stage-scoring";

export const stageFaceColor = (faceId: string) => HYPERCUBE_FACE_COLORS[SECTION_TO_FACE_TAG[faceId]] || "#BD88F2";

interface StageScrubberProps {
  stages: ExperienceFlowStageV2[];
  faces: Record<string, Record<StageFaceId, StageFace>>;
  selectedId: string | null;
  onSelect: (stageId: string | null) => void;
}

export function StageScrubber({ stages, faces, selectedId, onSelect }: StageScrubberProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const ids = [null, ...stages.map((s) => s.id)];

  // The bar scrolls when space is short; keep the selected stage in sight.
  useEffect(() => {
    const list = listRef.current;
    const chosen = list?.querySelector<HTMLElement>("[aria-checked=true]");
    if (!list || !chosen) return;
    const offset = chosen.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollTo({ left: list.scrollLeft + offset - (list.clientWidth - chosen.offsetWidth) / 2 });
  }, [selectedId]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    // The cube also listens for arrow keys.
    e.preventDefault();
    e.stopPropagation();
    const next = Math.min(Math.max(ids.indexOf(selectedId) + step, 0), ids.length - 1);
    onSelect(ids[next]);
    listRef.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="radiogroup"
      aria-label="Stage of the experience"
      onKeyDown={onKeyDown}
      data-tour-id="map-stage-scrubber"
      className="chat-scrollbar flex max-w-full items-center overflow-x-auto rounded-full border border-white/12 bg-black/55 px-1.5 py-1 shadow-xl backdrop-blur-md"
    >
      <button
        type="button"
        role="radio"
        aria-checked={selectedId === null}
        tabIndex={selectedId === null ? 0 : -1}
        onClick={() => onSelect(null)}
        className={cn(
          "flex-shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-[11px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70",
          selectedId === null ? "bg-white/15 text-white" : "text-white/60 hover:bg-white/8 hover:text-white",
        )}
      >
        Whole experience
      </button>
      {stages.map((stage) => {
        const on = stage.id === selectedId;
        const minutes = stage.estimatedMinutes ?? 0;
        return (
          <Fragment key={stage.id}>
            <span aria-hidden className="h-px w-2.5 flex-shrink-0 bg-white/20" />
            <button
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onSelect(on ? null : stage.id)}
              title={`${stage.name}${minutes > 0 ? `, ${minutes} min` : ""}`}
              className={cn(
                "flex flex-shrink-0 flex-col items-center gap-0.5 rounded-full px-3 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70",
                on ? "bg-violet-500/30 text-white" : "text-white/60 hover:bg-white/8 hover:text-white",
              )}
            >
              <span className="max-w-[110px] truncate text-[11px] font-medium leading-tight">{stage.name}</span>
              {/* The arc at a glance: one mark per face that is set per stage. */}
              <span aria-hidden className="flex gap-1">
                {STAGE_FACE_IDS.map((faceId) => (
                  <span
                    key={faceId}
                    className="h-[3px] w-2.5 rounded-full"
                    style={{ backgroundColor: stageFaceColor(faceId), opacity: 0.28 + (faces[stage.id]?.[faceId]?.strength ?? 0) * 0.72 }}
                  />
                ))}
              </span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
