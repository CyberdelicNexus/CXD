// Draws the constellation. Plain three.js, driven from outside: it holds no
// React state and starts no loop of its own.

import * as THREE from "three";
import { CORE_ID, MAX_ELEMENT_STARS, type Constellation, type Focus, type LinkKind, type Star, type StarPhase } from "@/lib/living-face/constellation";
import { EYE, GLASS, cameraMatrix, starPosition, type FacePlace } from "@/lib/living-face/face-space";
import { HYPERCUBE_FACE_COLORS, SECTION_TO_FACE_TAG } from "@/types/canvas-elements";
import { CUBE_FACES, FACE_NORMALS, type CubeRotation } from "../hypercube-geometry";

/** Side of the square the layer covers, in the cube drawing's own units. */
export const VIEW = 460;
// Room for stars still fading out while others fade in.
const STAR_SLOTS = (MAX_ELEMENT_STARS + 40) * 2;
const LINE_SLOTS = 260;
/** Points a line is drawn through, so it can bend. */
const LINE_STEPS = 14;
const DUST = 360;
/** Large faint glows among the dust, so the space has weather. */
const CLOUDS = 9;
const PULSES = 22;
type RGB = [number, number, number];
const CORE: RGB = [0.72, 0.88, 1.0];
const PROPOSED: RGB = [0.5, 0.95, 1.0];
const LEAVING: RGB = [1.0, 0.62, 0.3];

const towardsWhite = (hex: string, white: number): RGB =>
  [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c + (1 - c) * white; }) as RGB;
const FACE_LIGHT = CUBE_FACES.map((f) => {
  const hex = HYPERCUBE_FACE_COLORS[SECTION_TO_FACE_TAG[f.id]];
  return { element: towardsWhite(hex, 0.25), concept: towardsWhite(hex, 0.7), face: towardsWhite(hex, 0.1) };
});

/** How present each kind of line is until something is pointed at. */
const LINE_REST: Record<LinkKind, number> = { connector: 0.62, holds: 0.42, shows: 0.2, names: 0.26, core: 0.24, face: 0.1, bridge: 0.3 };
/** Up to this many lines between cards are drawn at full strength. */
const CALM_LINES = 14;
/** What is left of everything else while something is pointed at. */
const UNFOCUSED = 0.1;

export interface SceneState {
  /** The face is open: its glass becomes a window with depth behind it. */
  open: boolean;
  /** 0..1, how developed the face is; empties and fills the space with dust. */
  completion: number;
  core: number;
  /** The assistant is preparing an answer. */
  working: boolean;
  /** Where its light goes: the faces it is working on, as indices. */
  workingOn: readonly number[];
  /** -1..1 across the cube, to look round the window's edge; null holds still. */
  pointer: { x: number; y: number } | null;
}

interface LiveStar {
  id: string;
  label: string;
  at: FacePlace;
  weight: number;
  kind: Star["kind"];
  toFace?: number;
  /** Faces and the core: whether anything there reaches the core. */
  reached: boolean;
  phase: StarPhase;
  gone: boolean;
  /** Left because the design changed, not because the view did. */
  lost: boolean;
  // Eased towards what the phase asks for.
  size: number;
  alpha: number;
  ring: number;
  color: RGB;
  flare: number;
  drift: number;
  focus: number;
  seed: number;
  world: THREE.Vector3;
  /** Still to travel, when its place moved to another face. */
  trail: THREE.Vector3;
}

interface LiveLine {
  from: string;
  to: string;
  kind: LinkKind;
  count: number;
  phase: StarPhase;
  gone: boolean;
  alpha: number;
  dash: number;
  focus: number;
  seed: number;
  /** As drawn now, for finding it under the pointer. */
  shown: number;
  bend: THREE.Vector3;
}

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const smooth = (t: number) => t * t * (3 - 2 * t);

const POINT_VERTEX = /* glsl */ `
  attribute float aSize; attribute float aAlpha; attribute float aRing; attribute float aSeed; attribute vec3 aColor;
  uniform float uScale; uniform float uTime;
  varying float vAlpha; varying float vRing; varying vec3 vColor; varying float vTurn;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.88 + 0.12 * sin(uTime * 1.3 + aSeed * 40.0);
    gl_PointSize = aSize * uScale * ${EYE.toFixed(1)} / -mv.z;
    vAlpha = aAlpha * twinkle; vRing = aRing; vColor = aColor; vTurn = uTime * 0.5 + aSeed * 6.28;
  }`;

// A star is a hot core in a soft halo; a proposed one is a turning broken ring.
const POINT_FRAGMENT = /* glsl */ `
  varying float vAlpha; varying float vRing; varying vec3 vColor; varying float vTurn;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float fade = 1.0 - r;
    float core = vRing < 0.0 ? 0.0 : exp(-r * r * 90.0);
    float halo = fade * fade * fade * 0.42;
    float a = atan(p.y, p.x) + vTurn;
    float broken = smoothstep(-0.25, 0.15, sin(a * 7.0));
    float ring = exp(-pow((r - 0.3) * 26.0, 2.0)) * broken + exp(-r * r * 160.0) * 0.5 + halo * 0.35;
    float ringed = max(vRing, 0.0);
    float light = mix(core + halo, ring, ringed) * vAlpha;
    vec3 hot = mix(vColor, vec3(1.0), core * 0.75 * (1.0 - ringed));
    gl_FragColor = vec4(hot * light, 0.0);
  }`;

const LINE_VERTEX = /* glsl */ `
  attribute vec3 aFrom; attribute vec3 aTo; attribute vec3 aBend; attribute vec3 aTint; attribute vec4 aLine; attribute float aWide;
  uniform vec2 uView; uniform float uWidth;
  varying float vT; varying float vSide; varying vec4 vLine; varying float vLength; varying vec3 vTint;
  vec4 at(float t) {
    return projectionMatrix * modelViewMatrix * vec4(mix(aFrom, aTo, t) + aBend * 4.0 * t * (1.0 - t), 1.0);
  }
  void main() {
    float t = position.x;
    vec4 a = at(max(t - 0.02, 0.0));
    vec4 b = at(min(t + 0.02, 1.0));
    vec2 along = (b.xy / b.w - a.xy / a.w) * uView;
    vec2 dir = length(along) > 0.0001 ? normalize(along) : vec2(1.0, 0.0);
    vec4 here = at(t);
    here.xy += vec2(-dir.y, dir.x) * position.y * uWidth * aWide / uView * here.w;
    gl_Position = here;
    vec4 from = at(0.0); vec4 to = at(1.0);
    vT = t; vSide = position.y; vLine = aLine; vTint = aTint; vLength = length((to.xy / to.w - from.xy / from.w) * uView) * 0.5;
  }`;

// aLine: opacity, dashed 0..1, how much light runs along it, seed.
const LINE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying float vT; varying float vSide; varying vec4 vLine; varying float vLength; varying vec3 vTint;
  void main() {
    float across = exp(-vSide * vSide * 5.0);
    float ends = smoothstep(0.0, 0.1, vT) * smoothstep(1.0, 0.9, vT);
    float dash = smoothstep(0.35, 0.5, abs(fract(vT * max(vLength, 1.0) / 16.0 - uTime * 0.25) - 0.5) * 2.0);
    float run = fract(uTime * 0.11 + vLine.w);
    float glint = exp(-pow((vT - run) * 14.0, 2.0)) * vLine.z;
    float light = across * ends * mix(0.5 + glint, dash, vLine.y) * vLine.x;
    gl_FragColor = vec4(vTint * light, 0.0);
  }`;

function pointsLayer(count: number, uniforms: Record<string, THREE.IUniform>) {
  const geometry = new THREE.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const layer = {
    position: attribute("position", 3),
    size: attribute("aSize", 1),
    alpha: attribute("aAlpha", 1),
    ring: attribute("aRing", 1),
    seed: attribute("aSeed", 1),
    color: attribute("aColor", 3),
  };
  const points = new THREE.Points(geometry, additive({ uniforms, vertexShader: POINT_VERTEX, fragmentShader: POINT_FRAGMENT }));
  points.frustumCulled = false;
  return { ...layer, points, geometry, touch: () => Object.values(layer).forEach((a) => { a.needsUpdate = true; }) };
}

// Alpha stays 0 so the browser adds the light to the page instead of covering it.
function additive(params: THREE.ShaderMaterialParameters) {
  return new THREE.ShaderMaterial({
    ...params,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}

export class ConstellationScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera((2 * Math.atan(VIEW / 2 / EYE) * 180) / Math.PI, 1, 10, 3000);
  private root = new THREE.Group();
  private uniforms = {
    uTime: { value: 0 },
    uScale: { value: 1 },
    uView: { value: new THREE.Vector2(1, 1) },
    uWidth: { value: 3 },
  };
  private starLayer = pointsLayer(STAR_SLOTS, this.uniforms);
  // The core and the light it sends out.
  private lightLayer = pointsLayer(PULSES + 1, this.uniforms);
  private dustLayer = pointsLayer(DUST, this.uniforms);
  private lineGeometry = new THREE.InstancedBufferGeometry();
  private lineFrom = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 3), 3);
  private lineTo = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 3), 3);
  private lineInfo = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 4), 4);
  private lineBend = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 3), 3);
  private lineTint = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 3), 3);
  private lineWide = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS), 1);
  private dust: { u: number; v: number; d: number; seed: number }[];
  private stars = new Map<string, LiveStar>();
  private lines = new Map<string, LiveLine>();
  private pulses = Array.from({ length: PULSES }, (_, i) => ({ t: -i / PULSES, target: new THREE.Vector3(), star: null as string | null, bend: 0 }));
  private pulseCount = 0;
  private face: number | null = null;
  /** The face the open window belongs to, kept while it closes. */
  private window = 0;
  private focus: Focus | null = null;
  private pivot = new THREE.Matrix4();
  private tilt = new THREE.Matrix4();
  private view = new THREE.Matrix4();
  private open = 0;
  private fill = 0;
  private core = 0;
  private work = 0;
  private look = { x: 0, y: 0 };
  private time = 0;
  private still: boolean;
  private hasDust = true;

  constructor(canvas: HTMLCanvasElement, options: { still: boolean }) {
    this.still = options.still;
    const context = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
    if (!context) throw new Error("WebGL 2 is not available");
    this.renderer = new THREE.WebGLRenderer({ canvas, context });
    this.renderer.setClearColor(0x000000, 0);
    this.camera.position.z = EYE;
    this.root.matrixAutoUpdate = false;
    this.scene.add(this.root);

    const strip = Array.from({ length: LINE_STEPS + 1 }, (_, i) => [i / LINE_STEPS, -1, 0, i / LINE_STEPS, 1, 0]).flat();
    this.lineGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(strip), 3));
    this.lineGeometry.setIndex(Array.from({ length: LINE_STEPS }, (_, i) => [0, 2, 3, 0, 3, 1].map((n) => n + i * 2)).flat());
    this.lineGeometry.setAttribute("aFrom", this.lineFrom);
    this.lineGeometry.setAttribute("aTo", this.lineTo);
    this.lineGeometry.setAttribute("aLine", this.lineInfo);
    this.lineGeometry.setAttribute("aBend", this.lineBend);
    this.lineGeometry.setAttribute("aTint", this.lineTint);
    this.lineGeometry.setAttribute("aWide", this.lineWide);
    const lineMaterial = additive({ uniforms: this.uniforms, vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT });
    lineMaterial.side = THREE.DoubleSide;
    const lineMesh = new THREE.Mesh(this.lineGeometry, lineMaterial);
    lineMesh.frustumCulled = false;
    this.root.add(this.dustLayer.points, lineMesh, this.lightLayer.points, this.starLayer.points);

    this.dust = Array.from({ length: DUST }, (_, i) => {
      const r = (n: number) => { const x = Math.sin((i + 1) * n) * 43758.5453; return x - Math.floor(x); };
      return { u: r(12.9898) * 2 - 1, v: r(78.233) * 2 - 1, d: r(37.719), seed: r(4.581) };
    });
  }

  /** Drawing size in device pixels. */
  setPixels(px: number) {
    this.renderer.setSize(px, px, false);
    this.uniforms.uScale.value = px / VIEW;
    this.uniforms.uView.value.set(px, px);
    this.uniforms.uWidth.value = Math.max(2.5, (px / VIEW) * 1.6);
  }

  /** Slower devices: the same constellation without the dust. */
  simplify() {
    this.hasDust = false;
  }

  setConstellation({ face, stars, links }: Constellation) {
    const turned = face !== this.face;
    this.face = face;
    if (face !== null) this.window = face;
    const present = new Set(stars.map((s) => s.id));
    // A proposed task gets its real id only when applied: hand the ghost over to it.
    for (const s of stars) {
      if (this.stars.has(s.id)) continue;
      const ghost = Array.from(this.stars.values()).find((o) => o.phase === "ghost" && !present.has(o.id) && !o.gone && o.label === s.label);
      if (!ghost) continue;
      this.stars.delete(ghost.id);
      ghost.id = s.id;
      this.stars.set(s.id, ghost);
    }
    for (const s of stars) {
      const at = { face: s.face, u: s.u, v: s.v, d: s.d };
      const now = { at, label: s.label, weight: s.weight, phase: s.phase, toFace: s.toFace, reached: s.reached > 0, gone: false, lost: false, drift: 0 };
      const live = this.stars.get(s.id);
      if (live) {
        // Applied, it lights up. A discarded rewrite goes back to its old weight, so it doesn't.
        if (s.phase === "solid" && (live.phase === "ghost" || (live.phase === "changing" && live.weight === s.weight))) live.flare = 1;
        // On both faces, a star crosses from one to the other instead of blinking.
        if (turned && !this.still && live.alpha > 0.05) live.trail.copy(live.world).sub(new THREE.Vector3(...starPosition(at, this.open)));
        Object.assign(live, now);
        continue;
      }
      if (this.stars.size >= STAR_SLOTS) continue;
      this.stars.set(s.id, {
        ...now, id: s.id, kind: s.kind,
        size: 0, alpha: 0, ring: s.phase === "solid" ? 0 : 1, color: [...this.tint(s)] as RGB,
        flare: 0, focus: 1, seed: (Math.abs(s.u * 7.3 + s.v * 3.1 + s.d) * 10) % 1, world: new THREE.Vector3(), trail: new THREE.Vector3(),
      });
    }
    this.stars.forEach((live) => {
      if (present.has(live.id) || live.gone) return;
      live.gone = true;
      live.lost = !turned;
    });

    const linked = new Set<string>();
    links.forEach((l) => {
      linked.add(l.id);
      const live = this.lines.get(l.id);
      const now = { from: l.from, to: l.to, kind: l.kind, count: l.through.length, phase: l.phase, gone: false };
      if (live) Object.assign(live, now);
      else if (this.lines.size < LINE_SLOTS) {
        this.lines.set(l.id, { ...now, alpha: 0, dash: l.phase === "solid" ? 0 : 1, focus: 1, seed: (this.lines.size * 0.37) % 1, shown: 0, bend: new THREE.Vector3() });
      }
    });
    this.lines.forEach((live, key) => { if (!linked.has(key)) live.gone = true; });
  }

  /** Bring these forward and let the rest step back; null for everything as it is. */
  setFocus(focus: Focus | null) {
    this.focus = focus;
  }

  private tint(s: Pick<LiveStar, "kind" | "phase" | "toFace"> & { at?: FacePlace; face?: number }): RGB {
    if (s.phase === "leaving") return LEAVING;
    if (s.phase !== "solid") return PROPOSED;
    if (s.kind === "core") return CORE;
    if (s.kind === "face") return FACE_LIGHT[s.toFace!].face;
    return FACE_LIGHT[s.at?.face ?? s.face!][s.kind];
  }

  /** Draw one frame. `dt` in seconds; when still, everything is already where it is going. */
  frame(rotation: CubeRotation, state: SceneState, dt: number) {
    const still = this.still;
    const step = still ? 10 : Math.min(dt, 0.1);
    if (!still) this.time += step;
    this.uniforms.uTime.value = this.time;
    this.open = ease(this.open, state.open ? 1 : 0, 2.6, step);
    this.fill = ease(this.fill, state.completion, 2, step);
    this.core = ease(this.core, state.core, 2, step);
    this.work = ease(this.work, state.working ? 1 : 0, 3, step);
    const look = this.open * (still ? 0 : 0.11);
    if (state.pointer) {
      this.look.x = ease(this.look.x, state.pointer.x * look, 5, step);
      this.look.y = ease(this.look.y, state.pointer.y * look, 5, step);
    }

    // Looking round: the window's own plane stays put, what is behind it shifts.
    this.view.set(...(cameraMatrix(rotation) as Parameters<THREE.Matrix4["set"]>));
    this.pivot.makeTranslation(0, 0, GLASS);
    this.tilt.makeRotationFromEuler(new THREE.Euler(-this.look.y, this.look.x, 0));
    this.root.matrix.copy(this.pivot).multiply(this.tilt).multiply(this.pivot.makeTranslation(0, 0, -GLASS)).multiply(this.view);
    this.root.matrixWorldNeedsUpdate = true;

    this.drawStars(step);
    this.drawLines(step);
    this.drawLight(state, step);
    this.drawDust();
    this.renderer.render(this.scene, this.camera);
  }

  /** Nearer things are clearer: what lies behind never competes with what is in front. */
  private clarity(world: THREE.Vector3): number {
    const e = this.root.matrix.elements;
    const z = e[2] * world.x + e[6] * world.y + e[10] * world.z + e[14];
    const closed = 0.24 + 0.76 * smooth(Math.min(1, Math.max(0, (z + 60) / 120)));
    const opened = 1 - 0.4 * Math.min(1, Math.max(0, (GLASS - z) / 240));
    return closed + (opened - closed) * this.open;
  }

  private drawStars(step: number) {
    const L = this.starLayer;
    let n = 0;
    this.stars.forEach((s) => {
      const isCore = s.kind === "core";
      const anchor = s.kind === "concept" || s.kind === "face";
      const unwritten = anchor && s.weight === 0;
      const ring = unwritten || s.phase === "ghost" || s.phase === "changing" ? 1 : 0;
      const color = this.tint(s);
      const base = s.kind === "concept" ? 48 + s.weight * 28 : s.kind === "face" ? 40 + s.weight * 26 : 22 + s.weight * 22;
      const size = base * (s.phase === "ghost" ? 1.35 : 1);
      const alpha = s.gone ? 0 : unwritten && s.phase === "solid" ? 0.38 : s.phase === "leaving" ? 0.4 : 0.55 + s.weight * 0.45;
      s.size = ease(s.size, s.gone && s.lost ? size * 1.8 : size, 5, step);
      s.alpha = ease(s.alpha, alpha, s.gone ? 3.2 : 4, step);
      s.ring = ease(s.ring, ring, 4.5, step);
      s.color = s.color.map((c, i) => ease(c, color[i], 4, step)) as RGB;
      s.flare = this.still ? 0 : ease(s.flare, 0, 1.6, step);
      s.focus = ease(s.focus, !this.focus || this.focus.stars.has(s.id) ? 1 : UNFOCUSED, 9, step);
      // Discarded or removed: it lets go and drifts off behind the glass.
      if (s.gone && s.lost) s.drift += step * 0.35;
      if (s.gone && s.alpha < 0.01) {
        this.stars.delete(s.id);
        return;
      }
      const sway = this.still || s.kind === "face" ? 0 : 0.008;
      const [x, y, z] = starPosition(
        {
          face: s.at.face,
          u: s.at.u + Math.sin(this.time * 0.5 + s.seed * 20) * sway,
          v: s.at.v + Math.cos(this.time * 0.43 + s.seed * 31) * sway - s.drift * 0.12,
          d: s.at.d + s.drift * 0.4,
        },
        this.open,
      );
      s.trail.multiplyScalar(this.still ? 0 : Math.exp(-2.6 * step));
      s.world.set(x, y, z).add(s.trail);
      // The core has its own light.
      if (isCore) return;
      // Closed, the cube is one of many things on screen, so its lights are quieter.
      const quiet = (0.75 + this.open * 0.25) * this.clarity(s.world) * s.focus;
      L.position.setXYZ(n, s.world.x, s.world.y, s.world.z);
      L.size.setX(n, s.size * (0.72 + this.open * 0.28) * (1 + s.flare * 1.4));
      L.alpha.setX(n, s.alpha * quiet * (1 + s.flare * 1.6));
      L.ring.setX(n, s.ring);
      L.seed.setX(n, s.seed);
      L.color.setXYZ(n, ...s.color);
      n++;
    });
    L.geometry.setDrawRange(0, n);
    L.touch();
  }

  private drawLines(step: number) {
    let n = 0;
    const between = new THREE.Vector3();
    // The more there are, the quieter each is, until something is pointed at.
    const many = Array.from(this.lines.values()).filter((l) => !l.gone && (l.kind === "connector" || l.kind === "holds")).length;
    const hush = Math.min(1, CALM_LINES / Math.max(1, many));
    this.lines.forEach((l, key) => {
      const a = this.stars.get(l.from);
      const b = this.stars.get(l.to);
      const inFocus = this.focus?.links.has(key) ?? false;
      // A face none of whose elements reach the core hangs by a thread.
      const loose = l.kind === "core" && a?.kind === "face" && !a.reached;
      const rest = l.kind === "bridge" ? Math.min(0.75, 0.3 + l.count * 0.08) : l.kind === "core" && a?.kind === "face" ? (loose ? 0.3 : 0.95) : LINE_REST[l.kind] * (l.kind === "connector" || l.kind === "holds" ? hush : 1);
      const alpha = l.gone ? 0 : inFocus ? 0.95 : l.phase === "leaving" ? 0.25 : l.phase === "solid" ? rest : 0.85;
      l.alpha = ease(l.alpha, alpha, l.gone ? 6 : 4, step);
      l.dash = ease(l.dash, l.phase === "solid" && !loose ? 0 : 1, 4, step);
      l.focus = ease(l.focus, !this.focus || inFocus ? 1 : UNFOCUSED, 9, step);
      if (!a || !b || (l.gone && l.alpha < 0.01)) {
        if (l.gone) this.lines.delete(key);
        return;
      }
      // Bridges arc round outside the core, so what goes through the middle is only what serves it.
      l.bend.set(0, 0, 0);
      if (l.kind === "bridge") {
        l.bend.copy(a.world).add(b.world);
        if (l.bend.length() > 20) l.bend.setLength(16);
        else l.bend.set(a.world.y + a.world.z, a.world.z - a.world.x, -a.world.x - a.world.y).setLength(52);
      }
      between.copy(a.world).add(b.world).multiplyScalar(0.5).add(l.bend);
      const isCore = (s: LiveStar) => (s.kind === "core" ? 1 : s.alpha * (0.4 + 0.6 * s.focus));
      l.shown = l.alpha * Math.min(isCore(a), isCore(b)) * l.focus * this.clarity(between);
      const color = l.phase === "leaving" ? LEAVING : l.phase === "ghost" ? PROPOSED : l.kind === "face" ? b.color : a.color;
      this.lineFrom.setXYZ(n, a.world.x, a.world.y, a.world.z);
      this.lineTo.setXYZ(n, b.world.x, b.world.y, b.world.z);
      this.lineBend.setXYZ(n, l.bend.x, l.bend.y, l.bend.z);
      this.lineTint.setXYZ(n, ...color);
      this.lineWide.setX(n, (l.kind === "bridge" ? 0.8 + Math.min(l.count, 8) * 0.14 : l.kind === "core" && a.kind === "face" ? 1.5 : 1) * (inFocus ? 1.35 + 0.5 * (1 - this.open) : 1));
      this.lineInfo.setXYZW(n, l.shown * 1.4, l.dash, this.still ? 0 : 0.6 + this.work, l.seed);
      n++;
    });
    this.lineGeometry.instanceCount = n;
    for (const a of [this.lineFrom, this.lineTo, this.lineInfo, this.lineBend, this.lineTint, this.lineWide]) a.needsUpdate = true;
  }

  /** The core burns with the intention, and sends light to where the assistant is working. */
  private drawLight(state: SceneState, step: number) {
    const L = this.lightLayer;
    const beat = this.still ? 1 : 1 + Math.sin(this.time * 3.2) * 0.22 * this.work;
    L.position.setXYZ(0, 0, 0, 0);
    L.size.setX(0, (64 + this.core * 46 + this.work * 46) * beat);
    const focus = this.stars.get(CORE_ID)?.focus ?? 1;
    L.alpha.setX(0, (0.12 + this.core * 0.4) * (0.4 + 0.6 * focus) + this.work * 0.45);
    L.ring.setX(0, 0);
    L.seed.setX(0, 0);
    L.color.setXYZ(0, 0.72, 0.88, 1);
    let n = 1;
    if (!this.still && this.work > 0.02) {
      const near = Array.from(this.stars.values()).filter((s) => !s.gone && s.kind !== "core" && s.kind !== "face");
      for (const p of this.pulses) {
        const before = p.t;
        p.t += step * 0.62;
        if (before < 0 && p.t >= 0) this.aim(p, state, near);
        if (p.t >= 1) {
          const lit = p.star ? this.stars.get(p.star) : undefined;
          if (lit) lit.flare = Math.max(lit.flare, 0.55);
          p.t = -0.02;
        }
        if (p.t < 0) continue;
        const to = (p.star && this.stars.get(p.star)?.world) || p.target;
        const t = smooth(p.t);
        const arc = Math.sin(p.t * Math.PI) * p.bend;
        L.position.setXYZ(n, to.x * t + arc, to.y * t, to.z * t + arc * 0.6);
        L.size.setX(n, 13);
        L.alpha.setX(n, Math.sin(p.t * Math.PI) * this.work);
        L.ring.setX(n, 0);
        L.seed.setX(n, 0);
        L.color.setXYZ(n, 0.72, 0.92, 1);
        n++;
      }
    }
    L.geometry.setDrawRange(0, n);
    L.touch();
  }

  private aim(p: ConstellationScene["pulses"][number], state: SceneState, stars: LiveStar[]) {
    const i = this.pulseCount++;
    const face = state.workingOn.length ? state.workingOn[i % state.workingOn.length] : 0;
    const [nx, ny, nz] = FACE_NORMALS[face];
    p.bend = (((i * 0.618) % 1) - 0.5) * 46;
    // Light goes to what is on the face, or somewhere on its glass.
    const there = stars.filter((s) => s.at.face === face);
    if (there.length) {
      p.star = there[(i * 7) % there.length].id;
      return;
    }
    p.star = null;
    const a = (((i * 0.37) % 1) - 0.5) * 140;
    const b = (((i * 0.73) % 1) - 0.5) * 140;
    p.target.set(nx ? nx * GLASS : a, ny ? ny * GLASS : nx ? a : b, nz ? nz * GLASS : b);
  }

  private drawDust() {
    const L = this.dustLayer;
    const count = this.hasDust ? Math.round(DUST * (0.08 + 0.92 * this.fill)) : 0;
    for (let i = 0; i < count; i++) {
      const { u, v, d, seed } = this.dust[i];
      const wander = this.still ? 0 : this.time * 0.006;
      // Half belongs to the open window; the other half hangs about the whole cube.
      const inside = i % 2 === 0;
      const at = { u: ((u + 1 + wander * (0.4 + seed)) % 2) - 1, v, d: d * (inside ? 1.5 : 1) };
      const [x, y, z] = starPosition({ face: inside ? this.window : i % 6, ...at }, inside ? this.open : 0);
      L.position.setXYZ(i, x, y, z);
      const cloud = i < CLOUDS;
      L.size.setX(i, cloud ? 90 + seed * 90 : 5 + seed * 5);
      // Fading at the sides keeps grains from popping as they wrap round.
      const side = 1 - Math.abs(((u + 1 + wander * (0.4 + seed)) % 2) - 1);
      L.alpha.setX(i, (cloud ? (0.1 + seed * 0.12) * this.fill * (0.4 + 0.6 * this.open) : 0.16 + seed * 0.3) * Math.min(1, side * (cloud ? 1.5 : 6)) * (inside ? this.open : 0.5 * (1 - this.open)));
      L.ring.setX(i, cloud ? -1 : 0);
      L.seed.setX(i, seed);
      const [cr, cg, cb] = FACE_LIGHT[inside ? this.window : i % 6][cloud ? "face" : "element"];
      const deep = cloud ? 0.55 + seed * 0.45 : 1;
      L.color.setXYZ(i, cr * deep, cg * deep * (cloud ? 0.7 : 1), cb * deep);
    }
    L.geometry.setDrawRange(0, count);
    L.touch();
  }

  /** Where a star is on screen, in drawing units from the cube's centre. */
  locate(id: string): { x: number; y: number } | null {
    const s = this.stars.get(id);
    if (!s || s.gone) return null;
    return this.project(s.world);
  }

  private project(world: THREE.Vector3): { x: number; y: number } {
    const p = world.clone().applyMatrix4(this.root.matrix);
    const k = EYE / (EYE - p.z);
    return { x: p.x * k, y: -p.y * k };
  }

  /** The line nearest a point, no further than `within`, all in drawing units. */
  lineAt(x: number, y: number, within: number): string | null {
    let best: string | null = null;
    let nearest = within;
    const at = new THREE.Vector3();
    this.lines.forEach((l, key) => {
      const [a, b] = [this.stars.get(l.from), this.stars.get(l.to)];
      if (!a || !b || l.gone || l.shown < 0.02) return;
      let last: { x: number; y: number } | null = null;
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const p = this.project(at.copy(a.world).lerp(b.world, t).addScaledVector(l.bend, 4 * t * (1 - t)));
        if (last) {
          const [dx, dy] = [p.x - last.x, p.y - last.y];
          const along = Math.min(1, Math.max(0, ((x - last.x) * dx + (y - last.y) * dy) / (dx * dx + dy * dy || 1)));
          const gap = Math.hypot(last.x + dx * along - x, last.y + dy * along - y);
          if (gap < nearest) {
            nearest = gap;
            best = key;
          }
        }
        last = p;
      }
    });
    return best;
  }

  dispose() {
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose();
    });
    this.renderer.dispose();
  }
}
