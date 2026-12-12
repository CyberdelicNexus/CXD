/**
 * Verification for the Plan tab's Mission Control link (platform D362 step 6).
 * Run: npx tsx src/lib/nexus/__verify__/mission-control.verify.ts
 *
 * Asserts: the platform's answer is kept to the Plan tab's shape (names only, bad rows dropped,
 * https or local links only); a Plan tab edit takes only title, status, priority, owner and dates;
 * a card change from Mission Control names a project and a plain card id and only status,
 * priority and due day; a checkbox line takes only done or not done; the routes' guards.
 */
import { readFileSync } from 'fs';
import { checkboxTarget, fitsCheckbox, parseCardChange, parseMcBoard, parseMcEdit, parseMcTask } from '../mission-control';

let failures = 0;
function check(cond: boolean, msg: string) {
  if (!cond) {
    failures += 1;
    console.error(`FAIL: ${msg}`);
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const P = '5a4d6b1c-7e8f-4a1b-9c2d-6e7f8091a2b3';
const T = '0b9e1c5d-2f3a-4b6c-8d7e-1f2a3b4c5d6e';
const U = '1c8f2d6e-3a4b-4c7d-9e8f-2a3b4c5d6e7f';

// ── The board ──
const board = parseMcBoard({
  project: { id: P.toUpperCase(), name: 'Salon season 2', url: 'https://cyberdelic.nexus/admin/projects/salon' },
  tasks: [
    { id: T, title: ' Book the venue ', status: 'doing', priority: 'high', ownerId: U, owner: 'Natasha', people: ['Jose'], milestone: 'Alpha', startOn: '2026-12-01', dueOn: '2026-12-20', updatedAt: '2026-12-01T09:00:00Z', notes: 'secret', email: 'a@b.c' },
    { id: 'not-a-uuid', title: 'x' },
    { id: U, title: '' },
    { id: P, title: 'Odd values', status: 'weird', priority: 'medium', dueOn: '20/12/2026' },
  ],
  team: [{ id: U, name: 'Natasha', email: 'n@x.y' }, { id: 'x', name: 'Bad' }],
});
check(board !== null, 'a good board parses');
check(board?.project.id === P, 'the project id is lower-cased');
check(board?.tasks.length === 2, 'rows without a uuid or a title are dropped');
check(board?.tasks[0].title === 'Book the venue', 'titles are trimmed');
check(!JSON.stringify(board).includes('secret') && !JSON.stringify(board).includes('@'), 'notes and emails never pass');
check(same(board?.team, [{ id: U, name: 'Natasha' }]), 'the team is ids and names only');
check(board?.tasks[1].status === 'todo' && board?.tasks[1].priority === 'mid' && board?.tasks[1].dueOn === null, 'unknown values fall back');
check(parseMcBoard({ project: { id: P, name: 'x', url: 'javascript:alert(1)' }, tasks: [] })?.project.url === null, 'only https links');
check(parseMcBoard({ project: { id: P, name: 'x', url: 'http://localhost:3000/admin' }, tasks: [] })?.project.url !== null, 'local http is fine');
check(parseMcBoard({ tasks: [] }) === null && parseMcBoard(null) === null && parseMcBoard({ project: { id: 'x', name: 'y' }, tasks: [] }) === null, 'not a board');
check(parseMcTask({ ok: true, task: { id: T, title: 'A' } })?.id === T, 'a saved task parses');

// ── A Plan tab edit ──
check(same(parseMcEdit({ status: 'done', due: '2026-12-24', owner: U.toUpperCase() }), { ok: true, fields: { status: 'done', due: '2026-12-24', owner: U } }), 'an edit parses');
check(same(parseMcEdit({ owner: '', start: null }), { ok: true, fields: { owner: null, start: null } }), 'clearing owner and start');
for (const [body, error] of [
  [{}, 'empty'],
  [{ notes: 'x' }, 'field'],
  [{ by: U }, 'field'],
  [{ project: P }, 'field'],
  [{ status: 'in_progress' }, 'status'],
  [{ priority: 'medium' }, 'priority'],
  [{ owner: 'x' }, 'owner'],
  [{ due: '24/12/2026' }, 'due'],
  [{ title: ' ' }, 'title'],
  [{ title: 'x'.repeat(201) }, 'title'],
] as const) check(same(parseMcEdit(body), { ok: false, error }), `edit refused: ${JSON.stringify(body)}`);

// ── A card change from Mission Control ──
check(same(parseCardChange('el_42-a', { project: P.toUpperCase(), by: U, status: 'completed' }), { ok: true, project: P, card: 'el_42-a', patch: { status: 'completed' } }), 'a card change parses');
check(same(parseCardChange('c1', { project: P, priority: null, dueDate: null }), { ok: true, project: P, card: 'c1', patch: { priority: null, dueDate: null } }), 'clearing priority and due day');
for (const [card, body, error] of [
  ['../x', { project: P, status: 'completed' }, 'card'],
  ['c1', { status: 'completed' }, 'project'],
  ['c1', { project: P }, 'empty'],
  ['c1', { project: P, status: 'done' }, 'status'],
  ['c1', { project: P, priority: 'mid' }, 'priority'],
  ['c1', { project: P, dueDate: '2026-12-24T00:00:00Z' }, 'dueDate'],
  ['c1', { project: P, title: 'x' }, 'field'],
  ['c1', { project: P, by: 'x', status: 'completed' }, 'by'],
] as const) check(same(parseCardChange(card, body), { ok: false, error }), `card change refused: ${card} ${JSON.stringify(body)}`);
check(same(checkboxTarget('abc-def-task-3'), { elementId: 'abc-def', taskKey: 'task-3' }), 'a checkbox line id');
check(checkboxTarget('abc-def') === null, 'a plain element id');
check(fitsCheckbox({ status: 'completed' }) && fitsCheckbox({ status: 'not_started' }), 'a checkbox takes done or not done');
check(!fitsCheckbox({ status: 'blocked' }) && !fitsCheckbox({ status: 'completed', priority: 'high' }), 'and nothing else');

// ── The routes ──
const cardRoute = readFileSync('src/app/api/nexus/team-tasks/[cardId]/route.ts', 'utf8');
check(cardRoute.includes("if (!process.env.NEXUS_BRIDGE_TOKEN) return json({}, 404)") && cardRoute.includes('verifyNexusBridgeToken(') && cardRoute.includes('checkNexusRateLimit('), 'the card route is the bridge credential, off when unset, rate limited');
check(cardRoute.includes("'x-nexus-reason': 'card'"), 'a missing card is told apart');
check(!/console\.(log|info|warn|error)/.test(cardRoute), 'the card route logs nothing');
const readRoute = readFileSync('src/app/api/nexus/mission-control/[projectId]/route.ts', 'utf8');
const editRoute = readFileSync('src/app/api/nexus/mission-control/[projectId]/[taskId]/route.ts', 'utf8');
for (const route of [readRoute, editRoute]) check(route.includes('gateMissionControl(params.projectId)'), 'signed in and able to open the canvas');
check(editRoute.includes('isSameSiteJson(request)') && editRoute.includes('linkedMember(') && editRoute.includes("return json({ error: 'link' }, 403)"), 'an edit is same-site, in the linked profile\'s name');
const server = readFileSync('src/lib/nexus/mission-control-server.ts', 'utf8');
check(server.includes("redirect: 'error'") && server.includes('AbortSignal.timeout') && server.includes('userCanOpenProject('), 'platform calls refuse redirects and time out');
const writeback = readFileSync('src/lib/bridge/bridge-validate.ts', 'utf8');
check(!writeback.includes('priority'), 'the LifeOS bridge still takes only status and due day');

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('mission-control verify: all checks passed');
