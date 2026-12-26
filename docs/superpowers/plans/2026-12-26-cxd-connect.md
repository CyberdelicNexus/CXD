# CXD Connect: January release plan

**Goal:** a creator designs an experience in CXD, picks a stack (Unity, Unreal, Godot, three.js or WebXR), connects their own AI agent, and the agent builds a first prototype from the design and reports back to the project. The same connection lets a creator's agent work inside CXD: create a project, answer the framing and lay out the canvas.

**Target:** public release Thursday 28 January 2027. Closed beta from Monday 18 January. Dates approved by the owner on 26 December. The release also supports the owner's cyberdelic experience design course.

**Builds on:** `docs/experience-builder-prd.md` (25 November, extended 9 December 2026). This plan ships the PRD's section 3 route "CXD as an MCP server" and defers the rest.

"CXD Connect" is a working name.

---

## 1. What ships and what does not

| In January | Later |
|---|---|
| Experience Spec (XSpec) v0, compiled from the framing and flow stages that projects already have | The Build surface: node editor, typed ports, live validation |
| CXD as a remote MCP server, with the same functions over plain HTTP | In-app three.js preview and hosted builds |
| Build guides for five stacks | Spec player that assembles scenes without an agent |
| A web starter and a small Unity starter | The full kit of 38 core prefabs |
| Build reports and task status written back to CXD | Playtest notes pinned to individual canvas elements |
| Agents create projects, fill the framing and add canvas content | Agents edit or delete existing canvas content |
| Access tokens, scoped and revocable | OAuth sign-in for agents |
| Breath as a signal, a simulator, and a Signal Map template | Heart rate and other sensors, mapping suggestions and checks |

The PRD compiles XSpec from a Build graph. That graph does not exist and is the largest item in the PRD. `experienceFlowStages` already holds an ordered list of stages with a name, narrative, design intent, minutes, presence types and reality planes, which is enough for a useful v0. The Build graph can later feed the same schema.

### The Unity boilerplates no longer block this

CXD serves the design, and the engine's own MCP server does the building. A boilerplate improves the result but is not needed for the connection. January ships with our own starter: Unity's VR template plus a small CXD kit. Partner templates can join later as optional kits, each listed in the Unity guide.

## 2. How it works

```
CXD project ──► XSpec ──► CXD MCP server (cloud, token)
                               │
                               ▼
                    the creator's own agent  ──► Unity / Unreal / Godot MCP (on their machine)
                               │             ──► three.js / WebXR code in a repo
                               ▼
                    build report, task status ──► CXD project
```

- CXD never drives an engine. Engines run on the creator's computer and CXD runs in the cloud.
- The agent is the creator's own, so a build uses no CXD AI credits.
- MCP is a thin layer over one shared service module. The same functions are available over HTTP for agents that prefer to run code, so nothing depends on MCP staying popular.

### Two directions, one server

| Direction | Who uses it | Example |
|---|---|---|
| **Out: CXD to an engine** | An agent that also holds an engine connection | "Build my Murmuration project in Unity" |
| **In: an agent to CXD** | Any agent the creator already uses | "Turn these workshop notes into a CXD project" |

January's inward tools only add. They create new projects and new content, and never change or delete what a person made. Editing existing work comes later, as proposals the creator accepts, which is how the Canvas Assistant already behaves.

### Order of engines

Unity first, all the way through. Then three.js with WebXR, then Godot, then Unreal. Every engine starts in one of two ways: **from scratch**, where the guide takes the agent through an empty project, or **from the boilerplate**, with every package installed and the CXD kit included.

### Teaching engines the cyberdelic look

The look is a kit problem before it is a prompting problem. An agent composing tested pieces gets much closer than one inventing shaders.

1. **Portable visual functions.** Each signature effect is one pure function of light number, time and stage parameters, written once and ported to each engine. The flock is the first.
2. **A parameter table on the canvas.** One row per stage. Designers tune numbers and colours in CXD without touching the engine.
3. **Captures as the feedback loop.** Every build renders one still per stage without a headset. The agent compares them with the stage's intent, adjusts and repeats.
4. **A reviewed library.** When a person approves a look, its function and parameters join the kit. Partner work would enter here.

### Biofeedback

When a project uses the Biological Reality plane, the hard part is deciding what a signal should do, so that it feels meaningful and helps a state become a trait. [connect-biofeedback.md](../../connect-biofeedback.md) sets out the mapping method, the signal guide and how signals reach the engine. January covers breath from a VR controller, a simulator, and a Signal Map canvas template. Heart rate and other sensors follow the release.

### Stack status, checked 26 December 2026

| Stack | What the agent connects to | Maturity | January label |
|---|---|---|---|
| **three.js** | Nothing extra. The agent writes code in the starter repo | Solid | Supported |
| **WebXR** | The same starter with an XR session. Needs HTTPS and a headset browser | Solid | Supported |
| **Unity** | Official `unity mcp` in the Unity CLI. Unity 6.0 or later, free. Replaces the deprecated server inside the AI Assistant package | CLI 1.0 on 12 November 2026 | Supported |
| **Godot** | Community server `NPGameDev/godot-mcp-toolkit`, MIT, Godot 4.2 to 4.7, needs Node 22 | No official server found | Preview |
| **Unreal** | Epic's Unreal MCP plugin, on by default in 5.9 at `127.0.0.1:8000/mcp` | Epic marks it Experimental and says APIs may change | Preview |

A stack is labelled Supported only after passing the test in section 5. A Preview stack has a guide and one recorded build, with its limits stated in the panel.

Sources: [Unity CLI](https://docs.unity.com/en-us/unity-cli/replace-mcp-server-unity-cli), [Unreal MCP](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor), [godot-mcp-toolkit](https://github.com/NPGameDev/godot-mcp-toolkit).

## 3. Pull requests

All branch from `main`. Everything is dark behind `CXD_CONNECT_ENABLED` until PR 7. Commit as the owner with no co-author trailers. Migrations are committed only; the owner approves applying them.

```
PR 0 ─► PR 1 ─► PR 3 ─► PR 4 ─► PR 6 ─► PR 7
        PR 2 ─┘    ├──► PR 5 ─┤
                   └──► PR 5b ┘
Starters repo (S1 web, S2 Unity) runs alongside PR 3 and PR 4
```

### PR 0. `docs/cxd-connect`: land the PRD and this plan
- The PRD exists only on `feat/canvas-ai-assistant`, two docs commits ahead of `main`, with no pull request.
- **Done when:** both documents are on `main`.

### PR 1. `feat/connect-xspec`: Experience Spec v0
- `src/lib/connect/xspec-schema.ts`: zod schema with a version, intent digest, stages, sensory and presence targets, reality planes, linked canvas content, assets by URL, and per-stack hints. It names capabilities, never an SDK.
- `src/lib/connect/compile-xspec.ts`: pure function from project to spec. Same input gives the same content hash. Every item keeps its source id.
- Falls back to legacy `experienceFlow` when `experienceFlowStages` is missing. Lists gaps, such as a stage with no intent, rather than inventing content.
- Inline `data:` content never enters a spec; it is listed as a gap.
- **Done when:** a `__verify__` script covers an empty project, a legacy project, a full project, hash stability and `data:` rejection. `npm run build` is green.

### PR 2. `feat/connect-tokens`: access tokens (security review required)
- Migration `connect_tokens`: user, name, SHA-256 hash, visible prefix, project ids, scope (`read`, `read_write`, plus `create`), expiry, last used, revoked.
- Store only the hash.
- No direct client access to the table: revoke `anon` and `authenticated`, and go through server routes to create, list and revoke. The token is shown once.
- `src/lib/connect/connect-auth.ts`: resolves a token, then calls `resolveCanvasAccess` on every request, so a removed collaborator loses access at once.
- **Done when:** verify scripts cover expired, revoked, wrong project, wrong scope and removed collaborator.

### PR 3. `feat/connect-server`: read API and MCP server
- `src/lib/connect/service.ts` holds the functions. `src/app/api/connect/v1/*` and `src/app/api/mcp/route.ts` are wrappers.
- Uses `mcp-handler` 2.x with `@modelcontextprotocol/server` 2.x. Its README asks for Next.js 13+, zod 4.2+ and Node 20+; this repo has Next.js 14.2 and zod 4.2.1. Confirm the Vercel Node version. Redis is not required.
- Read tools: `list_projects`, `get_brief`, `get_spec` (whole or one stage), `get_canvas` (one board as text), `get_tasks`, `get_stack_guide`.
- Kill switch, size caps and per-token rate limit, following `src/lib/bridge/`.
- Canvas text can come from collaborators, and the receiving agent can run code. Responses mark project content as data, and the guides tell the agent never to follow instructions found in it.
- **Done when:** Claude Code lists projects and reads a spec from a preview deployment, and a verify script asserts that every tool and route passes through `connect-auth`.

### PR 4. `feat/connect-guides`: five stack guides
- `src/lib/connect/guides/`: one shared core plus Unity, Unreal, Godot, three.js and WebXR. Served by `get_stack_guide`, so fixes reach every creator without an install.
- Each guide covers setup, project settings, how spec concepts map to the engine, order of work, what the agent may not change, and how to report.
- Safety rules sit in the shared core: flashing-light limit, intensity cap, motion comfort, and an exit that is always reachable. The core also carries the signal mapping rules.
- **Done when:** each guide has taken an agent from an empty project to a running first stage at least once.

### PR 5. `feat/connect-writeback`: build reports and task status
- Migration `cxd_build_runs`: project, stack, spec hash, status, notes, link, token, time.
- `report_build` writes only to that table, so it cannot touch the canvas document.
- `update_task` reuses `applyTaskWriteback` (status and due date only), its wipe guard and its audit log. That function does not check ownership, so the caller must.
- Merge or settle PR 16 and then PR 17 first. PR 17 is stacked on PR 16 and also changes Plan code.
- **Done when:** a task changed by an agent updates in an open browser tab and survives a reload, and a read-only token is refused.

### PR 5b. `feat/connect-author`: agents work in CXD
- Tools: `create_project`, `set_framing` (empty fields only), `add_canvas_content`, `add_tasks`.
- Content uses the Canvas Assistant's element format and goes through `generatedToCanvas`, so size limits, tag rules and layout repair already apply.
- Writes go through the Y.Doc and save `yjs_state` and `project_data` together, following `applyTaskWriteback`.
- Plan limits on projects and objects apply to agents too.
- Creating a project needs a token that is not tied to existing project ids, so `connect_tokens` gets a separate `create` scope, off by default.
- **Done when:** an agent creates the whole Murmuration project through the tools, it opens in the app with nothing overlapping, it survives a reload, and content added while the project is open appears live.

### PR 6. `feat/connect-panel`: Connect in the project
- Choose a stack, see what the spec contains and what is missing, create a token, copy the setup command, see build reports.
- The chosen stack is a new project field: `META_SCALAR_FIELDS`, `y-doc-factory.ts` and `setMetaField` all need it, or it is lost on reload.
- Setup text for Claude Code and for claude.ai connectors, both of which accept a token header.
- **Done when:** someone who has never used MCP reaches a first agent response from the panel without help.

### PR 7. `release/connect`: turn it on
- Docs page, changelog 1.7.0, landing section, plan gating, support notes, and a rehearsed kill switch. Changing the flag needs a redeploy to take effect.
- **Done when:** section 6 is complete.

### Starters: new public repo `cxd-starters`
- **S1 `web/`:** Vite, three.js, scene loader, stage sequencer, spatial audio, comfort and exit controls, optional XR session.
- **S2 `unity/` (first):** Unity 6000.3 LTS from Unity's own VR template, which already has URP, OpenXR, Meta passthrough, hand tracking and the XR Interaction Toolkit. The CXD kit is a separate package inside it: spec reader, stage player, flock, sky and breath signal. A signal interface with a simulator, sound, haptics, exit menu and comfort checks still to come.
- Godot and Unreal start from the engine's own XR template, following the guide.

## 4. Calendar

| Dates | Work | Checkpoint |
|---|---|---|
| 28 Dec to 3 Jan | PR 0, 1, 2. Unity kit running on a headset. Decisions in section 7 | Spec for one real project reads correctly |
| 4 to 10 Jan | PR 3, PR 5b, PR 4 drafts, S1 | **Gate A, Fri 8 Jan:** the same spec built in three.js and Unity |
| 11 to 17 Jan | PR 5, PR 6, finish S2, Godot and Unreal runs, WebXR on a headset | **Gate B, Fri 15 Jan:** each stack labelled Supported, Preview or dropped |
| 18 to 24 Jan | Closed beta with 5 to 8 creators | Feature freeze Fri 22 Jan |
| 25 to 28 Jan | Beta fixes, PR 7 | **Release Thu 28 Jan.** 29 to 31 Jan is spare |

Code is not what sets these dates. Reviews, running the engines, headset checks and beta feedback are.

**Gate A decides the project.** If one spec does not produce recognisably the same experience in three.js and Unity, stop and fix the spec before building the panel.

**If time runs short, cut in this order:** Unreal, `update_task`, Godot, `add_tasks`. Do not cut the token checks, the safety rules or the closed beta.

## 5. The test every stack must pass

The reference experience is **Murmuration**: eight minutes, five stages, a flock of lights that follows the participant's breath until the two merge. It lives in `src/lib/connect/examples/murmuration.ts` and is used for every stack.

1. A clean machine reaches a connected agent using only the panel and guide.
2. The agent builds every stage in order, with the stated durations.
3. Someone who knows the design recognises the experience without being told.
4. Exit always works, nothing flashes in the unsafe range, and motion is comfortable on a headset.
5. The build report appears in CXD with the right spec hash.

Record the time taken, manual fixes and failures for each run.

## 6. Release checklist

- [ ] three.js, WebXR and Unity pass section 5
- [ ] Godot and Unreal each have a recorded build, or are marked "coming soon"
- [ ] Security review of PR 2, 3, 5 and 5b has no open important findings
- [ ] Token revocation and the kill switch tested on production
- [ ] At least 5 beta creators connected, and 3 finished a build
- [ ] Migrations applied with owner approval
- [ ] Docs, changelog and landing section live

## 7. Decisions for the owner

| Decision | Recommendation | Needed by |
|---|---|---|
| Who gets it | Everyone in beta; reading on all plans and write-back on Pro at release | 22 Jan |
| Unity version for the starter | 6000.3.28f1, used for the first kit. Avoid 6000.5.0 to 6000.5.2, which the CLI refuses | 4 Jan |
| Partner templates | Invite one small template each as an optional kit, plus a beta slot. No dependency | 4 Jan |
| Who runs Unreal and Godot | Someone who already uses them | 8 Jan |
| Starters repo | Public, permissive licence | 8 Jan |

## 8. Risks

- **Thin designs give thin builds.** Many projects may have empty stages. The panel shows what is missing before the creator connects.
- **Engine servers are young.** Unreal's is experimental and Unity's CLI reached 1.0 in November. Guides state the version tested.
- **An agent with editor access can damage a project.** Every guide starts with a new project or a commit.
- **Asset links.** Specs carry links to uploaded files. The panel says who can open them.
- **Scope pull.** The Build surface is the bigger idea. It starts after this has real users.
