-- Kormochitro Connected MVP — migration 001
-- Apply this migration in the Supabase SQL Editor before using connected mode.
-- This migration deliberately keeps all privileged changes behind checked RPCs.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text not null,
  full_name text not null,
  email text not null,
  role text not null default 'STUDENT' check (role in ('TEACHER', 'STUDENT')),
  created_at timestamptz not null default now(),
  constraint profiles_login_id_format check (login_id ~ '^[a-z0-9._-]{3,40}$')
);
create unique index if not exists profiles_login_id_lower_uidx on public.profiles (lower(login_id));
create index if not exists profiles_email_lower_idx on public.profiles (lower(email));

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  title text not null check (length(trim(title)) between 2 and 140),
  course_name text not null default '',
  description text not null default '',
  template_key text not null check (template_key in ('POSTER','SOFTWARE','LAB_REPORT','GENERAL')),
  start_date date not null,
  deadline date not null,
  max_team_size integer not null default 3 check (max_team_size between 2 and 5),
  join_code text not null unique,
  created_at timestamptz not null default now(),
  check (deadline >= start_date)
);
create index if not exists assignments_teacher_idx on public.assignments(teacher_id, created_at desc);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  topic text not null check (length(trim(topic)) between 2 and 240),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (assignment_id, name),
  unique (id, assignment_id)
);
create index if not exists teams_assignment_idx on public.teams(assignment_id);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null,
  team_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  skills text[] not null default '{}',
  joined_at timestamptz not null default now(),
  constraint team_members_team_assignment_fk foreign key (team_id, assignment_id)
    references public.teams(id, assignment_id) on delete cascade,
  constraint team_members_one_team_per_assignment unique (assignment_id, user_id),
  constraint team_members_once_per_team unique (team_id, user_id),
  constraint team_members_valid_skills check (skills <@ array['CODE','DESIGN','DOCUMENT','CALCULATION','PRESENTATION','OTHER']::text[])
);
create index if not exists team_members_user_idx on public.team_members(user_id);
create index if not exists team_members_team_idx on public.team_members(team_id);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 160),
  description text not null default '',
  task_type text not null check (task_type in ('CODE','DESIGN','DOCUMENT','CALCULATION','PRESENTATION','OTHER')),
  effort_points integer not null check (effort_points between 1 and 8),
  deadline date not null,
  assignee_id uuid references public.profiles(id),
  status text not null default 'PENDING' check (status in ('PENDING','IN_PROGRESS','IN_REVIEW','COMPLETED')),
  review_round integer not null default 0 check (review_round >= 0),
  assign_reason text not null default '',
  submitted_at timestamptz,
  completed_at timestamptz,
  evidence text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists tasks_team_deadline_idx on public.tasks(team_id, deadline);
create index if not exists tasks_assignee_idx on public.tasks(assignee_id, status);

create table if not exists public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  member_id uuid not null references public.profiles(id),
  hours numeric(6,2) not null check (hours > 0 and hours <= 1000),
  note text not null check (length(trim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists progress_task_date_idx on public.progress_updates(task_id, created_at);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  round integer not null check (round > 0),
  reviewer_id uuid not null references public.profiles(id),
  decision text not null check (decision in ('ACCEPT','NEEDS_CHANGES','REJECT')),
  comment text not null default '',
  created_at timestamptz not null default now(),
  unique (task_id, round, reviewer_id)
);
create index if not exists reviews_task_round_idx on public.reviews(task_id, round);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  actor_id uuid not null references public.profiles(id),
  action text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_team_date_idx on public.audit_log(team_id, created_at desc);

-- Per-user join-code lookup throttling. This table is never exposed directly.
create table if not exists public.join_lookup_limits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0)
);
alter table public.join_lookup_limits enable row level security;

-- Every new authenticated account becomes a STUDENT. Teacher roles must be
-- granted manually by a trusted project administrator after identity checks.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_login text;
  requested_name text;
begin
  requested_login := lower(trim(coalesce(new.raw_user_meta_data ->> 'login_id', split_part(coalesce(new.email, ''), '@', 1))));
  requested_name := trim(coalesce(new.raw_user_meta_data ->> 'full_name', 'Student'));
  if requested_login !~ '^[a-z0-9._-]{3,40}$' then
    raise exception 'Student ID must be 3–40 letters, numbers, dots, underscores or hyphens.';
  end if;
  insert into public.profiles (id, login_id, full_name, email, role)
  values (new.id, requested_login, left(coalesce(nullif(requested_name, ''), 'Student'), 100), lower(new.email), 'STUDENT');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

create or replace function public.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = lower(new.email) where id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
after update of email on auth.users
for each row execute procedure public.sync_auth_user_email();

create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.role is distinct from new.role and coalesce(auth.role(), '') = 'authenticated' then
    raise exception 'Role changes require administrator approval.';
  end if;
  if old.id is distinct from new.id or old.login_id is distinct from new.login_id then
    raise exception 'Account identifiers cannot be changed from the client.';
  end if;
  return new;
end;
$$;
drop trigger if exists prevent_profile_role_escalation_trigger on public.profiles;
create trigger prevent_profile_role_escalation_trigger
before update on public.profiles
for each row execute procedure public.prevent_profile_role_escalation();

-- SECURITY DEFINER helpers bypass table RLS only for narrow membership checks.
create or replace function public.is_assignment_teacher(p_assignment_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.assignments a where a.id = p_assignment_id and a.teacher_id = auth.uid()); $$;

create or replace function public.is_team_member(p_team_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.team_members m where m.team_id = p_team_id and m.user_id = auth.uid()); $$;

create or replace function public.is_teacher_of_team(p_team_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.teams t join public.assignments a on a.id = t.assignment_id
    where t.id = p_team_id and a.teacher_id = auth.uid()
  );
$$;

create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = public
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

-- RLS: students see their own teams; the assignment teacher can inspect every team.
alter table public.profiles enable row level security;
alter table public.assignments enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tasks enable row level security;
alter table public.progress_updates enable row level security;
alter table public.reviews enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists profiles_select_visible on public.profiles;
create policy profiles_select_visible on public.profiles for select to authenticated
using (public.can_view_profile(id));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists assignments_select_related on public.assignments;
create policy assignments_select_related on public.assignments for select to authenticated
using (teacher_id = auth.uid() or exists (
  select 1 from public.teams t join public.team_members m on m.team_id = t.id
  where t.assignment_id = assignments.id and m.user_id = auth.uid()
));
drop policy if exists assignments_insert_teacher on public.assignments;
create policy assignments_insert_teacher on public.assignments for insert to authenticated
with check (teacher_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'TEACHER'));
drop policy if exists assignments_update_teacher on public.assignments;
create policy assignments_update_teacher on public.assignments for update to authenticated
using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
drop policy if exists assignments_delete_teacher on public.assignments;
create policy assignments_delete_teacher on public.assignments for delete to authenticated
using (teacher_id = auth.uid());

drop policy if exists teams_select_related on public.teams;
create policy teams_select_related on public.teams for select to authenticated
using (public.is_team_member(id) or public.is_teacher_of_team(id));

drop policy if exists team_members_select_related on public.team_members;
create policy team_members_select_related on public.team_members for select to authenticated
using (public.is_team_member(team_id) or public.is_teacher_of_team(team_id));
drop policy if exists team_members_update_self_skills on public.team_members;
create policy team_members_update_self_skills on public.team_members for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

-- App data is read-only through table APIs. Mutations go through checked RPCs below.
drop policy if exists tasks_select_related on public.tasks;
create policy tasks_select_related on public.tasks for select to authenticated
using (public.is_team_member(team_id) or public.is_teacher_of_team(team_id));
drop policy if exists progress_select_related on public.progress_updates;
create policy progress_select_related on public.progress_updates for select to authenticated
using (exists (select 1 from public.tasks t where t.id = task_id and (public.is_team_member(t.team_id) or public.is_teacher_of_team(t.team_id))));
drop policy if exists reviews_select_related on public.reviews;
create policy reviews_select_related on public.reviews for select to authenticated
using (exists (select 1 from public.tasks t where t.id = task_id and (public.is_team_member(t.team_id) or public.is_teacher_of_team(t.team_id))));
drop policy if exists audit_select_related on public.audit_log;
create policy audit_select_related on public.audit_log for select to authenticated
using (public.is_team_member(team_id) or public.is_teacher_of_team(team_id));

-- Join-code lookup returns assignment metadata only, never a roster.
create or replace function public.lookup_assignment_by_code(p_join_code text)
returns table (
  id uuid, title text, course_name text, description text, template_key text,
  start_date date, deadline date, max_team_size integer, join_code text
)
language plpgsql security definer set search_path = public
as $$
declare v_attempts integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  insert into public.join_lookup_limits as current_limit(user_id,window_started_at,attempts)
  values (auth.uid(),now(),1)
  on conflict (user_id) do update
    set window_started_at = case when current_limit.window_started_at < now() - interval '10 minutes' then now() else current_limit.window_started_at end,
        attempts = case when current_limit.window_started_at < now() - interval '10 minutes' then 1 else current_limit.attempts + 1 end
  returning attempts into v_attempts;
  if v_attempts > 12 then raise exception 'Too many assignment-code attempts. Try again in 10 minutes.'; end if;
  return query
  select a.id, a.title, a.course_name, a.description, a.template_key,
         a.start_date, a.deadline, a.max_team_size, a.join_code
  from public.assignments a
  where upper(a.join_code) = upper(trim(p_join_code))
  limit 1;
end;
$$;

create or replace function public.list_joinable_teams(p_assignment_id uuid)
returns table (id uuid, name text, topic text, member_count integer, capacity integer)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'STUDENT') then
    raise exception 'Only students can browse joinable teams.';
  end if;
  if exists (select 1 from public.team_members m where m.assignment_id = p_assignment_id and m.user_id = auth.uid()) then
    raise exception 'You already belong to a team for this assignment.';
  end if;
  return query
  select t.id, t.name, t.topic, count(m.id)::integer, a.max_team_size
  from public.teams t join public.assignments a on a.id = t.assignment_id
  left join public.team_members m on m.team_id = t.id
  where t.assignment_id = p_assignment_id
  group by t.id, t.name, t.topic, a.max_team_size
  order by t.created_at;
end;
$$;

create or replace function public.create_team_and_join(p_assignment_id uuid, p_name text, p_topic text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare a public.assignments%rowtype; v_team_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'STUDENT') then
    raise exception 'Only students can create a team.';
  end if;
  select * into a from public.assignments where id = p_assignment_id for update;
  if not found then raise exception 'Assignment not found.'; end if;
  if exists (select 1 from public.team_members m where m.assignment_id = a.id and m.user_id = auth.uid()) then
    raise exception 'You already belong to a team for this assignment.';
  end if;
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(coalesce(p_topic,''))) < 2 then
    raise exception 'Enter a team name and project topic.';
  end if;
  insert into public.teams(assignment_id,name,topic,created_by)
  values (a.id, trim(p_name), trim(p_topic), auth.uid()) returning id into v_team_id;
  insert into public.team_members(assignment_id,team_id,user_id) values (a.id,v_team_id,auth.uid());
  return v_team_id;
end;
$$;

create or replace function public.join_team_by_id(p_team_id uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_assignment_id uuid; a public.assignments%rowtype; v_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'STUDENT') then
    raise exception 'Only students can join a team.';
  end if;
  select assignment_id into v_assignment_id from public.teams where id = p_team_id;
  if v_assignment_id is null then raise exception 'Team not found.'; end if;
  select * into a from public.assignments where id = v_assignment_id for update;
  if exists (select 1 from public.team_members m where m.assignment_id = a.id and m.user_id = auth.uid()) then
    raise exception 'You already belong to a team for this assignment.';
  end if;
  select count(*) into v_count from public.team_members where team_id = p_team_id;
  if v_count >= a.max_team_size then raise exception 'This team is full.'; end if;
  insert into public.team_members(assignment_id,team_id,user_id) values (a.id,p_team_id,auth.uid());
  return p_team_id;
end;
$$;

create or replace function public.create_task_plan(p_team_id uuid, p_tasks jsonb)
returns integer language plpgsql security definer set search_path = public
as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.teams t where t.id = p_team_id and t.created_by = auth.uid()) then
    raise exception 'Only the team lead can generate the plan.';
  end if;
  if exists (select 1 from public.tasks where team_id = p_team_id) then raise exception 'A plan already exists.'; end if;
  if (select count(*) from public.team_members where team_id=p_team_id) < 2 then raise exception 'A team needs at least two members before planning.'; end if;
  if jsonb_typeof(p_tasks) is distinct from 'array' then raise exception 'The plan must be an array.'; end if;
  if jsonb_array_length(p_tasks) = 0 then raise exception 'The plan is empty.'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_tasks) as x(assignee_id uuid)
    where x.assignee_id is null or not exists (select 1 from public.team_members m where m.team_id = p_team_id and m.user_id = x.assignee_id)
  ) then raise exception 'Every task must be assigned to a current team member.'; end if;
  insert into public.tasks(team_id,title,description,task_type,effort_points,deadline,assignee_id,status,review_round,assign_reason)
  select p_team_id, x.title, coalesce(x.description,''), x.task_type, x.effort_points, x.deadline, x.assignee_id, 'PENDING', 0, coalesce(x.assign_reason,'')
  from jsonb_to_recordset(p_tasks) as x(title text, description text, task_type text, effort_points integer, deadline date, assignee_id uuid, assign_reason text);
  get diagnostics v_count = row_count;
  insert into public.audit_log(team_id,actor_id,action,note)
  values (p_team_id,auth.uid(),'PLAN_GENERATED','Plan generated from the assignment template.');
  return v_count;
end;
$$;

create or replace function public.rebalance_pending_plan(p_team_id uuid, p_tasks jsonb)
returns integer language plpgsql security definer set search_path = public
as $$
declare v_count integer; v_existing integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.teams t where t.id = p_team_id and t.created_by = auth.uid()) then
    raise exception 'Only the team lead can re-balance the plan.';
  end if;
  if exists (select 1 from public.tasks where team_id = p_team_id and status <> 'PENDING')
     or exists (select 1 from public.tasks t join public.progress_updates p on p.task_id=t.id where t.team_id=p_team_id)
     or exists (select 1 from public.tasks t join public.reviews r on r.task_id=t.id where t.team_id=p_team_id) then
    raise exception 'Work has started, so re-balancing is blocked.';
  end if;
  select count(*) into v_existing from public.tasks where team_id=p_team_id;
  if jsonb_typeof(p_tasks) is distinct from 'array' then raise exception 'The task plan changed; refresh and retry.'; end if;
  if jsonb_array_length(p_tasks) <> v_existing then raise exception 'The task plan changed; refresh and retry.'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_tasks) as x(id uuid, assignee_id uuid)
    where x.assignee_id is null or not exists (select 1 from public.team_members m where m.team_id=p_team_id and m.user_id=x.assignee_id)
  ) then raise exception 'Task owners must be current team members.'; end if;
  update public.tasks t set assignee_id=x.assignee_id, assign_reason=coalesce(x.assign_reason,'')
  from jsonb_to_recordset(p_tasks) as x(id uuid, assignee_id uuid, assign_reason text)
  where t.id=x.id and t.team_id=p_team_id and t.status='PENDING';
  get diagnostics v_count = row_count;
  if v_count <> v_existing then raise exception 'The task plan changed; refresh and retry.'; end if;
  insert into public.audit_log(team_id,actor_id,action,note) values (p_team_id,auth.uid(),'PLAN_REBALANCED','The team lead re-balanced pending tasks.');
  return v_count;
end;
$$;

create or replace function public.release_pending_task(p_task_id uuid, p_new_assignee_id uuid, p_assign_reason text)
returns void language plpgsql security definer set search_path = public
as $$
declare v_team_id uuid; v_old_assignee uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select team_id,assignee_id into v_team_id,v_old_assignee from public.tasks where id=p_task_id for update;
  if v_team_id is null then raise exception 'Task not found.'; end if;
  if v_old_assignee is distinct from auth.uid() then raise exception 'You can release only your own task.'; end if;
  if not exists (select 1 from public.tasks where id=p_task_id and status='PENDING') then raise exception 'Only tasks that have not started can be released.'; end if;
  if p_new_assignee_id is null or not exists (select 1 from public.team_members where team_id=v_team_id and user_id=p_new_assignee_id) or p_new_assignee_id=auth.uid() then
    raise exception 'Choose another current team member.';
  end if;
  update public.tasks set assignee_id=p_new_assignee_id, assign_reason=coalesce(p_assign_reason,'Released by original assignee') where id=p_task_id;
  insert into public.audit_log(team_id,task_id,actor_id,action,note) values (v_team_id,p_task_id,auth.uid(),'TASK_RELEASED','Task released and assigned to another member.');
end;
$$;

create or replace function public.add_team_task(p_team_id uuid, p_task jsonb)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_assignee uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.teams where id=p_team_id and created_by=auth.uid()) then raise exception 'Only the team lead can add a task.'; end if;
  v_assignee := (p_task->>'assignee_id')::uuid;
  if v_assignee is null or not exists (select 1 from public.team_members where team_id=p_team_id and user_id=v_assignee) then raise exception 'Assign the task to a team member.'; end if;
  insert into public.tasks(team_id,title,description,task_type,effort_points,deadline,assignee_id,status,review_round,assign_reason,evidence)
  values (p_team_id,trim(p_task->>'title'),coalesce(p_task->>'description',''),p_task->>'task_type',(p_task->>'effort_points')::integer,(p_task->>'deadline')::date,v_assignee,'PENDING',0,coalesce(p_task->>'assign_reason','Extra task'), '')
  returning id into v_id;
  insert into public.audit_log(team_id,task_id,actor_id,action,note) values (p_team_id,v_id,auth.uid(),'TASK_ADDED','Extra task added by the team lead.');
  return v_id;
end;
$$;

create or replace function public.log_task_progress(p_task_id uuid, p_hours numeric, p_note text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_task public.tasks%rowtype; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select * into v_task from public.tasks where id=p_task_id for update;
  if not found then raise exception 'Task not found.'; end if;
  if v_task.assignee_id is distinct from auth.uid() then raise exception 'You can update only your own tasks.'; end if;
  if v_task.status not in ('PENDING','IN_PROGRESS') then raise exception 'This task is not accepting progress updates.'; end if;
  if p_hours is null or p_hours <= 0 or p_hours > 1000 or length(trim(coalesce(p_note,''))) = 0 then raise exception 'Enter valid hours and a progress note.'; end if;
  insert into public.progress_updates(task_id,member_id,hours,note) values (p_task_id,auth.uid(),p_hours,trim(p_note)) returning id into v_id;
  if v_task.status='PENDING' then update public.tasks set status='IN_PROGRESS' where id=p_task_id; end if;
  return v_id;
end;
$$;

create or replace function public.submit_task_for_review(p_task_id uuid, p_evidence text)
returns integer language plpgsql security definer set search_path = public
as $$
declare v_task public.tasks%rowtype; v_round integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select * into v_task from public.tasks where id=p_task_id for update;
  if not found then raise exception 'Task not found.'; end if;
  if v_task.assignee_id is distinct from auth.uid() then raise exception 'You can submit only your own tasks.'; end if;
  if v_task.status not in ('PENDING','IN_PROGRESS') then raise exception 'This task cannot be submitted right now.'; end if;
  if length(trim(coalesce(p_evidence,''))) = 0 then raise exception 'Add evidence before submitting.'; end if;
  if not exists (select 1 from public.progress_updates where task_id=p_task_id) then raise exception 'Log at least one progress update before submitting.'; end if;
  v_round := v_task.review_round + 1;
  update public.tasks set status='IN_REVIEW',review_round=v_round,submitted_at=now(),evidence=trim(p_evidence) where id=p_task_id;
  insert into public.audit_log(team_id,task_id,actor_id,action,note) values (v_task.team_id,p_task_id,auth.uid(),'SUBMITTED','Evidence submitted for review, round '||v_round||'.');
  return v_round;
end;
$$;

create or replace function public.cast_task_review_vote(p_task_id uuid, p_decision text, p_comment text default '')
returns text language plpgsql security definer set search_path = public
as $$
declare v_task public.tasks%rowtype; v_members integer; v_votes integer; v_accepts integer; v_result text;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if p_decision not in ('ACCEPT','NEEDS_CHANGES','REJECT') then raise exception 'Invalid review decision.'; end if;
  select * into v_task from public.tasks where id=p_task_id for update;
  if not found or v_task.status <> 'IN_REVIEW' then raise exception 'This task is not awaiting review.'; end if;
  if v_task.assignee_id is null then raise exception 'This task has no assigned author.'; end if;
  if v_task.assignee_id=auth.uid() then raise exception 'You cannot vote on your own task.'; end if;
  if not exists (select 1 from public.team_members where team_id=v_task.team_id and user_id=auth.uid()) then raise exception 'Only team members can review this task.'; end if;
  if p_decision <> 'ACCEPT' and length(trim(coalesce(p_comment,'')))=0 then raise exception 'Add a comment when requesting changes or rejecting work.'; end if;
  insert into public.reviews(task_id,round,reviewer_id,decision,comment)
  values (p_task_id,v_task.review_round,auth.uid(),p_decision,trim(coalesce(p_comment,'')));
  select count(*)-1 into v_members from public.team_members where team_id=v_task.team_id;
  select count(*),count(*) filter (where decision='ACCEPT') into v_votes,v_accepts
  from public.reviews where task_id=p_task_id and round=v_task.review_round;
  v_result := 'WAITING';
  if v_votes >= v_members then
    if v_accepts > v_members/2.0 then
      update public.tasks set status='COMPLETED',completed_at=now() where id=p_task_id;
      v_result := 'COMPLETED';
      insert into public.audit_log(team_id,task_id,actor_id,action,note) values (v_task.team_id,p_task_id,auth.uid(),'PEER_ACCEPTED','Task accepted by peer review in round '||v_task.review_round||'.');
    else
      update public.tasks set status='IN_PROGRESS',completed_at=null,submitted_at=null where id=p_task_id;
      v_result := 'REWORK';
      insert into public.audit_log(team_id,task_id,actor_id,action,note) values (v_task.team_id,p_task_id,auth.uid(),'PEER_RETURNED','Task returned for rework after round '||v_task.review_round||'.');
    end if;
  end if;
  return v_result;
end;
$$;

create or replace function public.teacher_override_task(p_task_id uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = public
as $$
declare v_task public.tasks%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if p_decision is null or p_decision not in ('ACCEPT','RETURN') or length(trim(coalesce(p_note,'')))=0 then raise exception 'Choose a decision and enter a reason.'; end if;
  select t.* into v_task from public.tasks t join public.teams tm on tm.id=t.team_id
  join public.assignments a on a.id=tm.assignment_id
  where t.id=p_task_id and a.teacher_id=auth.uid() for update of t;
  if not found then raise exception 'You do not teach this assignment.'; end if;
  if p_decision='ACCEPT' then
    update public.tasks set status='COMPLETED',completed_at=now() where id=p_task_id;
  else
    update public.tasks set status='IN_PROGRESS',completed_at=null,submitted_at=null where id=p_task_id;
  end if;
  insert into public.audit_log(team_id,task_id,actor_id,action,note)
  values (v_task.team_id,p_task_id,auth.uid(),case when p_decision='ACCEPT' then 'TEACHER_ACCEPT' else 'TEACHER_RETURN' end,trim(p_note));
end;
$$;

-- Explicit grants: browser clients can read RLS-filtered rows, but privileged
-- task/progress/review writes are available only through the checked RPCs.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.assignments, public.teams, public.team_members,
  public.tasks, public.progress_updates, public.reviews, public.audit_log to authenticated;
-- The login-by-id Edge Function resolves a student ID using its server-only key.
grant select on public.profiles to service_role;
grant update (full_name) on public.profiles to authenticated;
grant insert, update, delete on public.assignments to authenticated;
grant update (skills) on public.team_members to authenticated;

revoke all on all functions in schema public from public, anon;
grant execute on function public.is_assignment_teacher(uuid) to authenticated;
grant execute on function public.is_team_member(uuid) to authenticated;
grant execute on function public.is_teacher_of_team(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.lookup_assignment_by_code(text) to authenticated;
grant execute on function public.list_joinable_teams(uuid) to authenticated;
grant execute on function public.create_team_and_join(uuid,text,text) to authenticated;
grant execute on function public.join_team_by_id(uuid) to authenticated;
grant execute on function public.create_task_plan(uuid,jsonb) to authenticated;
grant execute on function public.rebalance_pending_plan(uuid,jsonb) to authenticated;
grant execute on function public.release_pending_task(uuid,uuid,text) to authenticated;
grant execute on function public.add_team_task(uuid,jsonb) to authenticated;
grant execute on function public.log_task_progress(uuid,numeric,text) to authenticated;
grant execute on function public.submit_task_for_review(uuid,text) to authenticated;
grant execute on function public.cast_task_review_vote(uuid,text,text) to authenticated;
grant execute on function public.teacher_override_task(uuid,text,text) to authenticated;

-- No broad INSERT/UPDATE/DELETE policies are defined for teams, tasks,
-- progress_updates, reviews or audit_log. Direct browser writes are denied.
