# Kormochitro session handoff — v0.3

## Current milestone

Feature completion release staged on branch `v0.3-feature-completion`, based on the working v0.2 connected MVP. It is not yet merged to `main` or deployed to GitHub Pages.

## Supabase project

- Project URL: `https://vhenijjxfsilpypaulip.supabase.co`
- Browser publishable key is configured in `src/supabase-client.js`.
- No secret/service-role key is committed to source control or browser code.
- Current development Auth setup has Confirm email OFF. Gmail SMTP is deferred.

## v0.3 feature work

- Connected roster CSV import for already-registered student accounts; ID and email must match the profile.
- New checked database RPC in `supabase/migrations/202612090001_roster_import.sql`; it validates all rows and team capacity before writing and does not provision Auth users.
- Teacher Student Records screen, showing the student's visible assignment work and declared-versus-verified skill record.
- Team pages show declared skills rather than only a skill count.
- CSV template download and parser tests.

## Required project-side setup after deployment

1. Apply `supabase/migrations/202612090001_roster_import.sql` in the existing Supabase SQL Editor. Do not rerun the original schema migration on the populated project.
2. Complete the connected roster import smoke test with already registered student accounts.
3. Verify that a teacher can open a member's Student Record and that students can see teammate declared skills.
4. Run the full student/teacher acceptance flow in `SUPABASE_SETUP.md`.

The repository connection does not have Supabase database/admin access, so the migration cannot be applied remotely in this session. Never request or commit a secret/service-role key.

## Known boundaries

- Gmail SMTP / custom email delivery is deferred; development registration currently depends on Confirm email being OFF.
- Roster import does not create student Auth accounts or temporary passwords.
- Evidence is text/link only; Supabase Storage uploads are not enabled.
- Live push updates are not enabled; workspace refreshes after actions and tab focus.
- Login throttling in the Edge Function is in-memory and is not production rate limiting.
