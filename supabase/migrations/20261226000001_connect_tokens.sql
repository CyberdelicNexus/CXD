-- CXD Connect: access keys that let a member's own AI agent read their projects.
--
-- Only the SHA-256 of a key is stored. The key itself is shown once, when it is
-- created. Service-role only, like nexus_links: RLS is on with no policies and
-- anon/authenticated have no privileges, so the browser reaches this table only
-- through /api/connect/tokens.

CREATE TABLE IF NOT EXISTS public.connect_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  -- First characters of the key, so its owner can tell keys apart.
  token_prefix text NOT NULL,
  scope text NOT NULL DEFAULT 'read' CHECK (scope IN ('read')),
  -- NULL means every project the member can open, now or later.
  project_ids uuid[] NULL CHECK (project_ids IS NULL OR cardinality(project_ids) BETWEEN 1 AND 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_used_at timestamptz NULL,
  revoked_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_connect_tokens_user
  ON public.connect_tokens (user_id, created_at DESC);

ALTER TABLE public.connect_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.connect_tokens FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.connect_tokens TO service_role;
