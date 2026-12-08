# Kormochitro session handoff — v0.2

## Current milestone

The connected MVP is configured for the Supabase project and staged on the separate Git branch `v0.2-connected-mvp`. The changes have not been merged to `main`; the current deployed site is not changed by this branch.

## Supabase project

- Project URL: `https://vhenijjxfsilpypaulip.supabase.co`
- Browser publishable key is configured in `src/supabase-client.js`.
- No secret/service-role key has been added to source control or browser code.

## v0.2 code

- Supabase browser client and cloud data adapter.
- Connected sign-in by email or student ID, and student registration.
- Student profiles are created by an auth trigger; teacher role is not self-selectable.
- RLS-enabled relational schema and database RPCs for team creation/join, planning, rebalancing, task release/addition, progress, submission, peer voting and teacher override.
- Server-side student-ID login Edge Function.
- GitHub Pages deployment workflow uses repository-root source directly, rather than rebuilding an older bundled snapshot.
- Setup and smoke-test guide in `SUPABASE_SETUP.md`.

## Required project-side setup

1. Run `supabase/migrations/202612080001_connected_mvp.sql` in the Supabase SQL Editor.
2. Set the Auth Site URL and allowed redirect URL to `https://gxpaul.github.io/Kormochitro/`.
3. Deploy `supabase/functions/login-by-id/index.ts` using the Supabase CLI.
4. Register the teacher account, verify its identity/email, and promote it using the administrator SQL in `SUPABASE_SETUP.md`.
5. Complete the two-student/one-teacher workflow smoke test before merging the branch to `main`.

The repository connection does not have Supabase database/admin access, so the migration and Edge Function cannot be applied remotely from this session. Never request or commit a secret/service-role key.

## Validation status

- JavaScript syntax checks: passed.
- Automated tests: 14/14 passed (8 workflow-engine tests + 6 connected-contract checks).
- Live Supabase schema/RLS test: not run; migration has not been applied by the project owner.
- Real browser multi-account test: not run.

## Known v0.2 limits

- Connected CSV roster import remains disabled; use student self-registration and assignment codes.
- Evidence is text/link only; Storage uploads are not configured.
- Student-ID login requires the Edge Function deployment; email login can use Supabase Auth directly.
- Login throttling in the Edge Function is in-memory and must be reinforced for a public production service.
