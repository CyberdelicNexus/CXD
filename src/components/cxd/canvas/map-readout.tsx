"use client";

// The line under the cube: what is in front, how developed it is, and what a
// waiting proposal would change.

import { ArrowRight } from "lucide-react";
import type { FaceChange } from "@/lib/map-preview";
import { getFaceDisplayName } from "@/lib/display-utils";
import { stageFaceColor } from "./stage-scrubber";

interface MapReadoutProps {
  title: string;
  detail: string;
  changes: FaceChange[];
}

const MAX_SHOWN = 3;

export function MapReadout({ title, detail, changes }: MapReadoutProps) {
  return (
    <div role="status" className="flex flex-col items-center gap-1 text-center">
      {changes.length === 0 ? (
        <>
          <p className="text-sm font-semibold leading-tight text-foreground/90">{title}</p>
          {detail && <p className="text-xs leading-tight text-muted-foreground">{detail}</p>}
        </>
      ) : (
        <>
          <p className="text-xs leading-tight text-muted-foreground">If you apply this</p>
          <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            {changes.slice(0, MAX_SHOWN).map((change) => (
              <li key={change.faceId} className="flex items-center gap-1.5 whitespace-nowrap text-[13px] leading-tight" data-face={change.faceId}>
                <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: stageFaceColor(change.faceId) }} />
                <span className="font-semibold text-foreground/90">{getFaceDisplayName(change.faceId)}</span>
                {change.before !== change.after ? (
                  <span className="inline-flex items-center gap-1 tabular-nums text-foreground/80">
                    {change.before}% <ArrowRight aria-label="to" className="h-3 w-3 text-muted-foreground" /> {change.after}%
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {change.stages.length > 0 ? `changes in ${change.stages.join(", ")}` : "changes"}
                  </span>
                )}
              </li>
            ))}
            {changes.length > MAX_SHOWN && <li className="text-xs text-muted-foreground">and {changes.length - MAX_SHOWN} more</li>}
          </ul>
        </>
      )}
    </div>
  );
}
