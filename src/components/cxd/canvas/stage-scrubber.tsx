"use client";

// The experience over time, along the top of the Map. Pick a stage and the
// cube, the face rail and the assistant all follow it. Each bar is one thing
// only: how much of that stage is designed, on the open face or overall.

import { Fragment, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { HYPERCUBE_FACE_COLORS, SECTION_TO_FACE_TAG } from "@/types/canvas-elements";
import type { ExperienceFlowStageV2 } from "@/types/cxd-schema";
import { getFaceDisplayName } from "@/lib/display-utils";
import { STAGE_FACE_IDS, type StageFace, type StageFaceId } from "@/utils/stage-scoring";

export const stageFaceColor = (faceId: string) => HYPERCUBE_FACE_COLORS[SECTION_TO_FACE_TAG[faceId]] || "#BD88F2";

interface StageScrubberProps {
  stages: ExperienceFlowStageV2[];
  faces: Record<string, Record<StageFaceId, StageFace>>;
  /** The open face, when it is one that is set per stage. */
  faceId?: string;
  selectedId: string | null;
  onSelect: (stageId: string | null) => void;
}

const isStageFace = (id?: string): id is StageFaceId => STAGE_FACE_IDS.includes(id as StageFaceId);

export function StageScrubber({ stages, faces, faceId, selectedId, onSelect }: StageScrubberProps) {
  const holderRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{ id: string; x: number } | null>(null);
  const [cut, setCut] = useState(false);
  const ids = [null, ...stages.map((s) => s.id)];
  const own = isStageFace(faceId) ? faceId : null;

  // The bar scrolls when space is short; keep the selected stage in sight.
  useEffect(() => {
    const list = listRef.current;
    const chosen = list?.querySelector<HTMLElement>("[aria-checked=true]");
    if (!list || !chosen) return;
    const offset = chosen.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollTo({ left: list.scrollLeft + offset - (list.clientWidth - chosen.offsetWidth) / 2 });
  }, [selectedId]);

  // Fades out where there is more to scroll to.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const look = () => setCut(list.scrollLeft + list.clientWidth < list.scrollWidth - 4);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(list);
    list.addEventListener("scroll", look, { passive: true });
    return () => {
      watch.disconnect();
      list.removeEventListener("scroll", look);
    };
  }, [stages.length]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(Math.max(ids.indexOf(selectedId) + step, 0), ids.length - 1);
    onSelect(ids[next]);
    listRef.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  };

  const strengthOf = (stageId: string): number => {
    const at = faces[stageId];
    if (!at) return 0;
    return own ? at[own].strength : STAGE_FACE_IDS.reduce((sum, id) => sum + at[id].strength, 0) / STAGE_FACE_IDS.length;
  };
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  const show = (id: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    const box = holderRef.current!.getBoundingClientRect();
    const at = e.currentTarget.getBoundingClientRect();
    setHovered({ id, x: Math.min(Math.max(at.left + at.width / 2 - box.left, 60), box.width - 60) });
  };
  const looked = hovered && stages.find((s) => s.id === hovered.id);

  return (
    <div ref={holderRef} className="relative max-w-full" onPointerLeave={() => setHovered(null)}>
      <div
        ref={listRef}
        role="radiogroup"
        aria-label="Stage of the experience"
        onKeyDown={onKeyDown}
        data-tour-id="map-stage-scrubber"
        style={cut ? { maskImage: "linear-gradient(90deg, black calc(100% - 48px), transparent)" } : undefined}
        className="flex max-w-full items-stretch overflow-x-auto rounded-2xl border border-white/[0.12] bg-black/55 p-1 shadow-xl backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          role="radio"
          aria-checked={selectedId === null}
          tabIndex={selectedId === null ? 0 : -1}
          onClick={() => onSelect(null)}
          onPointerEnter={() => setHovered(null)}
          className={cn(
            "flex-shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70",
            selectedId === null ? "bg-white/15 text-white" : "text-white/65 hover:bg-white/[0.08] hover:text-white",
          )}
        >
          Whole experience
        </button>
        {stages.map((stage) => {
          const on = stage.id === selectedId;
          const share = strengthOf(stage.id);
          return (
            <Fragment key={stage.id}>
              <span aria-hidden className="h-px w-1.5 flex-shrink-0 self-center bg-white/25" />
              <button
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${stage.name}, ${percent(share)} designed`}
                tabIndex={on ? 0 : -1}
                onClick={() => onSelect(on ? null : stage.id)}
                onPointerEnter={show(stage.id)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(stage.id)(e)}
                onBlur={() => setHovered(null)}
                className={cn(
                  "flex min-w-[78px] flex-shrink-0 flex-col justify-center gap-1 rounded-xl px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70",
                  on ? "bg-violet-500/35 text-white" : "text-white/70 hover:bg-white/[0.08] hover:text-white",
                )}
              >
                <span className="max-w-[130px] truncate text-left text-xs font-medium leading-4">{stage.name}</span>
                <span aria-hidden className="flex items-center gap-1.5">
                  <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: percent(share), backgroundColor: own ? stageFaceColor(own) : "#c9b8f5" }} />
                  </span>
                  <span className="text-[11px] leading-none tabular-nums text-white/65">{percent(share)}</span>
                </span>
              </button>
            </Fragment>
          );
        })}
      </div>
      {looked && faces[looked.id] && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-full z-40 mt-2 w-[260px] -translate-x-1/2 rounded-xl border border-white/15 bg-[#0d0916]/95 p-3.5 shadow-2xl"
          style={{ left: hovered!.x }}
        >
          <p className="text-[13px] font-semibold leading-tight text-white">
            {looked.name}{looked.estimatedMinutes ? <span className="font-normal text-white/60">, {looked.estimatedMinutes} min</span> : null}
          </p>
          <p className="mt-0.5 text-xs text-white/65">{percent(strengthOf(looked.id))} designed{own ? ` on ${getFaceDisplayName(own)}` : ""}</p>
          <dl className="mt-2.5 space-y-1.5">
            {STAGE_FACE_IDS.map((id) => (
              <div key={id} className={cn("flex items-baseline gap-2 text-xs leading-snug", own && own !== id && "opacity-55")}>
                <dt className="flex w-[92px] flex-shrink-0 items-center gap-1.5 text-white/90">
                  <span aria-hidden className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ backgroundColor: stageFaceColor(id) }} />
                  {SHORT[id]}
                </dt>
                <dd className="line-clamp-2 min-w-0 text-white/65">{faces[looked.id][id].summary}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

const SHORT: Record<StageFaceId, string> = { realityPlanes: "Reality", sensoryDomains: "Senses", presence: "Presence", contextAndMeaning: "Meaning" };
