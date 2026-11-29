-- 001_schema.sql
-- Core schema for the static gaming site.
-- Re-runnable: objects are created with IF NOT EXISTS / OR REPLACE and triggers are dropped first.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- games
-- ---------------------------------------------------------------------------
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  url text not null,
  category text not null default 'other',
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint games_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint games_title_length check (char_length(btrim(title)) between 1 and 120),
  constraint games_description_length check (description is null or char_length(description) <= 500),
  constraint games_url_format check (url ~* '^https?://'),
  constraint games_category_valid check (category in ('adventure', 'racing', 'strategy', 'other'))
);

-- ---------------------------------------------------------------------------
-- likes
-- ---------------------------------------------------------------------------
create table if not exists public.likes (
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

-- ---------------------------------------------------------------------------
-- feedback
-- ---------------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null default 'general',
  message text not null,
  contact_email text,
  page_path text,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feedback_kind_valid check (kind in ('general', 'suggestion', 'compliment', 'other')),
  constraint feedback_message_length check (char_length(btrim(message)) between 10 and 4000),
  constraint feedback_contact_email_valid check (
    contact_email is null or (
      char_length(contact_email) <= 254
      and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  constraint feedback_page_path_length check (page_path is null or char_length(page_path) <= 300),
  constraint feedback_status_valid check (status in ('new', 'reviewing', 'planned', 'resolved', 'closed'))
);

-- ---------------------------------------------------------------------------
-- feature_requests
-- ---------------------------------------------------------------------------
create table if not exists public.feature_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  title text not null,
  details text not null,
  area text not null default 'site',
  game_id uuid references public.games (id) on delete set null,
  contact_email text,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint feature_requests_title_length check (char_length(btrim(title)) between 5 and 160),
  constraint feature_requests_details_length check (char_length(btrim(details)) between 10 and 4000),
  constraint feature_requests_area_valid check (area in ('site', 'game', 'demo', 'other')),
  constraint feature_requests_contact_email_valid check (
    contact_email is null or (
      char_length(contact_email) <= 254
      and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  constraint feature_requests_status_valid check (
    status in ('new', 'reviewing', 'planned', 'in_progress', 'shipped', 'declined')
  )
);

-- ---------------------------------------------------------------------------
-- bug_reports
-- ---------------------------------------------------------------------------
create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  game_id uuid references public.games (id) on delete set null,
  title text not null,
  description text not null,
  steps_to_reproduce text,
  severity text not null default 'medium',
  browser_info text,
  contact_email text,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bug_reports_title_length check (char_length(btrim(title)) between 5 and 160),
  constraint bug_reports_description_length check (char_length(btrim(description)) between 10 and 4000),
  constraint bug_reports_steps_length check (steps_to_reproduce is null or char_length(steps_to_reproduce) <= 2000),
  constraint bug_reports_severity_valid check (severity in ('low', 'medium', 'high', 'critical')),
  constraint bug_reports_browser_info_length check (browser_info is null or char_length(browser_info) <= 500),
  constraint bug_reports_contact_email_valid check (
    contact_email is null or (
      char_length(contact_email) <= 254
      and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  constraint bug_reports_status_valid check (
    status in ('new', 'confirmed', 'in_progress', 'fixed', 'closed', 'wont_fix')
  )
);

-- ---------------------------------------------------------------------------
-- item_requests
-- ---------------------------------------------------------------------------
create table if not exists public.item_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  item_type text not null,
  title text not null,
  description text not null,
  reference_url text,
  contact_email text,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint item_requests_item_type_valid check (item_type in ('game', 'software', 'demo', 'website', 'other')),
  constraint item_requests_title_length check (char_length(btrim(title)) between 3 and 160),
  constraint item_requests_description_length check (char_length(btrim(description)) between 10 and 4000),
  constraint item_requests_reference_url_valid check (
    reference_url is null or (
      char_length(reference_url) <= 500
      and reference_url ~* '^https?://'
    )
  ),
  constraint item_requests_contact_email_valid check (
    contact_email is null or (
      char_length(contact_email) <= 254
      and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  ),
  constraint item_requests_status_valid check (
    status in ('new', 'reviewing', 'planned', 'in_progress', 'completed', 'declined')
  )
);

-- ---------------------------------------------------------------------------
-- enable RLS immediately (002 adds the policies and explicit grants)
-- ---------------------------------------------------------------------------
alter table public.games enable row level security;
alter table public.likes enable row level security;
alter table public.feedback enable row level security;
alter table public.feature_requests enable row level security;
alter table public.bug_reports enable row level security;
alter table public.item_requests enable row level security;

-- ---------------------------------------------------------------------------
-- indexes
-- ---------------------------------------------------------------------------
create index if not exists games_published_order_idx on public.games (is_published, sort_order, title);
create index if not exists likes_user_id_idx on public.likes (user_id);

create index if not exists feedback_user_created_idx on public.feedback (user_id, created_at desc);
create index if not exists feedback_status_created_idx on public.feedback (status, created_at desc);

create index if not exists feature_requests_user_created_idx on public.feature_requests (user_id, created_at desc);
create index if not exists feature_requests_status_created_idx on public.feature_requests (status, created_at desc);
create index if not exists feature_requests_game_id_idx on public.feature_requests (game_id);

create index if not exists bug_reports_user_created_idx on public.bug_reports (user_id, created_at desc);
create index if not exists bug_reports_status_created_idx on public.bug_reports (status, created_at desc);
create index if not exists bug_reports_game_id_idx on public.bug_reports (game_id);

create index if not exists item_requests_user_created_idx on public.item_requests (user_id, created_at desc);
create index if not exists item_requests_status_created_idx on public.item_requests (status, created_at desc);

-- ---------------------------------------------------------------------------
-- trigger functions (private schema)
-- ---------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function private.enforce_submission_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last_10m bigint;
  v_last_24h bigint;
begin
  if new.user_id is null then
    raise exception 'You must be signed in before submitting.' using errcode = '42501';
  end if;

  execute format(
    'select count(*) from public.%I where user_id = $1 and created_at > now() - interval ''10 minutes''',
    tg_table_name
  ) into v_last_10m using new.user_id;

  if v_last_10m >= 5 then
    raise exception 'Too many submissions in a short time. Please wait a few minutes and try again.'
      using errcode = 'P0001';
  end if;

  execute format(
    'select count(*) from public.%I where user_id = $1 and created_at > now() - interval ''24 hours''',
    tg_table_name
  ) into v_last_24h using new.user_id;

  if v_last_24h >= 20 then
    raise exception 'You have reached the daily submission limit. Please try again tomorrow.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function private.touch_updated_at() from public;
revoke all on function private.enforce_submission_rate_limit() from public;
grant execute on function private.touch_updated_at() to authenticated, service_role;
grant execute on function private.enforce_submission_rate_limit() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- triggers
-- ---------------------------------------------------------------------------
drop trigger if exists games_touch_updated_at on public.games;
create trigger games_touch_updated_at
  before update on public.games
  for each row execute function private.touch_updated_at();

drop trigger if exists feedback_touch_updated_at on public.feedback;
create trigger feedback_touch_updated_at
  before update on public.feedback
  for each row execute function private.touch_updated_at();

drop trigger if exists feature_requests_touch_updated_at on public.feature_requests;
create trigger feature_requests_touch_updated_at
  before update on public.feature_requests
  for each row execute function private.touch_updated_at();

drop trigger if exists bug_reports_touch_updated_at on public.bug_reports;
create trigger bug_reports_touch_updated_at
  before update on public.bug_reports
  for each row execute function private.touch_updated_at();

drop trigger if exists item_requests_touch_updated_at on public.item_requests;
create trigger item_requests_touch_updated_at
  before update on public.item_requests
  for each row execute function private.touch_updated_at();

drop trigger if exists feedback_rate_limit on public.feedback;
create trigger feedback_rate_limit
  before insert on public.feedback
  for each row execute function private.enforce_submission_rate_limit();

drop trigger if exists feature_requests_rate_limit on public.feature_requests;
create trigger feature_requests_rate_limit
  before insert on public.feature_requests
  for each row execute function private.enforce_submission_rate_limit();

drop trigger if exists bug_reports_rate_limit on public.bug_reports;
create trigger bug_reports_rate_limit
  before insert on public.bug_reports
  for each row execute function private.enforce_submission_rate_limit();

drop trigger if exists item_requests_rate_limit on public.item_requests;
create trigger item_requests_rate_limit
  before insert on public.item_requests
  for each row execute function private.enforce_submission_rate_limit();

notify pgrst, 'reload schema';
