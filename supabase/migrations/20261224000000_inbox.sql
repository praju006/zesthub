create table public.zest_inbox (
 id uuid primary key default gen_random_uuid(),
 fingerprint text unique not null, sender text not null, address text not null,
 subject text not null, body text not null, received_at timestamptz not null default now(),
 archived boolean not null default false, seen boolean not null default false,
 starred boolean not null default false, origin text not null
);
create index zest_inbox_recent on public.zest_inbox(received_at desc);
alter table public.zest_inbox enable row level security;
revoke all on public.zest_inbox from anon, authenticated;
grant select,insert,update on public.zest_inbox to service_role;