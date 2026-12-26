/**
 * Turns a key into the member it belongs to. Every request goes through here and
 * then through openProject (service.ts), so revoking a key, suspending an
 * account or removing a collaborator takes effect on the next call.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isBanned } from '@/lib/admin/permissions';
import { hashToken, isTokenUsable, parseBearer, type ConnectTokenRow } from './tokens';

export interface ConnectPrincipal {
  tokenId: string;
  userId: string;
  /** null: every project the member can open. */
  projectIds: string[] | null;
  /** May add and move tasks in the Plan tab. */
  canPlan: boolean;
}

export type ConnectAuth =
  | { ok: true; principal: ConnectPrincipal }
  | { ok: false; status: 401 | 503 };

const TOUCH_EVERY_MS = 60_000;

export async function authenticateConnect(
  supabase: SupabaseClient, authorization: string | null, now = new Date(),
): Promise<ConnectAuth> {
  const token = parseBearer(authorization);
  if (!token) return { ok: false, status: 401 };

  const { data, error } = await supabase
    .from('connect_tokens')
    .select('id, user_id, scope, project_ids, expires_at, last_used_at, revoked_at')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (error) {
    console.error('[connect] key lookup failed:', error.message);
    return { ok: false, status: 503 };
  }
  const row = data as ConnectTokenRow | null;
  if (!row || !isTokenUsable(row, now)) return { ok: false, status: 401 };

  // A key must not outlive its owner's access.
  const { data: owner, error: ownerError } = await supabase.auth.admin.getUserById(row.user_id);
  if (ownerError || !owner?.user) return { ok: false, status: ownerError && ownerError.status !== 404 ? 503 : 401 };
  if (isBanned(owner.user.banned_until, now)) return { ok: false, status: 401 };

  if (!row.last_used_at || now.getTime() - Date.parse(row.last_used_at) > TOUCH_EVERY_MS) {
    const { error: touchError } = await supabase
      .from('connect_tokens').update({ last_used_at: now.toISOString() }).eq('id', row.id);
    if (touchError) console.warn('[connect] last use not recorded:', touchError.message);
  }
  return { ok: true, principal: { tokenId: row.id, userId: row.user_id, projectIds: row.project_ids, canPlan: row.scope === 'plan' } };
}
