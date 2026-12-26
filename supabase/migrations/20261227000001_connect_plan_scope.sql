-- CXD Connect: a second kind of key, which may also keep the Plan tab up to date.
-- Existing keys stay read-only.

ALTER TABLE public.connect_tokens DROP CONSTRAINT IF EXISTS connect_tokens_scope_check;
ALTER TABLE public.connect_tokens
  ADD CONSTRAINT connect_tokens_scope_check CHECK (scope IN ('read', 'plan'));
