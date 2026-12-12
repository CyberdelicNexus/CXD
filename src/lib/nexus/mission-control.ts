/**
 * Mission Control on the Canvas (platform D362 step 6). Pure.
 *
 * Two directions, one home for each task:
 *   - A Nexus team project that links this canvas has its tasks in Mission Control. The Plan tab
 *     reads and edits them through the platform (`GET/POST {NEXUS_ISSUER}/api/canvas/team-tasks`),
 *     never copying them into the canvas.
 *   - Mission Control changes a card of this canvas (status, priority, due day) through
 *     `POST /api/nexus/team-tasks/<card id>`, applied to the canvas's own document.
 * Names only cross; never notes, emails or pictures. Never log the words.
 */

export const MC_STATUSES = ['todo', 'doing', 'blocked', 'done'] as const;
export type McStatus = (typeof MC_STATUSES)[number];
export const MC_STATUS_LABEL: Record<McStatus, string> = { todo: 'To do', doing: 'Doing', blocked: 'Blocked', done: 'Done' };

export const MC_PRIORITIES = ['low', 'mid', 'high', 'urgent'] as const;
export type McPriority = (typeof MC_PRIORITIES)[number];
export const MC_PRIORITY_LABEL: Record<McPriority, string> = { low: 'Low', mid: 'Medium', high: 'High', urgent: 'Urgent' };

export interface McTask {
  id: string;
  title: string;
  status: McStatus;
  priority: McPriority;
  ownerId: string | null;
  owner: string | null;
  people: string[];
  milestone: string | null;
  startOn: string | null;
  dueOn: string | null;
  updatedAt: string;
}

export interface McBoard {
  project: { id: string; name: string; url: string | null };
  tasks: McTask[];
  team: { id: string; name: string }[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CARD_RE = /^[A-Za-z0-9_-]{1,80}$/;
export const MC_TASK_CAP = 300;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): string | null => (typeof value === 'string' ? value.trim().slice(0, max) : null);
const day = (value: unknown): string | null => (typeof value === 'string' && DAY_RE.test(value) ? value : null);
const uuid = (value: unknown): string | null => (typeof value === 'string' && UUID_RE.test(value) ? value.toLowerCase() : null);

function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'https:' || (local && url.protocol === 'http:') ? url.toString() : null;
  } catch {
    return null;
  }
}

function toTask(raw: unknown): McTask | null {
  if (!isObject(raw)) return null;
  const id = uuid(raw.id);
  const title = text(raw.title, 200);
  if (!id || !title) return null;
  const status = MC_STATUSES.includes(raw.status as McStatus) ? (raw.status as McStatus) : 'todo';
  const priority = MC_PRIORITIES.includes(raw.priority as McPriority) ? (raw.priority as McPriority) : 'mid';
  const people = Array.isArray(raw.people) ? raw.people.map((one) => text(one, 80)).filter((one): one is string => Boolean(one)).slice(0, 8) : [];
  return {
    id,
    title,
    status,
    priority,
    ownerId: uuid(raw.ownerId),
    owner: text(raw.owner, 80) || null,
    people,
    milestone: text(raw.milestone, 120) || null,
    startOn: day(raw.startOn),
    dueOn: day(raw.dueOn),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : '',
  };
}

/** The platform's answer, kept to the shape the Plan tab shows; null when it is not that. */
export function parseMcBoard(raw: unknown): McBoard | null {
  if (!isObject(raw) || !isObject(raw.project) || !Array.isArray(raw.tasks)) return null;
  const id = uuid(raw.project.id);
  const name = text(raw.project.name, 200);
  if (!id || name === null) return null;
  const team = Array.isArray(raw.team)
    ? raw.team
        .map((one) => (isObject(one) && uuid(one.id) && text(one.name, 80) ? { id: uuid(one.id) as string, name: text(one.name, 80) as string } : null))
        .filter((one): one is { id: string; name: string } => one !== null)
        .slice(0, 100)
    : [];
  const tasks = raw.tasks.map(toTask).filter((one): one is McTask => one !== null).slice(0, MC_TASK_CAP);
  return { project: { id, name, url: safeUrl(raw.project.url) }, tasks, team };
}

/** One task from a save's answer. */
export function parseMcTask(raw: unknown): McTask | null {
  return isObject(raw) ? toTask(raw.task) : null;
}

export type McEdit = { ok: true; fields: Record<string, string | null> } | { ok: false; error: string };

/** What the Plan tab may change on a Mission Control task: title, status, priority, owner, dates. */
export function parseMcEdit(body: unknown): McEdit {
  if (!isObject(body)) return { ok: false, error: 'body' };
  const fields: Record<string, string | null> = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'title') {
      const title = text(value, 201);
      if (!title || title.length > 200) return { ok: false, error: 'title' };
      fields.title = title;
    } else if (key === 'status') {
      if (!MC_STATUSES.includes(value as McStatus)) return { ok: false, error: 'status' };
      fields.status = value as string;
    } else if (key === 'priority') {
      if (!MC_PRIORITIES.includes(value as McPriority)) return { ok: false, error: 'priority' };
      fields.priority = value as string;
    } else if (key === 'owner') {
      if (value === null || value === '') fields.owner = null;
      else if (uuid(value)) fields.owner = uuid(value);
      else return { ok: false, error: 'owner' };
    } else if (key === 'start' || key === 'due') {
      if (value === null || value === '') fields[key] = null;
      else if (day(value)) fields[key] = value as string;
      else return { ok: false, error: key };
    } else return { ok: false, error: 'field' };
  }
  return Object.keys(fields).length ? { ok: true, fields } : { ok: false, error: 'empty' };
}

// ─── Mission Control → a card of this canvas ────────────────────────────────

export const CARD_STATUSES = ['not_started', 'in_progress', 'completed', 'blocked'] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];
export const CARD_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type CardPriority = (typeof CARD_PRIORITIES)[number];

export interface CardPatch {
  status?: CardStatus;
  priority?: CardPriority | null;
  dueDate?: string | null;
}

export type CardChange = { ok: true; project: string; card: string; patch: CardPatch } | { ok: false; error: string };

/** `{project, by?, status?, priority?, dueDate?}` for card `cardId`; anything else is refused. */
export function parseCardChange(cardId: string, body: unknown): CardChange {
  if (!CARD_RE.test(cardId)) return { ok: false, error: 'card' };
  if (!isObject(body)) return { ok: false, error: 'body' };
  const project = uuid(body.project);
  if (!project) return { ok: false, error: 'project' };
  const patch: CardPatch = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'project') continue;
    if (key === 'by') {
      if (value !== undefined && value !== null && !uuid(value)) return { ok: false, error: 'by' };
    } else if (key === 'status') {
      if (!CARD_STATUSES.includes(value as CardStatus)) return { ok: false, error: 'status' };
      patch.status = value as CardStatus;
    } else if (key === 'priority') {
      if (value === null) patch.priority = null;
      else if (CARD_PRIORITIES.includes(value as CardPriority)) patch.priority = value as CardPriority;
      else return { ok: false, error: 'priority' };
    } else if (key === 'dueDate') {
      if (value === null) patch.dueDate = null;
      else if (day(value)) patch.dueDate = value as string;
      else return { ok: false, error: 'dueDate' };
    } else return { ok: false, error: 'field' };
  }
  return Object.keys(patch).length ? { ok: true, project, card: cardId, patch } : { ok: false, error: 'empty' };
}

/**
 * A card id is an element's id, or `<element id>-task-<n>` for one checkbox line of a card the
 * Plan tab splits (task-engine). A checkbox line only takes a status of done or not done.
 */
export function checkboxTarget(cardId: string): { elementId: string; taskKey: string } | null {
  const match = /^(.+)-task-(\d{1,4})$/.exec(cardId);
  return match ? { elementId: match[1], taskKey: `task-${Number(match[2])}` } : null;
}

export function fitsCheckbox(patch: CardPatch): boolean {
  return Object.keys(patch).length === 1 && (patch.status === 'completed' || patch.status === 'not_started');
}
