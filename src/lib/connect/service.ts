/**
 * What an agent can read, independent of how it asks. The MCP tools are thin
 * wrappers over these functions. Read-only: nothing here writes to a project.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveCanvasAccess } from '@/lib/canvas-permissions';
import type { CXDProject } from '@/types/cxd-schema';
import { compileXSpec } from './compile-xspec';
import { planSummary } from './plan';
import type { ConnectPrincipal } from './connect-auth';
import type { XSpec } from './xspec-schema';

export interface ConnectContext { supabase: SupabaseClient; principal: ConnectPrincipal }

/** A problem the agent can act on. Its message is safe to show. */
export class ConnectError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PROJECTS = 200;
/** Agents cut off long answers, so long lists are paged. About 15k tokens. */
export const PAGE_CHARS = 60_000;

export const SPEC_PARTS = ['intent', 'stages', 'canvas', 'assets', 'tasks', 'gaps'] as const;
export type SpecPart = (typeof SPEC_PARTS)[number];

interface ProjectListItem { id: string; name: string; role: 'owner' | 'collaborator'; updatedAt: string | null }

export async function listProjects({ supabase, principal }: ConnectContext): Promise<{ projects: ProjectListItem[]; more: boolean }> {
  const columns = 'id, name, updated_at';
  const allowed = principal.projectIds;

  let owned = supabase.from('cxd_projects').select(columns).eq('owner_id', principal.userId);
  if (allowed) owned = owned.in('id', allowed);
  const [own, shared] = await Promise.all([
    owned.order('updated_at', { ascending: false }).limit(MAX_PROJECTS + 1),
    supabase.from('canvas_collaborators').select('canvas_id').eq('user_id', principal.userId),
  ]);
  if (own.error || shared.error) throw new Error(`project list failed: ${(own.error ?? shared.error)?.message}`);

  const sharedIds = (shared.data as { canvas_id: string }[]).map((c) => c.canvas_id)
    .filter((id) => !allowed || allowed.includes(id));
  let sharedRows: { id: string; name: string; updated_at: string | null }[] = [];
  if (sharedIds.length) {
    const { data, error } = await supabase.from('cxd_projects').select(columns)
      .in('id', sharedIds).neq('owner_id', principal.userId)
      .order('updated_at', { ascending: false }).limit(MAX_PROJECTS + 1);
    if (error) throw new Error(`shared project list failed: ${error.message}`);
    sharedRows = data;
  }

  const item = (role: ProjectListItem['role']) => (p: { id: string; name: string; updated_at: string | null }) =>
    ({ id: p.id, name: p.name, role, updatedAt: p.updated_at });
  const projects = [...own.data.map(item('owner')), ...sharedRows.map(item('collaborator'))]
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  return { projects: projects.slice(0, MAX_PROJECTS), more: projects.length > MAX_PROJECTS };
}

/** The only way to a project's content. Checks the key's own limit, then live access. */
export async function openProject({ supabase, principal }: ConnectContext, projectId: string): Promise<{ spec: XSpec; project: CXDProject; role: string; canEdit: boolean; updatedAt: string | null }> {
  // One message for "not yours" and "does not exist", so ids cannot be probed.
  const closed = new ConnectError('No project with that id is open to this key. Use list_projects to see the ones that are.');
  if (!UUID.test(projectId)) throw closed;
  if (principal.projectIds && !principal.projectIds.includes(projectId.toLowerCase())) throw closed;
  const access = await resolveCanvasAccess({ supabase, canvasId: projectId, viewerUserId: principal.userId });
  if (!access.canView) throw closed;

  const { data, error } = await supabase.from('cxd_projects')
    .select('id, name, project_data, updated_at').eq('id', projectId).maybeSingle();
  if (error) throw new Error(`project load failed: ${error.message}`);
  if (!data) throw closed;
  // The row's id and name win over the copies inside the document.
  const project = { ...(data.project_data as object | null), id: data.id, name: data.name } as CXDProject;
  return { spec: compileXSpec(project), project, role: access.role, canEdit: access.canEdit, updatedAt: data.updated_at };
}

export async function getOverview(ctx: ConnectContext, projectId: string) {
  const { spec, project, role, updatedAt } = await openProject(ctx, projectId);
  return {
    project: spec.project, role, updatedAt, specVersion: spec.xspec, specHash: spec.hash,
    concept: spec.intent.concept, message: spec.intent.message, planes: spec.planes,
    totalMinutes: spec.flow.totalMinutes,
    stages: spec.flow.stages.map((s) => ({ id: s.id, name: s.name, minutes: s.minutes, intent: s.intent })),
    limits: spec.limits,
    contains: {
      canvasSections: spec.canvas.sections.length, canvasTables: spec.canvas.tables.length,
      canvasRelations: spec.canvas.relations.length,
      images: spec.assets.filter((a) => a.kind === 'image').length, documents: spec.assets.filter((a) => a.kind === 'file').length,
      links: spec.assets.filter((a) => a.kind === 'link').length,
    },
    plan: planSummary(project),
    gaps: spec.gaps.length,
  };
}

/** Takes items until the page is full. One oversized item still travels alone, never cut. */
export function page<T>(items: T[], start: number, budget = PAGE_CHARS): { items: T[]; next: number | null } {
  let used = 0;
  let end = start;
  while (end < items.length) {
    used += JSON.stringify(items[end]).length;
    if (used > budget && end > start) break;
    end++;
  }
  return { items: items.slice(start, end), next: end < items.length ? end : null };
}

export async function getSpecPart(ctx: ConnectContext, projectId: string, part: SpecPart, start = 0) {
  const { spec } = await openProject(ctx, projectId);
  const head = { projectId: spec.project.id, specHash: spec.hash, part };
  if (part === 'intent') {
    const { intent, planes, senses, presence, states, traits, limits } = spec;
    return { ...head, project: spec.project, intent, planes, senses, presence, states, traits, limits, flowSummary: spec.flow.summary, next: null };
  }
  const lists: Record<Exclude<SpecPart, 'intent'>, unknown[]> = {
    stages: spec.flow.stages,
    canvas: [
      ...spec.canvas.sections.map((s) => ({ kind: 'section', ...s })),
      ...spec.canvas.tables.map((t) => ({ kind: 'table', ...t })),
      ...spec.canvas.relations.map((r) => ({ kind: 'relation', ...r })),
    ],
    assets: spec.assets, tasks: spec.tasks, gaps: spec.gaps,
  };
  return { ...head, total: lists[part].length, start, ...page(lists[part], start) };
}
