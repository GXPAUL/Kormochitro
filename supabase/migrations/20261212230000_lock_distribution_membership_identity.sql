begin;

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

drop trigger if exists team_members_lock_after_distribution on public.team_members;
create trigger team_members_lock_after_distribution
before insert or delete or update of team_id, user_id on public.team_members
for each row execute function private.prevent_membership_after_task_distribution();

commit;
