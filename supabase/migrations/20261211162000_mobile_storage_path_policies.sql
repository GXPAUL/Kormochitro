-- The original policies used an unqualified `name` inside subqueries.
-- PostgreSQL bound that reference to public.teams.name rather than
-- storage.objects.name. Qualify the object path everywhere.

begin;

drop policy if exists task_submissions_upload_by_assignee on storage.objects;
create policy task_submissions_upload_by_assignee
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'task-submissions'
    and array_length(storage.foldername(storage.objects.name), 1) = 4
    and (storage.foldername(storage.objects.name))[4] = (select auth.uid())::text
    and exists (
      select 1
      from public.tasks t
      join public.teams tm on tm.id = t.team_id
      where t.id::text = (storage.foldername(storage.objects.name))[3]
        and tm.id::text = (storage.foldername(storage.objects.name))[2]
        and tm.assignment_id::text = (storage.foldername(storage.objects.name))[1]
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
    and array_length(storage.foldername(storage.objects.name), 1) = 4
    and (
      (storage.foldername(storage.objects.name))[4] = (select auth.uid())::text
      or exists (
        select 1
        from public.task_submissions sub
        join public.tasks t on t.id = sub.task_id
        join public.teams tm on tm.id = t.team_id
        where sub.storage_path = storage.objects.name
          and t.id::text = (storage.foldername(storage.objects.name))[3]
          and tm.id::text = (storage.foldername(storage.objects.name))[2]
          and tm.assignment_id::text = (storage.foldername(storage.objects.name))[1]
          and sub.submitted_by::text = (storage.foldername(storage.objects.name))[4]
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
    and array_length(storage.foldername(storage.objects.name), 1) = 4
    and (storage.foldername(storage.objects.name))[4] = (select auth.uid())::text
    and not exists (
      select 1
      from public.task_submissions sub
      where sub.storage_path = storage.objects.name
    )
  );

commit;
