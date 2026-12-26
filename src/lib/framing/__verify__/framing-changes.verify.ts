/**
 * Framing changes proposed by the assistant, end to end: sanitize, apply, undo,
 * persist; plus stage scoring and insight actions.
 * Run: npx tsx src/lib/framing/__verify__/framing-changes.verify.ts
 */
import * as Y from 'yjs';
import { createDefaultProject } from '../../../types/cxd-schema';
import type { CXDProject } from '../../../types/cxd-schema';
import type { CanvasInventory, SanitizedProposal } from '../../../types/ai-operations';
import { sanitizeCanvasOperations } from '../../ai/canvas-operations';
import { translateForApply } from '../../ai/canvas-operations-executor';
import { getFullProjectContext, buildCanvasInventory } from '../../../utils/ai-context-aggregator';
import { calculateStageFaces } from '../../../utils/stage-scoring';
import { generateDiagnostics } from '../../../utils/diagnostic-engine';
import { useCXDStore } from '../../../store/cxd-store';
import { initializeYDoc, yDocToProject } from '../../yjs/y-doc-factory';
import { applyFramingEdits, invertFramingEdits, readFramingValue, revalidateFramingEdits, type FramingEdit } from '../framing-fields';
import { formatFramingFields, framingStages } from '../framing-prompt';
import { fixInstruction, insightFace, insightTask } from '../../insight-actions';

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const inventory: CanvasInventory = { totalCount: 1, truncated: false, selectedIds: [], elements: [{ id: 't1', type: 'freeform', title: 'Task', x: 0, y: 0, width: 300, height: 100 }] };
const blank = { op: 'framing', summary: 's', kind: 'none', ref: '', parentRef: '', targetIds: [], label: '', content: '', x: 0, y: 0, width: 0, height: 0, fromRef: '', toRef: '', props: '{}' };
const project = () => createDefaultProject('p1', 'Test', 'u') as CXDProject;
const stages = (project().experienceFlowStages || []).map((s) => ({ id: s.id, name: s.name }));
const propose = (rows: [string, string][]): SanitizedProposal =>
  sanitizeCanvasOperations({ reply: '', operations: rows.map(([label, content]) => ({ ...blank, label, content })) } as never, inventory, stages);
const editsOf = (p: SanitizedProposal) => p.ops.flatMap((o) => (o.kind === 'framing' ? [o.edit] : []));

// Sanitizing
const good = propose([['sensoryDomains.haptic', '140'], ['realityPlanes.VR', 'on'], ['stages.journey.minutes', '12 min'], ['stateMapping.emotional', 'Awe']]);
check('valid fields survive with typed, clamped values', JSON.stringify(editsOf(good).map((e) => e.value)) === JSON.stringify([100, true, 12, 'Awe']), editsOf(good));
check('stage rows carry the stage name', good.rows[2].summary === 'Journey: length', good.rows[2]);
const bad = propose([['name', 'x'], ['ownerId', 'x'], ['intentionCore.projectName', 'x'], ['stages.ghost.minutes', '5'], ['sensoryDomains.sight', '5'], ['sensoryDomains.haptic', 'lots'], ['realityPlanes.VR', 'maybe'], ['stateMapping.emotional', ' '], ['stages.journey', 'x'], ['__proto__.x', '1'], ['constructor', 'x'], ['stages.journey.sensory.haptic.x', '4']]);
check('unknown fields, stages and values are dropped', bad.rows.length === 0 && bad.ops.length === 0 && bad.droppedCount === 12, bad);
const twice = propose([['sensoryDomains.haptic', '10'], ['sensoryDomains.haptic', '60']]);
check('a field written twice changes once, to the last value', twice.rows.length === 1 && editsOf(twice)[0].value === 60 && twice.droppedCount === 0, twice);

// Task updates
const taskOp = sanitizeCanvasOperations({ reply: '', operations: [{ ...blank, op: 'update', targetIds: ['t1'], props: '{"status":"completed","priority":"nope","dueDate":"2027-01-28"}' }] } as never, inventory, stages);
const taskEl = { id: 't1', type: 'freeform', x: 0, y: 0, width: 300, height: 100, zIndex: 1, content: 'Task', inInbox: true, taskMetadata: { isActionable: true, status: 'not_started', assignee: 'Ana' } } as never;
const taskPlan = translateForApply(taskOp, new Set(taskOp.rows.map((r) => r.rowId)), [taskEl], []);
check('a task update merges into its metadata', JSON.stringify((taskPlan.batch.updates[0]?.updates as any)?.taskMetadata) === JSON.stringify({ isActionable: true, status: 'completed', assignee: 'Ana', dueDate: '2027-01-28' }), taskPlan.batch.updates);
check('the inventory shows the assistant a task\'s state', buildCanvasInventory([taskEl], []).elements[0].task?.status === 'not_started');

// Applying, undoing and persisting, with and without a Y.Doc
const requested: [string, string][] = [
  ['sensoryDomains.haptic', '70'], ['presenceTypes.social', '0'], ['realityPlanes.VR', 'on'], ['realityPlanes.VR.interface', 'Quest 3'],
  ['stateMapping.emotional', 'Awe'], ['traitMapping.somatic', 'Steadier breath'], ['contextAndMeaning.story', 'A descent'], ['humanContext.userRole', 'Diver'],
  ['desiredChange.feelings', 'Calm'], ['intentionCore.coreMessage', 'Breathe'],
  ['stages.journey.sensory.haptic', '80'], ['stages.journey.sensory.auditory', '40'], ['stages.journey.presence.embodied', '90'], ['stages.journey.presence.mental', '10'],
  ['stages.journey.reality.VR', 'on'], ['stages.journey.minutes', '15'], ['stages.journey.narrativeNotes', 'They sink.'], ['stages.peak.sensory.visual', '100'],
];
for (const withDoc of [false, true]) {
  const label = withDoc ? 'Y.Doc' : 'store only';
  const start = project();
  useCXDStore.setState({ projects: [start], currentProjectId: start.id } as never);
  const store = useCXDStore.getState();
  let doc: Y.Doc | null = null;
  let updates = 0;
  if (withDoc) {
    doc = new Y.Doc();
    initializeYDoc(doc, start);
    store.setYDoc(doc);
    doc.on('update', () => { updates++; });
  } else {
    store.setYDoc(null);
  }
  const live = () => (doc ? ({ ...start, ...yDocToProject(doc) } as CXDProject) : useCXDStore.getState().getCurrentProject()!);
  const edits: FramingEdit[] = editsOf(propose(requested)).map((e) => ({ ...e, before: readFramingValue(start, e.path) }));
  check(`[${label}] every requested field was accepted`, edits.length === requested.length, edits.length);
  applyFramingEdits(useCXDStore.getState(), edits);
  const wrong = edits.filter((e) => readFramingValue(live(), e.path) !== e.value).map((e) => [e.path, readFramingValue(live(), e.path)]);
  check(`[${label}] every value landed, including several on one stage`, wrong.length === 0, wrong);
  check(`[${label}] other senses on the stage are untouched`, readFramingValue(live(), 'stages.journey.sensory.olfactory') === 0 && readFramingValue(live(), 'stages.journey.presence.emotional') === 50);
  if (doc) {
    check('[Y.Doc] all of it is one transaction', updates === 1, updates);
    const reloaded = new Y.Doc();
    Y.applyUpdate(reloaded, Y.encodeStateAsUpdate(doc));
    const after = yDocToProject(reloaded) as CXDProject;
    check('[Y.Doc] a stage\'s senses survive a reload', after.experienceFlowStages?.find((s) => s.id === 'journey')?.sensoryDomains?.haptic === 80);
    const reseeded = new Y.Doc();
    initializeYDoc(reseeded, { ...start, ...after });
    check('[Y.Doc] and survive being seeded from saved data', (yDocToProject(reseeded) as CXDProject).experienceFlowStages?.find((s) => s.id === 'journey')?.sensoryDomains?.haptic === 80);
    // The bridge is what copies the doc back into the store; stand in for it here.
    useCXDStore.setState({ projects: [live()] } as never);
  }
  const back = revalidateFramingEdits(live(), invertFramingEdits(edits));
  check(`[${label}] undo sees nothing stale`, back.stale.length === 0, back.stale);
  applyFramingEdits(useCXDStore.getState(), back.fresh);
  const notBack = edits.filter((e) => readFramingValue(live(), e.path) !== e.before).map((e) => e.path);
  check(`[${label}] undo restores every value`, notBack.length === 0, notBack);
}
useCXDStore.getState().setYDoc(null);

const moved = project();
moved.sensoryDomains = { ...moved.sensoryDomains, haptic: 33 };
const held = revalidateFramingEdits(moved, [{ path: 'sensoryDomains.haptic', label: '', kind: 'percent', value: 70, before: 0 }, { path: 'stages.gone.minutes', label: '', kind: 'minutes', value: 4, before: null }, { path: 'sensoryDomains.visual', label: '', kind: 'percent', value: 70, before: 50 }]);
check('an answer someone changed meanwhile, or a deleted stage, is held back', held.stale.length === 2 && held.fresh.length === 1, held);

// Prompt block
const framing = getFullProjectContext(project(), [], []).framing;
const block = formatFramingFields(framing);
check('the prompt lists numeric, plane and stage fields', ['sensoryDomains.haptic = 0', 'realityPlanes.PR = on', 'stages.journey.minutes = (not set)'].every((t) => block.includes(t)), block.slice(0, 400));
check('an older, smaller request still works', formatFramingFields({ intentionCore: {} } as never).length > 0 && framingStages(undefined).length === 0);
check('the route finds the real stages', framingStages(framing).length === 5);

// Stage scoring
const p = project();
const untouched = calculateStageFaces(p, 'journey')!;
check('an untouched stage is dark on every face', Object.values(untouched).every((f) => f.strength === 0 && !f.decided), untouched);
const set = (id: string, patch: object) => { p.experienceFlowStages = p.experienceFlowStages!.map((s) => (s.id === id ? { ...s, ...patch } : s)); };
set('journey', { sensoryDomains: { visual: 100, auditory: 100, olfactory: 0, gustatory: 0, haptic: 0 }, realityPlanes: { PR: true, VR: true } });
set('integration', { sensoryDomains: { visual: 0, auditory: 50, olfactory: 0, gustatory: 0, haptic: 0 }, narrativeNotes: 'Tea and silence.' });
const journey = calculateStageFaces(p, 'journey')!;
const integration = calculateStageFaces(p, 'integration')!;
check('the arc shows: journey is louder than integration', journey.sensoryDomains.strength === 1 && integration.sensoryDomains.strength === 0.25, [journey, integration]);
check('physical only reads as an answer once planes are used', integration.realityPlanes.decided && integration.realityPlanes.strength === 0.5 && integration.realityPlanes.summary === 'Physical Reality', integration.realityPlanes);
check('summaries name what is there', journey.sensoryDomains.summary === 'Visual, Auditory' && integration.contextAndMeaning.summary === '3 words of script', integration);
check('an unknown stage gives nothing', calculateStageFaces(p, 'nope') === null);

// Insight actions
const uneven = project();
uneven.stateMapping = { ...uneven.stateMapping, cognitive: Array(80).fill('word').join(' ') };
const insights = generateDiagnostics(uneven, []);
check('there are insights to act on', insights.length > 0);
check('every insight gives an instruction, a task and a safe face', insights.every((d) => fixInstruction(d).includes(d.message) && insightTask(d).title.length > 10 && insightTask(d).suggestedFaces.length < 6 && insightFace(d) !== undefined));
const balance = insights.find((d) => d.category === 'balance')!;
check('a balance fix goes to the weak face, not the strong one', insightFace(balance) !== 'stateMapping', insightFace(balance));

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nAll checks passed');
process.exit(0);
