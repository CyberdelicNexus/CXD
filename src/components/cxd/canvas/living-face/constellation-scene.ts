// Draws the constellation. Plain three.js, driven from outside: it holds no
// React state and starts no loop of its own.

import * as THREE from "three";
import type { Constellation, Star, StarPhase } from "@/lib/living-face/constellation";
import { EYE, GLASS, cameraMatrix, starPosition } from "@/lib/living-face/face-space";
import { MAX_ELEMENT_STARS } from "@/lib/living-face/constellation";
import type { CubeRotation } from "../hypercube-geometry";

/** Side of the square the layer covers, in the cube drawing's own units. */
export const VIEW = 460;
// Room for stars still fading out while others fade in.
const STAR_SLOTS = (MAX_ELEMENT_STARS + 3) * 2;
const LINE_SLOTS = 160;
const DUST = 320;
/** Large faint glows among the dust, so the space has weather. */
const CLOUDS = 9;
const PULSES = 22;

type RGB = [number, number, number];
const SOLID: RGB = [1.0, 0.62, 0.86];
const ANCHOR: RGB = [1.0, 0.86, 0.95];
const PROPOSED: RGB = [0.5, 0.95, 1.0];
const LEAVING: RGB = [1.0, 0.62, 0.3];

export interface SceneState {
  /** The face is open: its glass becomes a window with depth behind it. */
  open: boolean;
  /** 0..1, how developed the face is; empties and fills the space with dust. */
  completion: number;
  core: number;
  /** The assistant is preparing an answer. */
  working: boolean;
  /** Where its light goes, as outward normals of the faces it is working on. */
  workingOn: readonly (readonly [number, number, number])[];
  /** -1..1 across the cube: looking round the window's edge. */
  pointer: { x: number; y: number };
}

interface LiveStar {
  id: string;
  label: string;
  at: { u: number; v: number; d: number };
  weight: number;
  kind: Star["kind"];
  phase: StarPhase;
  gone: boolean;
  // Eased towards what the phase asks for.
  size: number;
  alpha: number;
  ring: number;
  color: RGB;
  flare: number;
  drift: number;
  seed: number;
  world: THREE.Vector3;
}

interface LiveLine {
  from: string;
  to: string;
  phase: StarPhase;
  gone: boolean;
  alpha: number;
  dash: number;
  seed: number;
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
  attribute vec3 aFrom; attribute vec3 aTo; attribute vec4 aLine;
  uniform vec2 uView; uniform float uWidth;
  varying float vT; varying float vSide; varying vec4 vLine; varying float vLength;
  void main() {
    vec4 a = projectionMatrix * modelViewMatrix * vec4(aFrom, 1.0);
    vec4 b = projectionMatrix * modelViewMatrix * vec4(aTo, 1.0);
    vec2 along = (b.xy / b.w - a.xy / a.w) * uView;
    vec2 dir = length(along) > 0.0001 ? normalize(along) : vec2(1.0, 0.0);
    vec4 here = mix(a, b, position.x);
    here.xy += vec2(-dir.y, dir.x) * position.y * uWidth / uView * here.w;
    gl_Position = here;
    vT = position.x; vSide = position.y; vLine = aLine; vLength = length(along) * 0.5;
  }`;

// aLine: opacity, dashed 0..1, how much light runs along it, seed.
const LINE_FRAGMENT = /* glsl */ `
  uniform float uTime; uniform vec3 uSolid; uniform vec3 uProposed;
  varying float vT; varying float vSide; varying vec4 vLine; varying float vLength;
  void main() {
    float across = exp(-vSide * vSide * 5.0);
    float ends = smoothstep(0.0, 0.1, vT) * smoothstep(1.0, 0.9, vT);
    float dash = smoothstep(0.35, 0.5, abs(fract(vT * max(vLength, 1.0) / 16.0 - uTime * 0.25) - 0.5) * 2.0);
    float run = fract(uTime * 0.11 + vLine.w);
    float glint = exp(-pow((vT - run) * 14.0, 2.0)) * vLine.z;
    float light = across * ends * mix(0.5 + glint, dash, vLine.y) * vLine.x;
    gl_FragColor = vec4(mix(uSolid, uProposed, vLine.y) * light, 0.0);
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
    uSolid: { value: new THREE.Vector3(...SOLID) },
    uProposed: { value: new THREE.Vector3(...PROPOSED) },
  };
  private starLayer = pointsLayer(STAR_SLOTS, this.uniforms);
  // The core and the light it sends out.
  private lightLayer = pointsLayer(PULSES + 1, this.uniforms);
  private dustLayer = pointsLayer(DUST, this.uniforms);
  private lineGeometry = new THREE.InstancedBufferGeometry();
  private lineFrom = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 3), 3);
  private lineTo = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 3), 3);
  private lineInfo = new THREE.InstancedBufferAttribute(new Float32Array(LINE_SLOTS * 4), 4);
  private dust: { u: number; v: number; d: number; seed: number }[];
  private stars = new Map<string, LiveStar>();
  private lines = new Map<string, LiveLine>();
  private pulses = Array.from({ length: PULSES }, (_, i) => ({ t: -i / PULSES, target: new THREE.Vector3(), star: null as string | null, bend: 0 }));
  private pulseCount = 0;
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

    this.lineGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    this.lineGeometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.lineGeometry.setAttribute("aFrom", this.lineFrom);
    this.lineGeometry.setAttribute("aTo", this.lineTo);
    this.lineGeometry.setAttribute("aLine", this.lineInfo);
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

  setConstellation({ stars, links }: Constellation) {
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
      const at = { u: s.u, v: s.v, d: s.d };
      const live = this.stars.get(s.id);
      if (live) {
        // Applied, it lights up. A discarded rewrite goes back to its old weight, so it doesn't.
        if (s.phase === "solid" && (live.phase === "ghost" || (live.phase === "changing" && live.weight === s.weight))) live.flare = 1;
        Object.assign(live, { at, label: s.label, weight: s.weight, phase: s.phase, gone: false, drift: 0 });
        continue;
      }
      if (this.stars.size >= STAR_SLOTS) continue;
      this.stars.set(s.id, {
        id: s.id, label: s.label, at, weight: s.weight, kind: s.kind, phase: s.phase, gone: false,
        size: 0, alpha: 0, ring: s.phase === "solid" ? 0 : 1, color: [...(s.phase === "solid" ? SOLID : PROPOSED)] as RGB,
        flare: 0, drift: 0, seed: (Math.abs(s.u * 7.3 + s.v * 3.1 + s.d) * 10) % 1, world: new THREE.Vector3(),
      });
    }
    this.stars.forEach((live) => { if (!present.has(live.id)) live.gone = true; });

    const linked = new Set<string>();
    links.forEach((l) => {
      const key = [l.from, l.to].sort().join("|");
      linked.add(key);
      const live = this.lines.get(key);
      if (live) Object.assign(live, l, { gone: false });
      else if (this.lines.size < LINE_SLOTS) this.lines.set(key, { ...l, gone: false, alpha: 0, dash: l.phase === "solid" ? 0 : 1, seed: (this.lines.size * 0.37) % 1 });
    });
    this.lines.forEach((live, key) => { if (!linked.has(key)) live.gone = true; });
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
    this.look.x = ease(this.look.x, state.pointer.x * look, 5, step);
    this.look.y = ease(this.look.y, state.pointer.y * look, 5, step);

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

  private drawStars(step: number) {
    const L = this.starLayer;
    let n = 0;
    this.stars.forEach((s) => {
      const anchor = s.kind === "anchor";
      const unwritten = anchor && s.weight === 0;
      const ring = unwritten || s.phase === "ghost" || s.phase === "changing" ? 1 : 0;
      const color = s.phase === "leaving" ? LEAVING : s.phase !== "solid" ? PROPOSED : anchor ? ANCHOR : SOLID;
      const size = (anchor ? 50 + s.weight * 26 : 22 + s.weight * 22) * (s.phase === "ghost" ? 1.35 : 1);
      const alpha = s.gone ? 0 : unwritten && s.phase === "solid" ? 0.38 : s.phase === "leaving" ? 0.4 : 0.55 + s.weight * 0.45;
      s.size = ease(s.size, s.gone ? size * 1.8 : size, 5, step);
      s.alpha = ease(s.alpha, alpha, s.gone ? 3.2 : 4, step);
      s.ring = ease(s.ring, ring, 4.5, step);
      s.color = s.color.map((c, i) => ease(c, color[i], 4, step)) as RGB;
      s.flare = this.still ? 0 : ease(s.flare, 0, 1.6, step);
      // Discarded or removed: it lets go and drifts off behind the glass.
      if (s.gone) s.drift += step * 0.35;
      if (s.gone && s.alpha < 0.01) {
        this.stars.delete(s.id);
        return;
      }
      const sway = this.still ? 0 : 0.008;
      const [x, y, z] = starPosition(
        {
          u: s.at.u + Math.sin(this.time * 0.5 + s.seed * 20) * sway,
          v: s.at.v + Math.cos(this.time * 0.43 + s.seed * 31) * sway - s.drift * 0.12,
          d: s.at.d + s.drift * 0.4,
        },
        this.open,
      );
      s.world.set(x, y, z);
      // Closed, the cube is one of many things on screen, so its lights are quieter.
      const quiet = 0.75 + this.open * 0.25;
      L.position.setXYZ(n, x, y, z);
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
    this.lines.forEach((l, key) => {
      const a = this.stars.get(l.from);
      const b = this.stars.get(l.to);
      l.alpha = ease(l.alpha, l.gone ? 0 : l.phase === "leaving" ? 0.25 : l.phase === "solid" ? 0.6 : 0.85, 3, step);
      l.dash = ease(l.dash, l.phase === "solid" ? 0 : 1, 4, step);
      if (!a || !b || (l.gone && l.alpha < 0.01)) {
        if (l.gone) this.lines.delete(key);
        return;
      }
      this.lineFrom.setXYZ(n, a.world.x, a.world.y, a.world.z);
      this.lineTo.setXYZ(n, b.world.x, b.world.y, b.world.z);
      this.lineInfo.setXYZW(n, l.alpha * Math.min(a.alpha, b.alpha) * 1.4, l.dash, this.still ? 0 : 0.6 + this.work, l.seed);
      n++;
    });
    this.lineGeometry.instanceCount = n;
    this.lineFrom.needsUpdate = this.lineTo.needsUpdate = this.lineInfo.needsUpdate = true;
  }

  /** The core burns with the intention, and sends light to where the assistant is working. */
  private drawLight(state: SceneState, step: number) {
    const L = this.lightLayer;
    const beat = this.still ? 1 : 1 + Math.sin(this.time * 3.2) * 0.22 * this.work;
    L.position.setXYZ(0, 0, 0, 0);
    L.size.setX(0, (64 + this.core * 46 + this.work * 46) * beat);
    L.alpha.setX(0, 0.12 + this.core * 0.4 + this.work * 0.45);
    L.ring.setX(0, 0);
    L.seed.setX(0, 0);
    L.color.setXYZ(0, 0.72, 0.88, 1);
    let n = 1;
    if (!this.still && this.work > 0.02) {
      const near = Array.from(this.stars.values()).filter((s) => !s.gone);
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
    const faces = state.workingOn;
    const [nx, ny, nz] = faces.length ? faces[i % faces.length] : [0, 1, 0];
    p.bend = (((i * 0.618) % 1) - 0.5) * 46;
    // On this face light goes to its stars; on the others, somewhere on the glass.
    if (ny === 1 && stars.length) {
      p.star = stars[(i * 7) % stars.length].id;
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
      const [x, y, z] = starPosition({ u: ((u + 1 + wander * (0.4 + seed)) % 2) - 1, v, d: d * 1.5 }, this.open);
      L.position.setXYZ(i, x, y, z);
      const cloud = i < CLOUDS;
      L.size.setX(i, cloud ? 90 + seed * 90 : 5 + seed * 5);
      // Fading at the sides keeps grains from popping as they wrap round.
      const side = 1 - Math.abs(((u + 1 + wander * (0.4 + seed)) % 2) - 1);
      L.alpha.setX(i, (cloud ? (0.1 + seed * 0.12) * this.fill * (0.4 + 0.6 * this.open) : 0.16 + seed * 0.3) * Math.min(1, side * (cloud ? 1.5 : 6)));
      L.ring.setX(i, cloud ? -1 : 0);
      L.seed.setX(i, seed);
      if (cloud) L.color.setXYZ(i, 0.55 + seed * 0.45, 0.25, 0.95 - seed * 0.35);
      else L.color.setXYZ(i, 0.95, 0.5 + seed * 0.25, 0.88);
    }
    L.geometry.setDrawRange(0, count);
    L.touch();
  }

  /** Where a star is on screen, in drawing units from the cube's centre. */
  locate(id: string): { x: number; y: number } | null {
    const s = this.stars.get(id);
    if (!s || s.gone) return null;
    const p = s.world.clone().applyMatrix4(this.root.matrix);
    const k = EYE / (EYE - p.z);
    return { x: p.x * k, y: -p.y * k };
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
