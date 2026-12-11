begin;

alter table public.tasks add column if not exists expected_result text not null default '';

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid references public.teams(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 140),
  body text not null default '' check (length(body) <= 500),
  target_page text not null default 'My Work',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create table if not exists public.task_handover_requests (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  reason text not null check (length(trim(reason)) between 2 and 500),
  status text not null default 'OPEN' check (status in ('OPEN','RESOLVED')),
  resolved_by uuid references public.profiles(id),
  resolved_to uuid references public.profiles(id),
  resolution_note text not null default '',
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists task_handover_one_open_request_idx
  on public.task_handover_requests(task_id) where status = 'OPEN';
create index if not exists task_handover_task_created_idx on public.task_handover_requests(task_id, created_at desc);
alter table public.task_handover_requests enable row level security;
revoke all on public.task_handover_requests from anon, authenticated;
grant select on public.task_handover_requests to authenticated;

drop policy if exists handover_requests_select_team on public.task_handover_requests;
create policy handover_requests_select_team on public.task_handover_requests
  for select to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_handover_requests.task_id
        and (
          exists (select 1 from public.team_members m where m.team_id=t.team_id and m.user_id=(select auth.uid()))
          or exists (
            select 1 from public.teams tm
            join public.assignments a on a.id=tm.assignment_id
            where tm.id=t.team_id and a.teacher_id=(select auth.uid())
          )
        )
    )
  );

create or replace function public.create_flexible_team_task(p_team_id uuid, p_task jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_assignee uuid;
  v_assignment_deadline date;
  v_title text := trim(coalesce(p_task->>'title',''));
  v_description text := trim(coalesce(p_task->>'description',''));
  v_expected text := trim(coalesce(p_task->>'expected_result',''));
  v_type text := upper(coalesce(nullif(p_task->>'task_type',''),'OTHER'));
  v_deadline date := nullif(p_task->>'deadline','')::date;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (select 1 from public.teams tm where tm.id=p_team_id and tm.created_by=auth.uid()) then
    raise exception 'Only the team lead can create team tasks.';
  end if;
  if length(v_title)<2 or length(v_title)>160 then raise exception 'Task title must be between 2 and 160 characters.'; end if;
  if length(v_description)>2000 or length(v_expected)>2000 then
    raise exception 'Instructions and expected result must be 2,000 characters or fewer.';
  end if;
  if v_type not in ('CODE','DESIGN','DOCUMENT','CALCULATION','PRESENTATION','OTHER') then
    raise exception 'Choose a valid task category.';
  end if;
  if v_deadline is null then raise exception 'Choose a task deadline.'; end if;
  select a.deadline into v_assignment_deadline
  from public.teams tm join public.assignments a on a.id=tm.assignment_id where tm.id=p_team_id;
  if v_deadline>v_assignment_deadline then raise exception 'Task deadline cannot be after the assignment deadline.'; end if;
  v_assignee := nullif(p_task->>'assignee_id','')::uuid;
  if v_assignee is not null and not exists (
    select 1 from public.team_members m where m.team_id=p_team_id and m.user_id=v_assignee
  ) then raise exception 'Choose a current member of this team.'; end if;

  insert into public.tasks(team_id,title,description,expected_result,task_type,effort_points,deadline,assignee_id,status,review_round,assign_reason,evidence)
  values (p_team_id,v_title,v_description,v_expected,v_type,1,v_deadline,v_assignee,'PENDING',0,
    case when v_assignee is null then 'Unassigned by team lead' else 'Assigned by team lead' end,'')
  returning id into v_id;
  insert into public.audit_log(team_id,task_id,actor_id,action,note)
  values (p_team_id,v_id,auth.uid(),'TASK_ADDED',
    case when v_assignee is null then 'Task created without an owner.' else 'Task created and assigned by team lead.' end);
  return v_id;
end;
$$;
revoke all on function public.create_flexible_team_task(uuid,jsonb) from public, anon;
grant execute on function public.create_flexible_team_task(uuid,jsonb) to authenticated;

create or replace function public.request_task_handover(p_task_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_task public.tasks%rowtype;
  v_request_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if length(trim(coalesce(p_reason,'')))<2 or length(trim(p_reason))>500 then
    raise exception 'Explain why you need this task handed over (2–500 characters).';
  end if;
  select * into v_task from public.tasks where id=p_task_id for update;
  if not found then raise exception 'Task not found.'; end if;
  if v_task.assignee_id is distinct from auth.uid() then raise exception 'Only the current task owner can request a handover.'; end if;
  if v_task.status not in ('PENDING','IN_PROGRESS') then raise exception 'Only pending or in-progress tasks can be handed over.'; end if;
  if exists (select 1 from public.task_handover_requests r where r.task_id=p_task_id and r.status='OPEN') then
    raise exception 'A handover request is already open for this task.';
  end if;
  insert into public.task_handover_requests(task_id,requested_by,reason)
  values (p_task_id,auth.uid(),trim(p_reason)) returning id into v_request_id;
  insert into public.audit_log(team_id,task_id,actor_id,action,note)
  values (v_task.team_id,p_task_id,auth.uid(),'HANDOVER_REQUESTED',trim(p_reason));
  return v_request_id;
end;
$$;
revoke all on function public.request_task_handover(uuid,text) from public, anon;
grant execute on function public.request_task_handover(uuid,text) to authenticated;

create or replace function public.resolve_task_handover(p_request_id uuid,p_new_assignee_id uuid,p_resolution_note text default '')
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_request public.task_handover_requests%rowtype;
  v_task public.tasks%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select r.* into v_request
  from public.task_handover_requests r
  join public.tasks t on t.id=r.task_id
  join public.teams tm on tm.id=t.team_id
  where r.id=p_request_id and r.status='OPEN' and tm.created_by=auth.uid()
  for update of r;
  if not found then raise exception 'Open handover request not found for your team.'; end if;
  select * into v_task from public.tasks where id=v_request.task_id for update;
  if v_task.status not in ('PENDING','IN_PROGRESS') then raise exception 'This task can no longer be handed over.'; end if;
  if p_new_assignee_id is null or p_new_assignee_id=v_task.assignee_id or not exists (
    select 1 from public.team_members m where m.team_id=v_task.team_id and m.user_id=p_new_assignee_id
  ) then raise exception 'Choose a different current team member to take over.'; end if;

  update public.tasks set assignee_id=p_new_assignee_id,
    assign_reason='Handover: ' || coalesce(nullif(trim(p_resolution_note),''),v_request.reason)
  where id=v_task.id;
  update public.task_handover_requests set status='RESOLVED',resolved_by=auth.uid(),
    resolved_to=p_new_assignee_id,resolution_note=coalesce(trim(p_resolution_note),''),resolved_at=now()
  where id=p_request_id;
  insert into public.audit_log(team_id,task_id,actor_id,action,note)
  values (v_task.team_id,v_task.id,auth.uid(),'HANDOVER_RESOLVED',
    'Task handed over to a new owner. ' || coalesce(trim(p_resolution_note),v_request.reason));
end;
$$;
revoke all on function public.resolve_task_handover(uuid,uuid,text) from public, anon;
grant execute on function public.resolve_task_handover(uuid,uuid,text) to authenticated;

create or replace function private.enqueue_notification(p_recipient uuid,p_team uuid,p_task uuid,p_title text,p_body text,p_target_page text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_recipient is null then return; end if;
  insert into public.notifications(recipient_id,team_id,task_id,title,body,target_page)
  values (p_recipient,p_team,p_task,left(coalesce(p_title,'Update'),140),left(coalesce(p_body,''),500),
    coalesce(nullif(p_target_page,''),'My Work'));
end;
$$;
revoke all on function private.enqueue_notification(uuid,uuid,uuid,text,text,text) from public, anon, authenticated;

create or replace function private.notify_task_events()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_member record; v_teacher uuid; v_team_name text;
begin
  select a.teacher_id,tm.name into v_teacher,v_team_name
  from public.teams tm join public.assignments a on a.id=tm.assignment_id where tm.id=new.team_id;
  if tg_op='INSERT' then
    if new.assignee_id is not null then
      perform private.enqueue_notification(new.assignee_id,new.team_id,new.id,'New task assigned',
        'You are responsible for "'||new.title||'". Due '||new.deadline::text||'.','Tasks');
    end if;
    return new;
  end if;
  if new.assignee_id is distinct from old.assignee_id then
    if old.assignee_id is not null then
      perform private.enqueue_notification(old.assignee_id,new.team_id,new.id,'Task ownership changed',
        '"'||new.title||'" has been transferred to another teammate.','Tasks');
    end if;
    if new.assignee_id is not null then
      perform private.enqueue_notification(new.assignee_id,new.team_id,new.id,'Task handed over to you',
        'You are now responsible for "'||new.title||'". Existing notes and submissions remain attached.','Tasks');
    end if;
  end if;
  if new.status is distinct from old.status then
    if new.status='IN_REVIEW' then
      for v_member in select m.user_id from public.team_members m
        where m.team_id=new.team_id and m.user_id is distinct from new.assignee_id
      loop
        perform private.enqueue_notification(v_member.user_id,new.team_id,new.id,'Submission ready for review',
          '"'||new.title||'" has been submitted by a teammate.','Reviews');
      end loop;
      perform private.enqueue_notification(v_teacher,new.team_id,new.id,'Team submission received',
        v_team_name||' submitted "'||new.title||'".','Monitor');
    elsif new.status='COMPLETED' then
      for v_member in select m.user_id from public.team_members m where m.team_id=new.team_id
      loop
        perform private.enqueue_notification(v_member.user_id,new.team_id,new.id,'Task accepted',
          '"'||new.title||'" has been accepted.','My Team');
      end loop;
      perform private.enqueue_notification(v_teacher,new.team_id,new.id,'Task accepted',
        v_team_name||' completed "'||new.title||'".','Monitor');
    elsif new.status='IN_PROGRESS' and old.status='IN_REVIEW' and new.assignee_id is not null then
      perform private.enqueue_notification(new.assignee_id,new.team_id,new.id,'Changes requested',
        'Your task "'||new.title||'" needs another revision.','Progress');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_task_events() from public, anon, authenticated;

create or replace function private.notify_review_events()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_task public.tasks%rowtype; v_title text;
begin
  select * into v_task from public.tasks where id=new.task_id;
  if not found or v_task.assignee_id is null then return new; end if;
  v_title := case new.decision
    when 'ACCEPT' then 'Teammate accepted your work'
    when 'NEEDS_CHANGES' then 'Changes requested on your work'
    else 'Teammate rejected your work'
  end;
  perform private.enqueue_notification(v_task.assignee_id,v_task.team_id,v_task.id,v_title,
    left(new.comment,500),'Progress');
  return new;
end;
$$;
revoke all on function private.notify_review_events() from public, anon, authenticated;

create or replace function private.notify_handover_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_lead uuid; v_title text;
begin
  select tm.created_by,t.title into v_lead,v_title
  from public.tasks t join public.teams tm on tm.id=t.team_id where t.id=new.task_id;
  if v_lead is not null and v_lead is distinct from new.requested_by then
    perform private.enqueue_notification(v_lead,null,new.task_id,'Handover requested',
      'A teammate needs "'||v_title||'" transferred: '||new.reason,'My Team');
  end if;
  return new;
end;
$$;
revoke all on function private.notify_handover_request() from public, anon, authenticated;

drop trigger if exists tasks_notify_events on public.tasks;
create trigger tasks_notify_events after insert or update of assignee_id,status on public.tasks
  for each row execute function private.notify_task_events();
drop trigger if exists reviews_notify_author on public.reviews;
create trigger reviews_notify_author after insert on public.reviews
  for each row execute function private.notify_review_events();
drop trigger if exists handover_request_notify_lead on public.task_handover_requests;
create trigger handover_request_notify_lead after insert on public.task_handover_requests
  for each row execute function private.notify_handover_request();

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;

commit;
