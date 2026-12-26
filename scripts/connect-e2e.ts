/**
 * End to end check of CXD Connect: a real MCP client against the real Next.js
 * server, with a small in-memory stand-in for Supabase. No real data, no secrets.
 *
 *   npm run build   (with the environment printed by: npx tsx scripts/connect-e2e.ts --env)
 *   npx tsx scripts/connect-e2e.ts
 *   npx tsx scripts/connect-e2e.ts --serve=120   (keeps it running, to try it by hand)
 */
import { spawn } from 'child_process';
import { createHash } from 'crypto';
import { createServer } from 'http';
import { isDeepStrictEqual } from 'util';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Document, Packer, Paragraph } from 'docx';
import sharp from 'sharp';
import * as Y from 'yjs';
import { applyElementUpdates, canvasElementToYMap } from '../src/lib/yjs/element-serializers';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../src/lib/yjs/encoding-utils';
import { fingerprintYjsState } from '../src/lib/yjs/state-fingerprint';
import { createProjectYDoc, getYDocElements, initializeYDoc, yDocToProject } from '../src/lib/yjs/y-doc-factory';
import { buildMurmurationProject } from '../src/lib/connect/examples/murmuration';

const DB_PORT = 54399, APP_PORT = 3199;
const APP = `http://127.0.0.1:${APP_PORT}`;
const ENV: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'placeholder',
  SUPABASE_SERVICE_ROLE_KEY: 'placeholder', STRIPE_SECRET_KEY: 'sk_test_placeholder', STRIPE_WEBHOOK_SECRET: 'whsec_placeholder',
  RESEND_API_KEY: 're_placeholder', ENCRYPTION_KEY: '0'.repeat(64), BRIDGE_RATE_LIMIT_PER_MIN: '200',
};
if (process.argv.includes('--env')) { console.log(Object.entries(ENV).map(([k, v]) => `${k}=${v}`).join(' ')); process.exit(0); }

let failures = 0;
const check = (ok: unknown, label: string) => { console.log(`  ${ok ? '✓' : '✗'} ${label}`); if (!ok) failures++; };

// ── Stand-in for Supabase ──
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ANA = id(1), BEN = id(2), MINE = id(11), SECOND = id(12), SHARED = id(13), PRIVATE = id(14), HUGE = id(15), VISUAL = id(16), PLAN = id(17), OLD = id(18);
const UPLOADS = `http://127.0.0.1:${DB_PORT}/storage/v1/object/public/canvas-uploads`;
const files: Record<string, Buffer> = {};
/** A one-page PDF saying `text`. */
function pdf(text: string): Buffer {
  const stream = `BT /F1 24 Tf 40 100 Td (${text}) Tj ET`;
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n';
  const offsets = parts.map((p, i) => { const o = out.length; out += `${i + 1} 0 obj${p}endobj\n`; return o; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
/** Saves a document the way a browser tab does: both columns, stamped, with a new time. */
function saveAsTab(row: Row, doc: Y.Doc) {
  const state = uint8ArrayToBase64(Y.encodeStateAsUpdate(doc));
  row.yjs_state = state;
  row.project_data = { ...row.project_data, ...yDocToProject(doc), yjsStateFingerprint: fingerprintYjsState(state) };
  row.updated_at = new Date(Date.parse(row.updated_at) + 1000).toISOString();
}
const card = (i: string, content: string, taskMetadata: Row = {}) => ({ id: i, type: 'freeform', cardType: 'task', x: 0, y: 0, width: 9, height: 9, zIndex: 1, content, taskMetadata: { isActionable: true, ...taskMetadata } });
function makePlan() {
  const data = { ...(buildMurmurationProject(PLAN, ANA) as unknown as Row), canvasLayout: { edges: [], elements: [
    { id: 'note', type: 'text', x: 0, y: 0, width: 9, height: 9, zIndex: 1, content: 'The design itself' },
    card('free', 'Nobody has this'), card('theirs', 'Choose the violet', { assignee: 'Ana', status: 'not_started' }),
    card('ours', 'Shared one', { assignee: 'ai agent, Bo', status: 'not_started' }), card('facing', 'Peak light', { participantFacing: true }),
  ] } };
  const row = project(PLAN, ANA, 'Plan', data);
  const doc = createProjectYDoc();
  initializeYDoc(doc, { ...data, id: PLAN } as never);
  saveAsTab(row, doc);
  db.cxd_projects.push(row, project(OLD, ANA, 'Old', small('never opened since')));
}
async function makeFiles() {
  const red = { create: { width: 2400, height: 1200, channels: 3 as const, background: '#ff0000' } };
  // Left half red, right half blue, so a crop can be checked by colour.
  files['frame.png'] = await sharp(red).composite([{ input: { create: { width: 1200, height: 1200, channels: 3, background: '#0000ff' } }, left: 1200, top: 0 }]).png().toBuffer();
  files['fake.png'] = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
  files['notes.docx'] = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('The sky exhales in violet')] }] }));
  files['brief.pdf'] = pdf('Slow gold light');
  files['long.txt'] = Buffer.from('word '.repeat(20_000));
  const box = { x: 0, y: 0, width: 9, height: 9, zIndex: 1, boardId: 'b' };
  const image = (i: string, src: string, more: Row = {}) => ({ ...box, id: i, type: 'image', src, ...more });
  const file = (i: string, name: string) => ({ ...box, id: i, type: 'link', linkMode: 'file', url: `${UPLOADS}/${name}`, fileName: name });
  db.cxd_projects.push(project(VISUAL, ANA, 'Visual', { ...(buildMurmurationProject(VISUAL, ANA) as unknown as Row), canvasLayout: { edges: [], elements: [
    { ...box, boardId: null, id: 'hex', type: 'board', childBoardId: 'b', title: 'Peak storyboard' },
    image('frame', `${UPLOADS}/frame.png`, { storyboard: true, description: 'Hands dissolve into light' }),
    image('cropped', `${UPLOADS}/frame.png`, { imageEdits: { crop: { x: 50, y: 0, width: 50, height: 100 } } }),
    image('inline', `data:image/png;base64,${(await sharp({ create: { width: 20, height: 20, channels: 3, background: '#00ff00' } }).png().toBuffer()).toString('base64')}`),
    image('fake', `${UPLOADS}/fake.png`), image('gone', `${UPLOADS}/gone.png`),
    image('trap', `http://127.0.0.1:${DB_PORT}/trap/internal.png`),
    image('climb', `${UPLOADS}/../../../../../trap/up.png`), image('climb2', `${UPLOADS}/..%2f..%2ftrap.png`), image('bounce', `${UPLOADS}/bounce.png`),
    file('docx', 'notes.docx'), file('pdf', 'brief.pdf'), file('long', 'long.txt'),
  ] } }));
}
type Row = Record<string, any>;
const project = (pid: string, owner: string, name: string, data: Row): Row =>
  ({ id: pid, owner_id: owner, name, project_data: data, updated_at: `2026-12-${pid.slice(-2)}T00:00:00Z` });
const small = (text: string) => ({ canvasLayout: { edges: [], elements: [{ id: 't', type: 'text', x: 0, y: 0, width: 9, height: 9, zIndex: 1, content: text }] } });
const users: Record<string, Row> = { [ANA]: { id: ANA, email: 'ana@example.test' }, [BEN]: { id: BEN, email: 'ben@example.test' } };
const db: Record<string, Row[]> = {
  cxd_projects: [
    project(MINE, ANA, 'Murmuration', buildMurmurationProject(MINE, ANA) as unknown as Row),
    project(SECOND, ANA, 'Second', small('second project text')),
    project(SHARED, BEN, 'Shared with Ana', small('shared text')),
    project(PRIVATE, BEN, 'Private to Ben', small('BEN SECRET')),
    project(HUGE, ANA, 'Huge', { canvasLayout: { edges: [], elements: Array.from({ length: 400 }, (_, i) => ({
      id: `c${i}`, type: 'container', label: `Box ${i}`, x: 0, y: i * 100, width: 50, height: 50, zIndex: 0,
    })).flatMap((c, i) => [c, { id: `x${i}`, type: 'text', containerId: c.id, x: 1, y: i * 100 + 1, width: 9, height: 9, zIndex: 1, content: `item ${i} ${'word '.repeat(100)}` }]) } }),
  ],
  canvas_collaborators: [{ canvas_id: SHARED, user_id: ANA }],
  subscriptions: [{ user_id: ANA, plan_id: 'pro' }, { user_id: BEN, plan_id: 'pro' }],
  connect_tokens: [], users: [{ id: ANA, full_name: 'Ana, Maker' }],
};
/** Set by a check to act in the gap between the server reading a project and saving it. */
let betweenReadAndSave: (() => void) | null = null;
const broadcasts: Row[] = [];
const seen = { traps: 0, projectWrites: 0, bodies: [] as string[] };
const value = (raw: string) => (raw === 'null' ? null : raw);
function matches(row: Row, column: string, filter: string): boolean {
  const [, op, raw] = /^(\w+)\.([\s\S]*)$/.exec(filter)!;
  const v = row[column] ?? null;
  if (op === 'eq') return String(v) === raw;
  if (op === 'neq') return String(v) !== raw;
  if (op === 'is') return v === value(raw);
  if (op === 'gt') return String(v) > raw;
  if (op === 'in') return raw.slice(1, -1).split(',').map((s) => s.replace(/"/g, '')).includes(String(v));
  throw new Error(`stand-in cannot filter with ${op}`);
}
const supabase = createServer((req, res) => {
  const url = new URL(req.url!, 'http://x');
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': req.headers.origin ?? '*', 'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] ?? '*', 'Access-Control-Allow-Methods': '*' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') return send(200, null);
    if (url.pathname === '/realtime/v1/api/broadcast') { broadcasts.push(...JSON.parse(raw).messages); return send(202, {}); }
    if (url.pathname.includes('trap')) { seen.traps++; return send(200, 'trap'); }
    if (url.pathname.endsWith('/bounce.png')) { res.writeHead(302, { Location: `http://127.0.0.1:${DB_PORT}/trap/redirect.png` }); return res.end(); }
    if (url.pathname.startsWith('/storage/v1/object/public/canvas-uploads/')) {
      const found = files[url.pathname.split('/').pop()!];
      if (!found) return send(400, { message: 'Object not found' });
      res.writeHead(200); return res.end(found);
    }
    if (url.pathname === '/auth/v1/user') {
      const user = users[(req.headers.authorization ?? '').split('.')[1] ? JSON.parse(Buffer.from(req.headers.authorization!.split('.')[1], 'base64url').toString()).sub : ''];
      return user ? send(200, user) : send(401, { message: 'no session' });
    }
    const admin = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(url.pathname);
    if (admin) return users[admin[1]] ? send(200, users[admin[1]]) : send(404, { message: 'User not found' });
    const table = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1] ?? '';
    if (!db[table]) return send(404, { message: `no table ${table}` });
    const filters = Array.from(url.searchParams.entries()).filter(([k]) => !['select', 'order', 'limit', 'columns'].includes(k));
    let rows = db[table].filter((r) => filters.every(([k, v]) => matches(r, k, v)));
    if (req.method !== 'GET') {
      seen.bodies.push(raw);
      if (table === 'cxd_projects') seen.projectWrites += rows.length;
      const body = JSON.parse(raw || '{}');
      if (req.method === 'POST') { rows = [{ id: id(100 + db[table].length), scope: 'read', created_at: new Date().toISOString(), last_used_at: null, revoked_at: null, ...body }]; db[table].push(rows[0]); }
      else if (req.method === 'PATCH') rows.forEach((r) => Object.assign(r, body));
    }
    const reading = req.method === 'GET' && table === 'cxd_projects' && url.searchParams.get('select')?.includes('yjs_state');
    const columns = url.searchParams.get('select')?.split(',').map((s) => s.trim());
    if (columns && columns[0] !== '*') rows = rows.map((r) => Object.fromEntries(columns.map((c) => [c, r[c] ?? null])));
    // What was read is already copied above, so this changes the row behind the reader's back.
    if (reading && betweenReadAndSave) { const act = betweenReadAndSave; betweenReadAndSave = null; act(); }
    if (req.headers.accept?.includes('pgrst.object')) return rows.length === 1 ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'not one row', details: `The result contains ${rows.length} rows` });
    send(200, rows);
  });
});

// ── Helpers ──
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function cookieFor(user: string): string {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const access = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user, exp: expires, role: 'authenticated' })}.c2ln`;
  return `sb-127-auth-token=base64-${b64({ access_token: access, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: expires, user: users[user] })}`;
}
const web = (path: string, user: string | null, init: RequestInit = {}) =>
  fetch(APP + path, { ...init, headers: { 'Content-Type': 'application/json', ...(user ? { cookie: cookieFor(user) } : {}) } });
const newKey = (user: string, projectIds: string[] | null, canPlan = false) =>
  web('/api/connect/tokens', user, { method: 'POST', body: JSON.stringify({ name: 'Test', projectIds, expiresInDays: 30, canPlan }) });
async function connect(key: string): Promise<Client> {
  const client = new Client({ name: 'e2e', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${APP}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}
async function tool(client: Client, name: string, args: Row = {}): Promise<{ error: boolean; text: string; json: any }> {
  const result: any = await client.callTool({ name, arguments: args });
  const text = result.content[0].text as string;
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* an error message */ }
  return { error: !!result.isError, text, json };
}
const ping = (headers: Record<string, string> = {}) => fetch(`${APP}/api/mcp`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } }),
});

function startApp(access: string) {
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(APP_PORT), '-H', '127.0.0.1'],
    { env: { ...process.env, ...ENV, CXD_CONNECT_ACCESS: access }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (c) => { log += c; });
  child.stderr.on('data', (c) => { log += c; });
  return { log: () => log, stop: () => new Promise<void>((done) => { child.once('exit', () => done()); child.kill(); }),
    ready: async () => { for (let i = 0; i < 100; i++) { try { await fetch(`${APP}/api/mcp`); return; } catch { await new Promise((r) => setTimeout(r, 200)); } } throw new Error(`app did not start\n${log}`); } };
}

async function main() {
  await makeFiles();
  makePlan();
  await new Promise<void>((r) => supabase.listen(DB_PORT, '127.0.0.1', r));

  console.log('Switched off');
  let app = startApp('');
  await app.ready();
  check((await ping()).status === 404 && (await web('/api/connect/tokens', ANA)).status === 404, 'every route answers 404');
  await app.stop();

  console.log('Limited to one account');
  app = startApp(` ${ANA.toUpperCase()} , ${id(77)}`);
  await app.ready();
  const anaKey = (await (await newKey(ANA, null)).json()).token;
  check((await ping({ Authorization: `Bearer ${anaKey}` })).status === 200, 'the chosen account can make a key and use it');
  check((await web('/api/connect/tokens', BEN)).status === 404 && (await newKey(BEN, null)).status === 404, 'for anyone else it looks switched off');
  const benKey = `cxd_${'B'.repeat(43)}`;
  db.connect_tokens.push({ id: id(98), user_id: BEN, scope: 'read', project_ids: null, last_used_at: null, revoked_at: null,
    expires_at: '2099-01-01T00:00:00Z', token_hash: createHash('sha256').update(benKey).digest('hex') });
  check((await ping({ Authorization: `Bearer ${benKey}` })).status === 404, 'a key someone else already had does not work');
  await app.stop();
  app = startApp('true');
  await app.ready();
  check((await newKey(ANA, null)).status === 404 && (await ping({ Authorization: `Bearer ${anaKey}` })).status === 404, 'a value it does not know lets nobody in');
  await app.stop();

  app = startApp('everyone');
  await app.ready();
  check((await ping({ Authorization: `Bearer ${benKey}` })).status === 200, 'with everyone, that same key works');
  db.connect_tokens.length = 0;
  try {
    const serve = process.argv.find((a) => a.startsWith('--serve='));
    if (serve) {
      console.log(JSON.stringify({ app: APP, key: (await (await newKey(ANA, null, true)).json()).token, cookie: cookieFor(ANA) }));
      await new Promise((r) => setTimeout(r, Number(serve.split('=')[1]) * 1000));
      return;
    }

    console.log('Making keys');
    check((await web('/api/connect/tokens', null)).status === 401, 'needs a signed-in member');
    const made = await newKey(ANA, null);
    const { token, details } = await made.json();
    check(made.status === 201 && /^cxd_[\w-]{43}$/.test(token), 'a member can make a key');
    const stored = db.connect_tokens[0];
    check(stored.token_hash === createHash('sha256').update(token).digest('hex') && !seen.bodies.join().includes(token), 'only its fingerprint is stored');
    check(!('token_hash' in details), 'the fingerprint is not sent to the browser');
    const listed = await (await web('/api/connect/tokens', ANA)).text();
    check(listed.includes('"name":"Test"') && !listed.includes(token) && !listed.includes(stored.token_hash), 'the list never shows a key again');
    check((await newKey(ANA, [PRIVATE])).status === 403, 'a key cannot be made for a project you cannot open');
    check((await web('/api/connect/tokens', ANA, { method: 'POST', body: '{"name":"","projectIds":[],"expiresInDays":9999}' })).status === 400, 'a malformed request is refused');

    console.log('Reading, with a real MCP client');
    const ana = await connect(token);
    const tools = (await ana.listTools()).tools;
    check(tools.map((t) => t.name).sort().join() === 'get_design,get_project_overview,list_projects,list_tasks,read_document,view_images' && tools.every((t) => t.annotations?.readOnlyHint), 'an ordinary key gets six tools, all marked read-only');
    const names = (await tool(ana, 'list_projects')).json.projects.map((p: Row) => p.name).sort().join();
    check(names === 'Huge,Murmuration,Old,Plan,Second,Shared with Ana,Visual', `lists own and shared projects only (${names})`);
    const overview = (await tool(ana, 'get_project_overview', { project_id: MINE })).json;
    check(overview.stages.length === 5 && overview.totalMinutes === 8 && overview.limits.exitAlwaysReachable, 'overview shows five stages, eight minutes and the safety limits');
    const stages = (await tool(ana, 'get_design', { project_id: MINE, part: 'stages' })).json;
    check(stages.items[3].parameters.colourFar === '#B45CFF' && stages.next === null, 'stages carry the numbers and colours from the canvas');
    check((await tool(ana, 'get_design', { project_id: SHARED, part: 'canvas' })).text.includes('shared text'), 'a shared project can be read');
    let start: number | null = 0, pages = 0; const items: string[] = [];
    while (start !== null) { const r: any = (await tool(ana, 'get_design', { project_id: HUGE, part: 'canvas', start })).json; items.push(...r.items.map((i: Row) => i.label)); start = r.next; pages++; }
    check(pages > 1 && items.length === 400 && new Set(items).size === 400, `a large canvas arrives in ${pages} pages, nothing lost or repeated`);

    console.log('Pictures and documents');
    const counted = (await tool(ana, 'get_project_overview', { project_id: VISUAL })).json.contains;
    check(counted.images === 9 && counted.documents === 3, 'the overview counts pictures and documents');
    const listedAssets = (await tool(ana, 'get_design', { project_id: VISUAL, part: 'assets' })).json.items;
    const frame = listedAssets.find((a: Row) => a.sourceId === 'frame');
    check(frame.stage === 'Peak' && frame.storyboard && frame.label === 'Hands dissolve into light' && !JSON.stringify(listedAssets).includes('base64'), 'a storyboard frame is listed with its caption and stage');
    const look = async (...ids: string[]) => (await ana.callTool({ name: 'view_images', arguments: { project_id: VISUAL, image_ids: ids } })) as Row;
    const pixel = async (part: Row) => Array.from(await sharp(Buffer.from(part.data, 'base64')).resize(1, 1).raw().toBuffer()).map((v) => (v > 200 ? 1 : v < 60 ? 0 : 9)).join('');
    const three = (await look('frame', 'cropped', 'inline')).content;
    const pictures = three.filter((c: Row) => c.type === 'image');
    const size = await sharp(Buffer.from(pictures[0].data, 'base64')).metadata();
    check(pictures.length === 3 && size.width === 1200 && size.height === 600 && size.format === 'webp', 'pictures arrive, sized for an agent');
    check(await pixel(pictures[1]) === '001', "a cropped picture shows the creator's crop");
    check(await pixel(pictures[2]) === '010', 'a picture stored inside the project is shown too');
    const mixed = (await look('frame', 'gone', 'fake')).content;
    check(mixed.filter((c: Row) => c.type === 'image').length === 1 && mixed.filter((c: Row) => /problem/.test(c.text ?? '')).length === 2, 'a missing or false picture is explained and does not hide the others');
    const outside = (await look('trap', 'climb', 'climb2', 'bounce')).content;
    check(outside.length === 4 && outside.every((c: Row) => c.type === 'text' && /problem/.test(c.text)) && seen.traps === 0, 'the server never opens an address outside its own uploads');
    const read = async (document_id: string, start = 0) => tool(ana, 'read_document', { project_id: VISUAL, document_id, start });
    check((await read('docx')).json?.text === 'The sky exhales in violet', 'a Word document can be read');
    check((await read('pdf')).json?.text.includes('Slow gold light'), 'a PDF can be read');
    const first = (await read('long')).json, rest = (await read('long', first.next)).json;
    check(first.next && rest.next === null && first.text.length + rest.text.length === first.totalCharacters, 'a long document arrives in pages');
    check((await read('frame')).error && (await tool(ana, 'read_document', { project_id: PRIVATE, document_id: 'docx' })).error, 'only documents in projects open to the key');

    console.log('Keeping people out');
    const denied = await tool(ana, 'get_design', { project_id: PRIVATE, part: 'canvas' });
    const missing = await tool(ana, 'get_design', { project_id: id(999), part: 'canvas' });
    check(denied.error && !denied.text.includes('SECRET'), "someone else's project is refused");
    check(denied.text === missing.text, 'and looks the same as one that does not exist');
    check((await tool(ana, 'get_design', { project_id: `${MINE}' or 1=1`, part: 'canvas' })).error, 'a crafted id is refused');
    const limited = await connect((await (await newKey(ANA, [SECOND])).json()).token);
    check((await tool(limited, 'list_projects')).json.projects.length === 1 && (await tool(limited, 'get_design', { project_id: MINE, part: 'intent' })).error, 'a key for one project cannot see the others');
    check((await ping()).status === 401 && (await ping({ Authorization: 'Bearer cxd_' + 'A'.repeat(43) })).status === 401, 'no key or a wrong key: 401');
    check((await ping({ cookie: cookieFor(ANA) })).status === 401, 'being signed in on the website does not open it');
    db.canvas_collaborators.length = 0;
    check((await tool(ana, 'get_design', { project_id: SHARED, part: 'canvas' })).error, 'removing a collaborator works on the next call');
    users[ANA].banned_until = '2099-01-01T00:00:00Z';
    check((await ping({ Authorization: `Bearer ${token}` })).status === 401, 'suspending an account works on the next call');
    delete users[ANA].banned_until;
    stored.expires_at = '2020-01-01T00:00:00Z';
    check((await ping({ Authorization: `Bearer ${token}` })).status === 401, 'an expired key stops working');
    stored.expires_at = '2099-01-01T00:00:00Z';
    check((await ping({ Authorization: `Bearer ${token}` })).status === 200, '(and works again once restored, so the check is real)');
    check((await web(`/api/connect/tokens/${stored.id}`, BEN, { method: 'DELETE' })).status === 404 && !stored.revoked_at, "nobody can remove someone else's key");
    check((await web(`/api/connect/tokens/${stored.id}`, ANA, { method: 'DELETE' })).status === 200, 'its owner can');
    check((await ping({ Authorization: `Bearer ${token}` })).status === 401, 'a removed key stops working at once');

    console.log('Limits');
    const last = (await (await newKey(ANA, null)).json()).token;
    const codes: number[] = [];
    for (let i = 0; i < 230; i += 46) codes.push(...await Promise.all(Array.from({ length: 46 }, () => ping({ Authorization: `Bearer ${last}` }).then((r) => r.status))));
    check(codes.includes(429) && codes.filter((c) => c === 200).length === 200, 'too many requests are slowed down');
    for (let i = 0; i < 12; i++) await newKey(ANA, null);
    check((await newKey(ANA, null)).status === 409, 'ten keys at most');
    check(seen.projectWrites === 0, 'no project was ever written to');

    console.log('The Plan tab');
    db.connect_tokens.length = 0;
    db.canvas_collaborators.push({ canvas_id: SHARED, user_id: ANA });
    const planKey = (await (await newKey(ANA, null, true)).json()).token;
    const agent = await connect(planKey);
    const names2 = (await agent.listTools()).tools.map((t) => t.name);
    check(['add_tasks', 'start_task', 'finish_task', 'ask_human'].every((n) => names2.includes(n)) && !names2.some((n) => /delete|remove/.test(n)), 'a planning key adds four tools, none that delete');
    const readOnly = await connect((await (await newKey(ANA, [PLAN])).json()).token);
    const refused = await tool(readOnly, 'add_tasks', { project_id: PLAN, tasks: [{ title: 'No', for: 'agent', participant_facing: false }] }).catch(() => ({ error: true }));
    check(refused.error, 'an ordinary key cannot write');

    const row = db.cxd_projects.find((p) => p.id === PLAN)!;
    // An open tab: its own copy of the document, fed only by what the server broadcasts.
    const tab = createProjectYDoc();
    Y.applyUpdate(tab, base64ToUint8Array(row.yjs_state));
    let heard = 0;
    const listen = () => { for (; heard < broadcasts.length; heard++) if (broadcasts[heard].topic === `yjs:${PLAN}`) Y.applyUpdate(tab, base64ToUint8Array(broadcasts[heard].payload.data)); };
    const inDb = (i: string): Row | undefined => {
      const doc = createProjectYDoc();
      Y.applyUpdate(doc, base64ToUint8Array(row.yjs_state));
      const fromDoc = getYDocElements(doc).find((e) => e.id === i) as Row | undefined;
      const fromJson = row.project_data.canvasLayout.elements.find((e: Row) => e.id === i);
      // Field order may differ between the two copies. Content may not.
      if (fromDoc && fromJson && !isDeepStrictEqual(fromDoc.taskMetadata, fromJson.taskMetadata)) console.log('    copies differ', JSON.stringify([fromDoc.taskMetadata, fromJson.taskMetadata]));
      return fromDoc && fromJson && isDeepStrictEqual(fromDoc.taskMetadata, fromJson.taskMetadata) ? fromDoc : undefined;
    };
    const hash = async () => (await tool(agent, 'get_project_overview', { project_id: PLAN })).json.specHash;
    const hashBefore = await hash();

    const added = (await tool(agent, 'add_tasks', { project_id: PLAN, tasks: [
      { title: '- [ ] Set up the Unity project', for: 'agent', participant_facing: false, stage: 'Peak' },
      { title: 'Try it in the headset', description: 'Two minutes', for: 'human', participant_facing: true, depends_on: ['Set up the Unity project'] },
    ] })).json.tasks;
    listen();
    const [setup, tryIt] = added.map((t: Row) => inDb(t.id)!);
    check(setup?.content === 'Set up the Unity project' && setup.taskMetadata.assignee === 'AI agent' && setup.inInbox, "the agent's task is saved in both copies of the project");
    check(tryIt?.taskMetadata.assignee === 'Ana Maker' && tryIt.taskMetadata.dependencies[0].taskId === setup.id, "the creator's task has their name and waits for the first");
    check(getYDocElements(tab).some((e) => e.id === setup.id), 'an open tab sees it at once');
    const again = (await tool(agent, 'add_tasks', { project_id: PLAN, tasks: [{ title: 'Set up the Unity project', for: 'agent', participant_facing: false }] })).json.tasks[0];
    check(again.id === setup.id && again.result === 'already there', 'asking twice does not add it twice');
    check((await tool(agent, 'add_tasks', { project_id: PLAN, tasks: [{ title: 'A', for: 'agent', participant_facing: false }, { title: 'B', for: 'agent', participant_facing: false, depends_on: ['nothing'] }] })).error
      && !JSON.stringify(row.project_data).includes('"content":"A"'), 'a mistake in one task adds none of them');

    const move = (name: string, task_id: string, more: Row = {}) => tool(agent, name, { project_id: PLAN, task_id, ...more });
    await move('start_task', setup.id);
    check(inDb(setup.id)?.taskMetadata.status === 'in_progress', 'the agent can start its task');
    const done = (await move('finish_task', setup.id, { participant_facing: false, note: 'Opens without errors' })).json;
    check(done.status === 'completed' && inDb(setup.id)?.taskMetadata.status === 'completed', 'technical work it did is marked done');
    const light = (await move('finish_task', 'facing', { participant_facing: false, note: 'Gold light' })).json;
    const lit = inDb('facing')!.taskMetadata;
    check(light.waitingForHuman === 'approval' && lit.status === 'in_progress' && lit.needsApproval === true && lit.assignee === 'Ana Maker', 'participant-facing work waits for approval, even if the agent calls it technical');
    check((await move('finish_task', 'facing', { participant_facing: false, note: 'x' })).error && (await move('start_task', 'facing')).error, 'and the agent cannot approve it or take it back');
    check((await move('start_task', 'theirs')).error && (await move('ask_human', 'theirs', { question: 'x' })).error && inDb('theirs')?.taskMetadata.status === 'not_started', "a person's task is left alone");
    check((await move('start_task', 'note')).error && inDb('note'), 'something that is not a task is left alone');
    const asked = (await move('ask_human', 'ours', { question: 'Which violet?' })).json;
    check(asked.waitingForHuman === 'answer' && inDb('ours')?.taskMetadata.assignee === 'Bo', 'a question goes to the person already on the task');
    listen();
    // The creator answers in their tab, exactly as the Plan tab's button does.
    applyElementUpdates(tab.getMap('elements').get('ours') as Y.Map<unknown>, { taskMetadata: { status: 'not_started', assignee: 'AI agent', needsApproval: false, humanNote: '#B45CFF' } } as never);
    saveAsTab(row, tab);
    const back = (await tool(agent, 'list_tasks', { project_id: PLAN, show: 'agent' })).json.items;
    check(back.length === 1 && back[0].id === 'ours' && back[0].replyFromHuman === '#B45CFF', 'the answer comes back to the agent');
    check(await hash() === hashBefore, 'working through the plan does not look like a design change');

    console.log('Saving at the same moment');
    const typed = 'Typed by a person at that moment';
    betweenReadAndSave = () => { tab.getMap('elements').set('typed', canvasElementToYMap({ ...card('typed', typed) } as never)); saveAsTab(row, tab); };
    await move('start_task', 'free');
    check(inDb('typed')?.content === typed && inDb('free')?.taskMetadata.status === 'in_progress', "a person's save in between is kept, and so is the agent's");
    listen();
    const later = createProjectYDoc();
    Y.applyUpdate(later, base64ToUint8Array(row.yjs_state));
    saveAsTab(row, tab);
    check(inDb('free')?.taskMetadata.status === 'in_progress' && getYDocElements(tab).length === getYDocElements(later).length, "the open tab's next save keeps the agent's work");
    const count = getYDocElements(tab).length;
    const together = await Promise.all(Array.from({ length: 5 }, (_, i) => tool(agent, 'add_tasks', { project_id: PLAN, tasks: [{ title: `Together ${i}`, for: 'agent', participant_facing: false }] })));
    const landed = together.filter((r) => !r.error);
    check(landed.length >= 3 && landed.every((r) => inDb(r.json.tasks[0].id)) && row.project_data.canvasLayout.elements.length === count + landed.length, `five agents at once: ${landed.length} saved, and every one reported as saved is there`);

    await tool(agent, 'add_tasks', { project_id: OLD, tasks: [{ title: 'First', for: 'agent', participant_facing: false }] });
    const old = db.cxd_projects.find((p) => p.id === OLD)!;
    check(old.yjs_state && old.project_data.canvasLayout.elements.length === 2 && JSON.stringify(old.project_data).includes('never opened since'), 'a project from before live documents keeps its content');
    check(getYDocElements(tab).find((e) => e.id === 'note') && row.project_data.intentionCore.mainConcept && row.name === 'Plan', 'the design itself is untouched');
    check((await tool(agent, 'add_tasks', { project_id: PRIVATE, tasks: [{ title: 'No', for: 'agent', participant_facing: false }] })).error, "nothing can be added to someone else's project");

    check(!app.log().includes(token) && !app.log().includes(last), 'no key appears in the server log');
  } finally { await app.stop(); supabase.close(); }
  console.log(failures ? `\n${failures} failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
