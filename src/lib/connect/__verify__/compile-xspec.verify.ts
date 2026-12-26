/**
 * Verification for the XSpec compiler and the Murmuration reference project.
 * Run: npx tsx src/lib/connect/__verify__/compile-xspec.verify.ts
 */
import { compileXSpec, plainText } from '../compile-xspec';
import { buildMurmurationProject, PARAMETER_ROWS, SOUND_ROWS } from '../examples/murmuration';
import { createDefaultProject } from '@/types/cxd-schema';
import type { CXDProject } from '@/types/cxd-schema';
import type { CanvasElement } from '@/types/canvas-elements';
import { realBounds } from '@/lib/canvas-layout-rules';

let failures = 0;
function check(cond: boolean, msg: string) {
  if (!cond) { failures++; console.error(`  ✗ ${msg}`); } else console.log(`  ✓ ${msg}`);
}
const codes = (p: CXDProject) => compileXSpec(p).gaps.map((g) => g.code);

console.log('Murmuration');
const project = buildMurmurationProject();
const els = project.canvasLayout!.elements!;
const spec = compileXSpec(project);
check(spec.flow.stages.length === 5 && spec.flow.totalMinutes === 8, 'five stages, eight minutes');
check(spec.planes.map((p) => p.code).join() === 'VR,GR,BR,PR,CR,MR', 'enabled planes in priority order, AR left out');
check(spec.flow.stages.every((s) => s.notes.length === 5), 'each stage picks up the five notes from its container');
check(spec.flow.stages.every((s) => Object.keys(s.parameters).length === PARAMETER_ROWS[0].length + SOUND_ROWS[0].length - 2), 'each stage merges the parameters of both stage tables');
check(spec.flow.stages[2].parameters.radiusM === 7 && spec.flow.stages[2].parameters.colourNear === '#7FE3FF', 'numbers become numbers, colours stay text');
check(spec.tasks.length === 6 && spec.tasks.every((t) => t.dependsOn.every((d) => spec.tasks.some((o) => o.sourceId === d))), 'tasks keep valid dependencies');
check(spec.canvas.relations.some((r) => r.label === 'yes' && r.to === 'Flock and body merge'), 'labelled connectors become relations');
check(spec.canvas.sections.some((s) => s.board === 'Biological Reality'), 'content inside nested boards is included');
check(spec.gaps.length === 3 && spec.gaps.every((g) => g.code === 'asset-missing'), 'the only gaps are the three empty storyboard frames');
const kinds = new Set(els.map((e) => e.type));
check(['container', 'text', 'shape', 'freeform', 'image', 'line', 'table', 'link', 'board', 'experienceBlock'].every((k) => kinds.has(k as CanvasElement['type'])), 'the canvas uses all ten placeable element types');
check(new Set(els.map((e) => e.id)).size === els.length, 'element ids are unique');

const boxes = els.filter((e) => e.type !== 'text' && e.type !== 'line').map((e) => {
  const b = realBounds(e) ?? { x: e.x, y: e.y, w: e.width, h: e.height };
  return { e, ...b };
});
const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) =>
  (a.e.boardId ?? null) === (b.e.boardId ?? null) && a.e.containerId !== b.e.id && b.e.containerId !== a.e.id &&
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => `${a.e.type}/${b.e.type}`));
check(clashes.length === 0, `nothing overlaps on the canvas${clashes.length ? `: ${clashes.slice(0, 5).join(', ')}` : ''}`);

console.log('Determinism');
check(compileXSpec(project).hash === spec.hash, 'same project, same hash');
check(compileXSpec({ ...project, updatedAt: 'later' }).hash === spec.hash, 'a save timestamp does not change the hash');
check(compileXSpec({ ...project, canvasLayout: { ...project.canvasLayout, elements: [...els].reverse() } }).hash === spec.hash, 'element array order does not change the hash');
check(compileXSpec({ ...project, description: 'changed' }).hash !== spec.hash, 'a real edit changes the hash');

console.log('Thin, legacy and hostile projects');
const empty = createDefaultProject('e', 'Empty', 'o');
check(codes(empty).includes('no-concept') && codes(empty).filter((c) => c === 'stage-no-duration').length === 5, 'an empty project compiles and lists its gaps');
const legacy: CXDProject = { ...empty, experienceFlowStages: undefined, realityPlanesV2: undefined, canvasLayout: undefined };
legacy.experienceFlow = { ...legacy.experienceFlow, peak: { ...legacy.experienceFlow.peak, narrativeNotes: 'Old notes' } };
check(compileXSpec(legacy).flow.stages.find((s) => s.id === 'peak')?.narrative === 'Old notes', 'a legacy project falls back to the keyed stages');
const base = { x: 0, y: 0, width: 10, height: 10, zIndex: 1 };
const older = compileXSpec({ ...empty, canvasLayout: { elements: [{ ...base, id: 'both', type: 'text', content: 'Kept once' }], edges: [], boards: [{
  id: 'b1', parentBoardId: null, title: 'Older board', createdAt: '', updatedAt: '',
  nodes: [{ ...base, id: 'o1', type: 'text', content: 'Only in the older board' }, { ...base, id: 'both', type: 'text', content: 'Kept once' }],
  edges: [{ id: 'oe', fromNodeId: 'o1', toNodeId: 'both' } as never],
}] } });
const olderText = JSON.stringify(older.canvas.sections);
check(older.canvas.sections.some((x) => x.label === 'Older board') && olderText.split('Kept once').length === 2, 'boards stored the older way are read, without duplicates');
check(older.canvas.relations.length === 1, 'and so are their connections');
const bad = compileXSpec({ ...empty, canvasLayout: { edges: [], elements: [
  { ...base, id: 'i1', type: 'image', src: 'data:image/png;base64,AAAA' },
  { ...base, id: 'i2', type: 'link', url: 'javascript:alert(1)', linkMode: 'bookmark' },
  { ...base, id: 'i3', type: 'freeform', content: '', noteTitle: 'N', noteBody: '<p>Hi <img src="data:image/png;base64,BBBB"></p>' },
  { ...base, id: 'i4', type: 'text', content: 'secret draft', inInbox: true },
] } });
check(!/data:|base64|javascript:|secret draft/.test(JSON.stringify(bad)), 'embedded files, script links and inbox drafts never reach the spec');
check(bad.gaps.some((g) => g.code === 'asset-embedded') && bad.gaps.some((g) => g.code === 'asset-bad-url'), 'and are reported as gaps');
check(plainText('<p>a &amp; b</p><p>2 &lt; 3</p>') === 'a & b\n2 < 3', 'editor HTML becomes plain text');

console.log('Pictures and documents');
const stageName = empty.experienceFlowStages?.[3]?.name ?? 'Peak';
const visual = compileXSpec({ ...empty, canvasLayout: { edges: [], elements: [
  { ...base, id: 'hex', type: 'board', childBoardId: 'mood', title: `${stageName} moodboard` },
  { ...base, id: 'hex2', type: 'board', childBoardId: 'inner', boardId: 'mood', title: 'Colour' },
  { ...base, id: 'loop', type: 'board', childBoardId: 'loop-b', boardId: 'loop-b', title: 'Loop' },
  { ...base, id: 'box', type: 'container', boardId: 'mood', label: 'Hands' },
  { ...base, id: 'p1', type: 'image', boardId: 'mood', containerId: 'box', src: 'https://x.test/a.webp', description: 'Hands dissolve', storyboard: true },
  { ...base, id: 'p2', type: 'image', boardId: 'inner', src: 'data:image/png;base64,AAAA' },
  { ...base, id: 'p3', type: 'image', boardId: 'loop-b', src: 'https://x.test/b.webp' },
  { ...base, id: 'p4', type: 'image', src: 'https://x.test/c.webp' },
] as never } }).assets;
const at = (i: string) => visual.find((a) => a.sourceId === i)!;
check(at('p1').location.join('>') === `${stageName} moodboard>Hands` && at('p1').stage === stageName && at('p1').storyboard && at('p1').label === 'Hands dissolve', 'a storyboard frame knows its caption, place and stage');
check(at('p2').location.join('>') === `${stageName} moodboard>Colour` && at('p2').stage === stageName && at('p2').url === null, 'a picture two boards deep still finds its stage, and an embedded one is listed without its bytes');
check(at('p3').location.join('>') === 'Loop' && at('p4').stage === null && at('p4').location.length === 0, 'a board inside itself does not hang, and a loose picture claims no stage');

console.log(failures ? `\n${failures} failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
