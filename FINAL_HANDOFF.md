# Kormochitro v0.8.1 — Assignment types and fixed task distribution

**Live app:** https://gxpaul.github.io/Kormochitro/
**Repository:** https://github.com/GXPAUL/Kormochitro

## Teacher assignment type acceptance

- [ ] Teacher sees exactly two assignment types: Presentation and Lab project.
- [ ] Poster, Software project, Lab report and General are not offered for new assignments.
- [ ] New assignments allow team sizes 3, 4 and 5 only.
- [ ] Existing assignments still display and open correctly.

## Before testing

- [ ] The connected Supabase project already has both migrations applied. On another database, apply `supabase/migrations/20261212220000_fixed_task_distribution.sql` followed by `supabase/migrations/20261213030000_teacher_assignment_types.sql` in the connected Supabase SQL editor.
- [ ] Verify the migration completes successfully.
- [ ] Deploy the GitHub Pages update after the main-branch commit is published.

## Connected acceptance

Use separate browser profiles for the team lead, other students and a teacher.

### 1. Template selection

- [ ] Create a new team with exactly 3 members. Confirm Template A is offered.
- [ ] Create a new team with exactly 4 members. Confirm Template B is offered.
- [ ] Create a new team with exactly 5 members. Confirm Template C is offered.
- [ ] Confirm a team with fewer than 3 or more than 5 members cannot generate a distribution.

### 2. Allocation

- [ ] As the team lead, generate the distribution once.
- [ ] Confirm every member receives exactly one parent task.
- [ ] Confirm each parent task keeps all its individual tasks together.
- [ ] Confirm Template A gives 3 child tasks and 30 points per member.
- [ ] Confirm Template B gives 2 child tasks and 20 points per member.
- [ ] Confirm Template C gives 2 child tasks and 20 points per member.
- [ ] Confirm all child tasks are worth 10 points.
- [ ] Confirm the generated parent-task order is randomized.

### 3. Persistence and permissions

- [ ] Refresh the team lead's browser. Confirm assignments do not change.
- [ ] Sign out and back in as another student. Confirm the same parent allocation is visible.
- [ ] Confirm a non-lead cannot generate the allocation by calling the UI or RPC.
- [ ] Attempt to join the team after allocation. Confirm membership is rejected.
- [ ] Submit a task, complete a peer review and confirm the existing task lifecycle still works.
- [ ] Confirm teacher Monitor displays the same parent-task allocation and task statuses.

### 4. Regression

- [ ] Existing teams and submissions remain intact.
- [ ] Notifications and Resources still load.
- [ ] Teacher reports and CSV export still work.
- [ ] Existing workflow teams with tasks are not overwritten by generation.

## Important

A successful automated test run does not replace the connected multi-account acceptance checks above. Do not call the release fully accepted until these checks pass.

## Not included

Parent-task swapping, AI-generated tasks, AI allocation, skill-based assignment and email/push notifications are not part of this release.
