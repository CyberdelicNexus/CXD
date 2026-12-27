"use client";

// The 3D layer over the drawn cube: the Meaning face as a small world. Loaded
// only on the Map, and gives way to the plain cube when a device can't keep up.

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { namesAbove, type Constellation, type Star, type StarPhase } from "@/lib/living-face/constellation";
import { meaningFacing } from "@/lib/living-face/face-space";
import type { RotationStore } from "../hypercube-geometry";
import { ConstellationScene, VIEW, type SceneState } from "./constellation-scene";

export interface LivingFaceProps {
  rotationStore: RotationStore;
  /** The same place, scale and docking time as the drawn cube. */
  position: { scale: number; x: string; y: string };
  dockMs: number;
  still: boolean;
  constellation: Constellation;
  open: boolean;
  completion: number;
  core: number;
  working: boolean;
  workingOn: SceneState["workingOn"];
  onOpenStar: (star: Star) => void;
  onUnavailable: () => void;
}

const MAX_PIXELS = 1500;
const QUIET_FRAME_MS = 33;
/** Ghosts are named on sight, up to this many. */
const NAMED_GHOSTS = 4;

const PHASE_NOTE: Record<StarPhase, string> = {
  solid: "",
  ghost: "Proposed",
  changing: "Would change",
  leaving: "Would be removed",
};

export default function LivingFace(props: LivingFaceProps) {
  const { rotationStore, position, dockMs, still, constellation, open, onOpenStar, onUnavailable } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ConstellationScene | null>(null);
  const redrawRef = useRef<() => void>(() => {});
  const propsRef = useRef(props);
  propsRef.current = props;
  const pointerRef = useRef({ x: 0, y: 0 });
  // Names appear once the cube has turned to the face, not while it is turning.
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

    const draw = (now: number) => {
      const { open, completion, core, working, workingOn, position } = propsRef.current;
      const facing = meaningFacing(rotationStore.get());
      // The window opens as the face comes round, and closes as it leaves.
      scene.frame(rotationStore.get(), { open: open && facing > 0.9, completion, core, working, workingOn, pointer: pointerRef.current }, (now - last) / 1000);
      last = now;
      starsRef.current?.querySelectorAll<HTMLElement>("[data-star]").forEach((el) => {
        const at = scene.locate(el.dataset.star!);
        el.style.visibility = at ? "visible" : "hidden";
        if (at) el.style.transform = `translate(${at.x * position.scale}px, ${at.y * position.scale}px)`;
      });
      setSettled(open && facing > 0.999);
    };
    redrawRef.current = () => draw(performance.now());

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
      const { open, working } = propsRef.current;
      if (now - last < (open || working ? 4 : QUIET_FRAME_MS - 4)) return;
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

  // Nothing else asks for a frame when motion is reduced.
  useEffect(() => {
    if (still) redrawRef.current();
  }, [still, open, settled, docked, props.completion, props.core, props.working]);

  const { named, above } = useMemo(() => {
    const anchors = constellation.stars.filter((s) => s.kind === "anchor");
    const ghosts = constellation.stars.filter((s) => s.kind === "element" && s.phase !== "solid").slice(0, NAMED_GHOSTS);
    const shown = [...anchors, ...ghosts];
    return { named: new Set(shown.map((s) => s.id)), above: namesAbove(shown) };
  }, [constellation]);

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
          aria-label="Meaning Architecture"
          className="hypercube-ui-panel pointer-events-none absolute z-10 animate-in fade-in duration-500 motion-reduce:animate-none"
          style={{ left: position.x, top: position.y }}
        >
          {constellation.stars.map((star) => (
            <StarButton key={star.id} star={star} named={named.has(star.id)} above={above.has(star.id)} onOpen={onOpenStar} />
          ))}
        </div>
      )}
    </>
  );
}

function StarButton({ star, named, above, onOpen }: { star: Star; named: boolean; above: boolean; onOpen: (star: Star) => void }) {
  const anchor = star.kind === "anchor";
  const note = PHASE_NOTE[star.phase] || (anchor && star.weight === 0 ? "Not written yet" : "");
  // A proposed card does not exist yet, so there is nothing to open.
  const opens = star.phase !== "ghost";
  return (
    <div data-star={star.id} data-phase={star.phase} className="absolute left-0 top-0 h-0 w-0 hover:z-20 focus-within:z-20" style={{ visibility: "hidden" }}>
      <button
        type="button"
        // The tagged elements list under the cube is the keyboard route to the cards.
        tabIndex={anchor ? 0 : -1}
        disabled={!opens}
        onClick={() => onOpen(star)}
        aria-label={`${star.label}${note ? `, ${note.toLowerCase()}` : ""}`}
        className={cn(
          "group pointer-events-auto absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/70",
          anchor ? "h-10 w-10" : "h-7 w-7",
          opens ? "cursor-pointer" : "cursor-default",
        )}
      >
        <span
          className={cn(
            "pointer-events-none absolute left-1/2 flex w-max max-w-[160px] -translate-x-1/2 flex-col items-center rounded-md px-1.5 py-0.5 text-center leading-tight transition-opacity duration-200",
            above ? "bottom-full" : "top-full",
            named ? "opacity-100" : "bg-black/75 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
          style={{ textShadow: "0 0 6px rgb(0 0 0 / 0.9), 0 1px 2px rgb(0 0 0 / 0.9)" }}
        >
          <span className={cn("line-clamp-2 text-white", anchor ? "text-[13px] font-semibold" : "text-xs")}>{star.label}</span>
          {note && <span className={cn("text-[11px]", star.phase === "leaving" ? "text-amber-300" : star.phase === "solid" ? "text-white/70" : "text-cyan-200")}>{note}</span>}
        </span>
      </button>
    </div>
  );
}
