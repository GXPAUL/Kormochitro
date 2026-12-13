# Kormochitro Java Backend Migration

## Why this is a separate branch

The existing JavaScript application remains unchanged on `main`. This branch adds the Java backend in `backend/` so we can migrate feature by feature without breaking the current deployed application.

## Simple architecture

- Existing JavaScript frontend: screens, buttons and page navigation.
- Java 17 + Spring Boot: HTTP API, validation and migrated application logic.
- Existing Supabase Auth: validates the signed-in user's session.
- Existing Supabase PostgreSQL: keeps the current tables, RLS policies and checked database functions.

The Java server forwards the signed-in user's access token to Supabase. It never uses a service-role key. The existing database functions remain responsible for sensitive operations and atomic writes.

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
| GET /api/teacher/students/{studentId}/portfolio | Calls the existing teacher-only portfolio function and calculates the report summary in Java |

The preview endpoint is for learning and checking the allocation. It does not save anything. The generate endpoint now reads the current team members and generates the randomized parent-task allocation in Java. PostgreSQL verifies the team lead, membership, unique assignments and template before saving all parent tasks, child tasks and the audit record in one transaction. The portfolio endpoint also calculates the skill levels and report summary in Java, then returns the original project data with a `javaSummary` field for the existing report screen.

The frontend adapter now supports sending workspace reads, assignment creation, task/team operations, task distribution, portfolio reports, notifications, skill updates and evidence file uploads through Java when `VITE_JAVA_API_URL` is set. The workspace response also contains Java-calculated dashboard analytics: team completion, member task loads, sorted task votes, the signed-in user's review queue, teacher attention alerts and assignment report rows. Without this setting, the existing Supabase path remains active. This lets us test the Java API without interrupting the currently deployed frontend.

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

Do not put a Supabase secret key or service-role key in this project.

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

When `VITE_JAVA_API_URL` is configured, the frontend adapter routes its backend operations through named Java endpoints. The Java API covers authentication login and registration, workspace loading, assignment and team operations, task planning and actions, roster import, evidence upload and submission, peer review, teacher decisions, task distribution preview, portfolio summaries, skill updates and notification updates.

The active application flows now send their connected feature operations through named Java endpoints. The browser still uses Supabase Auth to keep and refresh its session, and Supabase Realtime remains the notification channel. Direct Supabase data-operation paths in `cloud.js` remain only as a compatibility fallback when `VITE_JAVA_API_URL` is not configured.

Java now performs request validation, feature orchestration, teacher portfolio data assembly and selected application calculations. Assignment creation validation and join-code generation are kept in a dedicated `AssignmentService`, with `AssignmentController` focused on HTTP handling. PostgreSQL remains responsible for the underlying tables, RLS policies and many protected transactional writes. Java calls the specific database functions required by each service using the signed-in user's token. The generic public `/api/rpc/{functionName}` gateway has been removed.

Private evidence file upload and removal are routed through Java, while Supabase Storage remains the private file store. Java now generates the allocation used by the saved task-distribution operation. The database function `save_team_task_distribution_java` performs the final validation and atomic save; the older `generate_team_task_distribution` function remains for the legacy direct-Supabase fallback.

### What remains

1. Continue reviewing the remaining JavaScript-side derived application logic. Team completion, member workload, task vote ordering, review queue filtering, teacher alerts, assignment report rows, per-team task-status counts, assignment-card totals, accepted-resource aggregation, unread-notification counts, open-handover grouping and the signed-in student's open/attention/portfolio metrics now come from Java. Teacher portfolio records are assembled in Java from RLS-protected table reads. UI-only formatting, date display and local-demo behaviour remain in the frontend.
2. Preserve PostgreSQL RLS and transaction checks. Only replace a database function when the Java alternative can preserve the same ownership, role, task-state and atomicity protections.
3. Add end-to-end acceptance tests for the real account, assignment, team, task, review, submission and teacher-portfolio flows.
4. Deploy the Java backend and configure the frontend's `VITE_JAVA_API_URL` only after the hosting setup and acceptance tests are ready.

### Learning the code

The companion [JAVA_LEARNING_GUIDE.md](JAVA_LEARNING_GUIDE.md) follows the actual classes and request paths in this branch. It explains the controllers, services, Supabase integration, Java concepts and the remaining database boundary in beginner-friendly language.

Keep the existing Supabase migrations and database functions until their replacements, if any, have been implemented and tested. Do not disable RLS to make the Java code easier.
