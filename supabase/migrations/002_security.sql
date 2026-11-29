-- 002_security.sql
-- RLS, grants, policies and public RPCs. Re-runnable.

-- ---------------------------------------------------------------------------
-- enable row level security
-- ---------------------------------------------------------------------------
alter table public.games enable row level security;
alter table public.likes enable row level security;
alter table public.feedback enable row level security;
alter table public.feature_requests enable row level security;
alter table public.bug_reports enable row level security;
alter table public.item_requests enable row level security;

-- ---------------------------------------------------------------------------
-- table privileges (baseline: nothing for anon / authenticated)
-- ---------------------------------------------------------------------------
revoke all on public.games from anon, authenticated;
revoke all on public.likes from anon, authenticated;
revoke all on public.feedback from anon, authenticated;
revoke all on public.feature_requests from anon, authenticated;
revoke all on public.bug_reports from anon, authenticated;
revoke all on public.item_requests from anon, authenticated;

grant select on public.games to anon, authenticated;
grant select on public.likes to authenticated;
grant select, insert on public.feedback to authenticated;
grant select, insert on public.feature_requests to authenticated;
grant select, insert on public.bug_reports to authenticated;
grant select, insert on public.item_requests to authenticated;

-- ---------------------------------------------------------------------------
-- policies
-- ---------------------------------------------------------------------------
drop policy if exists games_public_read on public.games;
create policy games_public_read
  on public.games for select
  to anon, authenticated
  using (is_published);

drop policy if exists likes_select_own on public.likes;
create policy likes_select_own
  on public.likes for select
  to authenticated
  using (user_id = (select auth.uid()));

-- feedback
drop policy if exists feedback_insert_own on public.feedback;
create policy feedback_insert_own
  on public.feedback for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists feedback_select_own on public.feedback;
create policy feedback_select_own
  on public.feedback for select
  to authenticated
  using (user_id = (select auth.uid()));

-- feature_requests
drop policy if exists feature_requests_insert_own on public.feature_requests;
create policy feature_requests_insert_own
  on public.feature_requests for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists feature_requests_select_own on public.feature_requests;
create policy feature_requests_select_own
  on public.feature_requests for select
  to authenticated
  using (user_id = (select auth.uid()));

-- bug_reports
drop policy if exists bug_reports_insert_own on public.bug_reports;
create policy bug_reports_insert_own
  on public.bug_reports for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists bug_reports_select_own on public.bug_reports;
create policy bug_reports_select_own
  on public.bug_reports for select
  to authenticated
  using (user_id = (select auth.uid()));

-- item_requests
drop policy if exists item_requests_insert_own on public.item_requests;
create policy item_requests_insert_own
  on public.item_requests for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists item_requests_select_own on public.item_requests;
create policy item_requests_select_own
  on public.item_requests for select
  to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- rpc: like summary (public read)
-- ---------------------------------------------------------------------------
create or replace function public.get_game_like_summary()
returns table (
  game_id uuid,
  game_slug text,
  game_title text,
  like_count bigint,
  liked_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id,
         g.slug,
         g.title,
         count(l.game_id),
         coalesce(bool_or(l.user_id = auth.uid()), false)
  from public.games as g
  left join public.likes as l on l.game_id = g.id
  where g.is_published
  group by g.id, g.slug, g.title, g.sort_order
  order by g.sort_order, g.title;
$$;

revoke all on function public.get_game_like_summary() from public, anon, authenticated;
grant execute on function public.get_game_like_summary() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- rpc: toggle a like for the signed-in user
-- ---------------------------------------------------------------------------
create or replace function public.toggle_game_like(p_slug text)
returns table (
  liked boolean,
  like_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_game_id uuid;
  v_deleted boolean;
begin
  if v_user is null then
    raise exception 'You must be signed in to like a game.' using errcode = '42501';
  end if;

  select g.id into v_game_id
  from public.games as g
  where g.slug = p_slug and g.is_published;

  if v_game_id is null then
    raise exception 'Game not found.' using errcode = 'P0002';
  end if;

  delete from public.likes as l
  where l.game_id = v_game_id and l.user_id = v_user
  returning true into v_deleted;

  if not coalesce(v_deleted, false) then
    insert into public.likes (game_id, user_id)
    values (v_game_id, v_user)
    on conflict (game_id, user_id) do nothing;
  end if;

  return query
    select exists (
             select 1
             from public.likes as l
             where l.game_id = v_game_id and l.user_id = v_user
           ),
           (select count(*) from public.likes as l where l.game_id = v_game_id);
end;
$$;

revoke all on function public.toggle_game_like(text) from public, anon, authenticated;
grant execute on function public.toggle_game_like(text) to authenticated;

notify pgrst, 'reload schema';
