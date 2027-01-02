"use client";

// A concept, the core, or a line, selected in the constellation: what it says,
// what it is joined to, and what can be done about it. Elements and pairs of
// faces have the connection panel instead.

import { MessageSquarePlus, Settings2, Target, X } from "lucide-react";
import { CORE_ID, type Constellation, type Star, type StarLink } from "@/lib/living-face/constellation";
import { heldText, linkText } from "@/lib/living-face/glance";
import { CUBE_FACES } from "../hypercube-geometry";
import { faceColor } from "./support-ring";
import { primaryButton, secondaryButton } from "./thinking";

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
}

interface Chip {
  key: string;
  label: string;
  color?: string;
  onClick: () => void;
}

export function StarCard({ constellation, selected, onSelect, onGoToFace, onOpenElement, onOpenStar, onAskStar, onAskLink }: StarCardProps) {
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
    : links.filter((l) => l.from === selected || l.to === selected).map((l) => (l.from === selected ? l.to : l.from)).filter((id) => id !== CORE_ID).map(chipFor);

  const title = link ? `${find(link.from).label} → ${find(link.to).label}` : star!.label;
  const says = link ? linkText(link, stars) : star!.excerpt;

  return (
    <section
      aria-label={title}
      data-star-card=""
      className="pointer-events-auto w-[min(440px,100%)] rounded-2xl border border-white/15 bg-[#0d0916]/95 p-4 text-left shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-snug text-white [overflow-wrap:anywhere]">{title}</h3>
          {star && <p className="text-[11px] leading-tight text-white/60">{star.type}</p>}
        </div>
        <button type="button" onClick={() => onSelect(null)} aria-label="Close" className="-mr-1.5 -mt-1.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      {says && <p className="chat-scrollbar mt-1.5 max-h-24 overflow-y-auto text-[13px] leading-relaxed text-white/80">{says}</p>}
      {star?.kind === "core" && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-snug text-sky-200">
          <Target aria-hidden className="mt-px h-3.5 w-3.5 flex-shrink-0" /> {heldText(star.total, star.held)}
        </p>
      )}
      {chips.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {chips.slice(0, MAX_CHIPS).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClick}
              title={chip.label}
              className="flex max-w-full items-center gap-1.5 rounded-2xl border border-white/15 px-2.5 py-1 text-left text-xs leading-snug text-white/80 transition-colors hover:border-white/35 hover:text-white"
            >
              {chip.color && <span aria-hidden className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ backgroundColor: chip.color }} />}
              <span className="line-clamp-2">{chip.label}</span>
            </button>
          ))}
          {chips.length > MAX_CHIPS && <span className="text-[11px] text-white/60">and {chips.length - MAX_CHIPS} more</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => (link ? onAskLink(link) : onAskStar(star!))} className={primaryButton}>
          <MessageSquarePlus className="h-3.5 w-3.5" /> Ask the assistant
        </button>
        {star && (
          <button type="button" onClick={() => onOpenStar(star)} className={secondaryButton}>
            <Settings2 className="h-3.5 w-3.5" /> Configure
          </button>
        )}
      </div>
    </section>
  );
}
