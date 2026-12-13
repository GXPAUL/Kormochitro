begin;

create table if not exists public.student_portfolio_demo_projects (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  project_key text not null check (length(trim(project_key)) between 2 and 80),
  title text not null check (length(trim(title)) between 2 and 160),
  course_label text not null default '',
  assignment_type text not null check (assignment_type in ('PRESENTATION','LAB_PROJECT')),
  team_name text not null default '',
  topic text not null default '',
  role_title text not null default '',
  summary text not null default '',
  contribution text not null default '',
  technologies text[] not null default '{}',
  tasks jsonb not null default '[]'::jsonb check (jsonb_typeof(tasks) = 'array'),
  started_on date,
  completed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, project_key)
);

alter table public.student_portfolio_demo_projects enable row level security;
revoke all on public.student_portfolio_demo_projects from anon, authenticated;
grant select on public.student_portfolio_demo_projects to authenticated;

drop policy if exists student_portfolio_demo_projects_teacher_read
  on public.student_portfolio_demo_projects;
create policy student_portfolio_demo_projects_teacher_read
  on public.student_portfolio_demo_projects
  for select to authenticated
  using (
    exists (
      select 1
      from public.profiles viewer
      where viewer.id = (select auth.uid())
        and viewer.role = 'TEACHER'
    )
  );

create or replace function public.get_teacher_student_portfolio(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student jsonb;
  v_real_projects jsonb;
  v_sample_projects jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in required.';
  end if;

  if not exists (
    select 1 from public.profiles viewer
    where viewer.id = auth.uid() and viewer.role = 'TEACHER'
  ) then
    raise exception 'Only teachers can view student portfolio reports.';
  end if;

  select pg_catalog.jsonb_build_object(
    'id', student.id,
    'loginId', student.login_id,
    'name', student.full_name,
    'email', student.email
  )
  into v_student
  from public.profiles student
  where student.id = p_student_id and student.role = 'STUDENT';

  if v_student is null then
    raise exception 'Student record not found.';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(project_data order by started_on nulls last, project_title),
    '[]'::jsonb
  )
  into v_real_projects
  from (
    select
      a.start_date as started_on,
      a.title as project_title,
      pg_catalog.jsonb_build_object(
        'id', tm.id,
        'assignmentId', a.id,
        'title', a.title,
        'courseName', a.course_name,
        'courseLabel', a.course_name,
        'assignmentType', a.assignment_type,
        'startDate', a.start_date,
        'deadline', a.deadline,
        'teamName', tm.name,
        'topic', tm.topic,
        'roleTitle', case when tm.created_by = p_student_id then 'Team lead' else 'Team member' end,
        'summary', 'Recorded participation in this Kormochitro assignment and team.',
        'contribution', 'Task ownership and accepted work are calculated from the student''s assigned task records.',
        'technologies', '[]'::jsonb,
        'isDemo', false,
        'source', 'Recorded Kormochitro activity',
        'tasks',
          coalesce((
            select pg_catalog.jsonb_agg(
              pg_catalog.jsonb_build_object(
                'id', t.id,
                'title', t.title,
                'taskType', t.task_type,
                'description', t.description,
                'expectedResult', t.expected_result,
                'deadline', t.deadline,
                'status', t.status,
                'reviewRound', t.review_round,
                'completedAt', t.completed_at,
                'submissions', coalesce((
                  select pg_catalog.jsonb_agg(
                    pg_catalog.jsonb_build_object(
                      'round', sub.round,
                      'fileName', sub.file_name,
                      'externalUrl', sub.external_url,
                      'note', sub.note,
                      'createdAt', sub.created_at
                    ) order by sub.round
                  )
                  from public.task_submissions sub
                  where sub.task_id = t.id
                ), '[]'::jsonb),
                'reviews', coalesce((
                  select pg_catalog.jsonb_agg(
                    pg_catalog.jsonb_build_object(
                      'round', review.round,
                      'decision', review.decision,
                      'comment', review.comment,
                      'createdAt', review.created_at
                    ) order by review.round, review.created_at
                  )
                  from public.reviews review
                  where review.task_id = t.id
                ), '[]'::jsonb)
              ) order by t.created_at, t.title
            )
            from public.tasks t
            where t.team_id = tm.id and t.assignee_id = p_student_id
          ), '[]'::jsonb)
      ) as project_data
    from public.team_members membership
    join public.teams tm on tm.id = membership.team_id
    join public.assignments a on a.id = tm.assignment_id
    where membership.user_id = p_student_id
  ) recorded;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', sample.id,
        'title', sample.title,
        'courseName', sample.course_label,
        'courseLabel', sample.course_label,
        'assignmentType', sample.assignment_type,
        'startDate', sample.started_on,
        'deadline', sample.completed_on,
        'teamName', sample.team_name,
        'topic', sample.topic,
        'roleTitle', sample.role_title,
        'summary', sample.summary,
        'contribution', sample.contribution,
        'technologies', pg_catalog.to_jsonb(sample.technologies),
        'tasks', sample.tasks,
        'isDemo', true,
        'source', 'Illustrative sample portfolio content'
      ) order by sample.started_on nulls last, sample.title
    ),
    '[]'::jsonb
  )
  into v_sample_projects
  from public.student_portfolio_demo_projects sample
  where sample.student_id = p_student_id;

  return pg_catalog.jsonb_build_object(
    'student', v_student,
    'projects', coalesce(v_real_projects, '[]'::jsonb),
    'sampleProjects', coalesce(v_sample_projects, '[]'::jsonb),
    'generatedAt', pg_catalog.now()
  );
end;
$$;

revoke all on function public.get_teacher_student_portfolio(uuid) from public, anon;
grant execute on function public.get_teacher_student_portfolio(uuid) to authenticated;

with target_student as (
  select id
  from public.profiles
  where role = 'STUDENT'
    and lower(login_id) = '186'
    and lower(email) = 'gopaul.787@gmail.com'
  limit 1
)
insert into public.student_portfolio_demo_projects (
  student_id, project_key, title, course_label, assignment_type,
  team_name, topic, role_title, summary, contribution, technologies,
  tasks, started_on, completed_on
)
select
  target_student.id,
  sample.project_key,
  sample.title,
  sample.course_label,
  sample.assignment_type,
  sample.team_name,
  sample.topic,
  sample.role_title,
  sample.summary,
  sample.contribution,
  sample.technologies,
  sample.tasks,
  sample.started_on,
  sample.completed_on
from target_student
cross join (
  values
  (
    'battery-health-report',
    'Battery Health Report & Analysis',
    'Academic presentation · sample showcase',
    'PRESENTATION',
    'Battery Health Team (sample)',
    'Battery performance and health estimation',
    'Calculations & battery-health reporting',
    'Illustrative showcase of the calculations and report-writing contribution prepared for a battery-health presentation.',
    'Worked through battery measurement calculations, compared capacity and health indicators, organised the findings into a readable report and prepared the presentation narrative.',
    array['Spreadsheet analysis','Technical writing','Presentation design']::text[],
    $battery$
    [
      {"id":"battery-task-1","title":"Battery measurement calculations","taskType":"CALCULATION","description":"Calculate and organise the key battery measurements used in the health assessment.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-11-24T10:00:00Z"},
      {"id":"battery-task-2","title":"Capacity and health percentage analysis","taskType":"CALCULATION","description":"Compare measured capacity with the reference capacity and explain the resulting health estimate.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-11-25T10:00:00Z"},
      {"id":"battery-task-3","title":"Battery health report writing","taskType":"DOCUMENT","description":"Present the calculation method, findings and limitations in a structured report.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-11-26T10:00:00Z"},
      {"id":"battery-task-4","title":"Presentation slides and speaking points","taskType":"PRESENTATION","description":"Prepare the presentation section explaining the calculations and final battery-health report.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-11-27T10:00:00Z"}
    ]
    $battery$::jsonb,
    date '2026-11-20',
    date '2026-11-27'
  ),
  (
    'kormochitro-showcase',
    'Kormochitro — Student Teamwork Workspace',
    'Software / lab project · sample showcase',
    'LAB_PROJECT',
    'Kormochitro Project Team (sample)',
    'A connected workspace for university assignments, team task allocation, evidence and teacher oversight',
    'Product workflow, frontend, application logic and database integration',
    'Illustrative showcase entry based on the Kormochitro project work. It is sample portfolio content, not a verified assignment record.',
    'Contributed to the student and teacher workflows, task-board experience, fixed task-distribution flow, Student-ID authentication integration, Supabase data model and project documentation.',
    array['JavaScript','React','Material UI','Supabase','PostgreSQL','GitHub','Vite']::text[],
    $kormo$
    [
      {"id":"kormo-task-1","title":"Map student and teacher workspace flows","taskType":"DESIGN","description":"Define the user journeys and the main workspace screens for students and teachers.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-08T10:00:00Z"},
      {"id":"kormo-task-2","title":"Implement the student workspace interface","taskType":"CODE","description":"Build the student-facing workspace, team views and task interaction flows.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-09T10:00:00Z"},
      {"id":"kormo-task-3","title":"Implement team and task-management workflows","taskType":"CODE","description":"Connect team membership, task ownership, evidence submission and review interactions.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-10T10:00:00Z"},
      {"id":"kormo-task-4","title":"Implement fixed task-distribution logic","taskType":"CODE","description":"Build and validate the A/B/C parent-task allocation flow for supported team sizes.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-11T10:00:00Z"},
      {"id":"kormo-task-5","title":"Integrate authentication and Student-ID login","taskType":"CODE","description":"Connect Supabase Auth and the server-side Student-ID to email login workflow.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-12T10:00:00Z"},
      {"id":"kormo-task-6","title":"Design the database model and access rules","taskType":"CODE","description":"Connect the application data model, relational records and row-level security rules.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-12T12:00:00Z"},
      {"id":"kormo-task-7","title":"Test and debug connected workflows","taskType":"OTHER","description":"Exercise the account, task, review and teacher workflows and resolve integration defects.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-13T08:00:00Z"},
      {"id":"kormo-task-8","title":"Prepare technical project documentation","taskType":"DOCUMENT","description":"Document the project purpose, architecture, function map and deployment workflow.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-13T09:00:00Z"},
      {"id":"kormo-task-9","title":"Prepare the product demonstration","taskType":"PRESENTATION","description":"Prepare a short walkthrough showing the student, team-lead and teacher experiences.","status":"COMPLETED","reviewRound":1,"completedAt":"2026-12-13T09:30:00Z"}
    ]
    $kormo$::jsonb,
    date '2026-12-08',
    date '2026-12-13'
  )
) as sample(
  project_key,title,course_label,assignment_type,team_name,topic,role_title,
  summary,contribution,technologies,tasks,started_on,completed_on
)
on conflict (student_id, project_key) do update set
  title = excluded.title,
  course_label = excluded.course_label,
  assignment_type = excluded.assignment_type,
  team_name = excluded.team_name,
  topic = excluded.topic,
  role_title = excluded.role_title,
  summary = excluded.summary,
  contribution = excluded.contribution,
  technologies = excluded.technologies,
  tasks = excluded.tasks,
  started_on = excluded.started_on,
  completed_on = excluded.completed_on,
  updated_at = now();

commit;
