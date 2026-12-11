# Kormochitro · v0.6.0

Kormochitro is a lightweight student teamwork workspace for assignments, flexible task planning, evidence submission, peer review, teacher oversight and shared accepted resources.

**Live app:** https://gxpaul.github.io/Kormochitro/

## v0.6 — Decluttered core + flexible teamwork

- Teams create tasks around the real requirements of each course and assignment. There is no fixed course template or automatic one-task-per-member split.
- Team leads can create any number of tasks, describe the expected result, choose a deadline, assign an owner or leave the task unassigned.
- The team decides how work is divided. Progress is visible through individual and team accepted-task bars; the system does not score task difficulty or contribution.
- A member can request a handover. The team lead can transfer active work to another member while preserving the task, instructions, evidence, review history and audit trail.
- Student and teacher notifications are persistent, role-aware and update live while the app is open.
- The Resources page collects the latest accepted submission for completed tasks. It reuses existing private uploads and links; it does not duplicate files.
- Existing submission versioning, peer review, teacher decisions, roster import, reports and CSV export remain.

## What Kormochitro deliberately does not do

Students do not log hours. There are no effort points, contribution scores, skill bonuses, or automatic workload rankings. Old database fields remain only for backward compatibility and are not used in the active workflow.

A notification centre and resource library are included in v0.6. Email/push delivery, AI task generation and multi-owner task completion remain out of scope.

## Project structure

- `index.html` — application entry point
- `src/app.js` — interface and event handling
- `src/engine.js` — existing local rules and compatibility helpers
- `src/cloud.js` — Supabase data adapter
- `supabase/migrations/20261211180022_flexible_teamwork_system.sql` — flexible tasks, handovers, notifications and expected outcomes
- `tests/` — engine and connected-contract tests
- `CORE_SPEC.md` — current product specification
- `FINAL_HANDOFF.md` — final connected acceptance checklist

## Local checks

```bash
npm test
npm run check
```

The migration for v0.6 is already applied to the connected Supabase project. Automated tests do not replace a connected student/teacher acceptance run.
