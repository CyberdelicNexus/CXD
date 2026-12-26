/**
 * The Plan tab, as an agent sees and changes it.
 *
 * The rules that protect the creator are kept here and not left to the agent:
 * it can only act on tasks that are its own or nobody's, it can never delete,
 * and anything the participant sees, hears or feels waits for a person.
 */
import { randomUUID } from 'crypto';
import * as Y from 'yjs';
import type { CanvasElement, FreeformElement, TaskMetadata } from '@/types/canvas-elements';
import type { CXDProject } from '@/types/cxd-schema';
import { applyElementUpdates, canvasElementToYMap } from '@/lib/yjs/element-serializers';
import { getYDocElement, getYDocElements } from '@/lib/yjs/y-doc-factory';
import { YDOC_KEYS } from '@/lib/yjs/y-doc-types';
import { plainText } from './compile-xspec';
import { AGENT_NAME, assignedTo, peopleOn, waitingFor } from './handoff';
import { changeProject, ProjectBusyError } from './project-writer';
import { ConnectError, openProject, page, type ConnectContext } from './service';

const MAX_TASKS = 500;

export interface NewTask {
  title: string; description: string; for: 'agent' | 'human'; participant_facing: boolean; stage?: string; depends_on: string[];
}
export type TaskStep =
  | { step: 'start' }
  | { step: 'finish'; note: string; participant_facing: boolean }
  | { step: 'ask_human'; note: string };

const isTask = (e: CanvasElement): e is FreeformElement => e.type === 'freeform' && e.cardType === 'task' && !e.taskMetadata?.isArchived;

export function taskView(e: FreeformElement) {
  const m: TaskMetadata = e.taskMetadata ?? {};
  const lines = plainText(e.content).split('\n');
  const waiting = waitingFor(m);
  return {
    id: e.id,
    title: plainText(e.noteTitle) || lines[0] || 'Untitled task',
    description: plainText(m.description) || lines.slice(1).join('\n').trim(),
    status: m.status ?? 'not_started',
    assignedTo: assignedTo(m.assignee), assignee: m.assignee ?? null,
    participantFacing: m.participantFacing === true,
    waitingForHuman: waiting,
    ...(m.agentNote ? { yourLastNote: plainText(m.agentNote) } : {}),
    ...(m.humanNote ? { replyFromHuman: plainText(m.humanNote) } : {}),
    ...(typeof m.customProperties?.stage === 'string' ? { stage: m.customProperties.stage } : {}),
    priority: m.priority ?? null, dueDate: m.dueDate ?? null,
    dependsOn: (m.dependencies ?? []).map((d) => d.taskId),
  };
}

function tasksIn(project: CXDProject): FreeformElement[] {
  const byId = new Map<string, CanvasElement>();
  (project.canvasLayout?.boards ?? []).forEach((b) => (b.nodes ?? []).forEach((n) => byId.set(n.id, n)));
  (project.canvasLayout?.elements ?? []).forEach((e) => byId.set(e.id, e));
  return Array.from(byId.values()).filter(isTask);
}

export function planSummary(project: CXDProject) {
  const open = tasksIn(project).map(taskView).filter((t) => t.status !== 'completed');
  return {
    openTasks: open.length, forAgent: open.filter((t) => t.assignedTo === 'agent').length,
    waitingForHuman: open.filter((t) => t.waitingForHuman).length,
  };
}

export async function listTasks(ctx: ConnectContext, projectId: string, show: 'open' | 'agent' | 'human' | 'all', start: number) {
  const { project } = await openProject(ctx, projectId);
  const tasks = tasksIn(project).map(taskView).filter((t) =>
    show === 'all' || (t.status !== 'completed' && (show === 'open' || t.assignedTo === show)));
  return { projectId, summary: planSummary(project), total: tasks.length, start, ...page(tasks, start) };
}

async function openForPlanning(ctx: ConnectContext, projectId: string): Promise<void> {
  if (!ctx.principal.canPlan) throw new ConnectError('This key can read but not change the plan. The creator can make a key that keeps the Plan tab up to date in CXD, Settings, Connect.');
  const { canEdit } = await openProject(ctx, projectId);
  if (!canEdit) throw new ConnectError('This project can be read but not edited right now.');
}

async function write<T>(ctx: ConnectContext, projectId: string, change: (doc: Y.Doc) => T): Promise<T> {
  try {
    return await changeProject(ctx.supabase, projectId, change);
  } catch (e) {
    if (e instanceof ProjectBusyError) throw new ConnectError('The project is being edited very actively. Nothing was changed. Try again in a moment.');
    throw e;
  }
}

async function humanName(ctx: ConnectContext): Promise<string> {
  const { data } = await ctx.supabase.from('users').select('full_name').eq('id', ctx.principal.userId).maybeSingle();
  // Commas separate names in the assignee field.
  return String(data?.full_name ?? '').replace(/[,\s]+/g, ' ').trim() || 'Creator';
}

/** One line, and never read as a checklist, which the Plan tab would split into several tasks. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').replace(/^([-*]\s*)?\[[ xX]?\]\s*/, '').trim();

export async function addTasks(ctx: ConnectContext, projectId: string, wanted: NewTask[]) {
  await openForPlanning(ctx, projectId);
  const person = await humanName(ctx);
  return write(ctx, projectId, (doc) => {
    const existing = getYDocElements(doc).filter(isTask);
    if (existing.length + wanted.length > MAX_TASKS) throw new ConnectError(`This plan is full (${MAX_TASKS} tasks). Ask the creator to archive some.`);
    // Asking twice, for example after a dropped connection, must not add a task twice.
    const openByTitle = new Map(existing.map(taskView).filter((t) => t.status !== 'completed').map((t) => [t.title.toLowerCase(), t.id]));
    const known = new Set(existing.map((e) => e.id));
    const planned = wanted.map((task) => {
      const title = oneLine(task.title);
      if (!title) throw new ConnectError('A task needs a title.');
      const already = openByTitle.get(title.toLowerCase());
      const id = already ?? randomUUID();
      openByTitle.set(title.toLowerCase(), id);
      known.add(id);
      return { task, title, id, isNew: !already };
    });
    const yElements = doc.getMap(YDOC_KEYS.ELEMENTS);
    const now = Date.now();
    planned.forEach(({ task, title, id, isNew }, i) => {
      if (!isNew) return;
      const dependencies = task.depends_on.map((ref) => {
        const taskId = known.has(ref) ? ref : openByTitle.get(oneLine(ref).toLowerCase());
        if (!taskId || taskId === id) throw new ConnectError(`"${title}" depends on "${ref}", which is not a task id or the exact title of an open task. Nothing was added.`);
        return { taskId, type: 'finish-to-start' as const };
      });
      const element: FreeformElement = {
        // Same shape as a task added in the Plan tab: it waits in the inbox, not on the canvas.
        id, type: 'freeform', cardType: 'task', x: 0, y: 0, width: 300, height: 100, zIndex: now + i,
        content: title, emoji: '\u{1F4CC}', inInbox: true,
        taskMetadata: {
          isActionable: true, status: 'not_started', priority: 'medium',
          assignee: task.for === 'agent' ? AGENT_NAME : person,
          ...(task.description.trim() ? { description: task.description.trim() } : {}),
          participantFacing: task.participant_facing,
          ...(task.stage ? { customProperties: { stage: oneLine(task.stage) } } : {}),
          ...(dependencies.length ? { dependencies } : {}),
        },
      };
      yElements.set(id, canvasElementToYMap(element));
    });
    return { tasks: planned.map(({ id, title, isNew }) => ({ id, title, result: isNew ? 'added' : 'already there' })) };
  });
}

export async function moveTask(ctx: ConnectContext, projectId: string, taskId: string, step: TaskStep) {
  await openForPlanning(ctx, projectId);
  const person = await humanName(ctx);
  return write(ctx, projectId, (doc) => {
    const element = getYDocElement(doc, taskId);
    const yElement = doc.getMap(YDOC_KEYS.ELEMENTS).get(taskId);
    if (!element || !isTask(element) || !(yElement instanceof Y.Map)) throw new ConnectError('No open task with that id. Use list_tasks.');
    const m = element.taskMetadata ?? {};
    if (assignedTo(m.assignee) === 'human') throw new ConnectError('This task belongs to a person, so you cannot change it. They can hand it back to you in the Plan tab.');
    if (m.status === 'completed' && step.step !== 'start') throw new ConnectError('This task is already done.');
    const toPerson = peopleOn(m.assignee).join(', ') || person;

    let next: TaskMetadata;
    if (step.step === 'start') {
      next = { status: 'in_progress', assignee: AGENT_NAME, needsApproval: false };
    } else if (step.step === 'ask_human') {
      next = { status: 'blocked', assignee: toPerson, agentNote: step.note, humanNote: '', needsApproval: false };
    } else if (m.participantFacing || step.participant_facing) {
      next = { status: 'in_progress', assignee: toPerson, agentNote: step.note, humanNote: '', needsApproval: true, participantFacing: true };
    } else {
      next = { status: 'completed', assignee: AGENT_NAME, agentNote: step.note, needsApproval: false };
    }
    applyElementUpdates(yElement, { taskMetadata: next } as Partial<CanvasElement>);
    const waiting = waitingFor(next);
    return {
      id: taskId, status: next.status, waitingForHuman: waiting,
      ...(waiting === 'approval' ? { message: 'The participant sees, hears or feels this, so it now waits for the creator to approve it. Carry on with other tasks.' } : {}),
    };
  });
}
