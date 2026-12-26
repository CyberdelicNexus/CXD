import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { createClient } from '@/supabase/server';
import { getSupabaseAdmin } from '@/supabase/admin';
import { notFoundResponse, parseBody } from '@/lib/admin/http';
import { isBanned } from '@/lib/admin/permissions';
import { resolveCanvasAccess } from '@/lib/canvas-permissions';
import { canUseConnect, isConnectEnabled } from '@/lib/connect/config';
import { createTokenSchema, generateToken, hashToken, MAX_ACTIVE_TOKENS, tokenPrefix } from '@/lib/connect/tokens';

export const dynamic = 'force-dynamic';

// Never select token_hash: nothing outside connect-auth needs it.
const VISIBLE = 'id, name, token_prefix, scope, project_ids, created_at, expires_at, last_used_at';
const failed = (e: { message: string }, action: string) => {
  Sentry.captureException(new Error(`connect key ${action} failed: ${e.message}`), { tags: { route: 'connect-tokens' } });
  return NextResponse.json({ error: 'Something went wrong. Try again in a moment.' }, { status: 500 });
};

async function member() {
  if (!isConnectEnabled()) return { response: notFoundResponse() };
  const { data: { user }, error } = await (await createClient()).auth.getUser();
  if (error || !user || isBanned(user.banned_until, new Date())) {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  if (!canUseConnect(user.id)) return { response: notFoundResponse() };
  return { user };
}

const activeFor = (userId: string) => getSupabaseAdmin().from('connect_tokens').select(VISIBLE)
  .eq('user_id', userId).is('revoked_at', null).gt('expires_at', new Date().toISOString())
  .order('created_at', { ascending: false });

/** The member's working keys. The keys themselves are never returned again. */
export async function GET() {
  const { user, response } = await member();
  if (!user) return response;
  const { data, error } = await activeFor(user.id);
  if (error) return failed(error, 'list');
  return NextResponse.json({ tokens: data }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Creates a key and returns it, once. */
export async function POST(request: Request) {
  const { user, response } = await member();
  if (!user) return response;
  const body = await parseBody(request, createTokenSchema);
  if (!body.ok) return body.response;
  const { name, expiresInDays, canPlan } = body.data;
  const projectIds = body.data.projectIds && Array.from(new Set(body.data.projectIds.map((id) => id.toLowerCase())));

  const supabase = getSupabaseAdmin();
  const active = await activeFor(user.id);
  if (active.error) return failed(active.error, 'count');
  if (active.data.length >= MAX_ACTIVE_TOKENS) {
    return NextResponse.json({ error: `You already have ${MAX_ACTIVE_TOKENS} keys. Remove one first.` }, { status: 409 });
  }
  if (projectIds) {
    const access = await Promise.all(projectIds.map((canvasId) => resolveCanvasAccess({ supabase, canvasId, viewerUserId: user.id })));
    if (access.some((a) => !a.canView)) {
      return NextResponse.json({ error: 'One of those projects is not open to you.' }, { status: 403 });
    }
  }

  const token = generateToken();
  const { data, error } = await supabase.from('connect_tokens').insert({
    user_id: user.id, name, token_hash: hashToken(token), token_prefix: tokenPrefix(token), project_ids: projectIds, scope: canPlan ? 'plan' : 'read',
    expires_at: new Date(Date.now() + expiresInDays * 86_400_000).toISOString(),
  }).select(VISIBLE).single();
  if (error) return failed(error, 'create');
  return NextResponse.json({ token, details: data }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
