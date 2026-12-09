-- Core review integrity: resolve peer review on majority and require
-- submitted evidence before a teacher can override a task.
create or replace function public.cast_task_review_vote(p_task_id uuid, p_decision text, p_comment text default '')
returns text language plpgsql security definer set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_members integer;
  v_votes integer;
  v_accepts integer;
  v_required_accepts integer;
  v_remaining integer;
  v_result text;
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

  select count(*)-1 into v_members
  from public.team_members where team_id=v_task.team_id;
  select count(*),count(*) filter (where decision='ACCEPT')
  into v_votes,v_accepts
  from public.reviews where task_id=p_task_id and round=v_task.review_round;

  v_required_accepts := (v_members / 2) + 1;
  v_remaining := v_members - v_votes;
  v_result := 'WAITING';

  if v_accepts >= v_required_accepts then
    update public.tasks set status='COMPLETED',completed_at=now() where id=p_task_id;
    v_result := 'COMPLETED';
    insert into public.audit_log(team_id,task_id,actor_id,action,note)
    values (v_task.team_id,p_task_id,auth.uid(),'PEER_ACCEPTED',
      'Task accepted by peer review in round '||v_task.review_round||' after an acceptance majority.');
  elsif v_accepts + v_remaining < v_required_accepts then
    update public.tasks set status='IN_PROGRESS',completed_at=null,submitted_at=null where id=p_task_id;
    v_result := 'REWORK';
    insert into public.audit_log(team_id,task_id,actor_id,action,note)
    values (v_task.team_id,p_task_id,auth.uid(),'PEER_RETURNED',
      'Task returned for rework after round '||v_task.review_round||'; an acceptance majority was no longer possible.');
  end if;

  return v_result;
end;
$$;

create or replace function public.teacher_override_task(p_task_id uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if p_decision is null or p_decision not in ('ACCEPT','RETURN') or length(trim(coalesce(p_note,'')))=0 then
    raise exception 'Choose a decision and enter a reason.';
  end if;

  select t.* into v_task
  from public.tasks t
  join public.teams tm on tm.id=t.team_id
  join public.assignments a on a.id=tm.assignment_id
  where t.id=p_task_id
    and a.teacher_id=auth.uid()
    and exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='TEACHER')
  for update of t;

  if not found then raise exception 'You do not teach this assignment.'; end if;
  if v_task.status not in ('IN_REVIEW','IN_PROGRESS')
     or v_task.review_round < 1
     or length(trim(coalesce(v_task.evidence,'')))=0 then
    raise exception 'Teacher decisions are available only after a student has submitted evidence for review.';
  end if;

  if p_decision='ACCEPT' then
    update public.tasks set status='COMPLETED',completed_at=now() where id=p_task_id;
  else
    update public.tasks set status='IN_PROGRESS',completed_at=null,submitted_at=null where id=p_task_id;
  end if;

  insert into public.audit_log(team_id,task_id,actor_id,action,note)
  values (v_task.team_id,p_task_id,auth.uid(),case when p_decision='ACCEPT' then 'TEACHER_ACCEPT' else 'TEACHER_RETURN' end,trim(p_note));
end;
$$;
