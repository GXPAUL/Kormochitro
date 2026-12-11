# Kormochitro · v0.5.1

Kormochitro is a lightweight student teamwork workspace for assignment planning, task distribution, evidence submission, peer review, and teacher oversight.

**Live app:** https://gxpaul.github.io/Kormochitro/

## Release status

- The v0.5 task-distribution and reassignment database migration is applied to the connected Supabase project.
- GitHub Pages deployment is successful, and the CI workflows pass.
- Student-ID/email login is deployed as the `login-by-id` Edge Function.
- The `task-submissions` Storage bucket is private, limited to 20 MiB per file, and restricted to the supported document/presentation formats.
- **Still required before sign-off:** one connected end-to-end test using separate student and teacher accounts. Follow [FINAL_HANDOFF.md](FINAL_HANDOFF.md).

## Core workflow

- Teachers create assignment briefs and manage student teams.
- Student leads create tasks from editable presets: Slide making, Research, Report writing, Coding / implementation, Design & diagrams, Data collection, Testing, and Custom.
- Kormochitro creates exactly one independently trackable task part for each current team member.
- Slide ranges are balanced. Other presets group entered topics, chapters, features, modules, or components across the team.
- Workload is estimated from unfinished task counts. Leads can preview, reshuffle, adjust owners, and confirm.
- Leads can reassign Pending or In progress work with an audit reason. Existing task evidence and review history remain attached.
- Students submit documents, links, or both; teammates review submissions; teachers can inspect evidence and make documented decisions.
- Team and individual dashboards show task status and accepted-work progress.

## Deliberate exclusions

Students do not log hours. Hour totals, effort points, effort shares, and effort-based contribution scores are not shown in the interface or CSV exports. Legacy columns and records remain for compatibility.

A notification center, shared team resource library, multi-owner tasks, and AI-generated breakdowns are deferred. They are not represented as finished features.

## Project structure

- `index.html` — application entry point
- `src/app.js` — interface and event handling
- `src/engine.js` — local task rules and validation
- `src/data.js` — demo data and task presets
- `src/cloud.js` — Supabase data adapter
- `supabase/migrations/20261211173857_task_distribution.sql` — checked task distribution and reassignment RPCs (already applied to the connected project)
- `tests/` — engine, task distribution, and connected-contract tests
- `FINAL_HANDOFF.md` — final human acceptance checklist and known limitations

## Local checks

```bash
npm test
npm run check
```

Automated tests validate local rules and important client/database contracts. They do **not** replace the connected multi-account acceptance test.
