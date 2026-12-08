# Kormochitro

Kormochitro is a student teamwork workspace for assignment planning, skill-aware task distribution, progress tracking, peer review, teacher oversight and portfolio evidence.

## Versions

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
- Database migration: `supabase/migrations/202612080001_connected_mvp.sql`
- Student-ID login Edge Function: `supabase/functions/login-by-id/index.ts`
- Setup steps: `SUPABASE_SETUP.md`

## Security notes

The browser uses only the Supabase publishable key. Never commit a Supabase secret/service-role key. RLS is enabled for every application table, and task/progress/review writes are routed through checked Postgres functions rather than direct table writes. Public registration creates Students only; a trusted administrator must promote teacher profiles.

## Local checks

```bash
npm test
```

The unit tests cover the existing planning and workflow engine. They do not replace applying the Supabase migration and completing the connected workflow smoke test in `SUPABASE_SETUP.md`.
