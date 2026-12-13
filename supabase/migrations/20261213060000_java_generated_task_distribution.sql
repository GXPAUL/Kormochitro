begin;

-- Java chooses the randomized parent-task order. PostgreSQL still performs
-- the complete save in one transaction and checks the signed-in team lead.
create or replace function public.save_team_task_distribution_java(
  p_team_id uuid,
  p_parent_assignments jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team_lead uuid;
  v_member_count integer;
  v_parent_count integer;
  v_template_key text;
  v_deadline date;
  v_allocation_id uuid;
  v_parent record;
  v_assignee_id uuid;
  v_parent_task_id uuid;
  v_created_count integer := 0;
  v_inserted_count integer;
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

  if v_team_lead is distinct from auth.uid() then
    raise exception 'Only the team lead can generate the task distribution.';
  end if;

  select d.id, d.template_key, d.team_size
    into v_allocation_id, v_template_key, v_member_count
    from public.task_distribution_allocations as d
   where d.team_id = p_team_id;

  if found then
    return jsonb_build_object(
      'created', false,
      'allocation_id', v_allocation_id,
      'template_key', v_template_key,
      'team_size', v_member_count
    );
  end if;

  select count(*)
    into v_member_count
    from public.team_members as m
   where m.team_id = p_team_id;

  if v_member_count not in (3, 4, 5) then
    raise exception 'Task distribution supports teams of exactly 3, 4 or 5 members.';
  end if;

  if exists (
    select 1
      from public.tasks as t
     where t.team_id = p_team_id
  ) then
    raise exception 'This team already has tasks. Start distribution only on an empty team task board.';
  end if;

  v_template_key := case v_member_count
    when 3 then 'A'
    when 4 then 'B'
    when 5 then 'C'
  end;

  if jsonb_typeof(p_parent_assignments) is distinct from 'array' then
    raise exception 'The Java distribution must contain a list of parent-task assignments.';
  end if;

  if jsonb_array_length(p_parent_assignments) <> v_member_count then
    raise exception 'The distribution must assign one parent task to every team member.';
  end if;

  select count(*)
    into v_parent_count
    from public.task_distribution_template_parents as p
   where p.template_key = v_template_key;

  if v_parent_count <> v_member_count then
    raise exception 'The selected task distribution template is incomplete.';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_parent_assignments)
        as x(parent_code text, assignee_id uuid)
     where x.parent_code is null
        or x.assignee_id is null
        or not exists (
          select 1
            from public.task_distribution_template_parents as p
           where p.template_key = v_template_key
             and p.parent_code = x.parent_code
        )
        or not exists (
          select 1
            from public.team_members as m
           where m.team_id = p_team_id
             and m.user_id = x.assignee_id
        )
  ) then
    raise exception 'Every parent task must be assigned to a current team member.';
  end if;

  if (
    select count(distinct x.parent_code)
      from jsonb_to_recordset(p_parent_assignments)
        as x(parent_code text, assignee_id uuid)
  ) <> v_member_count
  or (
    select count(distinct x.assignee_id)
      from jsonb_to_recordset(p_parent_assignments)
        as x(parent_code text, assignee_id uuid)
  ) <> v_member_count then
    raise exception 'Each parent task and each team member must appear exactly once.';
  end if;

  select a.deadline
    into v_deadline
    from public.teams as t
    join public.assignments as a on a.id = t.assignment_id
   where t.id = p_team_id;

  if v_deadline is null then
    raise exception 'The assignment deadline could not be found.';
  end if;

  insert into public.task_distribution_allocations (
    team_id, template_key, team_size, generated_by
  )
  values (
    p_team_id, v_template_key, v_member_count, auth.uid()
  )
  returning id into v_allocation_id;

  for v_parent in
    select p.parent_code, p.title, p.display_order
      from public.task_distribution_template_parents as p
     where p.template_key = v_template_key
     order by p.display_order
  loop
    select x.assignee_id
      into v_assignee_id
      from jsonb_to_recordset(p_parent_assignments)
        as x(parent_code text, assignee_id uuid)
     where x.parent_code = v_parent.parent_code;

    v_parent_task_id := gen_random_uuid();

    insert into public.task_distribution_parent_tasks (
      id, allocation_id, team_id, parent_code, title, assignee_id, display_order
    )
    values (
      v_parent_task_id, v_allocation_id, p_team_id, v_parent.parent_code,
      v_parent.title, v_assignee_id, v_parent.display_order
    );

    insert into public.tasks (
      team_id, parent_task_id, title, description, task_type, effort_points,
      workload_points, deadline, assignee_id, status, review_round,
      assign_reason, evidence
    )
    select
      p_team_id, v_parent_task_id, i.title, i.description, i.task_type, 1,
      i.workload_points, v_deadline, v_assignee_id, 'PENDING', 0,
      'Java-generated parent-task allocation', ''
    from public.task_distribution_template_items as i
    where i.template_key = v_template_key
      and i.parent_code = v_parent.parent_code
    order by i.display_order;

    get diagnostics v_inserted_count = row_count;
    v_created_count := v_created_count + v_inserted_count;
  end loop;

  insert into public.audit_log (team_id, actor_id, action, note)
  values (
    p_team_id,
    auth.uid(),
    'TASKS_DISTRIBUTED',
    'Template ' || v_template_key || ' distributed by the Java task planner across '
      || v_member_count || ' members. ' || v_created_count || ' tasks created.'
  );

  return jsonb_build_object(
    'created', true,
    'allocation_id', v_allocation_id,
    'template_key', v_template_key,
    'team_size', v_member_count,
    'tasks_created', v_created_count
  );
end;
$$;

revoke all on function public.save_team_task_distribution_java(uuid, jsonb) from public, anon;
grant execute on function public.save_team_task_distribution_java(uuid, jsonb) to authenticated;

commit;
