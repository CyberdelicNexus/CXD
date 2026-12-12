/**
 * POST /api/nexus/team-tasks/<card id> — Mission Control changes a card of a team canvas
 * (platform D362 step 6), server to server.
 *
 * Same auth, kill switch and rate limit as /api/nexus/team-projects: Bearer NEXUS_BRIDGE_TOKEN
 * (or _PREVIOUS), 404 while it is unset. Body `{project, by?, status?, priority?, dueDate?}`.
 * The change goes through the canvas's own document (applyTaskWriteback), so live collaborators
 * see it at once. A card that is not there answers 404 with `x-nexus-reason: card`. Never log the
 * token, the ids or the body.
 */

import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/supabase/admin';
import { verifyNexusBridgeToken } from '@/lib/nexus/config';
import { checkNexusRateLimit } from '@/lib/nexus/nexus-rate-limit';
import { checkboxTarget, fitsCheckbox, parseCardChange } from '@/lib/nexus/mission-control';
import { applyTaskWriteback } from '@/lib/bridge/apply-task-writeback';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BODY = 4096;

function json(body: unknown, status = 200, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
}

export async function POST(request: Request, { params }: { params: { cardId: string } }) {
  if (!process.env.NEXUS_BRIDGE_TOKEN) return json({}, 404);

  const auth = verifyNexusBridgeToken(request.headers.get('authorization'));
  if (!auth.ok) return json({}, auth.reason === 'not_configured' ? 404 : 401);

  const limit = await checkNexusRateLimit(auth.token);
  if (!limit.allowed) {
    const retry = Math.max(1, Math.ceil((limit.retryAfterMs ?? 60_000) / 1000));
    return json({}, 429, { 'Retry-After': String(retry) });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({}, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'body' }, 400);
  }
  const change = parseCardChange(params.cardId, body);
  if (!change.ok) return json({ error: change.error }, 400);

  try {
    const admin = getSupabaseAdmin();
    const { data: project, error } = await admin.from('cxd_projects').select('id').eq('id', change.project).maybeSingle();
    if (error) return json({}, 502);
    if (!project) return json({}, 404);

    let result = await applyTaskWriteback({ projectId: change.project, elementId: change.card, taskKey: null, patch: change.patch });
    if (result.outcome === 'not_found') {
      const line = checkboxTarget(change.card);
      if (line) {
        if (!fitsCheckbox(change.patch)) return json({ error: 'checkbox' }, 400);
        result = await applyTaskWriteback({ projectId: change.project, elementId: line.elementId, taskKey: line.taskKey, patch: change.patch });
      }
    }
    if (result.outcome === 'applied') return json({ ok: true, updatedAt: result.newUpdatedAt });
    if (result.outcome === 'not_found') return json({}, 404, { 'x-nexus-reason': 'card' });
    if (result.outcome === 'rejected') return json({}, 409);
    return json({}, 502);
  } catch {
    return json({}, 502);
  }
}
