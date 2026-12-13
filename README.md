# Kormochitro · v0.8.1

Kormochitro is a lightweight student teamwork workspace for assignments, fixed task distribution, evidence submission, peer review, teacher oversight and shared accepted resources.

**Live app:** https://gxpaul.github.io/Kormochitro/
**Repository:** https://github.com/GXPAUL/Kormochitro

## v0.8.1 — Assignment type simplification

- Teacher assignment creation now offers only **Presentation** and **Lab project**.
- New assignments support team sizes of 3, 4 or 5 only.
- Legacy assignment records remain readable and are displayed using the closest new type label.
- The database stores the assignment type explicitly and validates new records.

## v0.7 — Fixed parent-task distribution

- Teams of exactly 3, 4 or 5 members automatically use Template A, B or C.
- Each predefined template contains one parent task per member. All individual tasks inside a parent stay together.
- Each member receives exactly one complete parent task. Parent tasks are shuffled randomly; individual tasks are never distributed separately.
- Every individual task is worth 10 workload points. Each member receives the same individual-task count and total points within their template.
- The allocation is persisted in Supabase and remains unchanged after refresh or sign-in.
- The task board displays each parent task, its owner, individual tasks, status and workload points.
- Team membership is locked after generation so the saved one-parent-per-member allocation cannot become inconsistent.
- Existing teams with tasks from the previous workflow are not overwritten; create a new empty team to use the fixed distribution.

## Existing workflow retained

Submission versioning, private file storage, peer review, teacher decisions, notifications, shared accepted resources, roster import and reports remain part of the application.

## Workload points

Points represent the planned share defined by the template. They are not actual hours, performance scores or proof that each task requires identical effort.

## Project structure

- `src/app.js` — interface and event handling
- `src/cloud.js` — Supabase data adapter
- `src/task-distribution.js` — predefined templates and demo allocator
- `supabase/migrations/20261212220000_fixed_task_distribution.sql` and `supabase/migrations/20261213030000_teacher_assignment_types.sql` — template data, saved allocations, workload points and generation RPC
- `tests/task-distribution.test.mjs` — template and allocation tests

## Apply the database migration

Both migrations have been applied to the connected Supabase project. Apply them in order on any separate database before testing.

## Local checks

```bash
npm test
npm run check
```

A connected test with separate student accounts is still required before calling the release fully accepted.
