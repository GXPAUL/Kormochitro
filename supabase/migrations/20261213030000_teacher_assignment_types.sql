begin;

alter table public.assignments
  add column if not exists assignment_type text;

update public.assignments
set assignment_type = case
  when template_key in ('SOFTWARE','LAB_REPORT') then 'LAB_PROJECT'
  else 'PRESENTATION'
end
where assignment_type is null;

alter table public.assignments
  alter column assignment_type set default 'PRESENTATION',
  alter column assignment_type set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='assignments_assignment_type_check'
      and conrelid='public.assignments'::regclass
  ) then
    alter table public.assignments
      add constraint assignments_assignment_type_check
      check (assignment_type in ('PRESENTATION','LAB_PROJECT'));
  end if;
end;
$$;

alter table public.assignments
  drop constraint if exists assignments_max_team_size_check;

alter table public.assignments
  add constraint assignments_max_team_size_check
  check (max_team_size between 3 and 5);

commit;
