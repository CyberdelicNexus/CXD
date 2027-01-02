"use client";

// The two ends of a connection, whole, with the reason between them. Either one
// element and the core, or two faces. It stands where the chat was, so the
// line it is about stays in view on the cube.

import { useState } from "react";
import { ArrowUpRight, ChevronRight, MessageSquarePlus, Settings2, Target, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CanvasElement } from "@/types/canvas-elements";
import type { CXDProject } from "@/types/cxd-schema";
import { elementTypeName } from "@/lib/ai/assistant-tags";
import { getElementBody } from "@/utils/ai-context-aggregator";
import { coreText, openingQuestions } from "@/lib/living-face/core-link";
import { elementName, elementSays } from "@/lib/living-face/element-says";
import { pairKey, pairQuestions, relationOf, type FacePair } from "@/lib/living-face/face-pairs";
import { supportText } from "@/lib/living-face/glance";
import type { CoreSupport } from "@/lib/living-face/constellation";
import { CUBE_FACES } from "../hypercube-geometry";
import { SupportRing, faceColor } from "./support-ring";
import { Thinking, secondaryButton } from "./thinking";

const CORE_COLOR = "#BD88F2";

interface FrameProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function Frame({ title, onClose, children }: FrameProps) {
  return (
    <section
      aria-label={title}
      data-connection=""
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
      className="hypercube-ui-panel flex h-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0d0916]/95 text-left shadow-2xl backdrop-blur-xl"
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </header>
      <div className="chat-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
    </section>
  );
}

interface EndProps {
  color: string;
  kicker: React.ReactNode;
  title?: string;
  text?: string;
  action?: { label: string; icon: React.ReactNode; onClick: () => void };
  children?: React.ReactNode;
}

const LONG = 260;

/** One end of the connection, in full. */
function End({ color, kicker, title, text = "", action, children }: EndProps) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG;
  return (
    <div className="rounded-xl border bg-white/[0.04] px-4 py-3" style={{ borderColor: `${color}55` }}>
      <div className="flex items-start justify-between gap-2">
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 pt-1 text-[11px] font-medium leading-tight" style={{ color }}>{kicker}</p>
        {action && (
          <button type="button" onClick={action.onClick} className="-mr-1.5 -mt-0.5 flex h-7 flex-shrink-0 items-center gap-1 rounded-full px-2 text-[11px] text-white/70 hover:bg-white/10 hover:text-white">
            {action.icon} {action.label}
          </button>
        )}
      </div>
      {title && <p className="mt-1 text-[15px] font-semibold leading-snug text-white [overflow-wrap:anywhere]">{title}</p>}
      {text && (
        <p className={cn("mt-1 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]", title ? "text-[13px] text-white/75" : "text-sm text-white", long && !open && "line-clamp-5")}>{text}</p>
      )}
      {long && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-1 text-xs font-medium text-white/80 underline decoration-white/30 underline-offset-2 hover:text-white">
          {open ? "Show less" : "Show all of it"}
        </button>
      )}
      {children}
    </div>
  );
}

/** The line itself: dashed while it is only a possibility. */
const Strand = ({ from, to, held }: { from: string; to: string; held: boolean }) => (
  <div aria-hidden className="flex justify-center">
    <svg width="4" height="22" className="overflow-visible">
      <defs>
        <linearGradient id={`strand-${from.slice(1)}-${to.slice(1)}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="22"><stop stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>
      </defs>
      <line x1="2" y1="1" x2="2" y2="21" stroke={`url(#strand-${from.slice(1)}-${to.slice(1)})`} strokeWidth={held ? 3 : 2} strokeDasharray={held ? undefined : "2 5"} strokeLinecap="round" style={{ transition: "stroke-width 0.4s ease" }} />
    </svg>
  </div>
);

const Middle = ({ held, children }: { held: boolean; children: React.ReactNode }) => (
  <div className={cn("rounded-xl border px-4 py-3.5 transition-colors duration-500", held ? "border-violet-300/45 bg-violet-500/15" : "border-dashed border-white/25 bg-white/[0.03]")}>{children}</div>
);

interface ElementConnectionProps {
  project: CXDProject;
  element: CanvasElement;
  /** The face it is being looked at on. */
  face: number;
  support: CoreSupport;
  canEdit: boolean;
  next: { id: string; left: number } | null;
  onKeep: (why: string) => void;
  onNext: (id: string) => void;
  onClose: () => void;
  onOpen: () => void;
  onEditCore: () => void;
  onAsk: () => void;
}

/** Why one element is here at all. */
export function ElementConnection({ project, element, face, support, canEdit, next, onKeep, onNext, onClose, onOpen, onEditCore, onAsk }: ElementConnectionProps) {
  const says = elementSays(element, project.canvasLayout?.elements || []);
  const core = coreText(project);
  const standing = support.standing.get(element.id);
  const { bond = "none", why = "", coveredBy = "" } = standing ?? {};
  const held = bond === "held" && !coveredBy;
  const color = faceColor(face);
  const [main, ...rest] = [project.intentionCore?.mainConcept, project.intentionCore?.coreMessage].map((t) => (t || "").trim()).filter(Boolean);
  const faces = (standing?.faces.length ? standing.faces : [face]).map((f) => CUBE_FACES[f].label).join(", ");

  return (
    <Frame title={held ? "How this serves your core" : "Connect this to your core"} onClose={onClose}>
      <End
        color={color}
        kicker={<>{elementTypeName(element)} <span aria-hidden className="opacity-60">on</span> {faces}</>}
        title={says.title}
        text={says.text}
        action={{ label: "Open", icon: <ArrowUpRight className="h-3.5 w-3.5" />, onClick: onOpen }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {says.image && <img src={says.image} alt="" className="mt-2 max-h-40 w-full rounded-lg object-contain" />}
        {says.holds.length > 0 && (
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[13px] leading-snug text-white/75 marker:text-white/40">
            {says.holds.slice(0, 5).map((name, i) => <li key={i}>{name}</li>)}
            {says.holds.length > 5 && <li>and {says.holds.length - 5} more</li>}
          </ul>
        )}
      </End>
      <Strand from={color} to={CORE_COLOR} held={held} />
      <Middle held={held}>
        {coveredBy && <p className="mb-2.5 text-xs leading-relaxed text-white/75">It serves your core as part of {coveredBy}: “{why}” You can also say what it does on its own.</p>}
        {!core ? (
          <>
            <p className="text-base font-medium leading-snug text-white">Your core isn&apos;t written yet.</p>
            <p className="mt-1 text-[13px] leading-relaxed text-white/75">It is the one thing everything here should serve. With it in place, you can say what this adds to it.</p>
            <button type="button" onClick={onEditCore} className={cn(secondaryButton, "mt-3")}>Write your core</button>
          </>
        ) : canEdit ? (
          <Thinking
            key={element.id}
            id={`${project.id}:${element.id}`}
            openings={openingQuestions(element.id, face, bond === "moved")}
            held={held ? why : ""}
            moved={bond === "moved" && !coveredBy ? why : ""}
            about={{ element: { title: elementName(element), type: elementTypeName(element), text: getElementBody(element, 1200) }, face: CUBE_FACES[face].label, core }}
            closing="So, how does it serve your core?"
            keptNote="Connected, in your words"
            next={next ? { label: `Next one, ${next.left} to go`, go: () => onNext(next.id), skip: "Not now" } : undefined}
            onKeep={onKeep}
            onDone={onClose}
          />
        ) : (
          <p className="text-sm leading-relaxed text-white/85">{held ? `“${why}”` : "Nobody has said yet how this serves the core."}</p>
        )}
      </Middle>
      <Strand from={CORE_COLOR} to={CORE_COLOR} held={held} />
      <End
        color={CORE_COLOR}
        kicker={<><Target aria-hidden className="h-3.5 w-3.5" /> Your core</>}
        title={main}
        text={rest.join("\n") || (main ? "" : "Not written yet")}
        action={{ label: "Edit", icon: <Settings2 className="h-3.5 w-3.5" />, onClick: onEditCore }}
      />
      {support.total > 0 && (
        <div className="mt-5 flex items-center gap-4 border-t border-white/10 pt-4">
          <SupportRing support={support} adding={held ? undefined : face} />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-white">{held ? "What it adds" : "What this would add"}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-white/80">{supportText(support, face, held)}</p>
            {support.held === 0 && <p className="mt-1 text-xs leading-relaxed text-white/65">When time or budget runs short, this is how you will know what to keep.</p>}
          </div>
        </div>
      )}
      <button type="button" onClick={onAsk} className="mt-4 flex items-center gap-1.5 text-xs font-medium text-violet-200 hover:text-white">
        <MessageSquarePlus className="h-3.5 w-3.5" /> Talk about it with the assistant
      </button>
    </Frame>
  );
}

interface FaceConnectionProps {
  project: CXDProject;
  pair: FacePair;
  /** What each face is, in a line. */
  essence: (face: number) => string;
  /** What the design says on each face. */
  summary: (face: number) => string;
  support: CoreSupport;
  canEdit: boolean;
  onKeep: (words: string) => void;
  onNext: (() => void) | null;
  onGoToFace: (face: number) => void;
  onOpenElement: (id: string) => void;
  onAsk: () => void;
  onClose: () => void;
}

/** How two faces shape each other in this design. */
export function FaceConnection({ project, pair, essence, summary, support, canEdit, onKeep, onNext, onGoToFace, onOpenElement, onAsk, onClose }: FaceConnectionProps) {
  const [a, b] = pair;
  const [one, other] = [CUBE_FACES[a], CUBE_FACES[b]];
  const shared = support.shared.get(pairKey(a, b)) ?? [];
  const names = shared.map((s) => s.label).join("; ");
  const side = (f: number) => ({ title: CUBE_FACES[f].label, type: "side of the experience", text: [essence(f), summary(f), names && `On both sides: ${names}`].filter(Boolean).join(" ") });
  const end = (f: number) => (
    <End
      color={faceColor(f)}
      kicker={support.faces[f].total === 1 ? "1 element" : `${support.faces[f].total || "No"} elements`}
      title={CUBE_FACES[f].label}
      text={summary(f).charAt(0).toUpperCase() + summary(f).slice(1)}
      action={{ label: "Go there", icon: <ChevronRight className="h-3.5 w-3.5" />, onClick: () => onGoToFace(f) }}
    />
  );
  return (
    <Frame title={`Between ${one.shortLabel} and ${other.shortLabel}`} onClose={onClose}>
      <p className="mb-3 text-sm leading-relaxed text-white/85">{relationOf(a, b)}</p>
      {end(a)}
      <Strand from={faceColor(a)} to={faceColor(b)} held={shared.length > 0} />
      <Middle held={shared.length > 0}>
        {canEdit ? (
          <Thinking
            key={pairKey(a, b)}
            id={`${project.id}:${pairKey(a, b)}`}
            openings={pairQuestions(a, b)}
            held=""
            about={{ element: side(a), other: side(b), face: "", core: coreText(project) }}
            closing="So, how do they shape each other?"
            keptNote="Kept as a card on both faces, in your canvas Inbox"
            next={onNext ? { label: "Another pair", go: onNext } : undefined}
            onKeep={onKeep}
            onDone={onClose}
          />
        ) : (
          <p className="text-sm leading-relaxed text-white/85">{pairQuestions(a, b)[0]}</p>
        )}
      </Middle>
      <Strand from={faceColor(a)} to={faceColor(b)} held={shared.length > 0} />
      {end(b)}
      <div className="mt-5 border-t border-white/10 pt-4">
        <h3 className="text-xs font-semibold text-white">{shared.length > 0 ? "What they share" : "Nothing sits on both yet"}</h3>
        {shared.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {shared.map((el) => (
              <li key={el.id}>
                <button type="button" onClick={() => onOpenElement(el.id)} className="flex w-full items-start gap-2 rounded-lg border border-white/[0.12] px-3 py-2 text-left text-[13px] leading-snug text-white/90 transition-colors hover:border-white/35 hover:text-white">
                  <span aria-hidden className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: `linear-gradient(90deg, ${faceColor(a)}, ${faceColor(b)})` }} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{el.label}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[13px] leading-relaxed text-white/75">{canEdit ? "What you keep here becomes the first card on both." : "They are designed apart for now."}</p>
        )}
      </div>
      <button type="button" onClick={onAsk} className="mt-4 flex items-center gap-1.5 text-xs font-medium text-violet-200 hover:text-white">
        <MessageSquarePlus className="h-3.5 w-3.5" /> {shared.length > 0 ? "Ask the assistant where they pull apart" : "Ask the assistant what could tie them"}
      </button>
    </Frame>
  );
}
