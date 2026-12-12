/**
 * GET /api/nexus/mission-control/<project id> — the Mission Control tasks of the Nexus team
 * project that links this canvas (platform D362 step 6), for the Plan tab. Signed in, and only
 * for someone who can open the canvas. 404 when the bridge is off or no team project links it;
 * the Plan tab then shows no Mission Control view.
 */

import { NextResponse } from 'next/server';
import { callPlatform, gateMissionControl } from '@/lib/nexus/mission-control-server';
import { parseMcBoard } from '@/lib/nexus/mission-control';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(_request: Request, { params }: { params: { projectId: string } }) {
  const gate = await gateMissionControl(params.projectId);
  if (!gate.ok) return json({}, gate.status);

  const answer = await callPlatform(gate.config, `?project=${encodeURIComponent(params.projectId.toLowerCase())}`, { method: 'GET' });
  if (!answer) return json({ error: 'down' }, 502);
  if (answer.status === 404) return json({}, 404);
  if (answer.status !== 200) return json({ error: 'down' }, 502);
  const board = parseMcBoard(answer.body);
  return board ? json(board) : json({ error: 'down' }, 502);
}
