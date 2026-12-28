"use client";

// What is selected in the constellation: what it says, what it is joined to,
// whether it reaches the core, and what can be done about it.

import { ArrowUpRight, MessageSquarePlus, Pencil, Settings2, Sparkles, Target, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { HYPERCUBE_FACE_COLORS, SECTION_TO_FACE_TAG } from "@/types/canvas-elements";
import { CORE_ID, type Constellation, type Star, type StarLink } from "@/lib/living-face/constellation";
import { heldText, linkText, wayText } from "@/lib/living-face/glance";
import { CUBE_FACES } from "../hypercube-geometry";

const MAX_CHIPS = 4;

interface StarCardProps {
  constellation: Constellation;
  selected: string;
  onSelect: (id: string | null) => void;
  onGoToFace: (face: number) => void;
  onOpenElement: (id: string) => void;
  onOpenStar: (star: Star) => void;
  onAskStar: (star: Star) => void;
  onAskLink: (link: StarLink) => void;
  /** Find out, or change, why an element serves the core. Left out for people who can only look. */
  onReflect?: (id: string) => void;
}

export const faceColor = (face: number) => HYPERCUBE_FACE_COLORS[SECTION_TO_FACE_TAG[CUBE_FACES[face].id]];

interface Chip {
  key: string;
  label: string;
  color?: string;
  onClick: () => void;
}

export function StarCard({ constellation, selected, onSelect, onGoToFace, onOpenElement, onOpenStar, onAskStar, onAskLink, onReflect }: StarCardProps) {
  const { stars, links } = constellation;
  const link = links.find((l) => l.id === selected);
  const star = stars.find((s) => s.id === selected);
  if (!link && !star) return null;
  const find = (id: string) => stars.find((s) => s.id === id)!;

  const chipFor = (id: string): Chip => {
    const s = find(id);
    return s.kind === "face"
      ? { key: id, label: CUBE_FACES[s.toFace!].shortLabel, color: faceColor(s.toFace!), onClick: () => onGoToFace(s.toFace!) }
      : { key: id, label: s.label, onClick: () => onSelect(id) };
  };
  const chips: Chip[] = link
    ? [
        chipFor(link.from),
        chipFor(link.to),
        ...link.through.filter((t) => t.id !== link.from).map((t) => ({ key: t.id, label: t.label, onClick: () => onOpenElement(t.id) })),
      ]
    : [
        ...links.filter((l) => l.from === selected || l.to === selected).map((l) => (l.from === selected ? l.to : l.from)).filter((id) => id !== CORE_ID).map(chipFor),
        ...star!.holds.map((h) => ({ key: h.id, label: h.label, onClick: () => onOpenElement(h.id) })),
      ];

  const title = link ? `${find(link.from).label} → ${find(link.to).label}` : star!.label;
  const says = link ? linkText(link, stars) : star!.excerpt;
  const way = !star ? "" : star.kind === "element" ? wayText(star) : star.kind === "core" ? heldText(star.total, star.held) : "";
  // On a line to the core, it is the element at its other end that is meant.
  const element = star?.kind === "element" ? star : link?.to === CORE_ID && find(link.from).kind === "element" ? find(link.from) : undefined;
  const open = !!element && element.bond !== "held";
  const why = star?.kind === "element" && !star.coveredBy ? star.why : "";
  const reflect = element && element.phase === "solid" ? onReflect : undefined;
  const button = "flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";

  return (
    <section
      aria-label={title}
      data-star-card=""
      className="pointer-events-auto w-[min(420px,100%)] rounded-2xl border border-white/15 bg-[#0d0916]/95 p-3.5 text-left shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">{title}</h3>
          {star && <p className="text-[11px] leading-tight text-white/55">{star.type}</p>}
        </div>
        <button type="button" onClick={() => onSelect(null)} aria-label="Close" className="-mr-1 -mt-1 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {says && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/80">{says}</p>}
      {way && (
        <p className={cn("mt-1.5 flex items-start gap-1.5 text-xs leading-snug", open ? "text-amber-200" : "text-sky-200")}>
          <Target aria-hidden className="mt-px h-3.5 w-3.5 flex-shrink-0" /> {way}
        </p>
      )}
      {why && <p className="mt-1 line-clamp-3 pl-5 text-[13px] leading-snug text-white">“{why}”</p>}
      {chips.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {chips.slice(0, MAX_CHIPS).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClick}
              className="flex h-6 max-w-[150px] items-center gap-1.5 rounded-full border border-white/15 px-2.5 text-[11px] text-white/80 transition-colors hover:border-white/35 hover:text-white"
            >
              {chip.color && <span aria-hidden className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ backgroundColor: chip.color }} />}
              <span className="truncate">{chip.label}</span>
            </button>
          ))}
          {chips.length > MAX_CHIPS && <span className="text-[11px] text-white/55">and {chips.length - MAX_CHIPS} more</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {reflect && (
          <button
            type="button"
            onClick={() => reflect(element!.id)}
            className={cn(button, open ? "bg-violet-500/80 text-white hover:bg-violet-500" : "border border-white/20 text-white/85 hover:bg-white/10")}
          >
            {open ? <Sparkles className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />} {open ? "Find the connection" : element!.coveredBy ? "Say why" : "Edit why"}
          </button>
        )}
        <button
          type="button"
          onClick={() => (link ? onAskLink(link) : onAskStar(star!))}
          className={cn(button, open && reflect ? "border border-white/20 text-white/85 hover:bg-white/10" : "bg-violet-500/80 text-white hover:bg-violet-500")}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" /> Ask the assistant
        </button>
        {star && (
          <button type="button" onClick={() => onOpenStar(star)} className={cn(button, "border border-white/20 text-white/85 hover:bg-white/10")}>
            {star.kind === "element" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <Settings2 className="h-3.5 w-3.5" />}
            {star.kind === "element" ? "Open" : "Configure"}
          </button>
        )}
      </div>
    </section>
  );
}
