"use client";

// The 3D layer over the drawn cube: what the design is made of and how it
// holds together. Loaded only on the Map, and gives way to the plain cube when
// a device can't keep up.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CORE_ID, focusOn, type Constellation, type Star, type StarPhase } from "@/lib/living-face/constellation";
import { linkText, starGlance } from "@/lib/living-face/glance";
import { nameOffset, placeNames, type NameSide } from "@/lib/living-face/names";
import { faceFacing } from "@/lib/living-face/face-space";
import { CUBE_FACES, type RotationStore } from "../hypercube-geometry";
import { ConstellationScene, VIEW, type SceneState } from "./constellation-scene";

export interface LivingFaceProps {
  rotationStore: RotationStore;
  /** The same place, scale and docking time as the drawn cube. */
  position: { scale: number; x: string; y: string };
  dockMs: number;
  still: boolean;
  constellation: Constellation;
  /** Names, pointing and clicking: on while something is open beside the chat. */
  interactive: boolean;
  /** How developed the open face is, 0..1. */
  completion: number;
  core: number;
  working: boolean;
  workingOn: SceneState["workingOn"];
  /** A star or line that is selected, or pointed at from elsewhere on the screen. */
  focusId: string | null;
  onSelect: (id: string | null) => void;
  onOpenStar: (star: Star) => void;
  onGoToFace: (face: number) => void;
  onUnavailable: () => void;
}

const MAX_PIXELS = 1500;
const QUIET_FRAME_MS = 33;
/** Ghosts are named on sight, up to this many. */
const NAMED_GHOSTS = 4;
/** And this many of the stars that belong with the one pointed at. */
const NAMED_TOGETHER = 7;
/** How near a line the pointer has to be, in screen pixels. */
const LINE_REACH = 9;
/** Stars drift a little, so names are looked at again this often. */
const NAMES_EVERY_MS = 300;

const PHASE_NOTE: Record<StarPhase, string> = {
  solid: "",
  ghost: "Proposed",
  changing: "Would change",
  leaving: "Would be removed",
};

export default function LivingFace(props: LivingFaceProps) {
  const { rotationStore, position, dockMs, still, constellation, interactive, focusId, onSelect, onOpenStar, onGoToFace } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ConstellationScene | null>(null);
  const redrawRef = useRef<() => void>(() => {});
  const propsRef = useRef(props);
  propsRef.current = props;
  const pointerRef = useRef({ x: 0, y: 0 });
  // What is pointed at must not slide out from under the pointer.
  const heldRef = useRef(false);
  const [hovered, setHovered] = useState<{ id: string; line?: { x: number; y: number } } | null>(null);
  // Names appear once the cube has stopped turning.
  const [settled, setSettled] = useState(false);
  // Nor while the cube is still sliding into place.
  const [docked, setDocked] = useState(true);
  useEffect(() => {
    setDocked(false);
    const timer = setTimeout(() => setDocked(true), dockMs);
    return () => clearTimeout(timer);
  }, [position.scale, position.x, position.y, dockMs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let scene: ConstellationScene;
    try {
      scene = new ConstellationScene(canvas, { still });
    } catch {
      propsRef.current.onUnavailable();
      return;
    }
    sceneRef.current = scene;
    let raf = 0;
    let last = performance.now();
    let slow = 0;
    let counted = 0;
    let lowered = false;
    const began = last;
    let stood = rotationStore.get();
    let namedAt = 0;

    const draw = (now: number) => {
      const { constellation: { face }, interactive, completion, core, working, workingOn, position } = propsRef.current;
      const rotation = rotationStore.get();
      const facing = face === null ? 0 : faceFacing(face, rotation);
      // The window opens as the face comes round, and closes as it leaves.
      scene.frame(rotation, { open: facing > 0.9, completion, core, working, workingOn, pointer: heldRef.current ? null : pointerRef.current }, (now - last) / 1000);
      last = now;
      starsRef.current?.querySelectorAll<HTMLElement>("[data-star]").forEach((el) => {
        const at = scene.locate(el.dataset.star!);
        el.style.visibility = at ? "visible" : "hidden";
        if (at) el.style.transform = `translate(${at.x * position.scale}px, ${at.y * position.scale}px)`;
      });
      if (now - namedAt > NAMES_EVERY_MS) {
        namedAt = now;
        layNames();
      }
      setSettled(interactive && (face === null ? rotation.x === stood.x && rotation.y === stood.y : facing > 0.999));
      stood = rotation;
    };
    redrawRef.current = () => {
      namedAt = 0;
      draw(performance.now());
    };

    // Drawn in the same tick as the cube itself, so the two never part mid-turn.
    const unsubscribe = rotationStore.subscribe(() => draw(performance.now()));

    let previousTick = last;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const gap = now - previousTick;
      previousTick = now;
      // Judge the device once loading has calmed down, and never while in the background.
      if (now - began > 2500 && gap < 1000) {
        counted++;
        if (gap > 45) slow++;
        if (counted === 60) {
          if (slow > 36) {
            if (lowered) {
              propsRef.current.onUnavailable();
              return;
            }
            lowered = true;
            scene.simplify();
            canvas.dataset.quality = "low";
            fit();
          }
          counted = slow = 0;
        }
      }
      const { interactive, working } = propsRef.current;
      if (now - last < (interactive || working ? 4 : QUIET_FRAME_MS - 4)) return;
      draw(now);
    };

    const fit = () => {
      const ratio = lowered ? 0.75 : Math.min(window.devicePixelRatio || 1, 2);
      scene.setPixels(Math.max(1, Math.round(Math.min(VIEW * propsRef.current.position.scale * ratio, MAX_PIXELS))));
    };
    fitRef.current = fit;
    fit();
    scene.setConstellation(propsRef.current.constellation);
    draw(last);
    if (!still) raf = requestAnimationFrame(tick);

    const lost = (e: Event) => {
      e.preventDefault();
      propsRef.current.onUnavailable();
    };
    canvas.addEventListener("webglcontextlost", lost);
    const look = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const within = (v: number) => Math.max(-1, Math.min(1, v));
      pointerRef.current = {
        x: within((e.clientX - box.left - box.width / 2) / box.width),
        y: within((e.clientY - box.top - box.height / 2) / box.height),
      };
    };
    if (!still) window.addEventListener("pointermove", look, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      window.removeEventListener("pointermove", look);
      canvas.removeEventListener("webglcontextlost", lost);
      sceneRef.current = null;
      redrawRef.current = () => {};
      scene.dispose();
    };
  }, [rotationStore, still]);

  const fitRef = useRef<() => void>(() => {});
  useEffect(() => {
    fitRef.current();
    redrawRef.current();
  }, [position.scale]);

  useEffect(() => {
    sceneRef.current?.setConstellation(constellation);
    redrawRef.current();
  }, [constellation]);

  // The one pointed at chooses its place first, then in the order they are listed.
  const sidesRef = useRef(new Map<string, NameSide>());
  const layNames = () => {
    const scene = sceneRef.current;
    const holder = starsRef.current;
    if (!scene || !holder) return;
    const { scale } = propsRef.current.position;
    const names = Array.from(holder.querySelectorAll<HTMLElement>("[data-star][data-named]")).flatMap((el) => {
      const at = scene.locate(el.dataset.star!);
      const tag = el.querySelector<HTMLElement>("[data-name]");
      return at && tag ? [{ id: el.dataset.star!, x: at.x * scale, y: at.y * scale, w: tag.offsetWidth, h: tag.offsetHeight, gap: (tag.parentElement!.offsetHeight) / 2, tag, first: el.dataset.pointed !== undefined }] : [];
    }).sort((a, b) => Number(b.first) - Number(a.first));
    sidesRef.current = placeNames(names, 118 * scale, sidesRef.current);
    names.forEach((n) => {
      const o = nameOffset(sidesRef.current.get(n.id)!, n);
      n.tag.style.transform = `translate(-50%, -50%) translate(${o.x}px, ${o.y}px)`;
    });
  };

  // Nothing else asks for a frame when motion is reduced.
  useEffect(() => {
    if (still) redrawRef.current();
  }, [still, interactive, settled, docked, hovered, focusId, props.completion, props.core, props.working]);

  // Pointing at something wins over what is selected; both hold only while it exists.
  heldRef.current = hovered !== null;
  const pointed = hovered?.id ?? focusId;
  const focus = useMemo(() => (pointed ? focusOn(constellation, pointed) : null), [constellation, pointed]);
  useEffect(() => {
    sceneRef.current?.setFocus(focus);
    redrawRef.current();
  }, [focus]);
  useEffect(() => setHovered(null), [constellation.face, interactive]);

  // Selected, a line has its card instead.
  const labelled = !!hovered?.line && hovered.id !== focusId;
  const named = useMemo(() => {
    const whole = constellation.face === null;
    const known = (s: Star) => (whole ? s.kind === "face" : s.kind === "concept");
    // A line's own label says both names.
    const shown = labelled ? [] : focus
      ? constellation.stars
          .filter((s) => focus.stars.has(s.id) && (s.id === pointed || s.kind !== "core") && !(whole && s.kind === "concept"))
          .sort((a, b) => Number(b.id === pointed) - Number(a.id === pointed))
          .slice(0, NAMED_TOGETHER + 1)
      : [
          ...constellation.stars.filter(known),
          ...constellation.stars.filter((s) => s.kind === "element" && s.phase !== "solid").slice(0, NAMED_GHOSTS),
        ];
    return new Set(shown.map((s) => s.id));
  }, [constellation, focus, pointed, labelled]);
  useLayoutEffect(() => redrawRef.current(), [named, pointed, settled, docked]);

  const line = hovered?.line ? constellation.links.find((l) => l.id === hovered.id) : undefined;
  const nameOf = (id: string) => constellation.stars.find((s) => s.id === id)?.label ?? "";
  const overLine = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
    const id = sceneRef.current?.lineAt(at.x / position.scale, at.y / position.scale, LINE_REACH / position.scale) ?? null;
    setHovered((was) => (!id ? null : was?.id === id && was.line && Math.hypot(was.line.x - at.x, was.line.y - at.y) < 3 ? was : { id, line: at }));
  };
  const activate = (star: Star) => {
    // Closed, a face is a place to go. Open, it is a way there, which says what the two share.
    if (star.kind === "face" && constellation.face === null) onGoToFace(star.toFace!);
    else onSelect(star.id === focusId ? null : star.id);
  };

  const dock = (props: string[]) => props.map((p) => `${p} ${dockMs}ms cubic-bezier(0.55,0,0.2,1)`).join(", ");

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        data-living-face=""
        className="pointer-events-none absolute"
        style={{
          left: position.x,
          top: position.y,
          width: VIEW,
          height: VIEW,
          transform: `translate(-50%, -50%) scale(${position.scale})`,
          transition: dock(["left", "top", "transform"]),
        }}
      />
      {settled && docked && (
        <div
          ref={starsRef}
          role="group"
          aria-label={constellation.face === null ? "The whole experience" : CUBE_FACES[constellation.face].label}
          className="pointer-events-none absolute z-10 animate-in fade-in duration-500 motion-reduce:animate-none"
          style={{ left: position.x, top: position.y }}
        >
          {/* Lines have no elements of their own: this finds the one under the pointer. */}
          <div
            data-lines=""
            className={cn("pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2", line && "cursor-pointer")}
            style={{ width: 206 * position.scale, height: 206 * position.scale }}
            onPointerMove={overLine}
            onPointerLeave={() => setHovered((was) => (was?.line ? null : was))}
            // Off a line, it is the cube that is being clicked.
            onClick={(e) => {
              if (!line) return;
              e.stopPropagation();
              onSelect(line.id);
            }}
          />
          {constellation.stars
            // Closed, a face speaks for its concepts.
            .filter((star) => constellation.face !== null || star.kind !== "concept")
            .map((star) => (
              <StarButton
                key={star.id}
                star={star}
                named={named.has(star.id)}
                pointed={pointed === star.id}
                selected={focusId === star.id}
                // Selected, its card already says the rest.
                glance={hovered?.id === star.id && focusId !== star.id ? starGlance(star, constellation) : ""}
                onPoint={(on) => setHovered((was) => (on ? { id: star.id } : was?.id === star.id ? null : was))}
                onActivate={activate}
                onOpen={onOpenStar}
              />
            ))}
        </div>
      )}
      {/* Beside the stars, not among them: it has to clear the arrows round the cube. */}
      {settled && docked && line && labelled && (
        <div className="pointer-events-none absolute z-30" style={{ left: position.x, top: position.y }}>
          <div
            role="tooltip"
            className="pointer-events-none absolute z-30 w-max max-w-[260px] -translate-x-1/2 rounded-lg border border-white/15 bg-[#0d0916]/95 px-3 py-2 text-center shadow-xl"
            style={hovered!.line!.y > 0 ? { left: hovered!.line!.x, bottom: 14 - hovered!.line!.y } : { left: hovered!.line!.x, top: hovered!.line!.y + 18 }}
          >
            <p className="text-xs font-medium leading-snug text-white">{nameOf(line.from)} <span aria-label="to" className="text-white/50">→</span> {nameOf(line.to)}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-white/70">{linkText(line, constellation.stars)}</p>
          </div>
        </div>
      )}
    </>
  );
}

interface StarButtonProps {
  star: Star;
  named: boolean;
  pointed: boolean;
  selected: boolean;
  /** Said under the name while it is pointed at. */
  glance: string;
  onPoint: (on: boolean) => void;
  onActivate: (star: Star) => void;
  onOpen: (star: Star) => void;
}

function StarButton({ star, named, pointed, selected, glance, onPoint, onActivate, onOpen }: StarButtonProps) {
  const element = star.kind === "element";
  const changed = PHASE_NOTE[star.phase];
  const note = [changed, glance || (star.kind === "concept" && star.weight === 0 ? star.excerpt : "")].filter(Boolean).join(" · ");
  const label = star.kind === "face" ? CUBE_FACES[star.toFace!].shortLabel : star.label;
  // A proposed card does not exist yet, so there is nothing to open.
  const ghost = star.phase === "ghost";
  return (
    <div data-star={star.id} data-phase={star.phase} data-named={named || undefined} data-pointed={pointed || undefined} className={cn("absolute left-0 top-0 h-0 w-0", pointed && "z-20")} style={{ visibility: "hidden" }}>
      <button
        type="button"
        // The tagged elements list under the cube is the keyboard route to the cards.
        tabIndex={element ? -1 : 0}
        aria-disabled={ghost || undefined}
        aria-pressed={star.kind === "face" ? undefined : selected}
        onPointerEnter={() => onPoint(true)}
        onPointerLeave={() => onPoint(false)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && onPoint(true)}
        onBlur={() => onPoint(false)}
        onClick={(e) => {
          e.stopPropagation();
          if (!ghost) onActivate(star);
        }}
        onDoubleClick={() => !ghost && star.kind !== "face" && onOpen(star)}
        aria-label={`${star.kind === "face" ? `${star.toFace === star.face ? "Go to" : "What this shares with"} ${star.label}` : star.label}${note ? `, ${note.toLowerCase()}` : ""}`}
        className={cn(
          "pointer-events-auto absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/70",
          element ? "h-7 w-7" : star.kind === "face" ? "h-9 w-9" : star.id === CORE_ID ? "h-12 w-12" : "h-10 w-10",
          selected && "ring-1 ring-white/60",
          ghost ? "cursor-default" : "cursor-pointer",
        )}
      >
        <span
          data-name=""
          className={cn(
            "pointer-events-none absolute left-1/2 top-1/2 flex w-max flex-col items-center rounded-md px-1.5 py-0.5 text-center leading-tight transition-opacity duration-200",
            named ? "opacity-100" : "opacity-0",
            pointed ? "max-w-[250px] bg-black/85 px-2.5 py-1.5" : "max-w-[150px]",
            // The cube's own edges run behind these.
            star.kind === "face" && !pointed && "bg-black/45",
          )}
          style={{ textShadow: "0 0 6px rgb(0 0 0 / 0.9), 0 1px 2px rgb(0 0 0 / 0.9)" }}
        >
          <span className={cn("text-white", pointed ? "line-clamp-4" : "line-clamp-2", element ? "text-xs" : "text-[13px] font-semibold")}>{label}</span>
          {note && (
            <span className={cn("line-clamp-2 text-[11px]", star.phase === "leaving" ? "text-amber-300" : star.phase === "solid" ? "text-white/70" : "text-cyan-200")}>
              {note}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
