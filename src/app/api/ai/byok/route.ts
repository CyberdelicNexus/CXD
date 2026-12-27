import { NextResponse } from 'next/server';
import { createClient } from '@/supabase/server';
import { encryptAPIKey } from '@/lib/encryption';
import { canBringOwnKeys } from '@/lib/ai-credit-config';

export const dynamic = 'force-dynamic';

/**
 * The services a user can bring a key for, and how to ask each one whether a
 * key works without spending anything on it.
 */
const PROVIDERS = {
  anthropic: {
    name: 'Anthropic',
    rejects: (status: number) => status === 401 || status === 403,
    check: (key: string) => fetch('https://api.anthropic.com/v1/models?limit=1', {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    }),
  },
  google: {
    name: 'Google',
    // Google answers a wrong key with a 400.
    rejects: (status: number) => status === 400 || status === 401 || status === 403,
    check: (key: string) => fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    }),
  },
  openai: {
    name: 'OpenAI',
    rejects: (status: number) => status === 401 || status === 403,
    check: (key: string) => fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    }),
  },
} as const;
type Provider = keyof typeof PROVIDERS;
const isProvider = (value: unknown): value is Provider => typeof value === 'string' && Object.hasOwn(PROVIDERS, value);

const reply = (status: number, error: string) => NextResponse.json({ error }, { status });

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: subscription } = await supabase
    .from('subscriptions').select('plan_id').eq('user_id', user.id).single();
  return { supabase, userId: user.id, allowed: canBringOwnKeys(subscription?.plan_id || 'free') };
}

/** GET: which keys are saved. Never returns a key, encrypted or not. */
export async function GET() {
  const session = await signedIn();
  if (!session) return reply(401, 'Unauthorized');
  if (!session.allowed) return NextResponse.json({ allowed: false, keys: [] });

  const { data, error } = await session.supabase
    .from('user_api_keys').select('provider, is_active, updated_at').eq('user_id', session.userId);
  if (error) {
    console.error('[own keys] list failed', error);
    return reply(500, 'Your saved keys could not be loaded.');
  }
  return NextResponse.json({ allowed: true, keys: data ?? [] });
}

/** POST { provider, apiKey }: check a key with its service, then save it encrypted. */
export async function POST(request: Request) {
  const session = await signedIn();
  if (!session) return reply(401, 'Unauthorized');
  if (!session.allowed) return reply(403, 'Using your own key is part of the Pro and Lifetime plans.');

  const body = await request.json().catch(() => null) as { provider?: unknown; apiKey?: unknown } | null;
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  if (!isProvider(body?.provider) || !apiKey || apiKey.length > 400 || /\s/.test(apiKey)) {
    return reply(400, 'Paste the whole key, without spaces.');
  }
  const provider = PROVIDERS[body.provider];

  let check: Response;
  try {
    check = await provider.check(apiKey);
  } catch {
    return reply(502, `${provider.name} could not be reached to check the key. Try again in a moment.`);
  }
  if (provider.rejects(check.status)) {
    return reply(400, `${provider.name} didn't accept this key. Check that you copied all of it and that it is still active.`);
  }
  if (!check.ok) return reply(502, `${provider.name} could not check the key right now. Try again in a moment.`);

  let encrypted: string;
  try {
    encrypted = encryptAPIKey(apiKey);
  } catch {
    return reply(500, 'The key could not be saved.');
  }
  const { error } = await session.supabase.from('user_api_keys').upsert(
    { user_id: session.userId, provider: body.provider, encrypted_key: encrypted, is_active: true },
    { onConflict: 'user_id,provider' },
  );
  if (error) {
    console.error('[own keys] save failed', error);
    return reply(500, 'The key could not be saved.');
  }
  return NextResponse.json({ success: true });
}

/** PATCH { provider, isActive }: pause or resume a saved key. */
export async function PATCH(request: Request) {
  const session = await signedIn();
  if (!session) return reply(401, 'Unauthorized');
  const body = await request.json().catch(() => null) as { provider?: unknown; isActive?: unknown } | null;
  if (!isProvider(body?.provider) || typeof body.isActive !== 'boolean') return reply(400, 'Missing provider or isActive.');

  const { error } = await session.supabase
    .from('user_api_keys').update({ is_active: body.isActive })
    .eq('user_id', session.userId).eq('provider', body.provider);
  if (error) {
    console.error('[own keys] update failed', error);
    return reply(500, 'The key could not be changed.');
  }
  return NextResponse.json({ success: true });
}

/** DELETE ?provider=: remove a saved key for good. */
export async function DELETE(request: Request) {
  const session = await signedIn();
  if (!session) return reply(401, 'Unauthorized');
  const provider = new URL(request.url).searchParams.get('provider');
  if (!isProvider(provider)) return reply(400, 'Missing provider.');

  const { error } = await session.supabase
    .from('user_api_keys').delete().eq('user_id', session.userId).eq('provider', provider);
  if (error) {
    console.error('[own keys] delete failed', error);
    return reply(500, 'The key could not be removed.');
  }
  return NextResponse.json({ success: true });
}
