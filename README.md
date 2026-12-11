# Kormochitro

Kormochitro is a student teamwork workspace for assignment planning, skill-aware task distribution, progress tracking, peer review, teacher oversight and portfolio evidence.

## Versions

### v0.4 — Direct submissions

- Students can submit a PDF, Word document, PowerPoint/ODT/ODP file, a web link, or a combination directly from an assigned task.
- Hour logging and a separate progress entry are no longer prerequisites for submission; a short note is optional.
- Each resubmission is preserved as a separate version for peer and teacher review.
- Uploaded files are kept in a private Supabase Storage bucket, limited to 20 MiB, and accessible to the task's team and assignment teacher.
- The local demo remains link-only; file uploads require the connected Supabase workspace.
- Mobile file selection does not pre-filter the phone's Files picker; supported extensions are checked after selection, and generic mobile MIME metadata is tolerated.
- Workspace focus refresh is paused while the submission form is open, preventing the native file picker from losing its selection.

### v0.3 — Feature completion

- Connected CSV roster import for students who already have Kormochitro accounts. Student ID and email must match; team capacity and assignment ownership are checked in one database transaction.
- Teacher Student Records page with assignment filtering, cross-team contribution history within the teacher's workspace, and declared-versus-verified skill records.
- Team members can see each other's declared skills instead of only a skill count.
- Downloadable CSV header template and validation for quoted fields, duplicate IDs/emails, malformed rows and inconsistent team topics.

### v0.2 — Connected MVP

- Supabase Auth registration and sign-in (email or student ID)
- Student profiles by default; teacher role is administrator-approved
- Shared Postgres workspace for assignments, teams, tasks, progress, reviews and audit records
- Server-side checks for team creation/join limits, task assignment, progress submission, peer votes and teacher overrides
- Row Level Security restricts student and teacher visibility
- GitHub Pages remains the frontend host

### v0.1 — Local demo

The local demo remains available from the sign-in screen. It uses fictional sample data stored in the current browser and is not shared across devices.

## Start here

- Frontend: `index.html`
- App UI and actions: `src/app.js`
- Supabase client: `src/supabase-client.js`
- Connected data adapter and RPC calls: `src/cloud.js`
- CSV parser and validation: `src/roster.js`
- Database migration 001: `supabase/migrations/202612080001_connected_mvp.sql`
- Database migration 002: `supabase/migrations/202612090001_roster_import.sql`
- Database migration 003: `supabase/migrations/20261209192943_submission_storage.sql`
- Database migration 004: `supabase/migrations/20261211162009_mobile_storage_path_policies.sql`
- Student-ID login Edge Function: `supabase/functions/login-by-id/index.ts`
- Setup steps and connected smoke tests: `SUPABASE_SETUP.md`

## Roster import rules

Roster import matches existing student accounts; it does not create Auth users or temporary passwords. Every student must register first. The Student ID and email in the CSV must match that student's profile. The database validates all rows, assignment ownership, duplicate identifiers, team topics and capacity before writing anything. A rejected import does not partially apply.

## Security notes

The browser uses only the Supabase publishable key. Never commit a Supabase secret/service-role key. RLS is enabled for every application table, and task/progress/review/roster writes are routed through checked Postgres functions rather than direct table writes. Public registration creates Students only; a trusted administrator must promote teacher profiles.

## Local checks

```bash
npm test
npm run check
```

Automated tests do not replace applying the Supabase migrations and completing the connected workflow smoke test in `SUPABASE_SETUP.md`.
