/**
 * POST /api/nexus/mission-control/<project id>/<task id> — edit one Mission Control task from the
 * Plan tab (platform D362 step 6): title, status, priority, owner, start or due day. Signed in,
 * able to open the canvas, and linked to a Nexus profile (the edit is made in that name; the
 * platform checks it is on the team). The task stays in Mission Control.
 */

import { NextResponse } from 'next/server';
import { callPlatform, gateMissionControl, isSameSiteJson, linkedMember } from '@/lib/nexus/mission-control-server';
import { parseMcEdit, parseMcTask } from '@/lib/nexus/mission-control';
import { isUuid } from '@/lib/nexus/handoff';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BODY = 2048;

function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request, { params }: { params: { projectId: string; taskId: string } }) {
  if (!isSameSiteJson(request)) return json({ error: 'origin' }, 403);
  const gate = await gateMissionControl(params.projectId);
  if (!gate.ok) return json({}, gate.status);
  if (!isUuid(params.taskId)) return json({}, 404);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: 'body' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'body' }, 400);
  }
  const edit = parseMcEdit(body);
  if (!edit.ok) return json({ error: edit.error }, 400);

  const by = await linkedMember(gate.admin, gate.userId);
  if (!by) return json({ error: 'link' }, 403);

  const answer = await callPlatform(gate.config, `/${params.taskId.toLowerCase()}`, {
    method: 'POST',
    body: { project: params.projectId.toLowerCase(), by, ...edit.fields },
  });
  if (!answer) return json({ error: 'down' }, 502);
  if (answer.status === 200) {
    const task = parseMcTask(answer.body);
    return task ? json({ ok: true, task }) : json({ error: 'down' }, 502);
  }
  if (answer.status === 403) return json({ error: 'team' }, 403);
  if (answer.status === 404) return json({ error: 'missing' }, 404);
  if (answer.status === 400) {
    const reason = (answer.body as { error?: unknown } | null)?.error;
    return json({ error: typeof reason === 'string' ? reason.slice(0, 20) : 'refused' }, 400);
  }
  return json({ error: 'down' }, 502);
}
