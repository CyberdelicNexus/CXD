/** Access keys for CXD Connect: how they are made, stored and judged. No I/O here. */
import { createHash, randomBytes } from 'crypto';
import { z } from 'zod';

export const TOKEN_MARK = 'cxd_';
export const MAX_ACTIVE_TOKENS = 10;
export const EXPIRY_DAYS = [30, 90, 365] as const;

export interface ConnectTokenRow {
  id: string;
  user_id: string;
  scope: string;
  project_ids: string[] | null;
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export const createTokenSchema = z.object({
  name: z.string().trim().min(1).max(60),
  projectIds: z.array(z.uuid()).min(1).max(50).nullable(),
  canPlan: z.boolean().default(false),
  expiresInDays: z.union([z.literal(30), z.literal(90), z.literal(365)]),
});

/** 256 random bits. The mark makes a leaked key recognisable to secret scanners. */
export function generateToken(): string {
  return TOKEN_MARK + randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function tokenPrefix(token: string): string {
  return token.slice(0, TOKEN_MARK.length + 4);
}

/** The key from an Authorization header, or null when it is not shaped like one of ours. */
export function parseBearer(header: string | null): string | null {
  const match = /^Bearer +(cxd_[A-Za-z0-9_-]{43})$/i.exec(header?.trim() ?? '');
  return match ? match[1] : null;
}

/** Anything unreadable counts as unusable. */
export function isTokenUsable(row: ConnectTokenRow, now: Date): boolean {
  if (row.revoked_at) return false;
  const expires = Date.parse(row.expires_at);
  return Number.isFinite(expires) && expires > now.getTime() && (row.scope === 'read' || row.scope === 'plan');
}
