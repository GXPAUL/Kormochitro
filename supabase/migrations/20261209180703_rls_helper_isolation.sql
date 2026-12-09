
-- Keep row-level-security helpers out of the exposed Data API schema.
-- The authenticated role can execute these from RLS policies, but PostgREST
-- cannot publish them as public RPC endpoints because the private schema is
-- not part of the project's exposed API schemas.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

alter default privileges for role postgres in schema private
  revoke execute on functions from public, anon, authenticated, service_role;

create or replace function private.can_view_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_profile_id = auth.uid()
    or exists (
      select 1 from public.team_members mine
      join public.team_members peer on peer.team_id = mine.team_id
      where mine.user_id = auth.uid() and peer.user_id = p_profile_id
    )
    or exists (
      select 1 from public.assignments a
      join public.teams t on t.assignment_id = a.id
      join public.team_members m on m.team_id = t.id
      where a.teacher_id = auth.uid() and m.user_id = p_profile_id
    )
    or exists (
      select 1 from public.team_members m
      join public.teams t on t.id = m.team_id
      join public.assignments a on a.id = t.assignment_id
      where m.user_id = auth.uid() and a.teacher_id = p_profile_id
    );
$$;

create or replace function private.is_team_member(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.team_members m
    where m.team_id = p_team_id and m.user_id = auth.uid()
  );
$$;

create or replace function private.is_teacher_of_team(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams t
    join public.assignments a on a.id = t.assignment_id
    where t.id = p_team_id and a.teacher_id = auth.uid()
  );
$$;

revoke all on function private.can_view_profile(uuid) from public, anon, authenticated;
revoke all on function private.is_team_member(uuid) from public, anon, authenticated;
revoke all on function private.is_teacher_of_team(uuid) from public, anon, authenticated;
grant execute on function private.can_view_profile(uuid) to authenticated, service_role;
grant execute on function private.is_team_member(uuid) to authenticated, service_role;
grant execute on function private.is_teacher_of_team(uuid) to authenticated, service_role;

-- These legacy public helpers have no browser-client callers. Keep their
-- definitions for compatibility, but do not expose them as callable RPCs.
revoke all on function public.can_view_profile(uuid) from public, anon, authenticated;
revoke all on function public.is_assignment_teacher(uuid) from public, anon, authenticated;
revoke all on function public.is_team_member(uuid) from public, anon, authenticated;
revoke all on function public.is_teacher_of_team(uuid) from public, anon, authenticated;

-- Point the policies at the private helpers. Their SECURITY DEFINER execution
-- avoids recursive RLS evaluation while keeping the helper API unexposed.
drop policy if exists profiles_select_visible on public.profiles;
create policy profiles_select_visible on public.profiles
  for select using (private.can_view_profile(id));

drop policy if exists audit_select_related on public.audit_log;
create policy audit_select_related on public.audit_log
  for select using (private.is_team_member(team_id) or private.is_teacher_of_team(team_id));

drop policy if exists progress_select_related on public.progress_updates;
create policy progress_select_related on public.progress_updates
  for select using (
    exists (
      select 1 from public.tasks t
      where t.id = progress_updates.task_id
        and (private.is_team_member(t.team_id) or private.is_teacher_of_team(t.team_id))
    )
  );

drop policy if exists reviews_select_related on public.reviews;
create policy reviews_select_related on public.reviews
  for select using (
    exists (
      select 1 from public.tasks t
      where t.id = reviews.task_id
        and (private.is_team_member(t.team_id) or private.is_teacher_of_team(t.team_id))
    )
  );

drop policy if exists tasks_select_related on public.tasks;
create policy tasks_select_related on public.tasks
  for select using (private.is_team_member(team_id) or private.is_teacher_of_team(team_id));

drop policy if exists team_members_select_related on public.team_members;
create policy team_members_select_related on public.team_members
  for select using (private.is_team_member(team_id) or private.is_teacher_of_team(team_id));

drop policy if exists teams_select_related on public.teams;
create policy teams_select_related on public.teams
  for select using (private.is_team_member(id) or private.is_teacher_of_team(id));

-- Evaluate auth.uid() once per statement in policies that previously re-ran
-- it for every row.
drop policy if exists assignments_delete_teacher on public.assignments;
create policy assignments_delete_teacher on public.assignments
  for delete using (teacher_id = (select auth.uid()));

drop policy if exists assignments_insert_teacher on public.assignments;
create policy assignments_insert_teacher on public.assignments
  for insert with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'TEACHER'
    )
  );

drop policy if exists assignments_select_related on public.assignments;
create policy assignments_select_related on public.assignments
  for select using (
    teacher_id = (select auth.uid())
    or exists (
      select 1 from public.teams t
      join public.team_members m on m.team_id = t.id
      where t.assignment_id = assignments.id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists assignments_update_teacher on public.assignments;
create policy assignments_update_teacher on public.assignments
  for update
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists team_members_update_self_skills on public.team_members;
create policy team_members_update_self_skills on public.team_members
  for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Cover the foreign-key columns Supabase identified as missing indexes.
create index if not exists audit_log_actor_id_idx on public.audit_log(actor_id);
create index if not exists audit_log_task_id_idx on public.audit_log(task_id);
create index if not exists progress_updates_member_id_idx on public.progress_updates(member_id);
create index if not exists reviews_reviewer_id_idx on public.reviews(reviewer_id);
create index if not exists team_members_team_assignment_fk_idx on public.team_members(team_id, assignment_id);
create index if not exists teams_created_by_idx on public.teams(created_by);
