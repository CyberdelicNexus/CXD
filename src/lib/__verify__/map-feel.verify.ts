/**
 * The Map's cube preview, layout and suggested next step.
 * Run: npx tsx src/lib/__verify__/map-feel.verify.ts
 */
import { createDefaultProject } from '../../types/cxd-schema';
import type { CXDProject } from '../../types/cxd-schema';
import type { CanvasElement } from '../../types/canvas-elements';
import type { SanitizedProposal, SemanticOp } from '../../types/ai-operations';
import { useCXDStore } from '../../store/cxd-store';
import { calculateFaceIntensities, generateDiagnostics } from '../../utils/diagnostic-engine';
import { calculateStageFaces } from '../../utils/stage-scoring';
import { applyFramingEdits, projectWithFramingEdits, readFramingValue, resolveFramingField, type FramingEdit } from '../framing/framing-fields';
import { changedFaces, previewProposal } from '../map-preview';
import { CUBE_REACH, CUBE_SIZE, OVER_CUBE, homeLayout, workLayout } from '../map-layout';
import { CUBE_FACES, EDGE_ADJACENT_FACES, getRotationForEdge, getRotationForFace, hitCube, projectPoint, REST_ROTATION } from '../../components/cxd/canvas/hypercube-geometry';
import { nextStep } from '../map-next-step';

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const project = (): CXDProject => createDefaultProject('p1', 'Test', 'u') as CXDProject;
const edit = (path: string, value: FramingEdit['value'], p = project()): FramingEdit => {
  const field = resolveFramingField(path, p.experienceFlowStages || [])!;
  return { path, label: field.label, kind: field.kind, value, before: readFramingValue(p, path) };
};
const proposalOf = (ops: SemanticOp[]): SanitizedProposal => ({
  reply: '', ops, creates: null, droppedCount: 0,
  rows: ops.map((o) => ({ rowId: o.rowId, kind: o.kind, summary: '', destructive: false })) as SanitizedProposal['rows'],
});
const all = (p: SanitizedProposal) => new Set(p.rows.map((r) => r.rowId));
const scores = (p: CXDProject) => calculateFaceIntensities(p, p.canvasLayout?.elements || []);

// The preview has to match what Apply really does, field by field.
const wanted: [string, FramingEdit['value']][] = [
  ['sensoryDomains.haptic', 70], ['presenceTypes.social', 60], ['realityPlanes.VR', true], ['realityPlanes.PR', false], ['realityPlanes.VR.interface', 'Quest 3'],
  ['stateMapping.emotional', 'Awe'], ['traitMapping.somatic', 'Steadier breath'], ['contextAndMeaning.story', 'A descent'], ['humanContext.userRole', 'Diver'],
  ['desiredChange.feelings', 'Calm'], ['intentionCore.coreMessage', 'Breathe'], ['stages.journey.sensory.haptic', 80], ['stages.journey.sensory.auditory', 40],
  ['stages.journey.presence.embodied', 90], ['stages.journey.reality.VR', true], ['stages.journey.minutes', 15], ['stages.journey.narrativeNotes', 'They sink.'],
];
const start = project();
const frozen = JSON.stringify(start);
const edits = wanted.map(([path, value]) => edit(path, value, start));
const previewed = projectWithFramingEdits(start, edits);
check('previewing leaves the project alone', JSON.stringify(start) === frozen);
useCXDStore.setState({ projects: [start], currentProjectId: start.id } as never);
useCXDStore.getState().setYDoc(null);
applyFramingEdits(useCXDStore.getState(), edits);
const applied = useCXDStore.getState().getCurrentProject()!;
const differs = edits.filter((e) => readFramingValue(previewed, e.path) !== readFramingValue(applied, e.path)).map((e) => e.path);
check('preview and Apply give the same answers', differs.length === 0, differs);
check('and the same face scores', JSON.stringify(scores(previewed)) === JSON.stringify(scores(applied)));
check('and the same stage scores', JSON.stringify(calculateStageFaces(previewed, 'journey')) === JSON.stringify(calculateStageFaces(applied, 'journey')));

// Which faces light up
const lit = (ops: SemanticOp[], p = project(), only?: Set<string>) => {
  const proposal = proposalOf(ops);
  const next = previewProposal(p, proposal, only ?? all(proposal));
  return changedFaces(scores(p), scores(next.project), next.edits, p.experienceFlowStages || []);
};
const framing = (rowId: string, path: string, value: FramingEdit['value']): SemanticOp => ({ rowId, kind: 'framing', edit: edit(path, value) });
const two = lit([framing('a', 'presenceTypes.social', 60), framing('b', 'stateMapping.relational', 'Held by the tide')]);
check('faces with new answers light up, with their numbers', two.map((c) => c.faceId).join() === 'presence,stateMapping' && two.every((c) => c.after > c.before), two);
check('a row switched off no longer lights its face', lit([framing('a', 'presenceTypes.social', 60), framing('b', 'stateMapping.relational', 'x')], project(), new Set(['b'])).map((c) => c.faceId).join() === 'stateMapping');
const staged = lit([framing('a', 'stages.peak.presence.embodied', 90)]);
check('a stage change names its stage', staged.length === 1 && staged[0].stages.join() === 'Peak', staged);
check('an answer with no face lights nothing', lit([framing('a', 'intentionCore.coreMessage', 'x')]).length === 0);
const withCard = project();
withCard.canvasLayout = { ...withCard.canvasLayout, elements: [{ id: 'e1', type: 'text', x: 0, y: 0, width: 10, height: 10, zIndex: 1, content: 'x' } as unknown as CanvasElement] } as CXDProject['canvasLayout'];
const tagged = lit([{ rowId: 't', kind: 'tag', ids: ['e1'], add: ['Trait Mapping'], remove: [] }], withCard);
check('tagging a card lights the face it joins', tagged.map((c) => c.faceId).join() === 'traitMapping', tagged);
const tasked = lit([{ rowId: 'k', kind: 'task', task: { title: 'x', suggestedFaces: ['sensoryDomains'], isSubtask: false } as never }]);
check('so does a task for a face', tasked.map((c) => c.faceId).join() === 'sensoryDomains', tasked);

// Layout: the cube never reaches the rail or the chat
const clashes: unknown[] = [];
for (const width of [1024, 1180, 1280, 1366, 1440, 1680, 1920, 2560]) {
  for (const height of [600, 720, 836, 1016, 1376]) {
    for (const open of [true, false]) {
      const l = workLayout(width, height, open);
      if (!l.roomy) continue;
      const half = (CUBE_SIZE * l.cube.scale) / 2;
      const x = parseInt(l.cube.x, 10);
      const y = parseInt(l.cube.y, 10);
      if (x - half < l.left || x + half > l.right || y - half < OVER_CUBE || y + half > height - 120 || l.right + l.chatWidth > width) clashes.push([width, height, open, l]);
    }
  }
}
check('the cube fits between the rail and the chat', clashes.length === 0, clashes[0]);
check('a laptop with insights open still gets a cube bigger than the old thumbnail', workLayout(1440, 836, true).cube.scale > 1 && workLayout(1180, 836, true).cube.scale > 0.8, [workLayout(1440, 836, true), workLayout(1180, 836, true)]);

// At home: the pills, the stages, the helper and a panel all leave the cube its own space
const tight: unknown[] = [];
for (const width of [360, 390, 768, 820, 1024, 1180, 1280, 1366, 1440, 1680, 1920, 2560]) {
  for (const height of [600, 680, 720, 836, 1016, 1376]) {
    for (const open of [true, false]) {
      const h = homeLayout(width, height, open);
      const half = CUBE_REACH * h.cube.scale;
      const [x, y] = [parseInt(h.cube.x, 10), parseInt(h.cube.y, 10)];
      const railRight = h.railLeft + (h.compact ? 48 : 184);
      if (x - half < railRight + 12 || x + half > h.free || y - half < OVER_CUBE + 12 || y + half > height - (h.phone ? 176 : 128) || (h.aside && (h.aside.left < x + half + 20 || h.aside.left + h.aside.width > h.free - 8))) tight.push([width, height, open, h]);
    }
  }
}
check('nothing touches the cube while nothing is open', tight.length === 0, tight[0]);
check('it is large on a laptop, and there is room beside it for what a face says', homeLayout(1440, 820, false).cube.scale >= 1.3 && homeLayout(1440, 820, false).aside !== null && homeLayout(1180, 740, false).aside !== null);

// Clicking the drawing lands on what is drawn there
const middle = (f: number, r: { x: number; y: number }) => { const n = [[0, 0, 100], [100, 0, 0], [0, 0, -100], [-100, 0, 0], [0, -100, 0], [0, 100, 0]][f]; return projectPoint(n, r); };
check('an open face is clicked in its middle', CUBE_FACES.every((_, f) => { const r = getRotationForFace(f); const m = middle(f, r); const hit = hitCube(r, m.x, m.y, 8); return hit?.kind === 'face' && hit.face === f; }));
check('an edge turned to the front is clicked in its middle', EDGE_ADJACENT_FACES.every((_, e) => { const hit = hitCube(getRotationForEdge(e), 400, 400, 8); return hit?.kind === 'edge' && hit.edge === e; }));
const seenAtRest = CUBE_FACES.map((_, f) => middle(f, REST_ROTATION)).map((m, f) => ({ f, m, hit: hitCube(REST_ROTATION, m.x, m.y, 0) }));
check('only the three faces in sight can be clicked', seenAtRest.filter(({ f, hit }) => hit?.kind === 'face' && hit.face === f).length === 3 && seenAtRest.every(({ hit }) => hit !== null), seenAtRest);
check('beside the cube there is nothing to click', hitCube(REST_ROTATION, 100, 100, 8) === null && hitCube(REST_ROTATION, 400, 640, 8) === null);

// Next step
const step = (p: CXDProject, dismissed = new Set<string>()) =>
  nextStep(p, generateDiagnostics(p, []), Object.fromEntries(Object.entries(scores(p)).map(([id, s]) => [id, s.completion])), dismissed);
check('a blank project is told where to begin', step(project()).faceId === 'realityPlanes', step(project()));
const uneven = ['preparation', 'induction', 'journey', 'integration'].reduce((p, id) => projectWithFramingEdits(p, [edit(`stages.${id}.presence.embodied`, 90, p)]), projectWithFramingEdits(project(), [edit('contextAndMeaning.story', 'A descent into light', project())]));
const peak = step(uneven);
check('a stage left behind is named', peak.text === 'Presence is not set for Peak yet.' && peak.stageId === 'peak' && peak.faceId === 'presence', peak);
const some = projectWithFramingEdits(project(), [edit('sensoryDomains.haptic', 90), edit('sensoryDomains.auditory', 95), edit('sensoryDomains.visual', 95)]);
const first = step(some);
const concern = generateDiagnostics(some, []).find((d) => d.severity === 'concern');
check('a concern comes first', !!concern && first.text === concern.message, [first, concern?.message]);
check('dismissing it moves on to something else', !!concern && step(some, new Set(generateDiagnostics(some, []).map((d) => d.id))).text !== concern.message);
const full = nextStep(project(), [], Object.fromEntries(Object.keys(scores(project())).map((id) => [id, 0.9])), new Set());
check('a finished design is pointed at its connections', full.faceId === null && full.ask === '', full);

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
