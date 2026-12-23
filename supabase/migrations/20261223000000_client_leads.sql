create table public.client_leads (
 id uuid primary key default gen_random_uuid(),
 title text not null, contact text not null default '', email text not null default '', source text not null default '', notes text not null default '',
 stage text not null default 'New', instruction text not null default '', draft text not null default '',
 follow_up date, history jsonb not null default '[]', version integer not null default 1,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index lead_source_unique on public.client_leads (source) where source <> '';
create index lead_recent on public.client_leads(updated_at desc);
create table public.lead_connections (token_id uuid primary key references public.api_tokens(id) on delete cascade, owner_id uuid not null references auth.users(id), enabled_at timestamptz not null default now());
alter table public.client_leads enable row level security;
alter table public.lead_connections enable row level security;
revoke all on public.client_leads, public.lead_connections from anon, authenticated;
grant select,insert,update on public.client_leads to service_role;
grant select,insert,delete on public.lead_connections to service_role;
