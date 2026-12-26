import * as Sentry from '@sentry/nextjs';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { getSupabaseAdmin } from '@/supabase/admin';
import { checkBridgeRateLimit } from '@/lib/bridge/bridge-rate-limit';
import { canUseConnect, isConnectEnabled } from '@/lib/connect/config';
import { authenticateConnect, type ConnectPrincipal } from '@/lib/connect/connect-auth';
import { buildConnectServer } from '@/lib/connect/mcp-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const mcp = createMcpHandler(({ authInfo }) => {
  const principal = authInfo?.extra?.principal as ConnectPrincipal | undefined;
  // Unreachable through serve(), and it must stay that way.
  if (!principal) throw new Error('MCP request without a principal');
  return buildConnectServer({ supabase: getSupabaseAdmin(), principal });
}, {
  responseMode: 'json',
  maxRequestBodySize: 64 * 1024,
  onerror: (error) => Sentry.captureException(error, { tags: { route: 'connect-mcp' } }),
});

const refuse = (status: number, error: string, headers?: Record<string, string>) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/**
 * The CXD MCP server. No cookies are read: the only way in is an access key in
 * the Authorization header, so another website cannot act as a signed-in member.
 */
async function serve(request: Request): Promise<Response> {
  if (!isConnectEnabled()) return refuse(404, 'Not found');
  const auth = await authenticateConnect(getSupabaseAdmin(), request.headers.get('authorization'));
  if (!auth.ok) {
    return auth.status === 503
      ? refuse(503, 'CXD could not check the key just now. Try again in a moment.')
      : refuse(401, 'This CXD access key is missing, expired or no longer valid. Create one in CXD under Settings, Connect.', { 'WWW-Authenticate': 'Bearer realm="cxd"' });
  }
  const { principal } = auth;
  // Taking an account off the list also stops the keys it already has.
  if (!canUseConnect(principal.userId)) return refuse(404, 'Not found');
  const limit = await checkBridgeRateLimit(`connect:${principal.tokenId}`);
  if (!limit.allowed) {
    return refuse(429, 'Too many requests. Wait a moment.', { 'Retry-After': String(Math.ceil((limit.retryAfterMs ?? 60_000) / 1000)) });
  }
  const response = await mcp.fetch(request, {
    authInfo: { token: 'redacted', clientId: principal.tokenId, scopes: ['read'], extra: { principal } },
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export { serve as GET, serve as POST, serve as DELETE };
