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
| POST /api/teams/{teamId}/task-distribution | Calls the existing checked database function to save the distribution |
| GET /api/teacher/students/{studentId}/portfolio | Calls the existing teacher-only portfolio function and calculates the report summary in Java |
| POST /api/rpc/{functionName} | Runs one of the explicitly allowed, authenticated database operations |

The preview endpoint is for learning and checking the allocation. It does not save anything. The generate endpoint performs the real saved distribution. The portfolio endpoint also calculates the skill levels and report summary in Java, then returns the original project data with a `javaSummary` field for the existing report screen.

The frontend adapter now supports sending workspace reads, assignment creation, task/team operations, task distribution, portfolio reports, notifications, skill updates and evidence file uploads through Java when `VITE_JAVA_API_URL` is set. Without this setting, the existing Supabase path remains active. This lets us test the Java API without interrupting the currently deployed frontend.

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

## Important current limitation

This is the first migration slice, not a complete Java replacement. The frontend adapter can send task-distribution and portfolio requests through Java when `VITE_JAVA_API_URL` is configured. The deployed site has not been switched to a hosted Java backend yet. Workspace reads, assignment creation, task creation, team operations, assignment lookup, task distribution, evidence submission, peer review, teacher decisions, handovers, progress updates, roster import, skill updates and notification read updates can run through Java when the API URL is configured. The database continues enforcing its existing transactional rules and row-level security. Assignment lookup, team creation and joining, flexible task creation, extra tasks, task parts, task-plan creation and rebalancing, task release and reassignment, peer reviews, teacher decisions, progress entries and handover requests now have dedicated Java endpoints and Java input validation; their existing database functions still enforce ownership, team membership, task state and atomic writes. Supabase's browser SDK still handles sign-in/session storage and student registration; private file uploads and cleanup are routed through Java, while Supabase Storage remains the underlying private file store.

Next migration work:

1. Configure and deploy the Java service, then enable `VITE_JAVA_API_URL` for the frontend.
2. Move student-ID login and registration helper logic into a Java-backed flow while retaining Supabase Auth.
3. Move private file upload and cleanup through Java if the deployment supports multipart requests.
4. Add end-to-end tests for account, team, task, review, submission and teacher report flows.
5. Move remaining task and team operations from the generic RPC gateway into dedicated Java services.
6. Complete student and teacher acceptance tests before switching the deployed frontend.

Keep the existing Supabase migrations and database functions until each corresponding Java integration is tested. Do not disable RLS to make the Java code easier.
