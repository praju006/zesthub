-- =====================================================================
-- ZestHub — Zest Sketchpad internal workspace
-- Full schema: auth profiles, chat, ideas, projects, hackathons,
-- 3D studio, game dev, whiteboard, notifications, activity, ZestBot.
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- =====================================================================

-- ---------- ENUMS ----------------------------------------------------
create type app_role         as enum ('admin', 'member', 'guest');
create type idea_status      as enum ('raw', 'exploring', 'validated', 'building', 'shelved');
create type effort_size      as enum ('S', 'M', 'L');
create type project_status   as enum ('planning', 'in_progress', 'in_review', 'delivered', 'on_hold');
create type project_category as enum ('web', '3d', 'game', 'ai', 'design', 'other');
create type task_status      as enum ('todo', 'in_progress', 'review', 'done');
create type task_priority    as enum ('low', 'medium', 'high', 'urgent');
create type channel_kind     as enum ('public', 'private', 'dm', 'project');
create type asset_status     as enum ('wip', 'review', 'approved');
create type game_stage       as enum ('concept', 'prototype', 'alpha', 'beta', 'released');
create type bug_severity     as enum ('low', 'medium', 'high', 'critical');
create type bug_status       as enum ('open', 'in_progress', 'fixed', 'wont_fix');
create type hackathon_mode   as enum ('online', 'offline', 'hybrid');
create type comment_entity   as enum ('idea', 'project', 'hackathon', 'asset', 'game');

-- ---------- GENERIC HELPERS -----------------------------------------
create function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- PROFILES / ACCESS CONTROL --------------------------------
create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  full_name    text,
  avatar_url   text,
  role         app_role not null default 'member',
  team_role    text,                              -- Developer, 3D Artist, ...
  skills       text[] not null default '{}',
  bio          text,
  approved     boolean not null default false,    -- gate: admin approves unknown signups
  onboarded    boolean not null default false,
  last_seen_at timestamptz,
  created_at   timestamptz not null default now()
);

create table invites (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  role        app_role not null default 'member',
  invited_by  uuid references profiles(id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);
create unique index invites_email_open on invites (lower(email)) where accepted_at is null;

create table allowed_domains (
  domain     text primary key,                    -- e.g. zestsketchpad.in
  created_at timestamptz not null default now()
);

create function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved from profiles where id = auth.uid()), false)
$$;

create function can_write() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and role <> 'guest' from profiles where id = auth.uid()), false)
$$;

create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and role = 'admin' from profiles where id = auth.uid()), false)
$$;

-- New auth user -> profile. First user = admin. Invited emails and allowed
-- domains are auto-approved. Everyone else waits for admin approval.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv   invites%rowtype;
  r     app_role := 'member';
  ok    boolean  := false;
begin
  if not exists (select 1 from profiles) then
    r := 'admin'; ok := true;
  else
    select * into inv from invites
      where lower(email) = lower(new.email) and accepted_at is null limit 1;
    if found then
      r := inv.role; ok := true;
      update invites set accepted_at = now() where id = inv.id;
    elsif exists (select 1 from allowed_domains
                  where domain = lower(split_part(new.email, '@', 2))) then
      ok := true;
    end if;
  end if;

  insert into profiles (id, email, full_name, avatar_url, role, approved)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name',
             new.raw_user_meta_data->>'name',
             split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url',
             new.raw_user_meta_data->>'picture'),
    r, ok
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Non-admins can never change their own role / approval / email.
create function protect_profile_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() then
    new.role     := old.role;
    new.approved := old.approved;
    new.email    := old.email;
  end if;
  return new;
end $$;

create trigger profiles_protect
  before update on profiles
  for each row execute function protect_profile_columns();

-- ---------- HACKATHONS ----------------------------------------------
create table hackathons (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null,
  organizer             text,
  description           text,
  mode                  hackathon_mode not null default 'online',
  location              text,
  theme                 text,
  prize_pool            text,
  starts_at             timestamptz,
  ends_at               timestamptz,
  registration_deadline timestamptz,
  url                   text,
  banner_url            text,
  checklist             jsonb not null default '[]',   -- [{id,text,done}]
  schedule              jsonb not null default '[]',   -- [{time,title}]
  resources             jsonb not null default '[]',   -- [{title,url}]
  submission_url        text,
  result                text,
  learnings             text,
  created_by            uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at            timestamptz not null default now()
);

create table hackathon_participants (
  hackathon_id uuid not null references hackathons(id) on delete cascade,
  user_id      uuid not null references profiles(id) on delete cascade,
  looking_for  text,                                   -- open roles they want
  joined_at    timestamptz not null default now(),
  primary key (hackathon_id, user_id)
);

-- ---------- IDEAS ----------------------------------------------------
create table ideas (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  pitch        text,
  problem      text,
  solution     text,
  target_users text,
  tech_needed  text,
  effort       effort_size,
  status       idea_status not null default 'raw',
  tags         text[] not null default '{}',
  pros         text[] not null default '{}',
  cons         text[] not null default '{}',
  hackathon_id uuid references hackathons(id) on delete set null,
  project_id   uuid,                                   -- FK added after projects
  author_id    uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index ideas_status_idx on ideas (status);

create table idea_votes (
  idea_id    uuid not null references ideas(id) on delete cascade,
  user_id    uuid not null default auth.uid() references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);

-- ---------- PROJECTS -------------------------------------------------
create table projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  client      text,                                    -- null = internal
  category    project_category not null default 'web',
  status      project_status   not null default 'planning',
  start_date  date,
  deadline    date,
  tech_stack  text[] not null default '{}',
  links       jsonb not null default '{}',             -- {repo, figma, staging, ...}
  idea_id     uuid references ideas(id) on delete set null,
  owner_id    uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table ideas add constraint ideas_project_fk
  foreign key (project_id) references projects(id) on delete set null;

create table project_members (
  project_id uuid not null references projects(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  role       text not null default 'member',
  primary key (project_id, user_id)
);

-- ---------- GAME DEV -------------------------------------------------
create table games (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  engine      text,                                    -- Unity, Unreal, Godot, Roblox, Web
  genre       text,
  stage       game_stage not null default 'concept',
  platforms   text[] not null default '{}',
  cover_path  text,
  pitch       text,
  core_loop   text,
  design_doc  text not null default '',
  roadmap     jsonb not null default '[]',             -- [{title,date,done}]
  project_id  uuid references projects(id) on delete set null,
  owner_id    uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table game_builds (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references games(id) on delete cascade,
  version     text not null,
  file_path   text not null,
  file_size   bigint,
  notes       text,
  uploaded_by uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table playtest_feedback (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references games(id) on delete cascade,
  build_id   uuid references game_builds(id) on delete set null,
  rating     int check (rating between 1 and 5),
  kind       text not null default 'other' check (kind in ('bug','feature','praise','balance','other')),
  body       text not null,
  author_id  uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table bugs (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references games(id) on delete cascade,
  title       text not null,
  description text,
  severity    bug_severity not null default 'medium',
  status      bug_status   not null default 'open',
  assignee_id uuid references profiles(id) on delete set null,
  reporter_id uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table game_jams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  url        text,
  theme      text,
  notes      text,
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_by uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- TASKS (projects + games) ---------------------------------
create table tasks (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid references projects(id) on delete cascade,
  game_id     uuid references games(id) on delete cascade,
  title       text not null,
  description text,
  status      task_status   not null default 'todo',
  priority    task_priority not null default 'medium',
  assignee_id uuid references profiles(id) on delete set null,
  due_date    date,
  position    double precision not null default 0,
  labels      text[] not null default '{}',
  created_by  uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (num_nonnulls(project_id, game_id) = 1)
);
create index tasks_project_idx  on tasks (project_id, status, position);
create index tasks_game_idx     on tasks (game_id, status, position);
create index tasks_assignee_idx on tasks (assignee_id, status);

-- ---------- COMMENTS (shared by ideas/projects/hackathons/assets/games)
create table comments (
  id          uuid primary key default gen_random_uuid(),
  entity_type comment_entity not null,
  entity_id   uuid not null,
  parent_id   uuid references comments(id) on delete cascade,
  body        text not null,
  meta        jsonb not null default '{}',             -- e.g. 3D pin {x,y,z}
  author_id   uuid not null default auth.uid() references profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  edited_at   timestamptz
);
create index comments_entity_idx on comments (entity_type, entity_id, created_at);

-- ---------- 3D STUDIO ------------------------------------------------
create table assets_3d (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  description     text,
  format          text,                                -- FBX, GLB, BLEND
  poly_count      int,
  status          asset_status not null default 'wip',
  tags            text[] not null default '{}',
  thumbnail_path  text,
  current_version int not null default 1,
  project_id      uuid references projects(id) on delete set null,
  owner_id        uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table asset_versions (
  id          uuid primary key default gen_random_uuid(),
  asset_id    uuid not null references assets_3d(id) on delete cascade,
  version     int not null,
  file_path   text not null,
  file_size   bigint,
  notes       text,
  uploaded_by uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (asset_id, version)
);

create table asset_renders (
  id          uuid primary key default gen_random_uuid(),
  asset_id    uuid not null references assets_3d(id) on delete cascade,
  file_path   text not null,
  caption     text,
  uploaded_by uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Shared resource library (3D tips, HDRIs, game dev links, ...)
create table resources (
  id         uuid primary key default gen_random_uuid(),
  section    text not null default 'general' check (section in ('3d','game','general')),
  kind       text not null default 'link',             -- link, tip, addon, texture, hdri
  title      text not null,
  url        text,
  body       text,
  created_by uuid not null default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- CHAT -----------------------------------------------------
create table channels (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text unique,
  description text,
  kind        channel_kind not null default 'public',
  project_id  uuid references projects(id) on delete cascade,
  created_by  uuid default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table channel_members (
  channel_id   uuid not null references channels(id) on delete cascade,
  user_id      uuid not null references profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

create table messages (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references channels(id) on delete cascade,
  user_id     uuid not null default auth.uid() references profiles(id) on delete cascade,
  parent_id   uuid references messages(id) on delete cascade,   -- thread replies
  body        text not null default '',
  attachments jsonb not null default '[]',                      -- [{path,name,type,size}]
  mentions    uuid[] not null default '{}',
  pinned      boolean not null default false,
  edited_at   timestamptz,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index messages_channel_idx on messages (channel_id, created_at desc);
create index messages_parent_idx  on messages (parent_id);

create table message_reactions (
  message_id uuid not null references messages(id) on delete cascade,
  user_id    uuid not null default auth.uid() references profiles(id) on delete cascade,
  emoji      text not null,
  primary key (message_id, user_id, emoji)
);

create function can_access_channel(ch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and exists (
    select 1 from channels c
    where c.id = ch
      and (c.kind in ('public', 'project')
           or exists (select 1 from channel_members m
                      where m.channel_id = c.id and m.user_id = auth.uid()))
  )
$$;

-- creator is automatically a member of the channel they create
create function add_channel_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into channel_members (channel_id, user_id)
    values (new.id, new.created_by) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger channels_add_creator
  after insert on channels for each row execute function add_channel_creator();

-- every project gets its own chat channel
create function on_project_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into project_members (project_id, user_id, role)
  values (new.id, new.owner_id, 'owner') on conflict do nothing;

  insert into channels (name, slug, description, kind, project_id, created_by)
  values (
    coalesce(nullif(trim(both '-' from lower(regexp_replace(new.name, '[^a-zA-Z0-9]+', '-', 'g'))), ''), 'project'),
    'project-' || substr(new.id::text, 1, 8),
    'Discussion for ' || new.name,
    'project', new.id, new.owner_id
  );
  return new;
end $$;
create trigger projects_created
  after insert on projects for each row execute function on_project_created();

-- ---------- WHITEBOARD ------------------------------------------------
create table whiteboard_sessions (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  host_id    uuid not null default auth.uid() references profiles(id) on delete cascade,
  status     text not null default 'active' check (status in ('active', 'ended')),
  presenting boolean not null default false,
  snapshot   jsonb,                                    -- final tldraw document
  summary    text,
  project_id uuid references projects(id) on delete set null,
  idea_id    uuid references ideas(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at   timestamptz
);

-- ---------- NOTIFICATIONS / ACTIVITY ----------------------------------
create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  type       text not null,                            -- mention, task_assigned, ...
  title      text not null,
  body       text,
  href       text,
  actor_id   uuid references profiles(id) on delete set null,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, read_at, created_at desc);

create table activity_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references profiles(id) on delete set null,
  entity_type text not null,
  entity_id   uuid,
  action      text not null,                           -- created, status_changed
  title       text,
  meta        jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index activity_created_idx on activity_log (created_at desc);

-- ---------- ZESTBOT ---------------------------------------------------
create table bot_documents (
  id          uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id   uuid not null,
  channel_id  uuid,                                    -- set for chat messages (visibility)
  title       text,
  content     text not null,
  href        text,
  updated_at  timestamptz not null default now(),
  fts         tsvector generated always as (
                to_tsvector('english', coalesce(title, '') || ' ' || content)
              ) stored,
  unique (entity_type, entity_id)
);
create index bot_documents_fts_idx on bot_documents using gin (fts);

create table bot_conversations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references profiles(id) on delete cascade,
  title      text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bot_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references bot_conversations(id) on delete cascade,
  role            text not null check (role in ('user', 'assistant')),
  content         text not null,
  sources         jsonb not null default '[]',
  mode            text not null default 'chat' check (mode in ('chat', 'brainstorm')),
  feedback        smallint check (feedback in (-1, 1)),
  created_at      timestamptz not null default now()
);
create index bot_messages_conv_idx on bot_messages (conversation_id, created_at);

-- ---------- updated_at TRIGGERS --------------------------------------
create trigger ideas_touch    before update on ideas             for each row execute function touch_updated_at();
create trigger projects_touch before update on projects          for each row execute function touch_updated_at();
create trigger tasks_touch    before update on tasks             for each row execute function touch_updated_at();
create trigger assets_touch   before update on assets_3d         for each row execute function touch_updated_at();
create trigger games_touch    before update on games             for each row execute function touch_updated_at();
create trigger bugs_touch     before update on bugs              for each row execute function touch_updated_at();
create trigger botconv_touch  before update on bot_conversations for each row execute function touch_updated_at();

-- ---------- NOTIFICATION TRIGGERS ------------------------------------
create function notify_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid; cname text; who text;
begin
  if coalesce(array_length(new.mentions, 1), 0) = 0 then return new; end if;
  select name into cname from channels where id = new.channel_id;
  select coalesce(full_name, email) into who from profiles where id = new.user_id;
  foreach uid in array new.mentions loop
    if uid <> new.user_id then
      insert into notifications (user_id, type, title, body, href, actor_id)
      values (uid, 'mention', who || ' mentioned you in #' || cname,
              left(new.body, 140), '/chat/' || new.channel_id, new.user_id);
    end if;
  end loop;
  return new;
end $$;
create trigger messages_mentions
  after insert on messages for each row execute function notify_mentions();

create function notify_task_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare changed boolean := false; who text;
begin
  if new.assignee_id is null then return new; end if;
  if tg_op = 'INSERT' then
    changed := true;
  elsif old.assignee_id is distinct from new.assignee_id then
    changed := true;
  end if;
  if changed and new.assignee_id is distinct from auth.uid() then
    select coalesce(full_name, email) into who from profiles where id = auth.uid();
    insert into notifications (user_id, type, title, body, href, actor_id)
    values (new.assignee_id, 'task_assigned',
            coalesce(who, 'Someone') || ' assigned you a task', new.title,
            case when new.project_id is not null then '/projects/' || new.project_id
                 else '/game/' || new.game_id end,
            auth.uid());
  end if;
  return new;
end $$;
create trigger tasks_assignment
  after insert or update of assignee_id on tasks
  for each row execute function notify_task_assignment();

-- ---------- ACTIVITY TRIGGERS ----------------------------------------
create function log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new);
begin
  insert into activity_log (actor_id, entity_type, entity_id, action, title)
  values (auth.uid(), tg_table_name, new.id, 'created',
          coalesce(j->>'name', j->>'title', j->>'version'));
  return new;
end $$;

create function log_status_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new);
begin
  insert into activity_log (actor_id, entity_type, entity_id, action, title, meta)
  values (auth.uid(), tg_table_name, new.id, 'status_changed',
          coalesce(j->>'name', j->>'title'),
          jsonb_build_object('from', to_jsonb(old)->>'status', 'to', j->>'status'));
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['ideas','projects','hackathons','assets_3d','games','game_builds','whiteboard_sessions']
  loop
    execute format('create trigger %I after insert on %I for each row execute function log_activity()', t || '_log_created', t);
  end loop;
  foreach t in array array['ideas','projects','tasks','assets_3d','bugs']
  loop
    execute format(
      'create trigger %I after update of status on %I for each row when (old.status is distinct from new.status) execute function log_status_change()',
      t || '_log_status', t);
  end loop;
end $$;

-- ---------- ZESTBOT INDEX SYNC ---------------------------------------
create function sync_bot_document() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d_title text; d_content text; d_href text; d_channel uuid; d_skip boolean := false;
  cname text; pname text;
begin
  if tg_op = 'DELETE' then
    delete from bot_documents where entity_type = tg_table_name and entity_id = old.id;
    return old;
  end if;

  if tg_table_name = 'ideas' then
    d_title := new.title;
    d_content := concat_ws(E'\n', 'Idea: ' || new.title, 'Status: ' || new.status::text,
      'Pitch: ' || new.pitch, 'Problem: ' || new.problem, 'Solution: ' || new.solution,
      'Target users: ' || new.target_users, 'Tech needed: ' || new.tech_needed,
      'Effort: ' || new.effort::text, 'Tags: ' || array_to_string(new.tags, ', '),
      'Pros: ' || array_to_string(new.pros, '; '), 'Cons: ' || array_to_string(new.cons, '; '));
    d_href := '/ideas/' || new.id;

  elsif tg_table_name = 'projects' then
    d_title := new.name;
    d_content := concat_ws(E'\n', 'Project: ' || new.name, 'Status: ' || new.status::text,
      'Category: ' || new.category::text, 'Client: ' || coalesce(new.client, 'internal'),
      'Description: ' || new.description, 'Start: ' || new.start_date::text,
      'Deadline: ' || new.deadline::text, 'Tech stack: ' || array_to_string(new.tech_stack, ', '));
    d_href := '/projects/' || new.id;

  elsif tg_table_name = 'hackathons' then
    d_title := new.name;
    d_content := concat_ws(E'\n', 'Hackathon: ' || new.name, 'Organizer: ' || new.organizer,
      'Theme: ' || new.theme, 'Mode: ' || new.mode::text, 'Prize: ' || new.prize_pool,
      'Starts: ' || new.starts_at::text, 'Ends: ' || new.ends_at::text,
      'Registration deadline: ' || new.registration_deadline::text,
      'Description: ' || new.description, 'Result: ' || new.result, 'Learnings: ' || new.learnings);
    d_href := '/hackathons/' || new.id;

  elsif tg_table_name = 'assets_3d' then
    d_title := new.name;
    d_content := concat_ws(E'\n', '3D asset: ' || new.name, 'Status: ' || new.status::text,
      'Format: ' || new.format, 'Description: ' || new.description,
      'Tags: ' || array_to_string(new.tags, ', '));
    d_href := '/3d/' || new.id;

  elsif tg_table_name = 'games' then
    d_title := new.name;
    d_content := left(concat_ws(E'\n', 'Game: ' || new.name, 'Engine: ' || new.engine,
      'Genre: ' || new.genre, 'Stage: ' || new.stage::text, 'Pitch: ' || new.pitch,
      'Core loop: ' || new.core_loop, 'Design doc: ' || new.design_doc), 8000);
    d_href := '/game/' || new.id;

  elsif tg_table_name = 'tasks' then
    d_title := new.title;
    select name into pname from projects where id = new.project_id;
    if pname is null then select name into pname from games where id = new.game_id; end if;
    d_content := concat_ws(E'\n', 'Task: ' || new.title, 'In: ' || pname,
      'Status: ' || new.status::text, 'Priority: ' || new.priority::text,
      'Due: ' || new.due_date::text, 'Description: ' || new.description);
    d_href := case when new.project_id is not null then '/projects/' || new.project_id
                   else '/game/' || new.game_id end;

  elsif tg_table_name = 'bugs' then
    d_title := new.title;
    d_content := concat_ws(E'\n', 'Bug: ' || new.title, 'Severity: ' || new.severity::text,
      'Status: ' || new.status::text, 'Description: ' || new.description);
    d_href := '/game/' || new.game_id;

  elsif tg_table_name = 'messages' then
    if new.deleted_at is not null or length(trim(new.body)) < 3 then
      d_skip := true;
    else
      select name into cname from channels where id = new.channel_id;
      d_title := 'Message in #' || coalesce(cname, 'chat');
      d_content := new.body;
      d_href := '/chat/' || new.channel_id;
      d_channel := new.channel_id;
    end if;

  elsif tg_table_name = 'comments' then
    d_title := 'Comment on ' || new.entity_type::text;
    d_content := new.body;
    d_href := '/' || case new.entity_type::text
                       when 'idea' then 'ideas' when 'project' then 'projects'
                       when 'hackathon' then 'hackathons' when 'asset' then '3d'
                       else 'game' end || '/' || new.entity_id;
  end if;

  if d_skip then
    delete from bot_documents where entity_type = tg_table_name and entity_id = new.id;
    return new;
  end if;

  insert into bot_documents (entity_type, entity_id, channel_id, title, content, href, updated_at)
  values (tg_table_name, new.id, d_channel, d_title, left(d_content, 8000), d_href, now())
  on conflict (entity_type, entity_id) do update
    set title = excluded.title, content = excluded.content, href = excluded.href,
        channel_id = excluded.channel_id, updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['ideas','projects','hackathons','assets_3d','games','tasks','bugs','messages','comments']
  loop
    execute format(
      'create trigger %I after insert or update or delete on %I for each row execute function sync_bot_document()',
      t || '_bot_sync', t);
  end loop;
end $$;

-- ---------- VIEWS -----------------------------------------------------
create view ideas_with_votes with (security_invoker = true) as
select i.*,
  (select count(*) from idea_votes v where v.idea_id = i.id)::int as votes,
  exists (select 1 from idea_votes v where v.idea_id = i.id and v.user_id = auth.uid()) as voted,
  (select count(*) from comments c where c.entity_type = 'idea' and c.entity_id = i.id)::int as comment_count
from ideas i;

create view projects_with_progress with (security_invoker = true) as
select p.*,
  coalesce(t.total, 0)::int as total_tasks,
  coalesce(t.done, 0)::int  as done_tasks,
  case when coalesce(t.total, 0) = 0 then 0
       else round(100.0 * t.done / t.total)::int end as progress
from projects p
left join lateral (
  select count(*) as total, count(*) filter (where status = 'done') as done
  from tasks where project_id = p.id
) t on true;

create view hackathons_with_status with (security_invoker = true) as
select h.*,
  case when h.ends_at is not null and h.ends_at < now() then 'past'
       when h.starts_at is not null and h.starts_at <= now() then 'ongoing'
       else 'upcoming' end as phase,
  (select count(*) from hackathon_participants hp where hp.hackathon_id = h.id)::int as participants,
  exists (select 1 from hackathon_participants hp
          where hp.hackathon_id = h.id and hp.user_id = auth.uid()) as joined
from hackathons h;

-- ---------- RPC FUNCTIONS ---------------------------------------------
create function get_or_create_dm(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare ch uuid;
begin
  if not can_write() then raise exception 'Not allowed'; end if;
  if other = auth.uid() then raise exception 'Cannot DM yourself'; end if;
  if not exists (select 1 from profiles where id = other and approved) then
    raise exception 'User not found';
  end if;

  select c.id into ch from channels c
  where c.kind = 'dm'
    and exists (select 1 from channel_members m where m.channel_id = c.id and m.user_id = auth.uid())
    and exists (select 1 from channel_members m where m.channel_id = c.id and m.user_id = other)
  limit 1;

  if ch is null then
    insert into channels (name, kind, created_by) values ('dm', 'dm', auth.uid()) returning id into ch;
    insert into channel_members (channel_id, user_id) values (ch, other) on conflict do nothing;
  end if;
  return ch;
end $$;

create function unread_counts() returns table (channel_id uuid, unread bigint)
language sql stable as $$
  select c.id, count(m.id)
  from channels c
  left join channel_members cm on cm.channel_id = c.id and cm.user_id = auth.uid()
  left join messages m
    on m.channel_id = c.id and m.parent_id is null and m.deleted_at is null
   and m.user_id <> auth.uid()
   and m.created_at > coalesce(cm.last_read_at, (select created_at from profiles where id = auth.uid()))
  group by c.id
$$;

create function mark_channel_read(p_channel uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_access_channel(p_channel) then raise exception 'No access'; end if;
  insert into channel_members (channel_id, user_id, last_read_at)
  values (p_channel, auth.uid(), now())
  on conflict (channel_id, user_id) do update set last_read_at = now();
end $$;

create function toggle_pin(p_message uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare ch uuid; v boolean;
begin
  select channel_id into ch from messages where id = p_message;
  if ch is null or not can_write() or not can_access_channel(ch) then
    raise exception 'Not allowed';
  end if;
  update messages set pinned = not pinned where id = p_message returning pinned into v;
  return v;
end $$;

create function convert_idea_to_project(p_idea uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare i ideas%rowtype; pid uuid;
begin
  if not can_write() then raise exception 'Not allowed'; end if;
  select * into i from ideas where id = p_idea;
  if not found then raise exception 'Idea not found'; end if;
  if i.project_id is not null then return i.project_id; end if;

  insert into projects (name, description, category, tech_stack, idea_id, owner_id)
  values (i.title, concat_ws(E'\n\n', i.pitch, i.problem, i.solution), 'other',
          case when i.tech_needed is null then '{}'
               else regexp_split_to_array(i.tech_needed, '\s*,\s*') end,
          i.id, auth.uid())
  returning id into pid;

  update ideas set project_id = pid, status = 'building' where id = p_idea;
  return pid;
end $$;

create function mark_all_notifications_read() returns void
language sql security invoker as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

create function search_workspace(q text, entity_types text[] default null, max_results int default 8)
returns table (entity_type text, entity_id uuid, title text, href text, snippet text, rank real)
language sql stable as $$
  select d.entity_type, d.entity_id, d.title, d.href,
         ts_headline('english', d.content, websearch_to_tsquery('english', q),
                     'MaxFragments=2,MaxWords=40,MinWords=12'),
         ts_rank(d.fts, websearch_to_tsquery('english', q))
  from bot_documents d
  where d.fts @@ websearch_to_tsquery('english', q)
    and (entity_types is null or d.entity_type = any (entity_types))
  order by 6 desc
  limit greatest(1, least(max_results, 25))
$$;

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table profiles              enable row level security;
alter table invites               enable row level security;
alter table allowed_domains       enable row level security;
alter table hackathon_participants enable row level security;
alter table idea_votes            enable row level security;
alter table project_members       enable row level security;
alter table comments              enable row level security;
alter table channels              enable row level security;
alter table channel_members       enable row level security;
alter table messages              enable row level security;
alter table message_reactions     enable row level security;
alter table whiteboard_sessions   enable row level security;
alter table notifications         enable row level security;
alter table activity_log          enable row level security;
alter table bot_documents         enable row level security;
alter table bot_conversations     enable row level security;
alter table bot_messages          enable row level security;

-- profiles
create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or is_member());
create policy profiles_update on profiles for update to authenticated
  using (id = auth.uid() or is_admin()) with check (id = auth.uid() or is_admin());
create policy profiles_delete on profiles for delete to authenticated using (is_admin());

-- invites / allowed domains: admin only
create policy invites_admin on invites for all to authenticated
  using (is_admin()) with check (is_admin());
create policy domains_admin on allowed_domains for all to authenticated
  using (is_admin()) with check (is_admin());

-- Standard collaborative tables: members read, writers write, owner/admin delete.
do $$
declare t record;
begin
  for t in select * from (values
    ('ideas','author_id'), ('projects','owner_id'), ('hackathons','created_by'),
    ('tasks','created_by'), ('assets_3d','owner_id'), ('asset_versions','uploaded_by'),
    ('asset_renders','uploaded_by'), ('games','owner_id'), ('game_builds','uploaded_by'),
    ('playtest_feedback','author_id'), ('bugs','reporter_id'), ('game_jams','created_by'),
    ('resources','created_by')
  ) as v(tbl, owner_col)
  loop
    execute format('alter table %I enable row level security', t.tbl);
    execute format('create policy "%1$s_select" on %1$I for select to authenticated using (is_member())', t.tbl);
    execute format('create policy "%1$s_insert" on %1$I for insert to authenticated with check (can_write() and %2$I = auth.uid())', t.tbl, t.owner_col);
    execute format('create policy "%1$s_update" on %1$I for update to authenticated using (can_write()) with check (can_write())', t.tbl);
    execute format('create policy "%1$s_delete" on %1$I for delete to authenticated using (is_admin() or %2$I = auth.uid())', t.tbl, t.owner_col);
  end loop;
end $$;

-- join tables
create policy hp_select on hackathon_participants for select to authenticated using (is_member());
create policy hp_insert on hackathon_participants for insert to authenticated
  with check (can_write() and user_id = auth.uid());
create policy hp_update on hackathon_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy hp_delete on hackathon_participants for delete to authenticated
  using (user_id = auth.uid() or is_admin());

create policy votes_select on idea_votes for select to authenticated using (is_member());
create policy votes_insert on idea_votes for insert to authenticated
  with check (can_write() and user_id = auth.uid());
create policy votes_delete on idea_votes for delete to authenticated using (user_id = auth.uid());

create policy pm_select on project_members for select to authenticated using (is_member());
create policy pm_insert on project_members for insert to authenticated with check (can_write());
create policy pm_update on project_members for update to authenticated
  using (can_write()) with check (can_write());
create policy pm_delete on project_members for delete to authenticated using (can_write());

-- comments
create policy comments_select on comments for select to authenticated using (is_member());
create policy comments_insert on comments for insert to authenticated
  with check (can_write() and author_id = auth.uid());
create policy comments_update on comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy comments_delete on comments for delete to authenticated
  using (author_id = auth.uid() or is_admin());

-- chat
create policy channels_select on channels for select to authenticated using (can_access_channel(id));
create policy channels_insert on channels for insert to authenticated
  with check (can_write() and kind in ('public', 'private') and created_by = auth.uid());
create policy channels_update on channels for update to authenticated
  using (created_by = auth.uid() or is_admin()) with check (created_by = auth.uid() or is_admin());
create policy channels_delete on channels for delete to authenticated
  using ((created_by = auth.uid() and kind in ('public', 'private')) or is_admin());

create policy cm_select on channel_members for select to authenticated
  using (user_id = auth.uid() or can_access_channel(channel_id));
create policy cm_insert on channel_members for insert to authenticated
  with check (
    can_write() and exists (
      select 1 from channels c where c.id = channel_id
        and (c.created_by = auth.uid()
             or (user_id = auth.uid() and c.kind in ('public', 'project'))))
    or is_admin());
create policy cm_update on channel_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cm_delete on channel_members for delete to authenticated
  using (user_id = auth.uid() or is_admin());

create policy messages_select on messages for select to authenticated using (can_access_channel(channel_id));
create policy messages_insert on messages for insert to authenticated
  with check (can_write() and user_id = auth.uid() and can_access_channel(channel_id));
create policy messages_update on messages for update to authenticated
  using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());
create policy messages_delete on messages for delete to authenticated using (is_admin());

create policy reactions_select on message_reactions for select to authenticated
  using (exists (select 1 from messages m where m.id = message_id and can_access_channel(m.channel_id)));
create policy reactions_insert on message_reactions for insert to authenticated
  with check (can_write() and user_id = auth.uid()
              and exists (select 1 from messages m where m.id = message_id and can_access_channel(m.channel_id)));
create policy reactions_delete on message_reactions for delete to authenticated
  using (user_id = auth.uid());

-- whiteboard
create policy wb_select on whiteboard_sessions for select to authenticated using (is_member());
create policy wb_insert on whiteboard_sessions for insert to authenticated
  with check (can_write() and host_id = auth.uid());
create policy wb_update on whiteboard_sessions for update to authenticated
  using (host_id = auth.uid() or is_admin()) with check (host_id = auth.uid() or is_admin());
create policy wb_delete on whiteboard_sessions for delete to authenticated
  using (host_id = auth.uid() or is_admin());

-- notifications (rows are created by triggers only)
create policy notif_select on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on notifications for delete to authenticated using (user_id = auth.uid());

-- activity (rows are created by triggers only)
create policy activity_select on activity_log for select to authenticated using (is_member());

-- bot: documents mirror source visibility (chat messages respect channel access)
create policy botdocs_select on bot_documents for select to authenticated
  using (is_member() and (channel_id is null or can_access_channel(channel_id)));
create policy botconv_all on bot_conversations for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy botmsg_all on bot_messages for all to authenticated
  using (exists (select 1 from bot_conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from bot_conversations c where c.id = conversation_id and c.user_id = auth.uid()));

-- =====================================================================
-- REALTIME
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      messages, message_reactions, channels, notifications, tasks, ideas,
      idea_votes, comments, whiteboard_sessions, profiles;
  end if;
end $$;
alter table message_reactions replica identity full;
alter table idea_votes        replica identity full;

-- Private Realtime channels (presence + broadcast for whiteboard / online status)
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'create policy "members receive realtime" on realtime.messages for select to authenticated using (is_member())';
    execute 'create policy "members send realtime" on realtime.messages for insert to authenticated with check (is_member())';
  end if;
end $$;

-- =====================================================================
-- STORAGE
-- Path convention: <auth.uid()>/<anything>   (chat-attachments: <channel_id>/<anything>)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit) values
  ('avatars',          'avatars',          true,  5242880),
  ('chat-attachments', 'chat-attachments', false, 26214400),
  ('assets-3d',        'assets-3d',        false, 52428800),
  ('game-builds',      'game-builds',      false, 52428800),
  ('project-files',    'project-files',    false, 52428800),
  ('whiteboard',       'whiteboard',       false, 10485760)
on conflict (id) do nothing;

create function chat_path_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when (storage.foldername(p_name))[1] ~ '^[0-9a-fA-F-]{36}$'
    then can_access_channel(((storage.foldername(p_name))[1])::uuid)
    else false end
$$;

create policy "avatars public read" on storage.objects for select
  using (bucket_id = 'avatars');
create policy "avatars own write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "team files read" on storage.objects for select to authenticated
  using (bucket_id in ('assets-3d', 'game-builds', 'project-files', 'whiteboard') and is_member());
create policy "team files write" on storage.objects for insert to authenticated
  with check (bucket_id in ('assets-3d', 'game-builds', 'project-files', 'whiteboard')
              and can_write() and (storage.foldername(name))[1] = auth.uid()::text);
create policy "team files delete" on storage.objects for delete to authenticated
  using (bucket_id in ('assets-3d', 'game-builds', 'project-files', 'whiteboard')
         and (is_admin() or (storage.foldername(name))[1] = auth.uid()::text));

create policy "chat files read" on storage.objects for select to authenticated
  using (bucket_id = 'chat-attachments' and chat_path_ok(name));
create policy "chat files write" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-attachments' and can_write() and chat_path_ok(name));

-- =====================================================================
-- SEED: default channels
-- =====================================================================
insert into channels (name, slug, description, kind) values
  ('general',       'general',       'Team-wide chat',                    'public'),
  ('random',        'random',        'Memes, links, off-topic',           'public'),
  ('announcements', 'announcements', 'Important updates',                 'public'),
  ('dev',           'dev',           'Web / backend / AI engineering',    'public'),
  ('design',        'design',        'UI/UX and branding',                'public'),
  ('3d',            '3d',            '3D modeling and visualization',     'public'),
  ('game-dev',      'game-dev',      'Game development',                  'public'),
  ('hackathons',    'hackathons',    'Hackathon planning and updates',    'public')
on conflict (slug) do nothing;
