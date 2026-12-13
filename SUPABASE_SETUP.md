# Kormochitro — Supabase setup for the Java backend

Use this guide with `DEPLOYMENT.md` and `JAVA_MIGRATION_GUIDE.md`. The connected application backend is Java 17 + Spring Boot. Supabase remains the authentication provider, PostgreSQL database and private file store.

## 1. Current architecture

- The browser uses Supabase Auth to retain the signed-in session and Supabase Realtime for notification inserts.
- Connected application requests go to the Java API. `src/cloud.js` is an HTTP adapter and has no direct Supabase table, RPC or Storage calls.
- Java sends the signed-in user's access token to Supabase for normal data operations. PostgreSQL RLS remains enabled.
- Java uses the server-side `SUPABASE_SECRET_KEY` only for student-ID-to-email lookup. Keep it on the Java host; never put it in Vite variables, the browser, GitHub Pages or this repository.
- PostgreSQL functions remain for selected permission checks and atomic multi-row writes. Java calls them through its allowlisted `SupabaseService`.

Do not deploy the old `login-by-id` Edge Function for this branch. Student-ID login is implemented in `AuthService`.

## 2. Required Java server settings

Configure these in the backend hosting dashboard:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase public/publishable key used for Auth |
| `SUPABASE_SECRET_KEY` | Server-only key used to resolve a Student ID to an email |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins, e.g. `https://gxpaul.github.io,http://localhost:5173` |

Never paste the secret key into chat or commit it to Git. The browser app only uses the publishable key in `src/supabase-client.js`.

## 3. Database migrations

The repository contains ordered SQL migrations under `supabase/migrations/`. On an existing project, inspect the Supabase migration history and apply only missing migrations in filename order. Do not rerun earlier migrations blindly on a populated database.

**Java task-distribution migration:** `20261213142441_java_generated_task_distribution.sql` has been applied to the configured Supabase project and verified in its migration history as version `20261213142441`. It creates the checked database function that validates the Java-generated allocation and saves parent tasks, child tasks and the audit record in one transaction. Do not apply it again to this project. A different Supabase project must apply it once.

Also confirm that the project has the portfolio sample table, roster import function, private `task-submissions` bucket and policies, join-code verification functions, and the current fixed-distribution schema required by the UI. The relevant migration files are:

- `202612090001_roster_import.sql`
- `20261209180055_core_review_integrity.sql`
- `20261209180703_rls_helper_isolation.sql`
- `20261209181057_assignment_join_code_gate.sql`
- `20261209192943_submission_storage.sql`
- `20261211162009_mobile_storage_path_policies.sql`
- `20261211173857_task_distribution.sql`
- `20261211180022_flexible_teamwork_system.sql`
- `20261212220000_fixed_task_distribution.sql`
- `20261212230000_lock_distribution_membership_identity.sql`
- `20261213030000_teacher_assignment_types.sql`
- `20261213043736_student_portfolio_report.sql`
- `20261213142441_java_generated_task_distribution.sql`

Migration requirements depend on the existing project's migration history. If the original connected MVP migration is already installed, do not recreate or reset the live database.

## 4. Auth URL and teacher role

In Supabase **Authentication → URL Configuration**, allow the deployed frontend URL:

`https://gxpaul.github.io/Kormochitro/`

Email confirmation settings must match the accounts used for the demonstration. If confirmation is enabled, newly registered users must confirm their email before password login.

Public registration creates Student accounts only. To promote an existing, verified account to Teacher, an administrator can run:

```sql
update public.profiles
set role = 'TEACHER'
where lower(email) = lower('verified-teacher@example.com');
```

Replace the address with the verified Teacher account. Never allow public registration to choose the Teacher role.

## 5. Roster import and student login

Java's `RosterService` parses the CSV, checks its structure and duplicate IDs/emails, then calls the checked database import function. PostgreSQL verifies that the accounts exist, student IDs and emails match, the teacher owns the assignment, and team capacity is respected. The import is atomic.

Student-ID login is handled by Java `AuthService`: Java resolves the account email using the server-only key, sends the email/password to Supabase Auth, and returns the Auth session to the browser. The browser installs that session with `supabase.auth.setSession(...)`.

The old `supabase/functions/login-by-id` source has been removed from this branch. If that function was previously deployed to Supabase, remove the deployed function from the remote project after the Java backend is deployed and student-ID login has been verified. Deleting source files from Git does not uninstall a remote Edge Function.

## 6. Evidence files

Java receives uploads, checks file size and supported extension, and stores files in the private `task-submissions` bucket. It handles submission metadata and requests cleanup if the database submission fails. PostgreSQL RLS and the submission function enforce ownership and task state.

Supported extensions: PDF, DOC, DOCX, PPT, PPTX, ODT and ODP. Maximum upload size: 20 MiB. The submission must contain a file or an HTTP(S) link; notes are optional.

## 7. Final connected acceptance test

Use one verified Teacher account and at least two Student accounts in separate browser profiles:

1. Teacher signs in and creates a Presentation or Lab project assignment.
2. Student A enters the join code and creates a team.
3. Student B independently enters the code and joins the team.
4. The team lead generates the fixed task distribution. Confirm the saved allocation remains unchanged after reload.
5. A student submits evidence; another student reviews it; the author revises if needed; peer acceptance or a Teacher decision completes the task.
6. Verify notifications, task history, accepted resources, Teacher reports and the Teacher-only student portfolio.
7. Confirm a Student cannot access the Teacher portfolio and cannot make Teacher-only decisions.

Automated tests and a successful Docker build do not replace this live multi-account check. Do not present the connected workflow as verified until these steps have been tested against the deployed Java API and the actual Supabase project.