/**
 * compileXSpec: CXDProject -> XSpec. Pure and deterministic: the same project
 * always gives the same spec and hash. It reports gaps instead of filling them.
 */
import { createHash } from 'crypto';
import type { CXDProject, ExperienceFlowStageV2, RealityPlaneCode } from '@/types/cxd-schema';
import { REALITY_PLANES } from '@/types/cxd-schema';
import type { BoardElement, CanvasElement, FreeformElement, TableElement } from '@/types/canvas-elements';
import { XSPEC_VERSION, xspecSchema, type XSpec, type XSpecStage } from './xspec-schema';

type Gap = XSpec['gaps'][number];

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** Wizard and note fields may hold editor HTML; a spec carries plain text only. */
export function plainText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<\s*(br|\/p|\/li|\/h[1-6]|\/div)\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e: string) => ENTITIES[e])
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const key = (s: string) => plainText(s).toLowerCase();
const clampLevel = (n: unknown) => Math.min(100, Math.max(0, typeof n === 'number' && Number.isFinite(n) ? n : 0));
const levelMap = (o: object | undefined): Record<string, number> =>
  Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, clampLevel(v)]));
const textMap = (o: object | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, plainText(v)]));

function camel(header: string): string {
  const words = plainText(header).split(/[\s\-_/()[\].,:;%#]+/).filter(Boolean);
  return words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
}

function cellValue(s: string): string | number {
  const t = plainText(s);
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t;
}

function elementText(e: CanvasElement): string {
  switch (e.type) {
    case 'text': return plainText(e.content);
    case 'shape': return plainText(e.content);
    case 'freeform': {
      const title = plainText(e.noteTitle);
      const body = plainText(e.noteBody) || (title ? '' : plainText(e.content));
      return [title, body].filter(Boolean).join(': ');
    }
    case 'image': return plainText(e.description) || plainText(e.alt);
    case 'link': return [plainText(e.title), plainText(e.description)].filter(Boolean).join(': ');
    case 'board': return plainText(e.title);
    case 'container': return plainText(e.label);
    case 'experienceBlock': return plainText(e.title);
    default: return '';
  }
}

const isTask = (e: CanvasElement): e is FreeformElement => e.type === 'freeform' && e.cardType === 'task';

/** Reading order, so the spec does not change when element array order does. */
const byPosition = (a: CanvasElement, b: CanvasElement) => a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : 1);

function stagesOf(p: CXDProject): ExperienceFlowStageV2[] {
  if (p.experienceFlowStages?.length) return p.experienceFlowStages;
  // Projects from before editable stages only have the keyed legacy shape.
  return Object.values(p.experienceFlow ?? {}).map((s) => ({
    id: s.code, name: s.label, narrativeNotes: s.narrativeNotes, designIntent: s.designIntent,
    engagementDistribution: s.engagementDistribution,
    presenceTypes: { mental: 0, emotional: 0, social: 0, embodied: 0, environmental: 0, active: 0 },
    estimatedMinutes: null,
  }));
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function compileXSpec(project: CXDProject): XSpec {
  const gaps: Gap[] = [];
  const gap = (code: string, message: string, sourceId: string | null = null) => gaps.push({ code, message, sourceId });

  // Older projects keep some boards apart from the element list. An element found in both is the same one.
  const olderBoards = project.canvasLayout?.boards ?? [];
  const current = project.canvasLayout?.elements ?? [];
  const known = new Set(current.map((e) => e.id));
  const older = olderBoards.flatMap((b) => (b.nodes ?? []).map((n) => ({ ...n, boardId: n.boardId ?? b.id })))
    .filter((n) => !known.has(n.id));
  const elements = [...current, ...older]
    .filter((e) => !e.inInbox && e.surface !== 'hypercube').slice().sort(byPosition);
  const byId = new Map(elements.map((e) => [e.id, e]));
  const boardTitle = new Map(
    [
      ...olderBoards.map((b) => [b.id, plainText(b.title)] as const),
      ...elements.filter((e): e is BoardElement => e.type === 'board').map((e) => [e.childBoardId, plainText(e.title)] as const),
    ]);
  const boardOf = (e: CanvasElement) => (e.boardId ? boardTitle.get(e.boardId) ?? null : null);

  const childrenOf = new Map<string, CanvasElement[]>();
  for (const e of elements) {
    if (!e.containerId || !byId.has(e.containerId)) continue;
    childrenOf.set(e.containerId, [...(childrenOf.get(e.containerId) ?? []), e]);
  }
  const itemsOf = (parentId: string) => (childrenOf.get(parentId) ?? [])
    .filter((c) => c.type !== 'table' && !isTask(c))
    .map((c) => ({ sourceId: c.id, text: elementText(c) })).filter((i) => i.text);

  // ── Tables ──
  const tableEls = elements.filter((e): e is TableElement => e.type === 'table');
  const tables = tableEls.map((t) => ({
    sourceId: t.id, board: boardOf(t), rows: t.cells.map((r) => r.map((c) => plainText(c.text))),
  }));
  const stageTables = tables.filter((t) => key(t.rows[0]?.[0] ?? '') === 'stage');

  // ── Stages ──
  const containers = elements.filter((e) => e.type === 'container');
  const stages: XSpecStage[] = stagesOf(project).map((s, order) => {
    const name = plainText(s.name) || `Stage ${order + 1}`;
    const parameters: XSpecStage['parameters'] = {};
    for (const t of stageTables) {
      const row = t.rows.slice(1).find((r) => key(r[0] ?? '') === key(name));
      if (!row) { gap('stage-not-in-table', `"${name}" has no row in a stage table`, t.sourceId); continue; }
      t.rows[0].slice(1).forEach((h, i) => {
        const k = camel(h);
        if (k && row[i + 1]) parameters[k] = cellValue(row[i + 1]);
      });
    }
    const intent = plainText(s.designIntent);
    const narrative = plainText(s.narrativeNotes);
    const minutes = typeof s.estimatedMinutes === 'number' && s.estimatedMinutes > 0 ? s.estimatedMinutes : null;
    if (!narrative) gap('stage-no-narrative', `"${name}" does not say what happens`);
    if (!intent) gap('stage-no-intent', `"${name}" has no design intent`);
    if (minutes === null) gap('stage-no-duration', `"${name}" has no duration`);
    return {
      id: s.id, order, name, minutes, narrative, intent,
      engagement: levelMap(s.engagementDistribution), presence: levelMap(s.presenceTypes),
      planes: (Object.keys(s.realityPlanes ?? {}) as RealityPlaneCode[]).filter((c) => s.realityPlanes?.[c]).sort(),
      parameters,
      notes: containers.filter((c) => key(elementText(c)) === key(name)).flatMap((c) => itemsOf(c.id)),
    };
  });
  const total = stages.reduce((n, s) => n + (s.minutes ?? 0), 0);

  // ── Canvas: labelled containers, plus loose items grouped per board ──
  const sections: XSpec['canvas']['sections'] = containers.map((c) => ({
    sourceId: c.id, label: elementText(c), board: boardOf(c), tags: [...(c.hypercubeTags ?? [])].sort(), items: itemsOf(c.id),
  })).filter((s) => s.items.length > 0);
  const loose = new Map<string, CanvasElement[]>();
  for (const e of elements) {
    if (e.type === 'container' || e.type === 'table' || e.type === 'experienceBlock' || isTask(e)) continue;
    if (e.containerId && byId.has(e.containerId)) continue;
    if (!elementText(e)) continue;
    const b = e.boardId ?? '';
    loose.set(b, [...(loose.get(b) ?? []), e]);
  }
  loose.forEach((items, boardId) => {
    const title = boardId ? boardTitle.get(boardId) ?? 'Board' : null;
    sections.push({
      sourceId: boardId || 'root', label: title ?? 'Canvas', board: title, tags: [],
      items: items.map((e) => ({ sourceId: e.id, text: elementText(e) })),
    });
  });

  // ── Relations ──
  const edgesById = new Map([...olderBoards.flatMap((b) => b.edges ?? []), ...(project.canvasLayout?.edges ?? [])].map((e) => [e.id, e]));
  const relations = Array.from(edgesById.values()).flatMap((e) => {
    const from = byId.get(e.fromNodeId), to = byId.get(e.toNodeId);
    const a = from && elementText(from), b = to && elementText(to);
    return a && b ? [{ sourceId: e.id, from: a, to: b, label: plainText(e.label?.text) || null }] : [];
  }).sort((a, b) => (a.sourceId < b.sourceId ? -1 : 1));

  // ── Assets: by URL only, never inline ──
  const boardElement = new Map(elements.filter((e): e is BoardElement => e.type === 'board').map((e) => [e.childBoardId, e]));
  const olderParent = new Map(olderBoards.map((b) => [b.id, b.parentBoardId]));
  const locationOf = (e: CanvasElement): string[] => {
    const path: string[] = [];
    const seen = new Set<string>();
    let at: CanvasElement | undefined = e;
    let boardId: string | null | undefined = e.boardId;
    while (at || boardId) {
      const box: CanvasElement | undefined = at?.containerId ? byId.get(at.containerId) : undefined;
      if (box && !seen.has(box.id)) {
        seen.add(box.id);
        path.unshift(elementText(box));
        at = box;
        boardId = box.boardId ?? boardId;
        continue;
      }
      if (!boardId || seen.has(boardId)) break;
      seen.add(boardId);
      path.unshift(boardTitle.get(boardId) ?? '');
      at = boardElement.get(boardId);
      boardId = at ? at.boardId : olderParent.get(boardId);
    }
    return path.filter(Boolean);
  };
  const notWord = new RegExp('[^\\p{L}\\p{N}]+', 'u');
  const words = (s: string) => ` ${key(s).split(notWord).filter(Boolean).join(' ')} `;
  // The nearest place that names one stage wins, so "Peak" inside "Journey boards" is Peak.
  const stageAt = (location: string[]): string | null => {
    for (const place of location.slice().reverse()) {
      const named = stages.filter((s) => words(place).includes(words(s.name)));
      if (named.length === 1) return named[0].name;
      if (named.length > 1) return null;
    }
    return null;
  };
  const assets: XSpec['assets'] = [];
  for (const e of elements) {
    if (e.type !== 'image' && e.type !== 'link') continue;
    const url = (e.type === 'image' ? e.src : e.url) ?? '';
    const label = elementText(e) || (e.type === 'link' && plainText(e.fileName)) || 'Untitled';
    const location = locationOf(e);
    const place = { location, stage: stageAt(location), storyboard: e.type === 'image' && e.storyboard === true };
    if (!url) gap('asset-missing', `"${label}" has no image yet`, e.id);
    else if (/^data:/i.test(url)) {
      gap('asset-embedded', `"${label}" is stored inside the project, so it can be viewed but has no address`, e.id);
      if (e.type === 'image') assets.push({ sourceId: e.id, label, url: null, kind: 'image', ...place });
    }
    else if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) gap('asset-bad-url', `"${label}" has an address that cannot be used`, e.id);
    else assets.push({ sourceId: e.id, label, url, kind: e.type === 'image' ? 'image' : e.linkMode === 'file' ? 'file' : 'link', ...place });
  }
  // Pictures from one board stay together, in reading order.
  const placeKey = (a: XSpec['assets'][number]) => a.location.join('\n');
  assets.sort((a, b) => (placeKey(a) < placeKey(b) ? -1 : placeKey(a) > placeKey(b) ? 1 : 0));

  const tasks = elements.filter(isTask).filter((t) => !t.taskMetadata?.isArchived).map((t) => ({
    sourceId: t.id,
    title: plainText(t.noteTitle) || plainText(t.content).split('\n')[0] || 'Untitled task',
    description: plainText(t.taskMetadata?.description),
    status: t.taskMetadata?.status ?? 'not_started',
    dependsOn: (t.taskMetadata?.dependencies ?? []).map((d) => d.taskId),
  }));

  const planes = (project.realityPlanesV2 ?? []).filter((p) => p.enabled).slice()
    .sort((a, b) => a.priority - b.priority || (a.code < b.code ? -1 : 1))
    .map((p) => ({ code: p.code, label: REALITY_PLANES.find((r) => r.code === p.code)?.label ?? p.code, interface: plainText(p.interfaceModality) }));
  if (!plainText(project.intentionCore?.mainConcept)) gap('no-concept', 'The project has no main concept');
  if (!planes.length) gap('no-planes', 'No reality plane is switched on');
  planes.filter((p) => !p.interface).forEach((p) => gap('plane-no-interface', `${p.label} does not say how it is delivered`));

  const body: Omit<XSpec, 'hash'> = {
    xspec: XSPEC_VERSION,
    project: { id: project.id, name: plainText(project.intentionCore?.projectName) || project.name, description: plainText(project.description) },
    intent: {
      concept: plainText(project.intentionCore?.mainConcept), message: plainText(project.intentionCore?.coreMessage),
      change: {
        insights: plainText(project.desiredChange?.insights), feelings: plainText(project.desiredChange?.feelings),
        states: plainText(project.desiredChange?.states), knowledge: plainText(project.desiredChange?.knowledge),
      },
      participant: {
        needs: plainText(project.humanContext?.audienceNeeds), desires: plainText(project.humanContext?.audienceDesires),
        role: plainText(project.humanContext?.userRole),
      },
      world: plainText(project.contextAndMeaning?.world), story: plainText(project.contextAndMeaning?.story),
      magic: plainText(project.contextAndMeaning?.magic),
    },
    planes, senses: levelMap(project.sensoryDomains), presence: levelMap(project.presenceTypes),
    states: textMap(project.stateMapping), traits: textMap(project.traitMapping),
    flow: { summary: plainText(project.experienceFlowDescription), totalMinutes: total > 0 ? total : null, stages },
    // WCAG 2.3.1: no more than three flashes in any one-second period.
    limits: { maxFlashesPerSecond: 3, cameraMovesOnItsOwn: false, exitAlwaysReachable: true },
    canvas: { sections, tables, relations }, assets, tasks, gaps,
  };
  // The hash names the design. Tasks are left out, or an agent ticking off its own work would look like a design change.
  const { tasks: _tasks, ...design } = body;
  return xspecSchema.parse({ ...body, hash: createHash('sha256').update(canonical(design)).digest('hex') });
}
