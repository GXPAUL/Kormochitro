
-- Store a short-lived, user-specific proof that a valid assignment join code
-- was checked. This table has RLS enabled with no client policies, so only
-- the SECURITY DEFINER join workflow functions can read or write the proof.
alter table public.join_lookup_limits
  add column if not exists verified_assignment_id uuid references public.assignments(id) on delete set null;
alter table public.join_lookup_limits
  add column if not exists verified_at timestamptz;

create or replace function public.lookup_assignment_by_code(p_join_code text)
returns table(id uuid, title text, course_name text, description text, template_key text, start_date date, deadline date, max_team_size integer, join_code text)
language plpgsql security definer set search_path = public
as $$
declare
  v_attempts integer;
  v_assignment_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='STUDENT') then
    raise exception 'Only students can look up assignment join codes.';
  end if;

  insert into public.join_lookup_limits as current_limit(user_id,window_started_at,attempts)
  values (auth.uid(),now(),1)
  on conflict (user_id) do update
    set window_started_at = case when current_limit.window_started_at < now() - interval '10 minutes' then now() else current_limit.window_started_at end,
        attempts = case when current_limit.window_started_at < now() - interval '10 minutes' then 1 else current_limit.attempts + 1 end
  returning attempts into v_attempts;

  if v_attempts > 12 then
    raise exception 'Too many assignment-code attempts. Try again in 10 minutes.';
  end if;

  -- A failed/new lookup invalidates any previous assignment proof.
  update public.join_lookup_limits
  set verified_assignment_id=null, verified_at=null
  where user_id=auth.uid();

  select a.id into v_assignment_id
  from public.assignments a
  where upper(a.join_code)=upper(trim(coalesce(p_join_code,'')))
  limit 1;

  if v_assignment_id is null then
    return;
  end if;

  update public.join_lookup_limits
  set verified_assignment_id=v_assignment_id, verified_at=now()
  where user_id=auth.uid();

  return query
  select a.id,a.title,a.course_name,a.description,a.template_key,
         a.start_date,a.deadline,a.max_team_size,a.join_code
  from public.assignments a
  where a.id=v_assignment_id;
end;
$$;

create or replace function public.list_joinable_teams(p_assignment_id uuid)
returns table(id uuid, name text, topic text, member_count integer, capacity integer)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='STUDENT') then
    raise exception 'Only students can browse joinable teams.';
  end if;
  if not exists (
    select 1 from public.join_lookup_limits l
    where l.user_id=auth.uid()
      and l.verified_assignment_id=p_assignment_id
      and l.verified_at >= now() - interval '10 minutes'
  ) then
    raise exception 'Enter a valid assignment join code before browsing teams.';
  end if;
  if exists (select 1 from public.team_members m where m.assignment_id=p_assignment_id and m.user_id=auth.uid()) then
    raise exception 'You already belong to a team for this assignment.';
  end if;

  return query
  select t.id,t.name,t.topic,count(m.id)::integer,a.max_team_size
  from public.teams t
  join public.assignments a on a.id=t.assignment_id
  left join public.team_members m on m.team_id=t.id
  where t.assignment_id=p_assignment_id
  group by t.id,t.name,t.topic,a.max_team_size
  order by t.created_at;
end;
$$;

create or replace function public.create_team_and_join(p_assignment_id uuid, p_name text, p_topic text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  a public.assignments%rowtype;
  v_team_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='STUDENT') then
    raise exception 'Only students can create a team.';
  end if;

  select * into a from public.assignments where id=p_assignment_id for update;
  if not found then raise exception 'Assignment not found.'; end if;
  if not exists (
    select 1 from public.join_lookup_limits l
    where l.user_id=auth.uid()
      and l.verified_assignment_id=a.id
      and l.verified_at >= now() - interval '10 minutes'
  ) then
    raise exception 'Enter a valid assignment join code before creating a team.';
  end if;
  if exists (select 1 from public.team_members m where m.assignment_id=a.id and m.user_id=auth.uid()) then
    raise exception 'You already belong to a team for this assignment.';
  end if;
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(coalesce(p_topic,''))) < 2 then
    raise exception 'Enter a team name and project topic.';
  end if;

  insert into public.teams(assignment_id,name,topic,created_by)
  values (a.id,trim(p_name),trim(p_topic),auth.uid())
  returning id into v_team_id;
  insert into public.team_members(assignment_id,team_id,user_id)
  values (a.id,v_team_id,auth.uid());
  return v_team_id;
end;
$$;

create or replace function public.join_team_by_id(p_team_id uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_assignment_id uuid;
  a public.assignments%rowtype;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='STUDENT') then
    raise exception 'Only students can join a team.';
  end if;

  select assignment_id into v_assignment_id
  from public.teams where id=p_team_id;
  if v_assignment_id is null then raise exception 'Team not found.'; end if;

  select * into a from public.assignments where id=v_assignment_id for update;
  if not found then raise exception 'Assignment not found.'; end if;
  if not exists (
    select 1 from public.join_lookup_limits l
    where l.user_id=auth.uid()
      and l.verified_assignment_id=a.id
      and l.verified_at >= now() - interval '10 minutes'
  ) then
    raise exception 'Enter a valid assignment join code before joining a team.';
  end if;
  if exists (select 1 from public.team_members m where m.assignment_id=a.id and m.user_id=auth.uid()) then
    raise exception 'You already belong to a team for this assignment.';
  end if;

  select count(*) into v_count from public.team_members where team_id=p_team_id;
  if v_count >= a.max_team_size then raise exception 'This team is full.'; end if;

  insert into public.team_members(assignment_id,team_id,user_id)
  values (a.id,p_team_id,auth.uid());
  return p_team_id;
end;
$$;
