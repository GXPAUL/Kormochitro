# Kormochitro — v0.8.2

Kormochitro is a connected student-team workspace for course assignments. It helps teachers set up coursework and monitor teams, while students organise work, submit evidence, review one another's submissions and build a shared record of accepted resources.

**Live app:** https://gxpaul.github.io/Kormochitro/  
**Repository:** https://github.com/GXPAUL/Kormochitro

This README describes the current implementation on **main**, including the final fixed task-distribution rules and the two assignment types. It distinguishes the new default workflow from older task boards that remain supported for compatibility.

---

## 1. Current release behaviour

### Roles and account access

- Public registration creates a **STUDENT** account. The student ID and name supplied during registration are copied into the profile created by the database trigger.
- A student's login identifier can be either their Student ID or registered email address.
- Email login goes directly through Supabase Auth. Student-ID login uses the server-side **login-by-id** Edge Function to resolve the ID to the registered email without exposing an email lookup endpoint to the browser.
- Email confirmation is controlled by the Supabase Auth project settings. When confirmation is enabled, a new account must be confirmed before password sign-in will work. Configure a custom SMTP provider before opening registration to a large group of students; the hosted default email sender is restricted and rate-limited.
- Teacher accounts are not self-selected at registration. An administrator must verify the person and promote the existing account to **TEACHER** separately.
- Local demo accounts are browser-only sample identities. They are not Supabase Auth accounts and cannot be used to sign in to the connected workspace.

### Assignment creation

Teachers creating a new assignment can select **only**:

1. **Presentation** — slide decks, recorded-video presentations, handmade-poster presentations and similar presentation-based coursework.
2. **Lab project** — software, physical, electronic or other practical laboratory projects.

The former Poster, Software project, Lab report and General options are not offered for new assignments. Existing assignment records remain readable; their older template values are mapped to the closest current display type.

An assignment has a course, brief/instructions, start date, deadline, join code and configured team-size limit. New assignments support team-size limits of **3, 4 or 5** only.

### Team creation and joining

- A student must enter a valid assignment join code before browsing teams, creating a team or joining one.
- The database stores a successful code verification for that student and assignment for **10 minutes**. Team operations reject requests that bypass this check and call the database with only an assignment or team UUID.
- Join-code lookups are limited to 12 attempts per student in a 10-minute window.
- A student can belong to only one team for a given assignment. Team capacity is enforced by the database.
- The student who creates a team becomes its team lead.

### Fixed parent-task distribution — the default for new teams

The current default is a predefined distribution, not a skill-matching or AI-generated allocator.

| Actual team members | Template | Parent tasks | Individual tasks per member | Points per member | Team total |
|---:|:---:|---:|---:|---:|---:|
| 3 | A | 3 | 3 | 30 | 9 tasks / 90 points |
| 4 | B | 4 | 2 | 20 | 8 tasks / 80 points |
| 5 | C | 5 | 2 | 20 | 10 tasks / 100 points |

Template selection uses the team's actual member count when the team lead generates the distribution:

- **Template A — 3 members:** Planning & System Design; Development & Implementation; Testing & Project Finalization.
- **Template B — 4 members:** Planning & Architecture; Database & Backend; Frontend & Algorithms; Testing & Documentation.
- **Template C — 5 members:** Planning & Requirements; System Design; Development; Database & Technical Implementation; Quality & Finalization.

The full child-task list and descriptions are maintained in [CORE_SPEC.md](CORE_SPEC.md).

Distribution rules:

- Every member receives exactly one complete parent task.
- The parent-task list is shuffled before assignment. The child tasks inside a parent are never split between members.
- Every individual task carries **10 workload points**. Members in the same template receive equal child-task counts and equal planned points.
- The generated allocation, parent ownership and child tasks are saved in Supabase. Refreshing, signing out or signing back in does not reshuffle the team.
- Generation is an atomic, server-side operation available only to the team lead. Repeated calls return the existing allocation rather than create another one.
- The database locks team membership after the allocation is saved, preserving the one-parent-task-per-member rule.
- A team must have exactly 3, 4 or 5 members and an empty task board to generate a fixed distribution. Existing task boards are not overwritten.

**Workload points describe planned work share. They are not actual hours, grades, performance scores or proof that every task has identical difficulty.**

### Task status and evidence submission

Tasks use these states:

- **PENDING** — assigned and not yet submitted.
- **IN_PROGRESS** — being worked on or returned for revision.
- **IN_REVIEW** — evidence has been submitted and is waiting for peer review.
- **COMPLETED** — accepted through peer review or a permitted teacher decision.

A student submits work from their assigned-task view. A connected submission must include at least one document or an HTTP(S) web link; both can be attached. A note is optional.

Supported uploads are PDF, DOC, DOCX, PPT, PPTX, ODT and ODP, with a maximum file size of **20 MiB**. Links are limited to 2,048 characters and notes to 2,000 characters.

Uploaded files are stored in the private Supabase Storage bucket named **task-submissions**. Access is limited to the task's assigned student, that team's members and the assignment teacher. The app creates short-lived signed links for authorized readers. Each resubmission is saved as another review round; previous versions remain in the history.

A progress-hours entry is **not required** to submit evidence. The older progress-update table and helper remain for compatibility with earlier records and workflows.

The local demo supports web-link evidence only. File uploads require the connected Supabase workspace.

### Peer review and teacher decisions

- Only another member of the same team can review a task; the author cannot vote on their own submission.
- Review decisions are **Accept**, **Needs changes** or **Reject**.
- A comment is required for Needs changes and Reject. The database allows one vote per reviewer per task round.
- A strict acceptance majority of the eligible reviewers completes the task. The system does not wait for every possible reviewer once that majority is reached.
- If an acceptance majority is no longer mathematically possible, the task is returned to **IN_PROGRESS** for revision. If a majority is still possible but has not been reached, the review remains open.
- A teacher can Accept or Return a task only when they teach the assignment and the student has submitted evidence at least once. A reason is required, and the decision is recorded in the audit trail.

### Teacher oversight

The teacher workspace contains:

- **Assignments** — create and select assignments.
- **Monitor → Attention** — surface overdue, stalled or otherwise flagged work.
- **Monitor → Teams** — inspect team membership, fixed parent-task allocation, task status, submitted evidence, peer votes and the audit trail.
- **Monitor → Student records** — review assigned and accepted work for students in the teacher's own assignments. This is not a university-wide transcript.
- **Monitor → Progress** — compare each team member's accepted tasks with their assigned tasks and inspect submitted evidence.
- **Reports** — review student-level assignment, acceptance, first-time acceptance, on-time completion, review and attention-flag data, then export a class CSV.

### Teacher-only graduate portfolio report

From **Monitor → Student records**, a teacher can open a student's graduate-style portfolio report. Student accounts do not have a portfolio-report page or access to the report RPC in this release.

The report brings together the student's recorded participation across assignments, including presentation and lab-project entries, the individual tasks assigned to that student, task types, status and completed work. It produces a quick summary and groups completed task activity into six skill areas: Programming & logic, Design & visual communication, Technical documentation, Quantitative analysis, Presentation & communication, and Applied problem-solving.

Skill levels are transparent activity indicators based on completed tasks of that type: **1–2 Beginner, 3–5 Developing, 6–9 Proficient and 10+ Advanced**. Pending or in-review tasks do not raise a level. These are portfolio indicators, not formal examinations or professional certifications.

The report supports **Export PDF / Print** (use the browser's Save as PDF option) and **Export CSV**. Access is enforced in the teacher interface and again by the database RPC, which checks that the signed-in profile has the TEACHER role. The sample showcase table has teacher-only row-level security.

Gopal Halder (Student ID 186) has a populated preview: his recorded project participation is combined with two separately labelled sample showcase projects, Battery Health Report and Kormochitro. Sample projects and sample task completions are visibly marked and are not inserted into the real assignments, teams or tasks tables. The report keeps recorded and sample counts separate so illustrative content is not presented as verified academic history.

### Shared resources and notifications

- A task's accepted submission appears automatically in the relevant team's **Resources** page. Only the accepted/current review-round evidence is collected as a shared resource.
- Database triggers create in-app notifications for task assignment, ownership changes, submissions entering review, accepted tasks, review feedback and handover requests.
- The app subscribes to Realtime inserts for the signed-in user's notifications. Other workspace data is refreshed after actions and when the browser tab regains focus; the entire workspace is not a general-purpose live-sync stream.
- Notifications can be opened and marked read individually or all at once. They are in-app notifications, not email or push notifications.

### CSV roster import

Teachers can import an assignment roster using:

~~~csv
StudentID,Name,Email,Team,Topic
~~~

Every student must already have a Kormochitro account. The import matches both Student ID and email to the registered profile; it does not create Auth accounts, generate passwords or overwrite profile names/emails.

The browser parses and checks the CSV. The database then validates the teacher's assignment ownership, student role, duplicate IDs/emails, team/topic consistency, existing team identity and capacity before applying the import in one transaction. A failed validation aborts the complete import. A single import is limited to 500 rows.

### Compatibility with older task boards

Earlier task boards remain readable and are not overwritten by the fixed-distribution generator. Legacy boards that do not have a saved fixed allocation retain their existing manual task tools, including team-lead task creation/reassignment and the task-handover request/resolve flow.

Those legacy tools do not change the new fixed-template rules. Parent-task swapping, AI task generation, AI allocation and skill-based assignment are not part of this release. Skills may still be stored as team metadata, but the fixed A/B/C allocator does not use them to decide ownership.

---

## 2. Function-by-function implementation map

This section maps the main functions to their actual responsibilities. It is a source-code guide, not a claim that every legacy helper is part of the new fixed-distribution path.

### Frontend and local domain logic

| File | Main functions / responsibility |
|---|---|
| **src/app.js** | Renders the student and teacher workspaces, assignment screens, team boards, distribution cards, submission forms, peer-review cards, monitor pages, resources, notifications and reports. Delegated click/change/submit handlers call the data adapter or local demo engine. **bootstrap()** restores an existing Supabase session and loads the connected workspace. |
| **src/cloud.js** | The connected data adapter. It maps database rows into the app's workspace model, loads shared records, handles Auth, calls checked RPCs and manages Storage submissions. See the exported-function list below. |
| **src/engine.js** | Domain rules and derived metrics used by the local demo and shared UI calculations: team membership, assignment/task helpers, old flexible planning, workload summaries, review queues, attention flags, portfolios and completion calculations. In connected mode, security-sensitive writes are enforced by Supabase RPCs, not trusted to this browser module. |
| **src/task-distribution.js** | **getTaskDistributionTemplate(teamSize)** selects Template A/B/C; **createTaskDistributionPlan(memberIds, random)** validates unique members and shuffles complete parent tasks for the local demo. In connected mode the database function performs the authoritative allocation. |
| **src/student-portfolio.js** | **buildStudentPortfolioSummary(report)** merges recorded and explicitly marked sample projects, calculates project/task totals and derives task-type skill levels. **getPortfolioSkillLevel(count)** applies the visible activity thresholds. |
| **src/roster.js** | **parseRosterCsv(text)** parses and validates the roster CSV before it is sent to the database. |
| **src/data.js** | Assignment-type labels and backward-compatibility mapping, task categories, legacy task presets and local demo sample data. **assignmentTypeFor()** maps older assignment records to Presentation or Lab project for display. |
| **src/store.js** | Separates local demo state from the connected workspace, persists demo data in browser localStorage, tracks the active session user and swaps in the Supabase-loaded workspace. |
| **src/material-ui-shell.jsx / src/material-ui-shell.js** | Responsive Material UI shell around the workspace navigation and application interface. |
| **assets/styles.css** | Application styling and responsive layout. |

### Supabase adapter — exported functions in src/cloud.js

| Function | Responsibility |
|---|---|
| **loadCloudWorkspace(authUser)** | Fetches the signed-in user's profile plus authorized profiles, assignments, teams, members, tasks, progress history, submissions, reviews, audit entries, notifications, handover requests and saved task distributions. It builds the shared workspace model. |
| **loadTeacherStudentPortfolio(studentId)** | Calls the teacher-checked **get_teacher_student_portfolio** RPC to load all recorded project participation plus separately stored sample showcase projects for one student. |
| **signInWithLoginId(loginId, password)** | Signs in directly with email, or invokes **login-by-id** for a Student ID and saves the returned Supabase session. |
| **registerStudent({ loginId, name, email, password })** | Creates the Supabase Auth account and includes login ID/name metadata for the database profile trigger. |
| **signOutCloud() / getExistingSession()** | Ends the Supabase session / reads the current stored session. |
| **createCloudAssignment(user, input)** | Creates a teacher-owned assignment with the selected current assignment type, date range, team-size limit and generated join code. |
| **lookupCloudAssignment(code)** | Verifies a join code through the database and returns the assignment plus teams that can be joined. |
| **createCloudTeam(assignmentId, name, topic) / joinCloudTeam(teamId)** | Calls the checked database operations to create a team or join an existing team. |
| **saveCloudSkills(teamId, userId, skills)** | Saves a member's declared team skills. These do not drive the fixed allocator. |
| **generateCloudTaskDistribution(teamId)** | Calls the server-side fixed A/B/C distribution RPC. |
| **submitCloudTask(task, project, options)** | Validates a document/link/note, uploads an allowed file to private Storage when supplied, and calls the evidence-submission RPC. It removes a just-uploaded file if the database submission fails. |
| **castCloudVote(taskId, decision, comment)** | Records a peer-review vote through the review RPC. |
| **teacherCloudDecision(taskId, decision, note)** | Sends a reasoned teacher Accept/Return decision to the teacher-only RPC. |
| **importCloudRoster(assignmentId, students)** | Sends validated roster rows to the atomic roster-import RPC. |
| **markCloudNotificationRead(notificationId) / markAllCloudNotificationsRead(userId)** | Updates the signed-in user's notification read state. |
| **requestCloudHandover(taskId, reason) / resolveCloudHandover(requestId, newAssigneeId, note)** | Opens and resolves a legacy task handover request. |
| **createCloudTaskPlan()**, **rebalanceCloudPlan()**, **releaseCloudTask()**, **addCloudTask()**, **createCloudTaskParts()**, **reassignCloudTask()** and **createCloudFlexibleTask()** | Compatibility helpers for the earlier manual/flexible task-board workflow. They do not replace the fixed distribution for new empty teams. |
| **logCloudProgress(taskId, hours, note)** | Records a legacy progress-hours entry. Direct evidence submission does not require this function. |

### Student-ID login Edge Function

**Source:** **supabase/functions/login-by-id/index.ts**

**login-by-id** is the only Edge Function used in the normal student login path:

1. Accepts a Student ID or email identifier and password.
2. Applies a basic in-memory rate limit (8 attempts per identifier and 30 per source IP per minute).
3. Uses the server-only Supabase secret key to find the registered email in **public.profiles**.
4. Sends that email and the supplied password to Supabase Auth using the project's publishable key.
5. Returns the Auth session only; it does not return the resolved email as a directory lookup.

JWT verification is disabled for this endpoint because a student has no session before signing in. The function performs its own input checks and throttling. The in-memory limiter is only a first layer; a wider public rollout should add a shared rate-limit store, CAPTCHA or gateway/WAF protection.

The profile lookup depends on **SELECT permission for service_role on public.profiles**. That grant is included in the connected-MVP migration. The live project was also corrected and verified after the missing grant caused Student-ID lookups to fail. Never place a Supabase secret/service-role key in frontend code or in this repository.

### Database functions and triggers

The database is the authority for connected writes and access control.

| Area | Function / trigger | What it enforces |
|---|---|---|
| Auth/profile | **handle_new_auth_user()** | Creates a STUDENT profile when a Supabase Auth user is created and validates the login ID. |
| Auth/profile | **sync_auth_user_email()** | Keeps the profile email aligned when the Auth email changes. |
| Auth/profile | **prevent_profile_role_escalation()** | Prevents ordinary profile updates from being used to self-promote a student to teacher. |
| Access helpers | **private.can_view_profile()**, **private.is_team_member()**, **private.is_teacher_of_team()** | Restrict profile and workspace reads to the appropriate team members and assignment teachers. |
| Assignment joins | **lookup_assignment_by_code()** | Checks a student join code and records a short-lived verification. |
| Assignment joins | **list_joinable_teams()** | Lists teams only after a valid, recent join-code verification. |
| Team membership | **create_team_and_join() / join_team_by_id()** | Creates or joins a team while enforcing student role, one team per assignment and capacity. |
| Roster | **import_assignment_roster()** | Validates and imports already-registered student accounts transactionally. |
| Fixed distribution | **generate_team_task_distribution()** | On an empty 3/4/5-member team, selects A/B/C, randomizes parent tasks, creates the allocation and child tasks atomically, and returns an existing allocation on repeat calls. |
| Fixed distribution | **prevent_membership_after_task_distribution()** trigger | Rejects team-member changes after a distribution is saved. |
| Evidence | **submit_task_with_evidence()** | Validates the assigned author, submission round, file metadata and/or external link, then stores the evidence record and moves the task into review. |
| Peer review | **cast_task_review_vote()** | Rejects self-review and non-team reviewers, requires comments for non-accept decisions, enforces one vote per reviewer/round and resolves the strict-majority outcome. |
| Teacher review | **teacher_override_task()** | Allows only the assignment's teacher to Accept or Return evidence-backed work with a required reason. |
| Legacy planning | **create_task_plan()**, **rebalance_pending_plan()**, **release_pending_task()**, **add_team_task()**, **add_team_task_parts()**, **reassign_team_task()** | Retain checked writes for the earlier manually planned task workflow. |
| Legacy teamwork | **create_flexible_team_task()**, **request_task_handover()**, **resolve_task_handover()** | Retain team-lead task creation and the request/resolve handover process for legacy boards. |
| Legacy progress | **log_task_progress() / submit_task_for_review()** | Preserve the earlier progress/evidence path for existing records; new direct submissions use **submit_task_with_evidence()**. |
| Notifications | **private.notify_task_events()**, **private.notify_review_events()**, **private.notify_handover_request()** | Generate in-app notification rows from task, review and handover events. |
| Student portfolio | **get_teacher_student_portfolio()** | Returns a student's recorded assignment/project participation and teacher-visible sample showcase entries. It rejects callers whose profile role is not TEACHER. |

RLS is enabled on exposed application tables. Private helper functions and checked write RPCs keep privileged operations out of ordinary browser table writes.

---

## 3. Data model

The main connected tables are:

- **profiles** — Auth-linked student/teacher profiles, login ID, email and role.
- **assignments** — Teacher-owned course briefs, current assignment type, date range, join code and team-size limit.
- **teams / team_members** — Assignment teams, team lead, topic and memberships.
- **tasks** — Assigned work, parent-task link, owner, deadline, status, review round and workload data.
- **task_distribution_template_parents / task_distribution_template_items** — Versioned template definitions for A/B/C.
- **task_distribution_allocations / task_distribution_parent_tasks** — Saved template choice and each member's parent-task ownership.
- **task_submissions** — Versioned evidence records, file metadata, external links and notes.
- **reviews** — One teammate decision per task/review round.
- **audit_log** — Important task, allocation, submission and teacher-decision events.
- **notifications** — Per-user in-app notifications and read timestamps.
- **student_portfolio_demo_projects** — Admin-seeded illustrative portfolio projects. Row-level security permits teachers to read them; they remain separate from academic assignment and task history.
- **task_handover_requests** — Legacy task handover requests and resolutions.
- **progress_updates / join_lookup_limits** — Earlier progress history and join-code throttling/verification state.

The connected workspace reads these records through Supabase with row-level security. The frontend publishable key is public by design; database policies and server-only secrets enforce access.

---

## 4. Repository structure

~~~text
├── index.html
├── assets/
│   └── styles.css
├── src/
│   ├── app.js
│   ├── cloud.js
│   ├── student-portfolio.js
│   ├── data.js
│   ├── engine.js
│   ├── material-ui-shell.js
│   ├── material-ui-shell.jsx
│   ├── roster.js
│   ├── store.js
│   ├── supabase-client.js
│   └── task-distribution.js
├── supabase/
│   ├── config.toml
│   ├── functions/
│   │   └── login-by-id/
│   │       └── index.ts
│   └── migrations/
├── tests/
│   ├── cloud-contract.test.mjs
│   ├── engine.test.mjs
│   ├── roster.test.mjs
│   ├── task-distribution.test.mjs
│   └── student-portfolio.test.mjs
├── CORE_SPEC.md
├── DEPLOYMENT.md
├── FINAL_HANDOFF.md
├── PROJECT_MAP.md
└── SUPABASE_SETUP.md
~~~

---

## 5. Database migrations

Apply the repository migrations in filename order on a **new** Supabase database:

1. **202612080001_connected_mvp.sql** — profiles, assignments, teams, tasks, Auth triggers, RLS and core checked RPCs. Includes the server-side **service_role** profile SELECT grant required by Student-ID login.
2. **202612090001_roster_import.sql** — validated, transactional CSV roster import.
3. **20261209180055_core_review_integrity.sql** — strict-majority peer review and evidence-backed teacher decisions.
4. **20261209180703_rls_helper_isolation.sql** — moves access helpers into the private schema.
5. **20261209181057_assignment_join_code_gate.sql** — short-lived join-code verification and lookup throttling.
6. **20261209192943_submission_storage.sql** — versioned evidence records and private task-submissions Storage bucket.
7. **20261211162009_mobile_storage_path_policies.sql** — corrects Storage path policy evaluation for mobile document uploads.
8. **20261211173857_task_distribution.sql** — checked legacy task-parts and reassignment operations.
9. **20261211180022_flexible_teamwork_system.sql** — manual flexible tasks, handovers and notification triggers.
10. **20261212220000_fixed_task_distribution.sql** — A/B/C templates and atomic fixed parent-task distribution.
11. **20261212230000_lock_distribution_membership_identity.sql** — membership lock after a fixed distribution.
12. **20261213030000_teacher_assignment_types.sql** — Presentation/Lab project assignment types and the 3–5 team-size constraint.
13. **20261213043736_student_portfolio_report.sql** — teacher-only portfolio report RPC, row-level security for sample showcases and clearly labelled Gopal Halder demo portfolio entries.

All 13 corresponding migration names are recorded as applied in the currently connected Supabase project. Do not blindly rerun migrations against a populated database. On an existing project, inspect its migration history and apply only missing changes.

GitHub Pages deployment does **not** apply database migrations or deploy Edge Functions.

---

## 6. Setup and deployment

### Frontend

1. Install Node.js.
2. Clone the repository and install dependencies:

~~~bash
git clone https://github.com/GXPAUL/Kormochitro.git
cd Kormochitro
npm install
~~~

3. Configure the Supabase project URL and **publishable** API key in **src/supabase-client.js**. Only the publishable key belongs in browser code.
4. Start the local development server:

~~~bash
npm run dev
~~~

### Supabase

For a new Supabase project:

1. Apply the migration files above in order.
2. Configure the Auth Site URL and allowed redirect URL to match the deployed app.
3. Configure email confirmation according to the intended onboarding flow. If confirmation is enabled, students must confirm their email before password login. Configure custom SMTP before sending confirmation/recovery emails to a full class.
4. Deploy the Student-ID login function:

~~~bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy login-by-id
~~~

The function reads Supabase's server-injected secret and publishable key dictionaries, with legacy environment-variable fallbacks. Keep the secret key in the Edge Function environment only. The repository's **supabase/config.toml** sets **verify_jwt = false** for **login-by-id** because login happens before a user has a JWT.

### Teacher account promotion

Register the intended teacher account normally, verify the person's identity outside the public registration form, then promote that existing profile through an administrator-controlled database operation. Never expose a Teacher role selector to public sign-up.

### GitHub Pages

The repository's GitHub Actions workflows run the checks and deploy the frontend from the repository source. Database migrations and Edge Functions are separate Supabase operations.

---

## 7. Tests and verification

Run locally:

~~~bash
npm test
npm run check
npm run build
~~~

- **cloud-contract.test.mjs** checks frontend/backend contract expectations.
- **engine.test.mjs** covers local domain logic.
- **roster.test.mjs** covers CSV parsing and validation.
- **task-distribution.test.mjs** covers A/B/C template selection, validation and parent-level allocation.
- **student-portfolio.test.mjs** covers skill-level thresholds and separation of recorded vs sample portfolio counts.

Automated tests do not replace connected multi-account acceptance. Before a wider rollout, test with separate teacher, team-lead and student accounts: join-code gating, 3/4/5-member distribution, membership lock, evidence upload/read permissions, peer-review majority, teacher decisions, roster import and notification visibility.

---

## 8. Explicit scope boundaries

The current release does **not** include:

- AI-generated tasks or AI-driven allocation.
- Skill-based assignment of the fixed parent tasks.
- Splitting a parent task across multiple members.
- Parent-task swapping after generation.
- Email or push notifications from application events.
- Public registration as a teacher.
- Student-facing portfolio reports (teacher-only during this rollout).
- University-wide academic transcripts or institution-wide student records outside the portfolio's assignment participation data.

See [CORE_SPEC.md](CORE_SPEC.md) for the finalized fixed-distribution specification and [FINAL_HANDOFF.md](FINAL_HANDOFF.md) for its connected acceptance checklist.
