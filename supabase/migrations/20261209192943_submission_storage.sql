-- Direct task evidence: private document storage, versioned submissions and no
-- unverifiable-hours prerequisite. Existing progress rows are retained as
-- historical data, but a student may submit without logging time.

begin;

create table if not exists public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  round integer not null check (round > 0),
  submitted_by uuid not null references public.profiles(id),
  storage_path text,
  file_name text,
  mime_type text,
  external_url text,
  legacy_reference text,
  note text not null default '',
  created_at timestamptz not null default now(),
  constraint task_submissions_one_version unique (task_id, round),
  constraint task_submissions_has_evidence check (
    storage_path is not null or external_url is not null or legacy_reference is not null
  ),
  constraint task_submissions_file_metadata check (
    (storage_path is null and file_name is null and mime_type is null)
    or
    (storage_path is not null and file_name is not null and mime_type is not null)
  ),
  constraint task_submissions_url_format check (
    external_url is null
    or (length(external_url) <= 2048 and external_url ~* '^https?://[^[:space:]]+$')
  ),
  constraint task_submissions_note_length check (length(note) <= 2000)
);

create index if not exists task_submissions_task_round_idx
  on public.task_submissions(task_id, round desc);

-- Preserve evidence submitted before versioned submissions were introduced.
insert into public.task_submissions(task_id, round, submitted_by, legacy_reference, created_at)
select
  t.id,
  t.review_round,
  t.assignee_id,
  trim(t.evidence),
  coalesce(t.submitted_at, t.created_at, now())
from public.tasks t
where t.review_round > 0
  and t.assignee_id is not null
  and length(trim(coalesce(t.evidence, ''))) > 0
on conflict (task_id, round) do nothing;

alter table public.task_submissions enable row level security;

drop policy if exists task_submissions_select_related on public.task_submissions;
create policy task_submissions_select_related
  on public.task_submissions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tasks t
      where t.id = task_submissions.task_id
        and (private.is_team_member(t.team_id) or private.is_teacher_of_team(t.team_id))
    )
  );

revoke all on public.task_submissions from anon, authenticated;
grant select on public.task_submissions to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-submissions',
  'task-submissions',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.presentation'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists task_submissions_upload_by_assignee on storage.objects;
create policy task_submissions_upload_by_assignee
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'task-submissions'
    and array_length(storage.foldername(name), 1) = 4
    and (storage.foldername(name))[4] = (select auth.uid())::text
    and exists (
      select 1
      from public.tasks t
      join public.teams tm on tm.id = t.team_id
      where t.id::text = (storage.foldername(name))[3]
        and tm.id::text = (storage.foldername(name))[2]
        and tm.assignment_id::text = (storage.foldername(name))[1]
        and t.assignee_id = (select auth.uid())
        and t.status in ('PENDING', 'IN_PROGRESS')
    )
  );

drop policy if exists task_submissions_read_team_and_teacher on storage.objects;
create policy task_submissions_read_team_and_teacher
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'task-submissions'
    and array_length(storage.foldername(name), 1) = 4
    and (
      -- The uploader can read their own not-yet-submitted object so a failed
      -- submission RPC can be cleaned up.
      (storage.foldername(name))[4] = (select auth.uid())::text
      or exists (
        select 1
        from public.task_submissions sub
        join public.tasks t on t.id = sub.task_id
        join public.teams tm on tm.id = t.team_id
        where sub.storage_path = storage.objects.name
          and t.id::text = (storage.foldername(name))[3]
          and tm.id::text = (storage.foldername(name))[2]
          and tm.assignment_id::text = (storage.foldername(name))[1]
          and sub.submitted_by::text = (storage.foldername(name))[4]
          and (private.is_team_member(tm.id) or private.is_teacher_of_team(tm.id))
      )
    )
  );

drop policy if exists task_submissions_delete_unattached_by_uploader on storage.objects;
create policy task_submissions_delete_unattached_by_uploader
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'task-submissions'
    and array_length(storage.foldername(name), 1) = 4
    and (storage.foldername(name))[4] = (select auth.uid())::text
    and not exists (
      select 1 from public.task_submissions sub
      where sub.storage_path = storage.objects.name
    )
  );

-- Backward-compatible text submission RPC. Hours are no longer required.
create or replace function public.submit_task_for_review(p_task_id uuid, p_evidence text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_round integer;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then raise exception 'Task not found.'; end if;
  if v_task.assignee_id is distinct from auth.uid() then raise exception 'You can submit only your own tasks.'; end if;
  if v_task.status not in ('PENDING','IN_PROGRESS') then raise exception 'This task cannot be submitted right now.'; end if;
  if length(trim(coalesce(p_evidence,''))) = 0 then raise exception 'Add evidence before submitting.'; end if;

  v_round := v_task.review_round + 1;
  insert into public.task_submissions(task_id, round, submitted_by, legacy_reference)
  values (p_task_id, v_round, auth.uid(), trim(p_evidence));

  update public.tasks
  set status = 'IN_REVIEW', review_round = v_round, submitted_at = now(), evidence = trim(p_evidence)
  where id = p_task_id;

  insert into public.audit_log(team_id, task_id, actor_id, action, note)
  values (v_task.team_id, p_task_id, auth.uid(), 'SUBMITTED', 'Evidence submitted for review, round ' || v_round || '.');

  return v_round;
end;
$$;

create or replace function public.submit_task_with_evidence(
  p_task_id uuid,
  p_storage_path text default null,
  p_file_name text default null,
  p_mime_type text default null,
  p_external_url text default null,
  p_note text default ''
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_assignment_id uuid;
  v_round integer;
  v_prefix text;
  v_evidence text;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;

  select * into v_task
  from public.tasks
  where id = p_task_id
  for update;

  if not found then raise exception 'Task not found.'; end if;
  if v_task.assignee_id is distinct from auth.uid() then raise exception 'You can submit only your own tasks.'; end if;
  if v_task.status not in ('PENDING','IN_PROGRESS') then raise exception 'This task cannot be submitted right now.'; end if;

  if p_storage_path is null and p_external_url is null then
    raise exception 'Upload a file or add a web link before submitting.';
  end if;

  if p_external_url is not null and (
    length(p_external_url) > 2048
    or p_external_url !~* '^https?://[^[:space:]]+$'
  ) then
    raise exception 'Enter a valid web link beginning with http:// or https://.';
  end if;

  if length(trim(coalesce(p_note, ''))) > 2000 then
    raise exception 'Submission note must be 2,000 characters or fewer.';
  end if;

  if p_storage_path is not null then
    if p_file_name is null or length(trim(p_file_name)) = 0 or length(p_file_name) > 160 then
      raise exception 'The uploaded file name is invalid.';
    end if;

    if p_mime_type is null or p_mime_type not in (
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.oasis.opendocument.text',
      'application/vnd.oasis.opendocument.presentation'
    ) then
      raise exception 'This file type is not supported.';
    end if;

    select assignment_id into v_assignment_id
    from public.teams
    where id = v_task.team_id;

    v_prefix := v_assignment_id::text || '/' || v_task.team_id::text || '/' ||
      v_task.id::text || '/' || auth.uid()::text || '/';

    if left(p_storage_path, length(v_prefix)) <> v_prefix or position('..' in p_storage_path) > 0 then
      raise exception 'The uploaded file does not belong to this task.';
    end if;

    if not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'task-submissions'
        and o.name = p_storage_path
        and (o.owner = auth.uid() or o.owner_id = auth.uid()::text)
    ) then
      raise exception 'The uploaded file could not be verified.';
    end if;
  elsif p_file_name is not null or p_mime_type is not null then
    raise exception 'File details were provided without a stored file.';
  end if;

  v_round := v_task.review_round + 1;

  insert into public.task_submissions(
    task_id, round, submitted_by, storage_path, file_name, mime_type, external_url, note
  )
  values (
    p_task_id, v_round, auth.uid(), p_storage_path, p_file_name, p_mime_type,
    p_external_url, trim(coalesce(p_note, ''))
  );

  v_evidence := coalesce(p_external_url, 'storage:' || p_storage_path);
  update public.tasks
  set status = 'IN_REVIEW',
      review_round = v_round,
      submitted_at = now(),
      evidence = v_evidence
  where id = p_task_id;

  insert into public.audit_log(team_id, task_id, actor_id, action, note)
  values (
    v_task.team_id, p_task_id, auth.uid(), 'SUBMITTED',
    'Evidence submitted for review, round ' || v_round || '.'
  );

  return v_round;
end;
$$;

revoke all on function public.submit_task_with_evidence(uuid, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_task_with_evidence(uuid, text, text, text, text, text)
  to authenticated;

commit;
