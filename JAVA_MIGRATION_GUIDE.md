# Kormochitro Java Backend Migration

## Why this is a separate branch

The existing JavaScript application remains unchanged on `main`. This branch adds the Java backend in `backend/` so we can migrate feature by feature without breaking the current deployed application.

## Simple architecture

- Existing JavaScript frontend: screens, buttons and page navigation.
- Java 17 + Spring Boot: HTTP API, validation and migrated application logic.
- Existing Supabase Auth: validates the signed-in user's session.
- Existing Supabase PostgreSQL: keeps the current tables, RLS policies and checked database functions.

Normal Java data operations forward the signed-in user's access token so PostgreSQL RLS can enforce that user's permissions. The one deliberate exception is student-ID-to-email resolution: `AuthService` uses the server-only `SUPABASE_SECRET_KEY` to read only the email for the submitted login ID. That elevated lookup is narrowly scoped and is never used for ordinary workspace or portfolio reads. No service-role key is used.

## First Java endpoints

| Endpoint | Purpose |
|---|---|
| GET /api/health | Checks that the Java server is running |
| GET /api/workspace | Loads the signed-in user's connected workspace through Java |
| PATCH /api/teams/{teamId}/members/{userId}/skills | Updates team member skills |
| PATCH /api/notifications/{notificationId}/read | Marks one notification as read |
| PATCH /api/notifications/read-all | Marks the signed-in user's unread notifications as read |
| POST /api/assignments | Validates and creates a teacher assignment with a Java-generated join code |
| POST /api/assignments/lookup | Looks up an assignment and its joinable teams through Java |
| POST /api/assignments/{assignmentId}/roster | Parses and validates a CSV roster in Java, then calls the existing secure roster-import database function |
| POST /api/assignments/{assignmentId}/teams | Validates and creates a student team through Java |
| POST /api/teams/{teamId}/join | Joins an existing team through Java |
| POST /api/teams/{teamId}/tasks/flexible | Validates and creates a flexible team task through Java |
| POST /api/teams/{teamId}/tasks | Validates and adds an extra assigned task through Java |
| POST /api/teams/{teamId}/tasks/parts | Validates and adds task parts through Java |
| PATCH /api/tasks/{taskId}/release | Validates and releases a pending task through Java |
| PATCH /api/tasks/{taskId}/reassign | Validates and reassigns an active task through Java |
| POST /api/tasks/{taskId}/submission | Validates evidence details and submits work through Java |
| POST /api/tasks/{taskId}/review | Validates a peer-review vote through Java |
| POST /api/tasks/{taskId}/teacher-decision | Validates a teacher decision through Java |
| POST /api/teams/{teamId}/tasks/plan | Validates and saves the initial team task plan through Java |
| PATCH /api/teams/{teamId}/tasks/plan | Validates and rebalances the pending task plan through Java |
| POST /api/tasks/{taskId}/progress | Validates a progress entry through Java |
| POST /api/tasks/{taskId}/handover | Validates and requests a task handover through Java |
| POST /api/handovers/{requestId}/resolve | Validates and resolves a task handover through Java |
| POST /api/task-distribution/preview | Creates a non-saving Java preview using the A/B/C rules |
| POST /api/teams/{teamId}/task-distribution | Generates the parent-task-to-member allocation in Java, then uses a checked database function to save it atomically |
| GET /api/teacher/students/{studentId}/portfolio | Collects the teacher-visible student records through RLS-protected reads and calculates the report summary in Java |

The preview endpoint is for learning and checking the allocation. It does not save anything. The generate endpoint now reads the current team members and generates the randomized parent-task allocation in Java. PostgreSQL verifies the team lead, membership, unique assignments and template before saving all parent tasks, child tasks and the audit record in one transaction. The teacher portfolio endpoint assembles report data in `TeacherPortfolioService` using normal RLS-protected table reads with the teacher's access token. `PortfolioService` calculates the summary in Java. The previous portfolio RPC is no longer used by the Java endpoint.

The frontend adapter sends workspace reads, assignment creation, task/team operations, task distribution, portfolio reports, notifications and evidence uploads through named Java endpoints. The workspace response also contains Java-calculated dashboard analytics: team completion and status counts, member task loads, review history and queue, teacher attention alerts, assignment report rows and totals, student portfolio metrics, accepted resources, unread notification totals and open handover grouping. `VITE_JAVA_API_URL` is required for connected operations; when it is missing, the adapter reports a configuration error instead of silently accessing Supabase tables or functions.

## Run locally

Requirements: Java 17 and Maven 3.6.3 or newer.

Windows PowerShell:

```powershell
cd backend
$env:SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY="YOUR_PUBLISHABLE_KEY"
$env:CORS_ALLOWED_ORIGINS="http://localhost:5173"
mvn spring-boot:run
```

Never put a Supabase secret key or service-role key in source control or public frontend configuration. `SUPABASE_SECRET_KEY` is supplied only as a private environment variable to the Java server.

For the frontend, copy `.env.example` to `.env.local` and set `VITE_JAVA_API_URL=http://localhost:8080`. Restart Vite after changing the environment file. For the deployed frontend, set the same variable in its build environment to the deployed Java API URL.

Check the server at:

```text
http://localhost:8080/api/health
```

Run Java tests:

```powershell
cd backend
mvn test
```

## Authentication concepts we can explain

- `AuthRequest` is a class that holds the login or registration fields. Its fields are private and accessed with getters and setters.
- `AuthService` keeps the authentication work in one place instead of putting it in the controller.
- `HashMap` stores login-attempt counts and their reset times.
- `RateLimitEntry` is a small class that stores the count and reset time for one key.
- `try-catch` handles rejected Supabase Auth requests and returns understandable API errors.
- `ApiException` is our custom exception; the shared handler converts it into an HTTP response.

Student-ID lookup uses the server-only secret key to read one email from the profile table. That key has elevated access and bypasses RLS, so the lookup is deliberately limited to the submitted ID and the email field. Do not reuse the secret-key request helper for general student data.

## Task distribution concepts we can explain

- **Class and object:** Each task and parent task is represented by a Java class.
- **Encapsulation:** The fields are private and accessed through getters and setters.
- **ArrayList:** Stores the parent tasks and the smaller tasks under each parent.
- **HashSet:** Detects duplicate team member IDs.
- **Collections.shuffle:** Randomly changes parent-task order before assignment.
- **for loop:** Assigns one parent task to each member.
- **Exception handling:** Invalid input throws an IllegalArgumentException and the API handler returns a clear HTTP 400 response.
- **Inheritance:** ApiException extends Java's RuntimeException so it can be thrown and caught as a normal Java exception.

We are intentionally using basic Java syntax. There is no Lombok, Java record, Stream API or unnecessary design pattern.


The database HTTP client uses Spring's `JdkClientHttpRequestFactory` with Java's modern HTTP client. This is important because the default `RestTemplate` request factory uses `HttpURLConnection`, which does not support HTTP PATCH. Notification read updates and team skill updates use PATCH, so this client supports those operations.

## Current migration status

This branch now contains a broad Java backend implementation, not just the first migration slice.

The frontend adapter routes connected backend operations through named Java endpoints. The Java API covers authentication login and registration, workspace loading, assignment and team operations, task actions, roster import, evidence upload and submission, peer review, teacher decisions, task distribution, portfolio reports and notification updates.

The active application flows send their connected feature operations through Java. `src/cloud.js` is now a Java API adapter: it contains no direct Supabase table reads, table writes, RPC calls or Storage operations. Supabase Auth remains in the browser only to keep the session and install the access token returned by Java; Supabase Realtime remains the notification channel in `app.js`. The local demo continues to use the browser store and local JavaScript simulation, not the connected database adapter.

Java now performs request validation, feature orchestration, teacher portfolio data assembly and selected application calculations. Assignment creation validation and join-code generation are kept in a dedicated `AssignmentService`, with `AssignmentController` focused on HTTP handling. PostgreSQL remains responsible for the underlying tables, RLS policies and many protected transactional writes. Java calls the specific database functions required by each service using the signed-in user's token. The generic public `/api/rpc/{functionName}` gateway has been removed.

Private evidence file upload and removal are routed through Java, while Supabase Storage remains the private file store. Java generates the allocation used by the saved task-distribution operation. The database function `save_team_task_distribution_java` performs the final validation and atomic save. The older `generate_team_task_distribution` function may remain in the database migration history, but the current Java-only adapter does not call it.

### PostgreSQL functions that Java still calls

These functions are not exposed as a generic browser RPC. Java's `SupabaseService` has an explicit allowlist, and the frontend calls named Java endpoints. The functions below are the remaining database transaction/security boundary.

| Database function | Why it remains in PostgreSQL |
|---|---|
| `lookup_assignment_by_code` | Performs a controlled assignment-code lookup with persistent per-user rate limiting. |
| `list_joinable_teams` | Allows a student who is not yet a team member to see eligible teams without opening unrestricted team reads. |
| `create_team_and_join` | Creates the team and initial membership atomically while checking eligibility and capacity. |
| `join_team_by_id` | Checks membership, eligibility and capacity and writes membership as one protected operation. |
| `import_assignment_roster` | Verifies the real student accounts and emails, checks capacity and writes roster/team/membership/audit data atomically. |
| `create_task_plan` | Saves a multi-task plan as one transaction after checking team permissions and plan rules. |
| `rebalance_pending_plan` | Updates multiple pending task assignments atomically without disturbing active work. |
| `save_team_task_distribution_java` | Validates and saves generated parent tasks, child tasks and the audit record atomically. |
| `create_flexible_team_task` | Checks teacher/team permissions and creates the flexible task safely. |
| `add_team_task` | Adds an extra task with the correct team and ownership checks. |
| `add_team_task_parts` | Adds multiple task parts together so a partial write cannot leave an incomplete task. |
| `release_pending_task` | Checks task state and permissions before releasing a pending task. |
| `reassign_team_task` | Checks current task state and membership before changing its assignee. |
| `log_task_progress` | Verifies task ownership and records progress consistently. |
| `request_task_handover` | Checks the current assignee and creates a valid handover request. |
| `resolve_task_handover` | Checks who may resolve the request and changes handover/task state atomically. |
| `submit_task_with_evidence` | Checks submission ownership and review state while saving the submission. |
| `cast_task_review_vote` | Enforces reviewer eligibility, round rules and duplicate-vote prevention. |
| `teacher_override_task` | Enforces teacher authority and valid task-state transitions. |

The Java service performs understandable input validation before calling these functions. PostgreSQL remains the final authority for database-side permissions, state transitions and multi-row atomicity. That division is intentional: Java owns the application workflow, while PostgreSQL protects the data at the transaction boundary.

### Which remaining functions could move later?

- The assignment-code and joinable-team reads are the strongest candidates for a future Java rewrite, but only after equivalent rate limiting and a safe RLS-aware read path exist.
- The multi-row write functions should not be replaced by a sequence of ordinary Java REST calls. That would create partial-save risks. A Java implementation would need a real database transaction and equivalent locking/permission checks.
- RLS helper functions and authentication/profile triggers are database security infrastructure, not ordinary application business logic. They should remain in PostgreSQL unless there is a carefully designed replacement.

### What remains

1. Run end-to-end acceptance tests for real teacher/student accounts and the assignment, team, task, review, submission, notification and portfolio flows.
2. The configured Supabase project has `20261213142441_java_generated_task_distribution.sql` applied and verified as migration version `20261213142441`; apply it once to any separate Supabase project before testing saved Java distributions there.
3. Deploy the Spring Boot API, configure its Supabase and CORS environment variables, then set the frontend's `VITE_JAVA_API_URL` to the deployed Java API.
4. Remove the previously deployed `login-by-id` Supabase Edge Function from the Supabase project if it is still deployed; its source and configuration have been removed from this branch because Java now handles student-ID login.

### Learning the code

The companion [JAVA_LEARNING_GUIDE.md](JAVA_LEARNING_GUIDE.md) follows the actual classes and request paths in this branch. It explains the controllers, services, Supabase integration, Java concepts and the remaining database boundary in beginner-friendly language.

Keep the existing Supabase migrations and database functions until their replacements, if any, have been implemented and tested. Do not disable RLS to make the Java code easier.
