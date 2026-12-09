# Kormochitro v0.3 — Supabase setup

This version keeps GitHub Pages as the frontend host and uses Supabase Auth + Postgres for the connected workspace. The publishable key is configured in `src/supabase-client.js`; it is meant for browser use. **Never put a Supabase secret/service-role key in the repository, GitHub Pages, or this chat.**

## 1. Apply the database migrations

The v0.2 connected schema must already exist.

1. Open the Supabase project: `https://supabase.com/dashboard/project/vhenijjxfsilpypaulip`.
2. Open **SQL Editor** and create a new query.
3. Copy the complete contents of `supabase/migrations/202612090001_roster_import.sql` into the editor.
4. Run it and confirm it completes without an error.

Do not re-run or replace the original schema migration on a populated project. Migration 002 adds the connected roster-import RPC without deleting or rebuilding existing tables or student accounts. For a brand-new project, apply migration 001 first, then migration 002.

## 2. Configure Auth URLs and email confirmation

In **Authentication → URL Configuration**, set the Site URL to:

`https://gxpaul.github.io/Kormochitro/`

Add that same URL to the allowed redirect URLs.

For the current development rollout, **Confirm email is OFF** so new students can register and sign in without Supabase's restricted built-in email sender. This does not verify email ownership. Keep teacher promotion separate and verify teacher identity before granting the role. Before wider student rollout, configure a proper email delivery provider (the Gmail SMTP option is deferred) and re-enable confirmation.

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

Self-registration cannot create a teacher account. Register the intended teacher account normally, verify the person's identity, then run this statement in SQL Editor:

```sql
update public.profiles
set role = 'TEACHER'
where lower(email) = lower('teacher@example.com');
```

Replace the email with the verified teacher account. This is an administrator-only action. Never add a teacher-role selector to the public registration form.

## 5. Import a class roster

The teacher can download the CSV template from **Assignments → Already have a class spreadsheet?**. The required columns are:

```csv
StudentID,Name,Email,Team,Topic
```

Import rules:

- Every student must create a Kormochitro account before the teacher imports the roster.
- StudentID must match the account's registered Student ID, and Email must match the email on that profile.
- Every row needs a name, email, team and topic. Students listed under the same team name must have the same topic.
- Team size cannot exceed the assignment's configured maximum.
- A student cannot be assigned to two teams in the same assignment.
- Existing team names and topics must match. A repeated import into the same team does not add a second membership.
- The import does not create Auth accounts, generate passwords or overwrite student profile details.

The browser checks CSV formatting and duplicate rows. The database then checks the account match, role, assignment ownership, existing membership and capacity before applying the entire import in one transaction. If any row fails validation, no rows are imported. Review the returned error, correct the CSV, and retry.

After a successful import, open **Teams** or **Students** to inspect the imported class.

## 6. Connected workflow smoke test

Use two separate browser profiles (or one normal and one private window):

1. Register two student accounts. Confirm **Confirm email** is OFF if you're using the current development setup.
2. Promote a third account to Teacher using the SQL above.
3. Sign in as Teacher, create an assignment, and copy its join code.
4. Sign in as Student A, use the join code, and create a team.
5. Sign in as Student B, use the same code, and join that team.
6. As the team lead, generate a plan. Confirm both students see the same task list after reload.
7. Log progress, submit a task with evidence, and vote from the other student account.
8. Sign in as Teacher. Inspect the team, votes, audit trail and Presentation view.
9. Open **Students** and inspect an individual student's assigned work and declared-versus-verified skills.
10. Create or prepare a CSV containing the same two registered students, matching Student IDs/emails, a shared team name/topic, and import it into a separate test assignment. Confirm team size and membership counts.

The database enforces team-size limits, one team per student per assignment, assigned-student progress, no self-review, teacher-only overrides, and teacher/student read boundaries.

## 7. Current feature boundaries

- CSV roster import supports existing registered Student accounts only; it is not an account-provisioning or password-reset tool.
- Student records are scoped to assignments and records visible to the signed-in teacher, not university-wide.
- Evidence is currently stored as a text/link reference. File uploads are not enabled.
- Shared changes refresh after actions and when a user returns focus to the tab; realtime push is not enabled.
- Login-function in-memory throttling is only a first layer, not a complete public-service rate-limiting system.
- GitHub Pages deployment does not apply Supabase database migrations or deploy Edge Functions automatically.
