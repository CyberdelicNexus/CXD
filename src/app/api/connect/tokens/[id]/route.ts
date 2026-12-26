import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { createClient } from '@/supabase/server';
import { getSupabaseAdmin } from '@/supabase/admin';
import { isUuid, notFoundResponse } from '@/lib/admin/http';
import { canUseConnect, isConnectEnabled } from '@/lib/connect/config';

export const dynamic = 'force-dynamic';

/** Stops a key from working. The row stays, so its last use can still be looked up. */
export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  if (!isConnectEnabled() || !isUuid(params.id)) return notFoundResponse();
  const { data: { user }, error: authError } = await (await createClient()).auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!canUseConnect(user.id)) return notFoundResponse();

  const { data, error } = await getSupabaseAdmin().from('connect_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', params.id).eq('user_id', user.id).is('revoked_at', null)
    .select('id').maybeSingle();
  if (error) {
    Sentry.captureException(new Error(`connect key removal failed: ${error.message}`), { tags: { route: 'connect-tokens' } });
    return NextResponse.json({ error: 'The key was not removed. Try again.' }, { status: 500 });
  }
  return data ? NextResponse.json({ ok: true }) : notFoundResponse();
}
