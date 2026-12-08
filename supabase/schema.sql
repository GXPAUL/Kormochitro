-- FUTURE SHARED-BACKEND STARTER ONLY.
-- Do not apply this SQL to production without reviewing the policies and flows.
-- The current GitHub Pages prototype does not connect to Supabase.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text unique not null,
  full_name text not null,
  email text,
  role text not null check (role in ('TEACHER', 'STUDENT')),
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  title text not null,
  course_name text,
  description text,
  template_key text not null check (template_key in ('POSTER','SOFTWARE','LAB_REPORT','GENERAL')),
  start_date date not null,
  deadline date not null,
  max_team_size integer not null default 3 check (max_team_size >= 2),
  join_code text not null unique,
  created_at timestamptz not null default now(),
  check (deadline >= start_date)
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  name text not null,
  topic text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (assignment_id, name)
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  skills text[] not null default '{}',
  unique (team_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  title text not null,
  description text,
  task_type text not null,
  effort_points integer not null check (effort_points between 1 and 8),
  deadline date not null,
  assignee_id uuid references public.profiles(id),
  status text not null check (status in ('PENDING','IN_PROGRESS','IN_REVIEW','COMPLETED')),
  review_round integer not null default 0,
  assign_reason text,
  submitted_at timestamptz,
  completed_at timestamptz,
  evidence text,
  created_at timestamptz not null default now()
);

create table if not exists public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  member_id uuid not null references public.profiles(id),
  hours numeric(6,2) not null check (hours > 0),
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  round integer not null,
  reviewer_id uuid not null references public.profiles(id),
  decision text not null check (decision in ('ACCEPT','NEEDS_CHANGES','REJECT')),
  comment text,
  created_at timestamptz not null default now(),
  unique (task_id, round, reviewer_id)
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  actor_id uuid not null references public.profiles(id),
  action text not null,
  note text,
  created_at timestamptz not null default now()
);

-- RLS is deliberately enabled with no permissive policies yet.
-- Before shared use, add policies/functions that enforce:
-- 1. Students can read only assignments they joined and the teams/tasks in those assignments.
-- 2. Students can change only their own profile/skill declarations and assigned tasks.
-- 3. A task author cannot vote on their own submission.
-- 4. Only the assignment's teacher can inspect all teams and override outcomes.
-- 5. Only a team lead can generate/rebalance a team's plan.
-- 6. Team membership limits and one-team-per-assignment constraints must be enforced
--    transactionally (prefer database functions/RPCs, not only client-side checks).
-- 7. Join-code lookup must not expose unrelated student data.

alter table public.profiles enable row level security;
alter table public.assignments enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tasks enable row level security;
alter table public.progress_updates enable row level security;
alter table public.reviews enable row level security;
alter table public.audit_log enable row level security;
