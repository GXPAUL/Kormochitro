# Kormochitro · v0.5.0

Kormochitro is a lightweight student teamwork workspace for assignment planning, task distribution, evidence submission, peer review, and teacher oversight.

## v0.5.0 — Decluttered core and task distribution

- Team leads create assignment-specific tasks using editable presets: Slide making, Research, Report writing, Coding / implementation, Design & diagrams, Data collection, Testing, and Custom.
- Kormochitro creates exactly one independently trackable part per current team member.
- Slide tasks are split into balanced slide ranges. Other task types accept topics, chapters, features, modules, or components, grouped across team members.
- Assignment distribution considers existing unfinished task counts and randomizes ties. The lead can preview, reshuffle, adjust ownership, and confirm.
- Team leads can reassign Pending or In progress tasks with an audit reason. Existing evidence and review history remain attached.
- Student and team dashboards show accepted-task progress bars and task counts.
- Hour entry, hour totals, effort points, effort shares, and hour/effort CSV columns are removed from the user interface. Legacy database columns and historical records remain for compatibility.

## Existing workflow retained

Authentication and roles, teacher assignments, team creation/joining, roster import, private document uploads, direct submissions, version history, peer review, teacher review/override, audit history, and class CSV export.

## Deferred

A recipient-specific notification center and a shared library for accepted team resources are not included in v0.5. They are the next sensible additions after the new task workflow is exercised with real student and teacher accounts.

## Project structure

- `index.html` — application entry point
- `src/app.js` — interface and event handling
- `src/engine.js` — local task rules and validation
- `src/data.js` — demo data and task presets
- `src/cloud.js` — Supabase data adapter
- `supabase/migrations/20261211190000_task_distribution.sql` — checked task distribution and reassignment RPCs
- `tests/` — engine and task distribution tests

## Checks

```bash
npm test
npm run check
```

Apply the new Supabase migration before exercising v0.5 task distribution in connected mode. Then verify creation, reassignment, submissions, and review with separate lead/member/teacher accounts. Automated tests do not replace connected multi-account testing.
