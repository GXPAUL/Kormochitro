# Kormochitro v0.2 — Supabase setup

This version keeps GitHub Pages as the frontend host and uses Supabase Auth + Postgres for the connected workspace. The publishable key is configured in `src/supabase-client.js`; it is meant for browser use. **Never put a Supabase secret/service-role key in the repository, GitHub Pages, or this chat.**

## 1. Apply the database migration

1. Open the Supabase project: `https://supabase.com/dashboard/project/vhenijjxfsilpypaulip`.
2. Open **SQL Editor** and create a new query.
3. Copy the complete contents of `supabase/migrations/202612080001_connected_mvp.sql` into the editor.
4. Run it once and confirm it completes without an error.

The older `supabase/schema.sql` file was only a v0.1 placeholder. Use the migration file above, not the old placeholder. Run this against a fresh project before creating real student accounts.

The migration creates the profile, assignment, team, task, progress, review and audit tables. It enables RLS on all of them. Browser clients can only read rows permitted by membership/teacher policies; privileged task changes use validated database functions.

## 2. Configure Auth URLs and email confirmation

In **Authentication → URL Configuration**, set the Site URL to:

`https://gxpaul.github.io/Kormochitro/`

Add that same URL to the allowed redirect URLs. Keep email confirmation enabled for real accounts. New users register as Students; their profile row is created by a database trigger. Email delivery must be configured in Supabase before relying on confirmation emails for a class.

## 3. Deploy student-ID login

The browser can sign in directly with email. Student ID sign-in uses the `login-by-id` Edge Function so the email lookup stays server-side.

On a computer with Node.js and the Supabase CLI available, open a terminal in the downloaded project folder and run:

```bash
npx supabase login
npx supabase link --project-ref vhenijjxfsilpypaulip
npx supabase functions deploy login-by-id
```

Current Supabase Edge Function runtimes inject the project's URL and named API-key dictionaries automatically. The function reads the default publishable key from `SUPABASE_PUBLISHABLE_KEYS` and the default secret key from `SUPABASE_SECRET_KEYS`; older single-key environment variables are supported as fallbacks. **Do not add a secret key to the repository, browser code, or this chat.** If the project has no default secret key, create one in **Project Settings → API Keys** and let Supabase expose it to Edge Functions. Secret keys bypass RLS and must stay server-side.

The student-ID endpoint is intentionally unauthenticated before sign-in, so `supabase/config.toml` disables JWT verification only for this function. Its in-memory throttle is a basic first layer; put a gateway/WAF or CAPTCHA-based rate limit in front of it before opening registration widely.

## 4. Approve the teacher account

Self-registration cannot create a teacher account. Register the intended teacher account normally, confirm its email, then run this statement in SQL Editor after verifying the person's identity:

```sql
update public.profiles
set role = 'TEACHER'
where lower(email) = lower('teacher@example.com');
```

Replace the email with the verified teacher account. This is an administrator-only action. Never add a teacher-role selector to the public registration form.

## 5. Connected workflow smoke test

Use two separate browser profiles (or one normal and one private window):

1. Register and confirm two student accounts.
2. Promote a third account to Teacher using the SQL above.
3. Sign in as Teacher, create an assignment, and copy its join code.
4. Sign in as Student A, use the join code, and create a team.
5. Sign in as Student B, use the same code, and join that team.
6. As the team lead, generate a plan. Confirm that both students see the same task list after reload.
7. Log progress, submit a task with evidence, and vote from the other student account.
8. Sign in as Teacher and inspect the team, review outcome and audit trail.

The database enforces the team-size cap, one team per student per assignment, assigned-student progress, no self-review, teacher-only overrides, and the teacher/student read boundaries. If any step fails, stop before putting real class data in the project and inspect the Supabase Logs for the failing request.

## 6. Current v.0.2 boundaries

- CSV roster import remains demo-only; use student self-registration and assignment join codes for the connected workflow.
- Evidence is currently stored as a text/link reference. File uploads are not enabled in this release.
- Student ID login needs the Edge Function deployed. Email login can work without it.
- Shared changes load after each action and when a user returns focus to the tab; live push updates are not enabled yet.
- The login function's in-memory throttle is only a first layer, not a complete public-service rate-limiting system.
- The migration and browser integration are project code; they are not applied to Supabase automatically when GitHub Pages deploys.
