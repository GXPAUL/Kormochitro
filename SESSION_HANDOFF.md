# Kormochitro session handoff — v0.2

## Current milestone

v0.1 is live on GitHub Pages and remains available through the local demo option. v0.2 adds the connected Supabase path.

## Supabase project

- Project URL: `https://vhenijjxfsilpypaulip.supabase.co`
- Browser publishable key is configured in `src/supabase-client.js`.
- No secret/service-role key has been added to source control.

## v0.2 code added

- Supabase browser client and cloud data adapter.
- Connected sign-in by email or student ID, and student registration.
- Student profiles are created by an auth trigger; teacher role is not self-selectable.
- RLS-enabled relational schema and database RPCs for team creation/join, planning, rebalancing, task release/addition, progress, submission, peer voting and teacher override.
- Server-side student-ID login Edge Function.
- Setup and smoke-test guide in `SUPABASE_SETUP.md`.

## Not yet done outside source control

The user must run `supabase/migrations/202612080001_connected_mvp.sql` in the Supabase SQL Editor, configure Auth URLs/email confirmation, deploy the `login-by-id` function, and promote the verified teacher profile. The current environment has no Supabase admin/database credentials, so these project-side actions cannot be executed from this repository connection.

## Validation status

- JavaScript syntax checks: passed.
- Existing workflow-engine tests: 8/8 passed.
- Live Supabase schema/RLS test: not run; migration has not been applied by the project owner.
- Real browser multi-account test: not run in this environment.

## Known v0.2 limits

- Connected CSV roster import remains disabled; use student self-registration and assignment codes.
- Evidence is text/link only; Storage uploads are not configured.
- Student-ID login requires the Edge Function deployment; email login can use Supabase Auth directly.
- Login throttling in the Edge Function is in-memory and must be reinforced for a public production service.
