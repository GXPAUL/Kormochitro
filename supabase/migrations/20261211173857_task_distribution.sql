-- Kormochitro v0.5: atomic workload-aware task distribution and reassignment.
-- Legacy effort_points and progress_updates columns remain for old records only.
-- New parts are stored as ordinary tasks with the minimum legacy value (1); it is
-- not shown or used as a contribution score.

create or replace function public.add_team_task_parts(p_team_id uuid, p_tasks jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_members integer;
  v_assignment_deadline date;
  v_team_lead uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in required.';
  end if;

  select t.created_by
    into v_team_lead
    from public.teams as t
   where t.id = p_team_id
   for update;

  if not found then
    raise exception 'Team not found.';
  end if;
  if v_team_lead <> auth.uid() then
    raise exception 'Only the team lead can distribute tasks.';
  end if;

  select count(*)
    into v_members
    from public.team_members as m
   where m.team_id = p_team_id;

  if v_members < 2 then
    raise exception 'A team needs at least two members before task distribution.';
  end if;

  select a.deadline
    into v_assignment_deadline
    from public.teams as t
    join public.assignments as a on a.id = t.assignment_id
   where t.id = p_team_id;

  if jsonb_typeof(p_tasks) is distinct from 'array'
     or jsonb_array_length(p_tasks) <> v_members then
    raise exception 'The distribution must contain exactly one part for every team member.';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_tasks) as x(title text, task_type text, deadline date, assignee_id uuid)
     where length(trim(coalesce(x.title, ''))) not between 2 and 160
        or x.task_type is null
        or x.task_type not in ('CODE','DESIGN','DOCUMENT','CALCULATION','PRESENTATION','OTHER')
        or x.deadline is null
        or x.deadline > v_assignment_deadline
        or x.assignee_id is null
        or not exists (
          select 1 from public.team_members as m
           where m.team_id = p_team_id and m.user_id = x.assignee_id
        )
  ) then
    raise exception 'Every part needs a valid title, type, deadline and current team member.';
  end if;

  if exists (
    select x.assignee_id
      from jsonb_to_recordset(p_tasks) as x(assignee_id uuid)
     group by x.assignee_id
    having count(*) <> 1
  ) or (
    select count(distinct x.assignee_id)
      from jsonb_to_recordset(p_tasks) as x(assignee_id uuid)
  ) <> v_members then
    raise exception 'Each team member must receive exactly one part.';
  end if;

  insert into public.tasks (
    team_id, title, description, task_type, effort_points, deadline,
    assignee_id, status, review_round, assign_reason, evidence
  )
  select
    p_team_id,
    trim(x.title),
    coalesce(x.description, ''),
    x.task_type,
    1,
    x.deadline,
    x.assignee_id,
    'PENDING',
    0,
    coalesce(x.assign_reason, 'Workload-aware random distribution'),
    ''
  from jsonb_to_recordset(p_tasks) as x(
    title text,
    description text,
    task_type text,
    deadline date,
    assignee_id uuid,
    assign_reason text
  );

  get diagnostics v_count = row_count;

  insert into public.audit_log (team_id, actor_id, action, note)
  values (
    p_team_id,
    auth.uid(),
    'TASKS_DISTRIBUTED',
    v_count || ' task parts distributed across the team.'
  );

  return v_count;
end;
$$;

create or replace function public.reassign_team_task(
  p_task_id uuid,
  p_new_assignee_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks%rowtype;
  v_team_lead uuid;
  v_old_name text;
  v_new_name text;
  v_reason text;
begin
  if auth.uid() is null then
    raise exception 'Sign in required.';
  end if;

  select * into v_task
    from public.tasks
   where id = p_task_id
   for update;

  if not found then
    raise exception 'Task not found.';
  end if;

  select t.created_by
    into v_team_lead
    from public.teams as t
   where t.id = v_task.team_id
   for update;

  if v_team_lead is distinct from auth.uid() then
    raise exception 'Only the team lead can reassign this task.';
  end if;

  if v_task.status not in ('PENDING','IN_PROGRESS') then
    raise exception 'Only pending or in-progress tasks can be reassigned.';
  end if;

  if p_new_assignee_id is null
     or p_new_assignee_id = v_task.assignee_id
     or not exists (
       select 1 from public.team_members as m
        where m.team_id = v_task.team_id and m.user_id = p_new_assignee_id
     ) then
    raise exception 'Choose a different current team member.';
  end if;

  v_reason := coalesce(nullif(trim(p_reason), ''), 'Team lead reassigned the task.');
  if length(v_reason) > 240 then
    raise exception 'The reassignment reason is too long.';
  end if;

  select p.full_name into v_old_name
    from public.profiles as p where p.id = v_task.assignee_id;
  select p.full_name into v_new_name
    from public.profiles as p where p.id = p_new_assignee_id;

  update public.tasks
     set assignee_id = p_new_assignee_id,
         assign_reason = v_reason
   where id = p_task_id;

  insert into public.audit_log (team_id, task_id, actor_id, action, note)
  values (
    v_task.team_id,
    p_task_id,
    auth.uid(),
    'TASK_REASSIGNED',
    v_task.title || ': reassigned from ' || coalesce(v_old_name, 'previous owner') ||
    ' to ' || coalesce(v_new_name, 'new owner') || '. ' || v_reason
  );
end;
$$;

revoke all on function public.add_team_task_parts(uuid,jsonb) from public, anon;
revoke all on function public.reassign_team_task(uuid,uuid,text) from public, anon;
grant execute on function public.add_team_task_parts(uuid,jsonb) to authenticated;
grant execute on function public.reassign_team_task(uuid,uuid,text) to authenticated;
