"use client";

// What holds the core up: one arc for each face, filling as its elements say
// how they serve the core.

import { HYPERCUBE_FACE_COLORS, SECTION_TO_FACE_TAG } from "@/types/canvas-elements";
import type { CoreSupport } from "@/lib/living-face/constellation";
import { CUBE_FACES } from "../hypercube-geometry";

export const faceColor = (face: number) => HYPERCUBE_FACE_COLORS[SECTION_TO_FACE_TAG[CUBE_FACES[face].id]];

const RADIUS = 40;
const ROUND = 2 * Math.PI * RADIUS;
const ARC = ROUND / 6;
const GAP = 7;
const LENGTH = ARC - GAP;

interface SupportRingProps {
  support: CoreSupport;
  /** Marks what one more reason on this face would add. */
  adding?: number;
  size?: number;
}

export function SupportRing({ support, adding, size = 92 }: SupportRingProps) {
  const said = CUBE_FACES.map((f, i) => `${f.shortLabel} ${support.faces[i].held} of ${support.faces[i].total}`).join(", ");
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`Elements that say how they serve the core. ${said}`} data-support="" className="flex-shrink-0">
      <g transform="rotate(-90 50 50)" fill="none" strokeWidth="8" strokeLinecap="round">
        {support.faces.map(({ total, held }, i) => {
          const arc = (length: number, opacity: number, extra = "") => (
            <circle
              cx="50" cy="50" r={RADIUS} stroke={faceColor(i)} opacity={opacity} className={extra}
              strokeDasharray={`${Math.max(length, 0.01)} ${ROUND}`} strokeDashoffset={-(i * ARC + GAP / 2)}
              style={{ transition: "stroke-dasharray 0.9s cubic-bezier(0.22,1,0.36,1)" }}
            />
          );
          const share = total > 0 ? held / total : 0;
          return (
            <g key={CUBE_FACES[i].id}>
              {arc(LENGTH, total > 0 ? 0.22 : 0.1)}
              {adding === i && total > 0 && held < total && arc(((held + 1) / total) * LENGTH, 0.5, "animate-pulse motion-reduce:animate-none")}
              {share > 0 && arc(share * LENGTH, 1)}
            </g>
          );
        })}
      </g>
      <text x="50" y="49" textAnchor="middle" fill="white" fontSize="21" fontWeight="600">{support.held}</text>
      <text x="50" y="64" textAnchor="middle" fill="white" fillOpacity="0.65" fontSize="11">of {support.total}</text>
    </svg>
  );
}
