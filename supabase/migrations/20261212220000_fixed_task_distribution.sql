begin;

create table if not exists public.task_distribution_template_parents (
  template_key text not null check (template_key in ('A','B','C')),
  team_size integer not null check (team_size in (3,4,5)),
  parent_code text not null,
  title text not null,
  display_order integer not null,
  primary key (template_key, parent_code),
  unique (template_key, display_order)
);

alter table public.task_distribution_template_parents enable row level security;

create table if not exists public.task_distribution_template_items (
  template_key text not null,
  parent_code text not null,
  title text not null,
  description text not null default '',
  task_type text not null check (task_type in ('CODE','DESIGN','DOCUMENT','CALCULATION','PRESENTATION','OTHER')),
  display_order integer not null,
  workload_points integer not null default 10 check (workload_points = 10),
  primary key (template_key, parent_code, display_order),
  foreign key (template_key, parent_code)
    references public.task_distribution_template_parents(template_key, parent_code) on delete cascade
);

alter table public.task_distribution_template_items enable row level security;

insert into public.task_distribution_template_parents (template_key,team_size,parent_code,title,display_order) values
('A',3,'A1','Planning & System Design',1),
('A',3,'A2','Development & Implementation',2),
('A',3,'A3','Testing & Project Finalization',3),
('B',4,'B1','Planning & Architecture',1),
('B',4,'B2','Database & Backend',2),
('B',4,'B3','Frontend & Algorithms',3),
('B',4,'B4','Testing & Documentation',4),
('C',5,'C1','Planning & Requirements',1),
('C',5,'C2','System Design',2),
('C',5,'C3','Development',3),
('C',5,'C4','Database & Technical Implementation',4),
('C',5,'C5','Quality & Finalization',5)
on conflict (template_key,parent_code) do update
set team_size=excluded.team_size,title=excluded.title,display_order=excluded.display_order;

insert into public.task_distribution_template_items
(template_key,parent_code,title,description,task_type,display_order,workload_points) values
('A','A1','Requirement Analysis & Problem Identification','Identify the problem, users and project requirements.','DOCUMENT',1,10),
('A','A1','System Architecture Design','Define the main components and how they interact.','DESIGN',2,10),
('A','A1','UML Design','Prepare the UML diagrams needed to explain the system.','DESIGN',3,10),
('A','A2','Database Design & Management','Design the data model and plan how data is stored and managed.','CODE',1,10),
('A','A2','Frontend / User Interface Development','Build the user-facing screens and interactions.','CODE',2,10),
('A','A2','Backend & Core Logic Development','Implement the application logic and backend behaviour.','CODE',3,10),
('A','A3','Algorithm & Data Structure Implementation','Implement the algorithms and data structures required by the project.','CODE',1,10),
('A','A3','Testing, Debugging & Validation','Test the system, identify defects and verify expected behaviour.','OTHER',2,10),
('A','A3','Technical Documentation & Project Report','Document the implementation and prepare the technical report.','DOCUMENT',3,10),
('B','B1','Requirement Analysis & Problem Identification','Identify the problem, users and project requirements.','DOCUMENT',1,10),
('B','B1','System Architecture & UML Design','Define the system structure and prepare its UML diagrams.','DESIGN',2,10),
('B','B2','Database Design & Management','Design the data model and plan how data is stored and managed.','CODE',1,10),
('B','B2','Backend & Core Logic Development','Implement the application logic and backend behaviour.','CODE',2,10),
('B','B3','Frontend / User Interface Development','Build the user-facing screens and interactions.','CODE',1,10),
('B','B3','Algorithm & Data Structure Implementation','Implement the algorithms and data structures required by the project.','CODE',2,10),
('B','B4','Testing, Debugging & Validation','Test the system, identify defects and verify expected behaviour.','OTHER',1,10),
('B','B4','Technical Documentation & Project Report','Document the implementation and prepare the technical report.','DOCUMENT',2,10),
('C','C1','Requirement Analysis & Problem Identification','Identify the problem, users and project requirements.','DOCUMENT',1,10),
('C','C1','Project Scope & Feasibility Analysis','Define project boundaries and assess feasibility.','DOCUMENT',2,10),
('C','C2','System Architecture Design','Define the main components and how they interact.','DESIGN',1,10),
('C','C2','UML Design','Prepare the UML diagrams needed to explain the system.','DESIGN',2,10),
('C','C3','Frontend / User Interface Development','Build the user-facing screens and interactions.','CODE',1,10),
('C','C3','Backend & Core Logic Development','Implement the application logic and backend behaviour.','CODE',2,10),
('C','C4','Database Design & Management','Design the data model and plan how data is stored and managed.','CODE',1,10),
('C','C4','Algorithm & Data Structure Implementation','Implement the algorithms and data structures required by the project.','CODE',2,10),
('C','C5','Testing, Debugging & Validation','Test the system, identify defects and verify expected behaviour.','OTHER',1,10),
('C','C5','Technical Documentation & Project Report','Document the implementation and prepare the technical report.','DOCUMENT',2,10)
on conflict (template_key,parent_code,display_order) do update
set title=excluded.title,description=excluded.description,task_type=excluded.task_type,workload_points=excluded.workload_points;

create table if not exists public.task_distribution_allocations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null unique references public.teams(id) on delete cascade,
  template_key text not null check (template_key in ('A','B','C')),
  team_size integer not null check (team_size in (3,4,5)),
  generated_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check ((template_key='A' and team_size=3) or (template_key='B' and team_size=4) or (template_key='C' and team_size=5))
);

create table if not exists public.task_distribution_parent_tasks (
  id uuid primary key default gen_random_uuid(),
  allocation_id uuid not null references public.task_distribution_allocations(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  parent_code text not null,
  title text not null,
  assignee_id uuid not null references public.profiles(id),
  display_order integer not null,
  created_at timestamptz not null default now(),
  unique (allocation_id,parent_code),
  unique (allocation_id,assignee_id)
);

alter table public.tasks add column if not exists parent_task_id uuid
  references public.task_distribution_parent_tasks(id) on delete set null;
alter table public.tasks add column if not exists workload_points integer not null default 10
  check (workload_points=10);

create index if not exists task_distribution_parent_team_idx
  on public.task_distribution_parent_tasks(team_id,display_order);
create index if not exists tasks_parent_task_idx on public.tasks(parent_task_id);

alter table public.task_distribution_allocations enable row level security;
alter table public.task_distribution_parent_tasks enable row level security;
revoke all on public.task_distribution_template_parents from anon, authenticated;
revoke all on public.task_distribution_template_items from anon, authenticated;
revoke all on public.task_distribution_allocations from anon, authenticated;
revoke all on public.task_distribution_parent_tasks from anon, authenticated;
grant select on public.task_distribution_allocations to authenticated;
grant select on public.task_distribution_parent_tasks to authenticated;

drop policy if exists task_distribution_allocations_read_team on public.task_distribution_allocations;
create policy task_distribution_allocations_read_team on public.task_distribution_allocations
for select to authenticated using (
  exists (select 1 from public.team_members m where m.team_id=task_distribution_allocations.team_id and m.user_id=(select auth.uid()))
  or exists (
    select 1 from public.teams tm join public.assignments a on a.id=tm.assignment_id
    where tm.id=task_distribution_allocations.team_id and a.teacher_id=(select auth.uid())
  )
);

drop policy if exists task_distribution_parent_tasks_read_team on public.task_distribution_parent_tasks;
create policy task_distribution_parent_tasks_read_team on public.task_distribution_parent_tasks
for select to authenticated using (
  exists (select 1 from public.team_members m where m.team_id=task_distribution_parent_tasks.team_id and m.user_id=(select auth.uid()))
  or exists (
    select 1 from public.teams tm join public.assignments a on a.id=tm.assignment_id
    where tm.id=task_distribution_parent_tasks.team_id and a.teacher_id=(select auth.uid())
  )
);

create or replace function private.prevent_membership_after_task_distribution()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.task_distribution_allocations d where d.team_id=old.team_id) then
      raise exception 'This team already has a saved task distribution. Its membership is locked to preserve the allocation.';
    end if;
    return old;
  end if;
  if exists (select 1 from public.task_distribution_allocations d where d.team_id=new.team_id) then
    raise exception 'This team already has a saved task distribution. Its membership is locked to preserve the allocation.';
  end if;
  if tg_op = 'UPDATE' and new.team_id is distinct from old.team_id
     and exists (select 1 from public.task_distribution_allocations d where d.team_id=old.team_id) then
    raise exception 'This team already has a saved task distribution. Its membership is locked to preserve the allocation.';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_membership_after_task_distribution() from public, anon, authenticated;
drop trigger if exists team_members_lock_after_distribution on public.team_members;
create trigger team_members_lock_after_distribution
before insert or delete or update of team_id, user_id on public.team_members
for each row execute function private.prevent_membership_after_task_distribution();

create or replace function public.generate_team_task_distribution(p_team_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_lead uuid;
  v_member_count integer;
  v_template_key text;
  v_members uuid[];
  v_member_index integer := 1;
  v_deadline date;
  v_allocation_id uuid;
  v_parent record;
  v_parent_task_id uuid;
  v_created_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;

  select tm.created_by into v_lead
  from public.teams tm where tm.id=p_team_id for update;
  if not found then raise exception 'Team not found.'; end if;
  if v_lead is distinct from auth.uid() then raise exception 'Only the team lead can generate the task distribution.'; end if;

  if exists (select 1 from public.task_distribution_allocations d where d.team_id=p_team_id) then
    select id,template_key,team_size into v_allocation_id,v_template_key,v_member_count
    from public.task_distribution_allocations where team_id=p_team_id;
    return jsonb_build_object('created',false,'allocation_id',v_allocation_id,'template_key',v_template_key,'team_size',v_member_count);
  end if;

  select count(*) into v_member_count from public.team_members m where m.team_id=p_team_id;
  if v_member_count not in (3,4,5) then
    raise exception 'Task distribution supports teams of exactly 3, 4 or 5 members.';
  end if;
  if exists (select 1 from public.tasks t where t.team_id=p_team_id) then
    raise exception 'This team already has tasks. Start distribution only on an empty team task board.';
  end if;

  v_template_key := case v_member_count when 3 then 'A' when 4 then 'B' when 5 then 'C' end;
  select a.deadline into v_deadline
  from public.teams tm join public.assignments a on a.id=tm.assignment_id
  where tm.id=p_team_id;
  if v_deadline is null then raise exception 'The assignment deadline could not be found.'; end if;

  select array_agg(m.user_id order by m.user_id) into v_members
  from public.team_members m where m.team_id=p_team_id;

  insert into public.task_distribution_allocations(team_id,template_key,team_size,generated_by)
  values (p_team_id,v_template_key,v_member_count,auth.uid())
  returning id into v_allocation_id;

  for v_parent in
    select p.parent_code,p.title,p.display_order
    from public.task_distribution_template_parents p
    where p.template_key=v_template_key
    order by random()
  loop
    v_parent_task_id := gen_random_uuid();
    insert into public.task_distribution_parent_tasks
      (id,allocation_id,team_id,parent_code,title,assignee_id,display_order)
    values
      (v_parent_task_id,v_allocation_id,p_team_id,v_parent.parent_code,v_parent.title,
       v_members[v_member_index],v_parent.display_order);

    insert into public.tasks
      (team_id,parent_task_id,title,description,task_type,effort_points,workload_points,deadline,
       assignee_id,status,review_round,assign_reason,evidence)
    select
      p_team_id,v_parent_task_id,i.title,i.description,i.task_type,1,i.workload_points,v_deadline,
      v_members[v_member_index],'PENDING',0,'Fixed parent-task allocation',''
    from public.task_distribution_template_items i
    where i.template_key=v_template_key and i.parent_code=v_parent.parent_code
    order by i.display_order;

    get diagnostics v_created_count = row_count;
    v_member_index := v_member_index + 1;
  end loop;

  if v_member_index <> v_member_count + 1 then
    raise exception 'The selected template is incomplete. No allocation was saved.';
  end if;

  insert into public.audit_log(team_id,actor_id,action,note)
  values (p_team_id,auth.uid(),'TASKS_DISTRIBUTED',
    'Template '||v_template_key||' distributed across '||v_member_count||' members. Each member received one complete parent task.');

  return jsonb_build_object('created',true,'allocation_id',v_allocation_id,'template_key',v_template_key,'team_size',v_member_count);
end;
$$;

revoke all on function public.generate_team_task_distribution(uuid) from public, anon;
grant execute on function public.generate_team_task_distribution(uuid) to authenticated;

commit;
