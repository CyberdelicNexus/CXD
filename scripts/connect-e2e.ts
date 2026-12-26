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
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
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
const ANA = id(1), BEN = id(2), MINE = id(11), SECOND = id(12), SHARED = id(13), PRIVATE = id(14), HUGE = id(15);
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
  connect_tokens: [],
};
const seen = { projectWrites: 0, bodies: [] as string[] };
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
      if (table === 'cxd_projects') seen.projectWrites++;
      const body = JSON.parse(raw || '{}');
      if (req.method === 'POST') { rows = [{ id: id(100 + db[table].length), scope: 'read', created_at: new Date().toISOString(), last_used_at: null, revoked_at: null, ...body }]; db[table].push(rows[0]); }
      else if (req.method === 'PATCH') rows.forEach((r) => Object.assign(r, body));
    }
    const columns = url.searchParams.get('select')?.split(',').map((s) => s.trim());
    if (columns && columns[0] !== '*') rows = rows.map((r) => Object.fromEntries(columns.map((c) => [c, r[c] ?? null])));
    if (req.headers.accept?.includes('pgrst.object')) return rows.length === 1 ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'not one row', details: `The result contains ${rows.length} rows` });
    return send(200, rows);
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
const newKey = (user: string, projectIds: string[] | null) =>
  web('/api/connect/tokens', user, { method: 'POST', body: JSON.stringify({ name: 'Test', projectIds, expiresInDays: 30 }) });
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
      console.log(JSON.stringify({ app: APP, key: (await (await newKey(ANA, null)).json()).token, cookie: cookieFor(ANA) }));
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
    check(tools.map((t) => t.name).sort().join() === 'get_design,get_project_overview,list_projects' && tools.every((t) => t.annotations?.readOnlyHint), 'three tools, all marked read-only');
    const names = (await tool(ana, 'list_projects')).json.projects.map((p: Row) => p.name).sort().join();
    check(names === 'Huge,Murmuration,Second,Shared with Ana', `lists own and shared projects only (${names})`);
    const overview = (await tool(ana, 'get_project_overview', { project_id: MINE })).json;
    check(overview.stages.length === 5 && overview.totalMinutes === 8 && overview.limits.exitAlwaysReachable, 'overview shows five stages, eight minutes and the safety limits');
    const stages = (await tool(ana, 'get_design', { project_id: MINE, part: 'stages' })).json;
    check(stages.items[3].parameters.colourFar === '#B45CFF' && stages.next === null, 'stages carry the numbers and colours from the canvas');
    check((await tool(ana, 'get_design', { project_id: SHARED, part: 'canvas' })).text.includes('shared text'), 'a shared project can be read');
    let start: number | null = 0, pages = 0; const items: string[] = [];
    while (start !== null) { const r: any = (await tool(ana, 'get_design', { project_id: HUGE, part: 'canvas', start })).json; items.push(...r.items.map((i: Row) => i.label)); start = r.next; pages++; }
    check(pages > 1 && items.length === 400 && new Set(items).size === 400, `a large canvas arrives in ${pages} pages, nothing lost or repeated`);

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
    const codes = await Promise.all(Array.from({ length: 230 }, () => ping({ Authorization: `Bearer ${last}` }).then((r) => r.status)));
    check(codes.includes(429) && codes.filter((c) => c === 200).length === 200, 'too many requests are slowed down');
    for (let i = 0; i < 12; i++) await newKey(ANA, null);
    check((await newKey(ANA, null)).status === 409, 'ten keys at most');
    check(seen.projectWrites === 0, 'no project was ever written to');
    check(!app.log().includes(token) && !app.log().includes(last), 'no key appears in the server log');
  } finally { await app.stop(); supabase.close(); }
  console.log(failures ? `\n${failures} failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
