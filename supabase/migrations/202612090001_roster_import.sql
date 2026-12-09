-- Kormochitro v0.3 — connected roster import
-- Imports existing student accounts into teams. It never creates Auth users
-- or assigns temporary passwords; students must register before roster import.

create or replace function public.import_assignment_roster(p_assignment_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment public.assignments%rowtype;
  v_row jsonb;
  v_profile public.profiles%rowtype;
  v_group record;
  v_team_id uuid;
  v_first_user_id uuid;
  v_existing_team_name text;
  v_existing_topic text;
  v_matches integer;
  v_existing_members integer;
  v_new_members integer;
  v_rows_processed integer;
  v_memberships_added integer := 0;
  v_already_assigned integer := 0;
  v_teams_created integer := 0;
  v_group_added integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in required.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'TEACHER'
  ) then
    raise exception 'Only teachers can import a class roster.';
  end if;

  select * into v_assignment
  from public.assignments
  where id = p_assignment_id and teacher_id = auth.uid()
  for update;

  if not found then
    raise exception 'Assignment not found or you do not teach this assignment.';
  end if;

  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Roster data must be a CSV row array.';
  end if;

  v_rows_processed := jsonb_array_length(p_rows);
  if v_rows_processed < 1 or v_rows_processed > 500 then
    raise exception 'Import between 1 and 500 students at a time.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_rows) as item(value)
    where jsonb_typeof(item.value) is distinct from 'object'
       or length(trim(coalesce(item.value->>'student_id',''))) not between 3 and 40
       or trim(item.value->>'student_id') !~ '^[A-Za-z0-9._-]+$'
       or length(trim(coalesce(item.value->>'name',''))) not between 2 and 100
       or length(trim(coalesce(item.value->>'email',''))) not between 5 and 254
       or length(trim(coalesce(item.value->>'team',''))) not between 2 and 80
       or length(trim(coalesce(item.value->>'topic',''))) not between 2 and 240
  ) then
    raise exception 'Every roster row needs a valid Student ID, name, email, team and topic.';
  end if;

  if exists (
    select lower(trim(item.value->>'student_id'))
    from jsonb_array_elements(p_rows) as item(value)
    group by lower(trim(item.value->>'student_id'))
    having count(*) > 1
  ) then
    raise exception 'A Student ID appears more than once in the CSV.';
  end if;

  if exists (
    select lower(trim(item.value->>'email'))
    from jsonb_array_elements(p_rows) as item(value)
    group by lower(trim(item.value->>'email'))
    having count(*) > 1
  ) then
    raise exception 'An email address appears more than once in the CSV.';
  end if;

  if exists (
    select lower(trim(item.value->>'team'))
    from jsonb_array_elements(p_rows) as item(value)
    group by lower(trim(item.value->>'team'))
    having count(distinct lower(trim(item.value->>'topic'))) > 1
  ) then
    raise exception 'Each team must have exactly one project topic in the CSV.';
  end if;

  -- Resolve every row to a previously registered Student account and verify
  -- the email before making any changes. Profile details are never overwritten.
  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    select * into v_profile
    from public.profiles
    where lower(login_id) = lower(trim(v_row->>'student_id'));

    if not found then
      raise exception 'Student ID % is not registered. Ask that student to create an account first.', trim(v_row->>'student_id');
    end if;

    if v_profile.role <> 'STUDENT' then
      raise exception 'Student ID % does not belong to a student account.', trim(v_row->>'student_id');
    end if;

    if lower(trim(v_profile.email)) <> lower(trim(v_row->>'email')) then
      raise exception 'Email does not match the registered account for Student ID %.', trim(v_row->>'student_id');
    end if;

    select tm.name into v_existing_team_name
    from public.team_members m
    join public.teams tm on tm.id = m.team_id
    where m.assignment_id = p_assignment_id and m.user_id = v_profile.id
    limit 1;

    if found and lower(v_existing_team_name) <> lower(trim(v_row->>'team')) then
      raise exception 'Student ID % is already assigned to team "%".', trim(v_row->>'student_id'), v_existing_team_name;
    end if;
  end loop;

  -- Check every target team and its final capacity before inserting anything.
  for v_group in
    select
      lower(trim(item.value->>'team')) as team_key,
      (array_agg(trim(item.value->>'team') order by item.ordinality))[1] as team_name,
      (array_agg(trim(item.value->>'topic') order by item.ordinality))[1] as topic
    from jsonb_array_elements(p_rows) with ordinality as item(value, ordinality)
    group by lower(trim(item.value->>'team'))
    order by min(item.ordinality)
  loop
    select count(*) into v_matches
    from public.teams
    where assignment_id = p_assignment_id and lower(name) = v_group.team_key;

    if v_matches > 1 then
      raise exception 'More than one existing team matches "%". Resolve the duplicate team names before importing.', v_group.team_name;
    end if;

    v_team_id := null;
    v_existing_members := 0;

    if v_matches = 1 then
      select id, topic into v_team_id, v_existing_topic
      from public.teams
      where assignment_id = p_assignment_id and lower(name) = v_group.team_key;

      if lower(trim(v_existing_topic)) <> lower(v_group.topic) then
        raise exception 'Team "%" already exists with a different topic.', v_group.team_name;
      end if;

      select count(*) into v_existing_members
      from public.team_members
      where team_id = v_team_id;
    end if;

    select count(*) into v_new_members
    from (
      select distinct p.id
      from jsonb_array_elements(p_rows) as item(value)
      join public.profiles p on lower(p.login_id) = lower(trim(item.value->>'student_id'))
      where lower(trim(item.value->>'team')) = v_group.team_key
    ) incoming
    where not exists (
      select 1 from public.team_members m
      where m.assignment_id = p_assignment_id
        and m.user_id = incoming.id
    );

    if v_existing_members + v_new_members > v_assignment.max_team_size then
      raise exception 'Team "%" would exceed the maximum size of %.', v_group.team_name, v_assignment.max_team_size;
    end if;
  end loop;

  -- All validation has passed. Create missing teams and assign existing users.
  for v_group in
    select
      lower(trim(item.value->>'team')) as team_key,
      (array_agg(trim(item.value->>'team') order by item.ordinality))[1] as team_name,
      (array_agg(trim(item.value->>'topic') order by item.ordinality))[1] as topic
    from jsonb_array_elements(p_rows) with ordinality as item(value, ordinality)
    group by lower(trim(item.value->>'team'))
    order by min(item.ordinality)
  loop
    select id into v_team_id
    from public.teams
    where assignment_id = p_assignment_id and lower(name) = v_group.team_key
    limit 1;

    if v_team_id is null then
      select p.id into v_first_user_id
      from jsonb_array_elements(p_rows) with ordinality as item(value, ordinality)
      join public.profiles p on lower(p.login_id) = lower(trim(item.value->>'student_id'))
      where lower(trim(item.value->>'team')) = v_group.team_key
      order by item.ordinality
      limit 1;

      insert into public.teams(assignment_id, name, topic, created_by)
      values (p_assignment_id, v_group.team_name, v_group.topic, v_first_user_id)
      returning id into v_team_id;

      v_teams_created := v_teams_created + 1;
    end if;

    v_group_added := 0;
    for v_row in
      select value from jsonb_array_elements(p_rows)
      where lower(trim(value->>'team')) = v_group.team_key
    loop
      select id into v_first_user_id
      from public.profiles
      where lower(login_id) = lower(trim(v_row->>'student_id'));

      insert into public.team_members(assignment_id, team_id, user_id)
      values (p_assignment_id, v_team_id, v_first_user_id)
      on conflict (assignment_id, user_id) do nothing;

      if found then
        v_memberships_added := v_memberships_added + 1;
        v_group_added := v_group_added + 1;
      else
        v_already_assigned := v_already_assigned + 1;
      end if;
    end loop;

    insert into public.audit_log(team_id, actor_id, action, note)
    values (
      v_team_id,
      auth.uid(),
      'ROSTER_IMPORTED',
      'Roster import processed ' || v_group_added || ' new member(s) for team ' || v_group.team_name || '.'
    );
  end loop;

  return jsonb_build_object(
    'rows_processed', v_rows_processed,
    'memberships_added', v_memberships_added,
    'already_assigned', v_already_assigned,
    'teams_created', v_teams_created
  );
end;
$$;

revoke all on function public.import_assignment_roster(uuid, jsonb) from public, anon;
grant execute on function public.import_assignment_roster(uuid, jsonb) to authenticated;
