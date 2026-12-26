"use client";

import React from "react";
import { cn } from "@/lib/utils";

// Face colors from FACE_IDENTITY mapping
const FACE_COLORS: Record<string, string> = {
  realityPlanes: "hsl(286 72% 52%)",
  sensoryDomains: "hsl(45 84% 54%)",
  presence: "hsl(195 78% 55%)",
  stateMapping: "hsl(160 70% 48%)",
  traitMapping: "hsl(260 72% 58%)",
  contextAndMeaning: "hsl(320 72% 56%)"
};

interface FaceCompletion {
  faceId: string;
  completion: number;
  isActive: boolean; // completion > 0.25
}

interface DesignOverviewCardProps {
  faceCompletions: Record<string, number>; // { realityPlanes: 0.78, ... }
  className?: string;
}

function getOverviewText(activeFaces: FaceCompletion[], allFaces: FaceCompletion[]): string {
  const activeCount = activeFaces.length;
  const strongestFace = activeFaces.reduce((max, face) =>
    face.completion > max.completion ? face : max
  , activeFaces[0] || { faceId: '', completion: 0 });

  const weakCount = allFaces.filter(f => !f.isActive).length;
  const strongFaceName = getFaceName(strongestFace.faceId);
  const strongPct = Math.round(strongestFace.completion * 100);

  if (activeCount === 0 || activeCount === 1) {
    return "Your experience is just getting started. Focus on one face to build a foundation.";
  } else if (activeCount === 2 || activeCount === 3) {
    return `Your experience covers ${activeCount} of 6 faces. ${strongFaceName} is your strongest at ${strongPct}%. ${weakCount} ${weakCount === 1 ? 'face needs' : 'faces need'} attention.`;
  } else if (activeCount === 4 || activeCount === 5) {
    const weakestActive = activeFaces.reduce((min, face) =>
      face.completion < min.completion ? face : min
    , activeFaces[0]);
    const weakestName = getFaceName(weakestActive.faceId);
    const weakestPct = Math.round(weakestActive.completion * 100);
    return `Strong progress: ${activeCount} of 6 faces are active. Consider deepening ${weakestName} (${weakestPct}%) to round out your design.`;
  } else {
    return "All 6 faces are active! Focus on coherence and cross-face connections to elevate your design.";
  }
}

function getFaceName(faceId: string): string {
  const names: Record<string, string> = {
    realityPlanes: "Reality Planes",
    sensoryDomains: "Sensory Domains",
    presence: "Presence",
    stateMapping: "State Mapping",
    traitMapping: "Trait Mapping",
    contextAndMeaning: "Meaning Architecture"
  };
  return names[faceId] || faceId;
}

export function DesignOverviewCard({
  faceCompletions,
  className
}: DesignOverviewCardProps) {
  const faces: FaceCompletion[] = Object.entries(faceCompletions).map(([faceId, completion]) => ({
    faceId,
    completion,
    isActive: completion > 0.25
  }));

  const activeFaces = faces.filter(f => f.isActive);
  const overviewText = getOverviewText(activeFaces, faces);

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-1.5" role="img" aria-label={faces.map((f) => `${getFaceName(f.faceId)} ${Math.round(f.completion * 100)}%`).join(", ")}>
        {faces.map((face) => (
          <div
            key={face.faceId}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"
            title={`${getFaceName(face.faceId)}: ${Math.round(face.completion * 100)}%`}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.min(face.completion, 1) * 100}%`, background: FACE_COLORS[face.faceId] }}
            />
          </div>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-foreground/75">{overviewText}</p>
    </div>
  );
}
