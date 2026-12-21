-- Personal API tokens for the /api/mcp endpoint (Claude Duet and other MCP clients).
-- Only a SHA-256 hash is stored; the plaintext is shown once at creation.
create table api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  token_hash text not null unique,
  last4 text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_tokens_user_idx on api_tokens(user_id);

alter table api_tokens enable row level security;
-- Owners manage their own tokens. The MCP route looks tokens up with the service role.
create policy api_tokens_select on api_tokens for select to authenticated using (user_id = auth.uid());
create policy api_tokens_insert on api_tokens for insert to authenticated with check (user_id = auth.uid());
create policy api_tokens_update on api_tokens for update to authenticated using (user_id = auth.uid());
create policy api_tokens_delete on api_tokens for delete to authenticated using (user_id = auth.uid());
