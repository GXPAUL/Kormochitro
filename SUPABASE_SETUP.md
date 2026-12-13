# Kormochitro v0.3 — Supabase setup

This version keeps GitHub Pages as the frontend host and uses Supabase Auth + Postgres for the connected workspace. The publishable key is configured in `src/supabase-client.js`; it is meant for browser use. **Never put a Supabase secret/service-role key in the repository, GitHub Pages, or this chat.**

## 1. Database setup

The core connected workflow uses `supabase/migrations/202612080001_connected_mvp.sql`. It is already applied to the configured Supabase project; do not rerun it on a populated project.

The separate `supabase/migrations/202612090001_roster_import.sql` migration enables **optional CSV roster import only**. It is not required for assignment creation, teams, task plans, progress, evidence, reviews or reports.

Only when you are ready to use CSV roster import:

1. Open the Supabase project: `https://supabase.com/dashboard/project/vhenijjxfsilpypaulip`.
2. Open **SQL Editor** and create a new query.
3. Copy the complete contents of `supabase/migrations/202612090001_roster_import.sql` into the editor.
4. Run it and confirm it completes without an error.

For a brand-new Supabase project, apply migration 001 first. Apply migration 002 only if CSV roster import is needed. Neither migration should be rerun blindly on a populated project.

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

## 6. Connected core acceptance test

Use three separate browser profiles (or two separate browsers plus a private window): one Teacher, Student A and Student B. Use a disposable test assignment.

1. Register two student accounts. Confirm **Confirm email** is OFF if you're using the current development setup.
2. Promote a third account to Teacher using the SQL above.
3. Sign in as Teacher and create an assignment. Copy its join code.
4. Sign in as Student A, use the join code and create a team. The backend must reject attempts to create or browse teams using only an assignment UUID without a recent valid code lookup.
5. Sign in as Student B, use the same code and join that team. The backend must reject joining by team UUID until that student has independently verified the assignment join code.
6. As the team lead, generate a plan. Confirm both students see the same task owners and deadlines after reload.
7. As the assigned student, submit a PDF/Office document or web link directly. No hours or separate progress entry should be required.
8. As the other student, vote **Needs changes** and enter concrete feedback.
9. Return to the author account. Confirm the task is marked **Changes requested**, open it, and verify the reviewer, decision, comment, timestamp and previous submitted evidence are visible. Submit the revised file/link directly; a new hour log must not be required.
10. As the reviewer, accept the revised submission. Confirm the task becomes Completed without waiting for any additional silent reviewers once a strict acceptance majority is reached; the accepted result survives reload.
11. Sign in as Teacher. Open **Monitor → Teams**, open the student's submitted file/link, inspect timestamped peer votes and the audit trail. Any progress/hour records shown are legacy history only; new submissions do not create them.
12. In **Monitor → Student records**, inspect a member's assigned work and declared-versus-verified skills. In **Monitor → Contribution**, inspect effort share and accepted work. Open **Reports** and export the class CSV.
13. Attempt a self-review and a student-side teacher override; both must be rejected. As Teacher, confirm a Pending task cannot be accepted before student evidence exists, but a submitted or returned task can be decided with a reason. Confirm each account sees only its authorized assignments and teams.

The database enforces team-size limits, one team per student per assignment, assigned-student progress, no self-review, teacher-only overrides, and teacher/student read boundaries. This connected multi-account flow is the release gate; the automated tests do not substitute for it.

## 9. Optional roster-import test

Only run this after applying migration 002:

1. Create a separate test assignment.
2. Prepare a CSV containing the same two registered students, matching Student IDs/emails, and one shared team name/topic.
3. Import it from **Assignments** and confirm team size and memberships.
4. Repeat the import and confirm duplicate memberships are not created.

## 10. Direct task submissions

The submission workflow is available on the `simplified-submissions` branch and requires the new migration:

`supabase/migrations/20261209192943_submission_storage.sql`

This migration has already been applied to the configured Supabase project and is recorded as version `20261209192943`. Do not apply it again there. It creates a private `task-submissions` bucket and the versioned `public.task_submissions` table, and replaces the submission RPC so an assigned student can submit without creating a progress update or logging hours.

Supported file types: PDF, DOC, DOCX, PPT, PPTX, ODT and ODP. Maximum file size: 20 MiB. A submission must contain at least one file or an HTTP(S) link; both can be attached. The note is optional and limited to 2,000 characters.

Files remain in a private bucket. The database/storage policies restrict uploads to the task's assigned student and reads to that team's members and the assignment teacher. The app generates short-lived signed links for authorized users. Each resubmission is saved as another round, preserving previous evidence.

The local demo supports web links only. Direct file uploads require the connected Supabase workspace.

The database schema is ready, but the connected end-to-end file-upload flow still needs a live student/teacher acceptance test after the frontend branch is merged and deployed. Do not rerun the migration on the current project.

## 11. Mobile file-picker and Storage policy fix

The mobile upload fix is recorded in Supabase as migration `20261211162009`:

`supabase/migrations/20261211162009_mobile_storage_path_policies.sql`

It corrects Storage RLS expressions to reference `storage.objects.name` explicitly. The earlier policy accidentally resolved an unqualified `name` reference to the team's name inside subqueries, which prevented expected upload/read access. The new policy was applied and verified against the configured project.

The web file input no longer filters the phone's native file browser by extension. The app validates supported file extensions after selection and does not reject Android/iOS file providers that report a generic MIME type. In the connected workspace the selected file is uploaded to the private bucket. Demo mode can test selection but cannot upload; the header must show `CONNECTED`.


## 13. Teacher-only graduate portfolio reports

The graduate-style portfolio is available from **Monitor → Student records** after selecting a student. It is teacher-only in this rollout; the database function `public.get_teacher_student_portfolio(uuid)` checks the signed-in profile's `TEACHER` role before returning any report data.

Migration:

`supabase/migrations/20261213043736_student_portfolio_report.sql`

It creates the separate `public.student_portfolio_demo_projects` sample-content table with row-level security that allows teacher reads only. The report RPC combines:
- Recorded project participation, assignment type and the student's own assigned tasks from the connected workspace.
- Separately stored sample showcase projects, which never modify the real assignments, teams, tasks, submissions or reviews.

Gopal Halder (Student ID `186`) has two sample showcase entries for previewing the report layout: Battery Health Report & Analysis and Kormochitro — Student Teamwork Workspace. Both are labelled as sample content in the UI and export, and are not verified academic records.

Skill levels are calculated from completed task counts by task type: 1–2 Beginner, 3–5 Developing, 6–9 Proficient and 10+ Advanced. Pending and in-review tasks do not count toward a skill level. These levels are activity indicators, not formal skill assessments.

Teachers can use **Export PDF / Print** and **Export CSV** from the report. PDF export uses the browser print dialog; choose **Save as PDF**.

The migration has already been applied to the configured Supabase project and its report access was verified with both teacher and student-role database tests. Do not rerun it on the current project.

## 14. Current feature boundaries

- CSV roster import supports existing registered Student accounts only; it is not an account-provisioning or password-reset tool.
- Student records are scoped to assignments and records visible to the signed-in teacher, not university-wide.
- New task submissions use private file storage or web links with version history; the local demo remains link-only.
- Shared changes refresh after actions and when a user returns focus to the tab; realtime push is not enabled.
- Login-function in-memory throttling is only a first layer, not a complete public-service rate-limiting system.
- GitHub Pages deployment does not apply Supabase database migrations or deploy Edge Functions automatically.
