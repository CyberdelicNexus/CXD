/**
 * XSpec v0: the engine-neutral description of an experience that CXD hands to
 * a building agent. It names what the participant should perceive and do, never
 * an engine feature. Units: metres, seconds and minutes as named; levels 0-100.
 */
import { z } from 'zod';

export const XSPEC_VERSION = '0.2' as const;

const text = z.string();
const level = z.number().min(0).max(100);
const levels = z.record(z.string(), level);
const sourced = z.object({ sourceId: z.string(), text });

export const xspecStageSchema = z.object({
  id: z.string(),
  order: z.number().int().nonnegative(),
  name: z.string(),
  minutes: z.number().positive().nullable(),
  narrative: text,
  intent: text,
  engagement: levels,
  presence: levels,
  planes: z.array(z.string()),
  /** From a canvas table whose first column is "Stage". Keys are camelCase headers. */
  parameters: z.record(z.string(), z.union([z.number(), z.string()])),
  /** From a canvas container labelled with the stage's name. */
  notes: z.array(sourced),
});

export const xspecSchema = z.object({
  xspec: z.literal(XSPEC_VERSION),
  project: z.object({ id: z.string(), name: z.string(), description: text }),
  intent: z.object({
    concept: text, message: text,
    change: z.object({ insights: text, feelings: text, states: text, knowledge: text }),
    participant: z.object({ needs: text, desires: text, role: text }),
    world: text, story: text, magic: text,
  }),
  planes: z.array(z.object({ code: z.string(), label: z.string(), interface: text })),
  senses: levels,
  presence: levels,
  states: z.record(z.string(), text),
  traits: z.record(z.string(), text),
  flow: z.object({ summary: text, totalMinutes: z.number().nullable(), stages: z.array(xspecStageSchema) }),
  /** Floor for every build. A project may be stricter, never looser. */
  limits: z.object({
    maxFlashesPerSecond: z.number(), cameraMovesOnItsOwn: z.literal(false), exitAlwaysReachable: z.literal(true),
  }),
  canvas: z.object({
    sections: z.array(z.object({
      sourceId: z.string(), label: z.string(), board: z.string().nullable(), tags: z.array(z.string()), items: z.array(sourced),
    })),
    tables: z.array(z.object({ sourceId: z.string(), board: z.string().nullable(), rows: z.array(z.array(z.string())) })),
    relations: z.array(z.object({ sourceId: z.string(), from: z.string(), to: z.string(), label: z.string().nullable() })),
  }),
  assets: z.array(z.object({
    sourceId: z.string(), kind: z.enum(['image', 'file', 'link']),
    /** null when the picture is stored inside the project itself. */
    url: z.url().nullable(),
    /** The storyboard caption or description, when there is one. */
    label: z.string(),
    /** Where it sits, outermost first: boards, then the box it is in. */
    location: z.array(z.string()),
    /** The stage named by that location, when it names exactly one. */
    stage: z.string().nullable(),
    storyboard: z.boolean(),
  })),
  tasks: z.array(z.object({
    sourceId: z.string(), title: z.string(), description: text, status: z.string(), dependsOn: z.array(z.string()),
  })),
  /** What the design has not said yet. The agent should ask or choose, and say so. */
  gaps: z.array(z.object({ code: z.string(), message: z.string(), sourceId: z.string().nullable() })),
  hash: z.string(),
});

export type XSpec = z.infer<typeof xspecSchema>;
export type XSpecStage = z.infer<typeof xspecStageSchema>;
