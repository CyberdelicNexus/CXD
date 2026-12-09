# CXD Experience Builder: product requirements and production pipeline

Status: proposal, not scheduled. Nothing here is needed for product-market fit of
the current canvas. It describes the evolutionary step after it: the canvas stops
at a design today, and this makes it produce a running prototype.

Sizing uses load, not time: **S** (one focused agent session or a short human
decision), **M** (several sessions, some review), **L** (a workstream with design
risk). Owner is **H** (human), **A** (agent), or **H+A** (agent builds, human
decides or tests).

## 1. The idea in one paragraph

A CXD project already holds what an experience is for (the framing fields), how
it is structured (canvas elements, edges, Hypercube tags) and how it will be
produced (Plan tasks). What it lacks is anything executable. The Experience
Builder adds a node-based **Build surface** where the designer wires scenes,
moments, triggers and stimuli, and a pipeline that turns that graph into a
running prototype in a real engine: first a Three.js web build, then Unity, then
other targets.

## 2. The decision that shapes everything: compile to a spec, not to an engine

The canvas should never talk to Unity or Three.js directly. It compiles the
graph into a platform-neutral **Experience Spec (XSpec)**, a versioned JSON
document. Each target has an adapter that turns XSpec into a build.

```
framing fields ─┐
canvas + tags  ─┼─► Build graph ─► XSpec (JSON, validated) ─► target adapter ─► prototype
assets         ─┘                        ▲                                        │
                                         └──────── playtest notes, status ◄───────┘
```

Why this matters:

- **One graph, many targets.** Adding TouchDesigner or a mobile target later is a
  new adapter, with no change to the editor.
- **Agents get a contract.** An agent with a Unity MCP does far better against a
  precise spec than against a screenshot of a canvas.
- **It is testable.** XSpec can be validated, diffed and versioned without any
  engine installed.
- **It protects the existing canvas.** The diagram canvas keeps its loose,
  expressive model. Only the Build surface has strict semantics.

## 3. How CXD connects to engines

There are two ways to reach an engine, and they suit different targets.

| Route | How it works | Fits |
|---|---|---|
| **In-app generation** | The CXD server asks a model to generate a web build from XSpec, stores the bundle, shows it in a preview frame | Three.js / WebGL / WebXR |
| **CXD as an MCP server** | CXD exposes the project (framing, XSpec, assets, status write-back) as MCP tools. The designer's own Claude, which also has the Unity MCP connected, pulls the spec and builds locally | Unity, TouchDesigner, anything that runs on the designer's machine |

The second route is the important one. Unity runs on the designer's computer, and
the CXD app runs in the cloud, so the cloud cannot drive the editor. Making CXD an
MCP server means CXD does not have to orchestrate engines at all. Any agent
harness that can hold two MCP connections can do the build, and CXD stays the
source of truth for intent and structure. The existing bridge endpoint
(`src/app/api/bridge/task-writeback`) is the precedent for authenticated
write-back into a project.

The server is built as a small HTTP API first, with MCP as a thin wrapper over
it. An agent that can run code can script against the API directly, which costs
fewer tokens than one model round trip per tool call, and MCP remains for
clients that cannot. The spec is served in sections (one scene, one moment) and
assets only ever as URLs, because the spec itself is the largest token cost.

### Target order

1. **Three.js web build.** No install, the preview lives inside CXD, the loop
   from graph edit to running prototype is the shortest, and WebXR gives a path
   to headset viewing from the same build.
2. **Unity through the CXD MCP server.** This is the real production engine for
   VR and mixed reality, and it has already been tested by hand with Claude and
   a Unity MCP.
3. **Later:** mobile (through Unity or the web build), TouchDesigner or other
   live-visual engines, audio engines. Each needs a check that a usable MCP or
   scripting interface exists before committing.

## 4. The Build graph

A new surface next to Canvas, Map and Plan. Nodes are typed and have ports;
edges are either **flow** (what happens next) or **data** (a value feeding a
parameter). This is stricter than the diagram canvas, where `CanvasEdge` joins
any two elements with no meaning.

| Node | What it represents | Draws on |
|---|---|---|
| **Scene** | A space or environment the participant is in | `realityPlanes` |
| **Moment** | A beat inside a scene with a duration or an exit condition | canvas journey stages |
| **Trigger** | What starts something: time, gaze, proximity, input, voice, biosignal | `presenceTypes` |
| **Stimulus** | What the participant perceives: visual, audio, haptic, text, light | `sensoryDomains` |
| **State target** | The inner state a moment aims for, with intensity | `stateMapping`, `traitMapping` |
| **Logic** | Branch, wait, loop, random, counter | none |
| **Asset** | A model, texture, sound, video or shader, by reference | Storage |
| **Variable** | A value shared across the experience | none |

Requirements:

- **R1.** Every node kind has a fixed set of typed input and output ports. An
  edge that joins incompatible ports cannot be created.
- **R2.** A node can link back to the canvas element or framing field it came
  from, so the designer can see why a scene exists.
- **R3.** The graph validates continuously and shows problems on the node: no
  entry point, a moment with no exit, a stimulus with a missing asset.
- **R4.** The assistant can draft a first Build graph from the framing and the
  canvas, propose-only, the same way tag suggestions work today.
- **R5.** A node carries a free-text **intent** field. The spec carries it to
  the adapter so the building agent knows the feeling aimed for, not only the
  mechanics.

## 5. XSpec

- **R6.** One JSON document per build, with a schema version, validated by zod
  on the server. Nothing reaches an adapter unvalidated.
- **R7.** It contains: project intent (a compact digest of the framing),
  scenes, moments, triggers, stimuli, logic, variables, asset references with
  URLs and sizes, and per-target hints.
- **R8.** It is deterministic: the same graph produces the same spec and the
  same content hash. The hash identifies a build.
- **R9.** It is engine-neutral. Units, coordinate conventions and timing are
  defined once in the spec; adapters convert.
- **R10.** Each element keeps the id of its source node, so playtest feedback
  can be attached to the right node on the way back.

## 6. UX flow

1. **Design** as today: wizard, canvas, Hypercube.
2. **Open Build.** The assistant offers a drafted graph from what already
   exists. The designer accepts, edits or starts blank.
3. **Wire** scenes, moments, triggers and stimuli. Validation runs live.
4. **Preview** the web build in a side panel. Edit a node, regenerate, compare
   with the previous build.
5. **Port** to Unity: the designer connects their Claude to the CXD MCP server
   and the Unity MCP, and asks it to build the current spec. Progress and the
   result are written back to the project.
6. **Playtest and return.** Notes from a playtest land on the originating nodes
   as comments, and can become Plan tasks.

## 7. Storage requirements

The base64 incident sets the rule: **project rows hold references only.**

| Data | Where | Notes |
|---|---|---|
| Build graph (nodes, edges) | Y.Doc, a new collection | Needs the serializer, the bridge observer guard and the load-time reconciler, as CLAUDE.md requires for any new collection |
| XSpec snapshots | A `cxd_builds` table, one row per build | Immutable, keyed by content hash, stores the spec JSON |
| Assets (models, audio, video, textures) | Storage bucket, per project | Never inline. Size and type limits per plan. Large files need resumable upload |
| Generated web builds | Storage bucket, per build | Served to the preview frame from a separate origin |
| Build runs | `cxd_build_runs` table | Target, spec hash, status, log, artifact URL, who or what ran it |
| MCP access tokens | A tokens table, hashed | Per project, revocable, scoped read or read-plus-write-back |

- **R11.** A save-time guard rejects or externalizes any embedded binary in the
  project row, with a Sentry alert on rows above a size threshold.
- **R12.** Storage use is metered per account, with plan limits, because 3D
  assets are orders of magnitude larger than canvas images.
- **R13.** Generated code runs sandboxed: a separate origin, a restrictive
  CSP, no access to the CXD session.

## 8. Production pipeline

Each stage has a gate. A build does not advance past a failed gate.

| Stage | Output | Gate |
|---|---|---|
| 1. Frame | Framing fields, canvas, tags | Existing readiness checks |
| 2. Graph | Build graph | Graph validation passes |
| 3. Compile | XSpec plus hash | Schema validation passes |
| 4. Gather | All referenced assets present | No missing or oversized asset |
| 5. Build | Web bundle, or a Unity scene built by an agent | Build completes, smoke check runs |
| 6. Review | Human playtest | Designer accepts or sends notes back |
| 7. Return | Comments and tasks on source nodes | none |

## 9. Workstreams and task load

### A. Foundations

| Task | Owner | Load |
|---|---|---|
| Define the node vocabulary and port types with real experiences as test cases | H | M |
| Write the XSpec schema (zod) and a hand-written example spec for one real experience | H+A | M |
| Graph-to-XSpec compiler as a pure function, with a `__verify__` script | A | M |
| Save-time binary guard and row-size alert | A | S |

### B. Build surface

| Task | Owner | Load |
|---|---|---|
| New Y.Doc collection for build nodes and edges, with serializer, observer guard and reconciler | A | M |
| Node editor UI: typed ports, flow and data edges, palette, inspector | H+A | L |
| Live validation with on-node problems | A | M |
| Assistant drafts a graph from framing and canvas, propose-only | A | M |
| Interaction design review of the editor against Unity and TouchDesigner habits | H | S |

### C. Web target

| Task | Owner | Load |
|---|---|---|
| Three.js runtime that plays an XSpec (scenes, timeline, triggers, stimuli) | A | L |
| Decide: fixed runtime that interprets the spec, or model-generated code per build | H | S |
| Sandboxed preview panel and build storage | A | M |
| Asset upload pipeline with limits and metering | A | M |
| WebXR mode for headset viewing | A | M |

### D. CXD MCP server and Unity

| Task | Owner | Load |
|---|---|---|
| HTTP API for project digest, XSpec by section, asset list and status write-back, with an MCP wrapper | A | M |
| Token issuing and revoking in project settings | A | S |
| A build skill for the agent: how to read XSpec and realise it through the Unity MCP | H+A | M |
| Unity project template the agent builds into (XR rig, input, scene loader) | H | M |
| Run the same example spec through Unity end to end and record what broke | H+A | M |

### E. Loop back

| Task | Owner | Load |
|---|---|---|
| Playtest notes attach to source nodes as comments | A | S |
| Build history and compare in the Build surface | A | M |
| Notes to Plan tasks | A | S |

## 10. The smallest slice that proves it

Before any editor UI exists:

1. Write one XSpec by hand for a short real experience (**H+A, M**).
2. Build the Three.js runtime that plays it (**A, L**).
3. Give the same spec to Claude with the Unity MCP and see how far it gets
   (**H+A, M**).

If both targets produce something recognisably the same experience from one
spec, the architecture holds and the editor is worth building. If they do not,
the spec is wrong, and that is cheap to learn at this point.

## 11. Open decisions

- **Interpreter or generator for the web target.** A fixed runtime is
  predictable and safe; generated code is more expressive and harder to trust.
  A fixed runtime with generated shaders and behaviours as plug-ins is a
  possible middle.
- **How much the Build graph and the canvas share.** Separate surface with
  links back (proposed here), or build semantics added to existing canvas
  elements.
- **Pricing.** Builds cost model credits and storage. This is likely a paid
  tier feature.
- **Which engines after Unity.** Depends on which have a usable MCP or
  scripting interface at the time.
- **Collaboration.** Whether two people can edit the Build graph live, as on
  the canvas, from the first version.

## 12. Risks

- **Scope pull.** This is a second product. The slice in section 10 is the
  guard against building an editor before the pipeline is proven.
- **Spec too thin or too heavy.** Too thin and the agent guesses; too heavy and
  designers will not fill it in. The intent field (R5) is the pressure valve.
- **Local setup friction.** The Unity route needs the designer to connect two
  MCP servers. A guided setup and a project template reduce it but do not
  remove it.
- **Storage cost.** 3D assets change the cost model. Metering has to exist
  before assets are opened to all accounts.
- **Generated code safety.** Anything model-written that runs in the browser
  must be sandboxed from the first build.

## 13. Choosing a delivery stack

The Build surface starts with a **Stack** step. It answers one question: what is
this experience delivered on? Everything downstream (the node palette, the
validation, the target adapter) reads from that answer.

### What keeps this bounded

Opening the tool to "any technology" has no natural end. Three rules give it one:

- **The framework bounds the catalogue.** CXD already defines the dimensions of
  an experience: 7 reality planes, 5 senses, 6 presence types, 5 flow stages,
  4 engagement levels. A capability earns a place only if it serves one of
  them. Nothing is added because an engine happens to offer it.
- **One profile per build.** A build targets exactly one delivery profile. A
  project can hold several builds.
- **Three tiers for every technology.** A technology is built in, connected or
  referenced (below). New technologies enter as referenced and are promoted
  only when real projects keep needing them.

### Delivery profiles

Few on purpose. Each is a target plus the list of capabilities it supports.

| Profile | Target | Runs on |
|---|---|---|
| **Web immersive** | Three.js runtime, WebXR | Any browser; headset browser for VR |
| **Quest VR** | Unity boilerplate, VR mode | Meta Quest, standalone |
| **Quest mixed reality** | Unity boilerplate, passthrough mode | Meta Quest, standalone |

Later candidates, each a new profile and not a new product: mobile AR, PC VR,
projection or dome, live-visual engines.

### The three tiers

| Tier | Meaning | What the designer gets |
|---|---|---|
| **Built in** | The kit has a prefab for it on this profile | A node that works in the prototype |
| **Connected** | An outside service or device with an integration CXD or the agent can call | A node that works once the connection is set up |
| **Referenced** | No integration. CXD records the choice and what it needs | A node marked "handled outside the build", a link to the technology, and a Plan task for a person |

The referenced tier is what lets the canvas cover the whole experience without
CXD having to build all of it. A scent diffuser or an EEG headband can sit in
the design, appear in the plan and be cued at the right moment, long before
anything drives it automatically.

### How the framework maps to technology

| Dimension | Capability | Web immersive | Quest VR | Quest MR |
|---|---|---|---|---|
| VR plane | Immersive world | Built in | Built in | n/a |
| MR / AR plane | Passthrough, room surfaces, anchors | Referenced | n/a | Built in |
| PR plane | Physical space, props, set | Referenced | Referenced | Referenced |
| GR plane | Generated images, voice, music at build time | Connected | Connected | Connected |
| GR plane | Generation while the experience runs | Later | Later | Later |
| BR plane | Biosignal as a 0 to 1 input | Built in (input), device referenced | same | same |
| CR plane | Guidance, prompts, pacing, silence | Built in | Built in | Built in |
| Visual, auditory | Stimuli | Built in | Built in | Built in |
| Haptic | Controller vibration | Limited | Built in | Built in |
| Olfactory, gustatory | Scent, taste | Referenced, cued | Referenced, cued | Referenced, cued |
| Social presence | Several people in one experience | Later | Later | Later |

Two patterns in that table do most of the work:

- **Signal input.** Biosignals, OSC, a custom sensor: the kit accepts any of
  them as one normalised value between 0 and 1. The device is referenced; the
  input is built in. A heart-rate strap and a breath belt are the same node.
- **Facilitator cue.** Anything physical (scent, taste, a prop, a touch from a
  guide) is a cue node. It fires at the right moment and appears on a printed
  cue sheet, and later it can drive a device.

### Requirements

- **R14.** The assistant proposes a profile from the framing: the enabled
  reality planes and their interface notes, sensory intensities, presence
  levels. The designer confirms or changes it.
- **R15.** The node palette shows only what the chosen profile supports, with
  each node's tier visible.
- **R16.** A node whose capability is referenced never blocks a build. It
  compiles to a cue and creates a Plan task.
- **R17.** Changing profile re-validates the graph and lists what stops working,
  before anything is changed.
- **R18.** The technology registry (capability, tier per profile, link, setup
  note) is data, not code, so adding a referenced technology needs no release.

## 14. The Unity Cyberdelic boilerplate

A ready project the agent builds into, so that it never starts from an empty
editor and never touches project settings.

### What it contains

| Part | Contents |
|---|---|
| **Project template** | One pinned Unity LTS version, URP, OpenXR with the XR Interaction Toolkit, player and quality settings tuned for Quest, an XR rig, a bootstrap scene |
| **Build profiles** | Quest VR, Quest mixed reality, desktop simulator (no headset needed) |
| **CXD kit** | A separate Unity package holding every prefab, shader and script in section 15 |
| **Catalogue** | One JSON file describing each prefab: id, node type, parameters with ranges, profiles supported, performance cost |
| **Spec player** | Reads an Experience Spec and assembles the scene from the kit (built after the first agent-only runs show which parts are mechanical) |
| **Agent guide** | Instructions in the repo for the building agent: how to read the spec, the order of work, what it may not change |
| **Sample experience** | One short complete experience built only from the kit, as a reference and a smoke test |

Passthrough on Quest is expected to come from Unity's Meta OpenXR package on
the OpenXR stack. That needs confirming on the chosen Unity version before the
mixed reality profile is promised.

### Requirements

- **R19.** The catalogue is the single source of truth. The same file fills the
  node inspector in CXD, the Three.js runtime's component list and the Unity
  kit. A prefab that is not in the catalogue cannot be placed from the canvas.
- **R20.** The spec never names an SDK. It names capabilities; the template
  decides how each is implemented.
- **R21.** The agent composes from the kit first. It writes new code or shaders
  only for what the kit cannot express, guided by the node's intent field, and
  puts them in the project, never in the kit.
- **R22.** The agent may not change packages, player settings or build
  profiles.
- **R23.** The kit is versioned separately from the template, and a spec
  records the kit version it was built against.
- **R24.** Every prefab has a stated performance cost, and the spec player
  refuses a scene that exceeds the profile's budget.
- **R25.** Safety is in the template, not left to the agent: a global
  intensity limit, a flashing-light guard, a comfort vignette, and a pause and
  exit menu that is always reachable.

## 15. Prefab kit, first version

Grouped by what the framework asks for. **Core** prefabs are the first version;
the rest follow once those are proven. Each has a matching component in the
Three.js runtime unless marked Unity only.

### Structure

| Prefab | What it does | Tier |
|---|---|---|
| Experience root | Loads the spec, owns global state and the intensity limit | Core |
| Scene loader | Loads and unloads scenes with a transition | Core |
| Moment sequencer | Runs the moments of a scene in order, by duration or exit condition | Core |
| Stage marker | Marks the flow stage (preparation, induction, journey, peak, integration) and sets the global intensity curve | Core |
| Variable store | Shared values that nodes read and write | Core |
| Transition | Fade, dissolve, portal | Core |

### Triggers

| Prefab | Fires when | Tier |
|---|---|---|
| Timer | A time elapses | Core |
| Gaze dwell | The participant looks at something for a set time | Core |
| Proximity zone | They enter or leave a volume | Core |
| Controller input | A button, trigger or grip is used | Core |
| Stillness | Head and hands stay below a movement threshold | Core |
| Signal input | An outside value (biosignal, OSC) crosses a threshold | Core |
| Facilitator trigger | A guide presses a button on a companion page | Later |
| Voice level | Microphone loudness crosses a threshold | Later |
| Hand pose | A hand gesture is held (Unity only) | Later |

### Environments

| Prefab | What it is | Tier |
|---|---|---|
| Void | Gradient sky with no ground, for abstract spaces | Core |
| Horizon | A simple endless landscape with a sky | Core |
| Tunnel | A corridor or passage with forward motion | Core |
| Particle field | Dense surrounding particles as the space itself | Core |
| Passthrough window | A portal between the room and a virtual space (Quest MR) | Later |
| Room surface | Content anchored to real walls, floor or table (Quest MR) | Later |
| 360 media sphere | A photo or video wrapped around the participant | Later |

### Visual stimuli

| Prefab | What it does | Tier |
|---|---|---|
| Particle presets | Drift, burst, swarm, rain, embers, with colour and density | Core |
| Kaleidoscope surface | Mirrored, fractal or tiling shader on any surface | Core |
| Flow ribbons | Ribbons following a flow field | Core |
| Light pulse | Rhythmic light, held under the flashing-light guard | Core |
| Atmosphere volume | Fog, colour grade and bloom for a region | Core |
| Audio-reactive material | A material whose parameters follow the sound | Core |
| Hand trails | Light trails that follow the hands | Later |
| Glyph reveal | Text or symbols that appear and dissolve | Later |
| Media panel | An image or video on a surface | Later |

### Audio

| Prefab | What it does | Tier |
|---|---|---|
| Spatial source | A sound at a place in space | Core |
| Ambient bed | Layered background sound that crossfades by stage | Core |
| Voice guidance | Plays narration, with captions | Core |
| Tone generator | Binaural or isochronic tones at a set frequency | Core |
| Audio analyser | Turns the sound into values other nodes can use | Core |
| Duck and silence | Lowers or removes sound for a moment | Later |

### Haptic

| Prefab | What it does | Tier |
|---|---|---|
| Pulse pattern | A named vibration pattern on the controllers | Core |
| Heartbeat | A rhythmic pulse at a set or signal-driven tempo | Later |
| Audio-synced haptics | Vibration that follows a sound | Later |

### Body and presence

| Prefab | Serves | What it does | Tier |
|---|---|---|---|
| Breath pacer | Embodied | A visual and sound guide to a breathing rhythm | Core |
| Responsive object | Environmental | Something that reacts when looked at or approached | Core |
| Interactable | Active | Something that can be touched, grabbed or thrown | Core |
| Body aura | Embodied | A glow or field that follows the body | Later |
| Air brush | Active, co-creator | Drawing in space with the hands | Later |
| Shared presence | Social | Several people in one space (needs networking) | Later |

### Guidance and safety

| Prefab | What it does | Tier |
|---|---|---|
| Intensity limiter | Global cap on brightness, motion and loudness | Core |
| Flashing-light guard | Blocks flash rates in the photosensitive range | Core |
| Comfort vignette | Narrows the view during motion | Core |
| Pause and exit | A menu that is always reachable | Core |
| Recentre | Resets position inside the play boundary | Core |
| Facilitator cue | Sends a cue for anything physical and writes the cue sheet | Core |
| Session log | Records when each moment ran, for playtest notes back to CXD | Core |

That is 38 core prefabs. The count matters less than the rule behind it: each
one is there because a framework dimension needs it.

## 16. Added workstreams

### F. Stack and technology registry

| Task | Owner | Load |
|---|---|---|
| Decide the capability list from the framework dimensions | H | M |
| Registry schema and first entries (capability, tier per profile, link, setup note) | H+A | S |
| Stack step in the Build surface, with the assistant's proposal from framing | A | M |
| Palette filtering and tier badges by profile | A | S |
| Referenced nodes compile to cues and create Plan tasks | A | S |
| Cue sheet export | A | S |

### G. Unity boilerplate and kit

| Task | Owner | Load |
|---|---|---|
| Pick the Unity LTS version and confirm passthrough on the OpenXR stack | H | S |
| Project template: packages, settings, XR rig, three build profiles | H | M |
| Catalogue schema, shared by CXD, the web runtime and Unity | H+A | M |
| Structure, trigger and safety prefabs | H+A | L |
| Environment, visual and audio prefabs, tuned on a Quest | H | L |
| Matching Three.js components for every core prefab | A | L |
| Agent guide for building from a spec with the kit | H+A | M |
| Sample experience built only from the kit | H | M |
| Spec player that assembles a scene without the agent | A | L |

The visual and audio prefabs are the largest human load in the whole plan.
They carry the look and feel, they have to be tuned on the device, and an agent
cannot judge them.

### Change to the smallest slice (section 10)

Add one step before the Unity run: build the template with five prefabs (scene
loader, moment sequencer, timer, particle presets, spatial source) and a
five-entry catalogue. The Unity test then measures what the real design is:
an agent composing from a kit, not an agent starting from nothing.
