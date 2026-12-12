/**
 * Server side of the Plan tab's Mission Control panel (platform D362 step 6): who may see it, and
 * the calls to the platform. The browser never holds the credential; these run behind the Canvas
 * session. Never log the credential, the ids or the words.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/supabase/server';
import { getSupabaseAdmin } from '@/supabase/admin';
import { getTeamTasksConfig } from './config';
import { isUuid } from './handoff';
import { getLinkedMemberId, userCanOpenProject } from './server';

const TIMEOUT_MS = 4000;

export type McGate =
  | { ok: true; admin: SupabaseClient; userId: string; config: { base: string; credential: string } }
  | { ok: false; status: number };

/** Configured, signed in, a uuid project the user can open. Off (404) while the env is unset. */
export async function gateMissionControl(projectId: string): Promise<McGate> {
  const config = getTeamTasksConfig();
  if (!config) return { ok: false, status: 404 };
  if (!isUuid(projectId)) return { ok: false, status: 404 };
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { ok: false, status: 401 };
  const admin = getSupabaseAdmin();
  if (!(await userCanOpenProject(admin, user.id, projectId))) return { ok: false, status: 404 };
  return { ok: true, admin, userId: user.id, config };
}

export function linkedMember(admin: SupabaseClient, userId: string): Promise<string | null> {
  return getLinkedMemberId(admin, userId);
}

/** One call to the platform. null when it does not answer in time. */
export async function callPlatform(
  config: { base: string; credential: string },
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown },
): Promise<{ status: number; body: unknown } | null> {
  try {
    const response = await fetch(`${config.base}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${config.credential}`,
        Accept: 'application/json',
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.json().catch(() => null);
    return { status: response.status, body };
  } catch {
    return null;
  }
}

/** A same-site JSON request: the Origin, when the browser sends one, is this site. */
export function isSameSiteJson(request: Request): boolean {
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}
