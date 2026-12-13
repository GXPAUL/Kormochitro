# Kormochitro: Learn the Java Backend From Our Actual Code

This document explains the Java code that currently exists in the `java-backend-mvp` branch. It is written for a first-year CSE student who needs to understand the implementation well enough to explain it, modify it and answer questions about it.

It follows the code that is actually in this repository. It is not a generic Spring Boot tutorial.

## 1. First understand the architecture

Kormochitro is not one giant Java program. It has four parts:

| Part | What it does | Main technology |
|---|---|---|
| Frontend | Shows pages, forms, buttons and reports | JavaScript |
| Java backend | Receives API requests, checks input and coordinates work | Java 17 + Spring Boot |
| Authentication | Signs users in and manages browser sessions | Supabase Auth |
| Database and storage | Stores records, applies row-level security and performs protected transactions | Supabase PostgreSQL + Storage |

The frontend has not been rewritten in Java. The Java migration is focused on the server-side application layer.

The database is also not being removed. PostgreSQL still protects sensitive operations with its existing permissions, row-level security (RLS) and database functions. Java sends the signed-in user's access token when it performs these operations.

### The request path

A normal feature request follows this pattern:

```text
User clicks a button
       |
       v
src/app.js
       |
       v
src/cloud.js
       |
       | HTTP request + signed-in user's token
       v
Java Controller
       |
       v
Java Service
       |
       v
SupabaseService
       |
       v
Supabase Auth / PostgreSQL / Storage
```

The controller receives the request. The service performs the feature-specific work. `SupabaseService` handles communication with Supabase.

Not every feature needs every layer. For example, the Java task-distribution preview can calculate a preview without saving anything to the database.

## 2. Where to start in the repository

Open these files in this order:

| Order | File | What to learn |
|---:|---|---|
| 1 | `src/app.js` | The user interface and the event that starts an operation |
| 2 | `src/cloud.js` | How the frontend sends a request to Java |
| 3 | `backend/src/main/java/com/kormochitro/KormochitroApplication.java` | Where the Spring Boot application starts |
| 4 | `backend/src/main/java/com/kormochitro/controller/` | The API entry points |
| 5 | `backend/src/main/java/com/kormochitro/service/` | The actual Java feature logic |
| 6 | `backend/src/main/java/com/kormochitro/service/SupabaseService.java` | How Java talks to Supabase |
| 7 | `supabase/migrations/` | The database rules and protected operations |
| 8 | `backend/src/test/java/` | Examples of how we test Java behaviour |

Do not begin by memorising every line. First understand one complete request from the button to the database.

## 3. The most important Java idea: Controller versus Service

A controller is the door through which an HTTP request enters the Java application.

A service is where the work for a feature is organised.

For example:

- `TaskActionController` receives a request to add a task.
- `TaskActionService` checks the task details and prepares the database parameters.
- `SupabaseService` sends the request to the appropriate database function.

We keep these jobs separate so that the controller does not become a huge file containing every rule.

### What the Spring annotations mean

| Annotation | Meaning in this project |
|---|---|
| `@RestController` | This class handles web API requests and returns data, usually JSON |
| `@RequestMapping` | Sets the common URL prefix for a controller |
| `@GetMapping` | Handles an HTTP GET request, usually to read data |
| `@PostMapping` | Handles an HTTP POST request, usually to create or submit something |
| `@PatchMapping` | Handles a partial update |
| `@DeleteMapping` | Handles a delete request |
| `@RequestBody` | Takes JSON from the request and converts it into a Java object |
| `@PathVariable` | Reads a value from the URL, such as a task ID |
| `@Service` | Marks a class as a service managed by Spring |

### Why do service constructors receive other classes?

For example, `WorkspaceService` receives a `SupabaseService` in its constructor.

Spring creates and connects these objects for us. This is called *dependency injection*. We do not have to manually create a new database service every time a workspace is loaded.

## 4. Authentication: follow one real login

Files:
- `src/cloud.js`
- `AuthController.java`
- `AuthService.java`
- `AuthRequest.java`
- `SupabaseService.java`

The frontend calls `/api/auth/login` when Java mode is enabled.

The request contains the login ID and password. The controller receives the request and calls `AuthService.login(...)`.

The service:
1. Checks that the required values are present.
2. Applies login-attempt limits.
3. Resolves a student ID to the corresponding email when required.
4. Sends the sign-in request to Supabase Auth.
5. Returns the authentication session to the frontend.

The frontend then passes the returned access token and refresh token to the Supabase browser client using `supabase.auth.setSession(...)`. Supabase continues to manage the browser session.

Registration follows the same broad pattern through `AuthController.register` and `AuthService.register`.

### What is AuthRequest?

`AuthRequest` is a simple Java class that holds the fields received from the login or registration form.

It has private fields such as `loginId`, `name`, `email` and `password`, plus getter and setter methods.

This is an example of **encapsulation**: the data is kept inside the object and accessed through methods.

### Concepts to explain

- A class is a blueprint. An object is one actual instance of that class.
- A constructor runs when an object is created.
- A getter reads a field. A setter changes a field.
- A `HashMap` stores related values using keys.
- A `try-catch` block handles an operation that may fail.
- Rate limiting prevents repeated login attempts from being sent without restriction.

Important: Supabase Auth remains the authentication provider. We moved the login and registration request flow into Java; we did not build our own password-storage system.

## 5. Workspace: how the application loads its data

Files:
- `WorkspaceController.java`
- `WorkspaceService.java`
- `SupabaseService.java`

The frontend calls `GET /api/workspace`.

The controller checks the request's bearer token through `SupabaseService`. It obtains the authenticated user's identity and passes the user ID and token to `WorkspaceService.loadWorkspace(...)`.

The workspace service loads the connected data, such as:
- Profiles
- Assignments
- Teams and team members
- Tasks
- Progress updates
- Submissions
- Reviews
- Audit records
- Notifications
- Handover requests
- Task-distribution records

It then maps database column names into the field names expected by the existing frontend.

For example, a database field named `full_name` becomes `name` in the profile object. A database field named `team_id` becomes `projectId` in the task object.

This mapping is important because we are changing the server-side implementation without rewriting all the existing screens.

### Concepts to explain

- `List` represents a collection of items.
- `ArrayList` is one common way to store a list.
- `Map` stores key-value pairs.
- `HashMap` is one implementation of a map.
- A `for` loop processes items one by one.
- A private helper method keeps repeated mapping work in one place.

## 6. SupabaseService: the shared connection to Supabase

File: `SupabaseService.java`

This is one of the most important infrastructure classes.

It contains methods for:
- Checking a user's access token.
- Reading rows from approved tables.
- Updating rows.
- Inserting assignments.
- Calling database functions.
- Uploading and deleting private files.
- Creating signed file URLs.
- Finding the authenticated user's ID.

The feature services use these methods rather than each building their own HTTP connection to Supabase. The internal `callRpc` method also checks the requested function name against an allowlist. Only the database functions required by our Java services can be called; it is not a generic function-name gateway.

### Why does Java send the user's token?

For normal user data, Java forwards the signed-in user's access token. PostgreSQL can then apply the existing RLS rules and permissions to that user.

The Java backend must not replace those protections with unrestricted database access. The existing database functions still check the user's role, ownership, team membership and task state before sensitive changes are saved.

### What does callRpc mean?

An RPC is a call to a database function.

In our implementation, feature services call known database functions through `SupabaseService.callRpc(...)`. The browser no longer has a generic Java `/api/rpc/{functionName}` endpoint. The public Java API uses named routes such as `/api/tasks/{taskId}/review`.

This difference matters:
- The frontend asks Java to perform a named application action.
- The Java service chooses an approved database function internally.
- The Java RPC client rejects function names that are not on its allowlist.
- The database still performs the protected transaction.

## 7. Assignments and teams

Files:
- `AssignmentController.java`
- `TeamController.java`
- `TeamService.java`
- `WorkspaceService.java`

The Java backend handles assignment creation and the main team operations.

### Assignment creation

The assignment controller receives the teacher's request. It checks the authenticated identity rather than trusting a teacher ID supplied by the browser. It validates the allowed team size and assignment details, generates a join code and asks Supabase to save the assignment.

### Assignment lookup

`TeamService.lookupAssignment(...)` uses the submitted join code to find the assignment and its joinable teams.

### Assignment creation

`AssignmentController` now has a small job: verify the bearer token, get the teacher ID from the authenticated Supabase user and pass the request to `AssignmentService`.

`AssignmentService` checks the title, real calendar dates, allowed team size and assignment type. It creates the join code and prepares the database fields before saving through `SupabaseService`.

The teacher ID is taken from the verified token, not from a value the browser is allowed to choose. The date check uses Java's `LocalDate`, so invalid dates such as February 30 are rejected.

### Join-code lookup: what Java does and what PostgreSQL does

When a student enters a join code, `TeamService.lookupAssignment(...)` trims the input and converts it to uppercase. It calls `lookup_assignment_by_code` first, then checks that the returned assignment ID is a valid UUID before requesting the list of teams. It also checks that the team-list response has the expected list shape.

The two database calls are deliberately separate:
- `lookup_assignment_by_code` checks the signed-in user is a student, counts attempts in the persistent 10-minute rate-limit window and records a short-lived proof that the student entered a valid code.
- `list_joinable_teams` checks that proof before showing teams. It also rejects students who already belong to a team for that assignment.

Java handles input preparation and response validation. PostgreSQL still enforces the attempt limit and the proof between the two calls. We must not replace these functions with ordinary table reads, because that would remove the rate limit and the controlled access for students who are not yet team members.

### Team creation and joining

`TeamService.createTeam(...)` checks the team name and topic before calling the database function.

`TeamService.joinTeam(...)` sends the join request to the database function.

The database remains responsible for rules that must be checked at the time of saving, such as whether the user is a student, whether the assignment is valid, whether they are already a member and whether the team has space.

## 8. Task planning and task actions

Files:
- `TaskPlanController.java`
- `TaskPlanService.java`
- `TaskActionController.java`
- `TaskActionService.java`

These are the core task-management classes.

### TaskPlanService

This class handles the initial task plan and later rebalancing.

It checks:
- Whether a task list was provided.
- Whether task titles and task types are valid.
- Whether effort points are within the expected range.
- Whether IDs are valid.
- Whether task IDs are duplicated.
- Whether the requested plan is structurally valid.

It then prepares the request for the appropriate database function.

### TaskActionService

This service handles individual actions, including:
- Creating a flexible task.
- Adding an extra task.
- Adding multiple task parts.
- Releasing a pending task.
- Reassigning a task.
- Logging progress.
- Requesting and resolving a handover.
- Submitting evidence details.
- Casting a peer-review vote.
- Recording a teacher's decision.

For example, a progress entry must have a sensible positive number of hours and a non-empty note. A peer-review choice must be one of the supported decisions. A review that requests changes or rejects work must include a comment.

Java performs these input checks before sending the request onward. The database function then checks the current task state, the user's actual role and whether the user is allowed to perform that action.

### Why are some rules in both Java and SQL?

The checks serve different purposes.

- Java gives the application a clear, early error when input is invalid.
- The database is the final authority when data is saved. It protects against requests that bypass the frontend or arrive at the same time.

We should not remove the database checks simply because Java also validates the request.

## 9. Task distribution: our clearest Java algorithm example

Files:
- `TaskDistributionController.java`
- `TaskDistributionService.java`
- `DistributionPlan.java`
- `ParentTask.java`
- `TaskDefinition.java`

The preview endpoint creates a plan without saving it. The saved-distribution endpoint uses the same Java planner, but first reads the current team members from Supabase using the signed-in user's token.

The service creates parent-task objects, assigns child tasks to them and shuffles the parent-task order before assigning one parent task to each member. For a saved distribution, the controller sends only the parent-code-to-member mapping to the database.

This is a good example for explaining basic Java:
- Classes and objects represent the plan and tasks.
- `List` stores parent tasks and child tasks.
- A `for` loop processes the members and parent tasks.
- `Collections.shuffle` changes the order.
- A validation check rejects unsupported team sizes or duplicate/empty member IDs.

The Java service decides the randomized allocation. The new `save_team_task_distribution_java` database function checks the team lead, verifies that every current member and every parent task appears exactly once, and saves the parent rows, child tasks and audit record in one transaction. The older `generate_team_task_distribution` function may remain in the database migration history, but the current Java-only adapter does not call it. This keeps the database as the final authority for permissions and atomic saving.

## 10. Roster import: reading a CSV file

Files:
- `RosterImportController.java`
- `RosterService.java`

The frontend sends the CSV content to Java.

`RosterService.parseCsv(...)` reads the rows and checks the CSV structure. It handles common CSV details such as quoted values, escaped quotes, a byte-order mark, alternative header names and duplicate student IDs or email addresses.

The controller then passes the validated rows to the secure database import function.

Java checks whether the file is structurally usable. The database still verifies registered accounts, matching student details, teacher permissions, team capacity and saves the import as one transaction.

## 11. Evidence files and private storage

File: `SubmissionStorageController.java`, `TaskActionService.java` and `SupabaseService.java`.

The frontend sends a selected file to Java as a multipart request.

In connected mode, Java is the authority for submission validation. The browser sends the selected file, link and note without making the final validation decision. `SubmissionStorageController` checks the file size, file name and supported extension, chooses the MIME type and sends the file to the existing private Supabase Storage bucket. `TaskActionService` checks that a file or link was provided, validates the URL and note, and checks the storage-path format.

The database function performs the final ownership and task-state checks before recording the submission. The local demo uses its own in-browser simulation; connected submissions always go through Java.

A file upload and a task submission are related, but they are separate steps: first store the file, then save the evidence details. If saving the submission fails after the upload, the adapter asks Java to remove the unsubmitted file.

## 12. Portfolio report

Files:
- `PortfolioController.java`
- `PortfolioService.java`

The teacher-facing portfolio endpoint now reads the report records through `TeacherPortfolioService`, then passes the assembled report to `PortfolioService.buildSummary(...)`.

`TeacherPortfolioService` reads the teacher profile, the target student's visible profile, team membership, related teams and assignments, the student's tasks, submissions, reviews and sample portfolio entries. It builds the same report structure that the frontend already expects.

These reads use the signed-in teacher's access token. PostgreSQL RLS limits visible student and team records to assignments that teacher is allowed to inspect. Java does not use a privileged database key or the old security-definer report function for this endpoint.

`PortfolioService.buildSummary(...)` calculates the report summary in Java. It counts project/task activity and calculates skill levels from the number of completed tasks in each skill category.

The result is that Java now assembles the report and calculates its summary; PostgreSQL remains the source of the authorised records and enforces access.

## 13. Notifications and skill updates

File: `WorkspaceActionController.java`. This controller currently uses `SupabaseService` directly; there is no separate workspace-action service class.

Java provides named endpoints to:
- Update a team member's skills.
- Mark one notification as read.
- Mark all unread notifications for the signed-in user as read.

For the bulk notification action, Java obtains the user ID from the verified access token. It does not trust a user ID supplied by the browser.

## 14. Workspace analytics: Java calculates dashboard results

File: `WorkspaceAnalyticsService.java`.

The workspace service loads the user's allowed records and passes the mapped workspace to `WorkspaceAnalyticsService`. Java calculates several values that the dashboard previously calculated in `engine.js`:

- Team completion percentage.
- Each member's assigned, completed and open task counts.
- Reviews for each task, ordered by review round and time.
- The signed-in student's review queue, excluding their own tasks and tasks they have already reviewed in the current round.
- Teacher attention alerts for overdue tasks, stalled work and slow reviews.
- Assignment report rows, including first-time completion, on-time completion, reviews given and attention flags.
- Per-team counts for accepted, in-progress, in-review and pending tasks.
- Assignment-card totals for teams, students, total tasks and completed tasks.
- Accepted resource entries, assembled from completed tasks and submissions from the current review round.
- The count of unread notifications.
- Open task-handover requests grouped by team.
- The signed-in student's open tasks, near-deadline/overdue tasks and first-time acceptance percentage.

The same report rows feed the teacher's student-record summary. In connected mode, the student dashboard uses Java's open/accepted task lists, the team page uses Java's status counts, the Resources page uses Java's accepted-resource list, notification badges use Java's unread count and team pages use Java's open-handover groups. The local demo keeps its JavaScript calculations.

The results are returned in the workspace field called `javaAnalytics`. The same service also builds the signed-in student's basic portfolio data: assigned tasks, completed tasks, total logged hours, assignment count and skill records showing declared, submitted, verified and first-time work. In connected mode, `portfolioForUser` reads those Java results; the browser retains the original calculation for local demo mode.

In connected mode, the existing functions in `engine.js` read those Java results. In local demo mode, the Java results do not exist, so the original JavaScript calculations are still used. This lets us migrate the actual connected backend without breaking the local demo.

The alert date checks use the application's Bangladesh time zone. The Java service only calculates analytics from records already returned for the signed-in user; it does not bypass the database's RLS rules.

### Concepts to explain

- A `HashMap` groups values by an ID, such as team ID or task ID.
- A `HashSet` remembers IDs that should only appear once.
- A `for` loop counts tasks and reviews.
- A `Comparator` sorts alerts and review history.
- `LocalDate` compares calendar dates; `Instant` compares exact timestamps.
- A helper method such as `tasksForTeam` avoids repeating the same search.

## 15. Errors and input validation

Files:
- `ApiException.java`
- `ApiExceptionHandler.java`

When an API request fails, Java should return a useful HTTP error instead of exposing an unexplained server failure.

`ApiException` is our custom exception class. It extends Java's `RuntimeException`.

`ApiExceptionHandler` catches API exceptions centrally and converts them into a consistent response.

This is an example of inheritance: `ApiException` is a specialised type of runtime exception.

## 16. Java concepts used in our project

| Java concept | Where it appears | What it means |
|---|---|---|
| Class and object | Services, controllers, models and DTOs | A class describes an object; an object stores actual values and behaviour |
| Encapsulation | `AuthRequest`, task models | Fields are kept private and accessed through methods |
| Constructor | Services | Sets up the values a class needs |
| Method | All service classes | A named block of work that can be called |
| Inheritance | `ApiException` | A class can extend an existing class |
| Interface / framework contract | Spring controllers and services | Spring uses known rules to connect application parts |
| `List` / `ArrayList` | Workspace, roster and task distribution | Stores multiple items in order |
| `Map` / `HashMap` | API data and workspace data | Stores values using keys |
| `for` loop | Mapping and validation | Repeats work for each item |
| `if` condition | Validation and access checks | Runs code only when a condition is true |
| `try-catch` | API calls and error handling | Handles operations that may fail |
| `UUID` | Team, task and user identifiers | Represents a unique identifier |
| Exception | Validation and API failures | Signals that an operation cannot continue normally |

We intentionally keep the code understandable. We do not need advanced Java shortcuts to explain this project.

## 17. How to explain one feature to the teacher

Use this order when explaining any feature:

1. **Purpose:** What does the feature do for the user?
2. **Frontend call:** Which function in `src/cloud.js` sends the request?
3. **Controller:** Which Java controller receives it?
4. **Service:** Which Java method validates or prepares the operation?
5. **Database:** Does Java read a table, call a database function or use Storage?
6. **Java concepts:** Which classes, objects, conditions, loops, collections or exceptions are used?
7. **Security:** Which checks happen in Java and which final checks remain in PostgreSQL?

Do not claim that Java performs a database rule when that rule is actually enforced by PostgreSQL. Explaining that separation correctly is part of understanding our architecture.

## 18. How to run and test the backend

Requirements: Java 17 and Maven.

From PowerShell:

```powershell
cd "$HOME\Documents\Kormochitro\backend"
mvn test
mvn spring-boot:run
```

The backend uses environment variables for the Supabase connection. Keep real keys in your local environment and never commit them.

Health check:

```text
http://localhost:8080/api/health
```

Useful checks:
- `mvn test` runs the Java tests.
- The health endpoint confirms that the Java server started.
- The frontend must have `VITE_JAVA_API_URL=http://localhost:8080` to use the local Java API.
- The GitHub Actions workflow also checks the Java backend and frontend build.

A passing build is not the same as a complete end-to-end test of every feature. Real account, team, task, review, submission and teacher-report flows still need acceptance testing.

## 19. The current migration boundary

Current branch: `java-backend-mvp`.

Java now provides named HTTP endpoints for the connected application operations. The generic frontend `/api/rpc/{functionName}` gateway has been removed.

However:
- The existing JavaScript frontend remains.
- Supabase Auth still manages the browser session.
- Supabase Realtime still provides notification updates.
- PostgreSQL tables, RLS policies and transactional functions remain.
- Several sensitive writes are still performed by PostgreSQL functions called internally by Java.
- Java now chooses the parent-task allocation for saved distributions; PostgreSQL validates it and performs the protected transaction.
- The main application branch has not been replaced by this migration branch.

The goal is not to remove database security. The goal is to move the application-facing backend work into understandable Java while keeping the existing database protections intact.

## 20. Workspace analytics: why Java calculates the dashboard

File: `backend/src/main/java/com/kormochitro/service/WorkspaceAnalyticsService.java`

The workspace endpoint first loads the rows that the signed-in user is allowed to see. The analytics service then calculates useful totals and grouped results from those rows. It does not use an administrator key or bypass database permissions.

The important idea is that the database supplies the authorised data, and Java turns that data into values the screens can display.

### Main calculation flow

1. `WorkspaceService` loads the workspace data using the user's access token.
2. `WorkspaceAnalyticsService.buildAnalytics(...)` receives that workspace and the signed-in user's ID.
3. The service reads the lists of assignments, teams, tasks, reviews, notifications and other workspace records.
4. Helper methods count, group and sort those records.
5. The finished analytics map is attached to the workspace response as `javaAnalytics`.
6. The frontend reads those prepared values instead of recalculating them in connected mode.

### Examples of what Java calculates

| Result | What Java does |
|---|---|
| Team completion | Counts completed tasks and calculates a percentage |
| Member task load | Counts each member's assigned, completed and open tasks |
| Team status counts | Groups tasks into pending, in-progress, in-review and completed |
| Review queue | Excludes the student's own tasks and tasks already reviewed in the current round |
| Review history | Groups votes by task and orders them by round and time |
| Teacher attention | Finds overdue tasks, stalled work and reviews waiting too long |
| Assignment report rows | Calculates assigned/completed totals, first-time acceptance, on-time work, reviews and flags |
| Student portfolio | Collects the student's task totals, open work, attention tasks, hours and skill figures |
| Accepted resources | Groups accepted submission resources for the resource screen |
| Notifications | Counts unread notifications |
| Handovers | Groups unresolved handover requests by team |
| Assignment summaries | Calculates team, student and task totals for teacher assignment cards |

### Java concepts in this service

- **Method:** Each calculation has a named method, such as `buildReportRows` or `buildAttentionItems`.
- **Map:** Stores values under a key. For example, report rows are stored under an assignment ID.
- **List:** Stores multiple teams, tasks, reviews or report rows.
- **Loop:** Visits each record so Java can count or group it.
- **if condition:** Checks status, ownership or dates before including a record.
- **Comparator:** Defines the order for review history and attention alerts.
- **LocalDate:** Compares calendar dates, such as a task deadline.
- **Instant:** Compares exact timestamps, such as when a task was last updated.

A useful example to explain is a team completion percentage:

`completed tasks / all team tasks * 100`

If a team has 8 tasks and 6 are completed, Java returns 75. The frontend is responsible for displaying that number as a progress bar or label.

### Important boundary

The analytics service is not an authorisation system. It must only calculate from the workspace rows already returned under the user's token and database RLS policies. Do not replace those reads with a service-role key just to make more records visible.

## 21. Teacher student portfolio: assembling the report in Java

Files:
- `backend/src/main/java/com/kormochitro/service/TeacherPortfolioService.java`
- `backend/src/main/java/com/kormochitro/service/PortfolioService.java`
- `backend/src/main/java/com/kormochitro/controller/PortfolioController.java`

The teacher portfolio is the detailed student report shown from the teacher account. It brings together the student's profile, team membership, assignments, tasks, submissions and reviews.

### Request flow

1. The teacher opens a student's report in the frontend.
2. The frontend calls the named Java portfolio endpoint.
3. `PortfolioController` receives the request and passes the authenticated teacher identity to the service.
4. `TeacherPortfolioService.loadReport(...)` checks the teacher role and reads the related records using the teacher's access token.
5. Database RLS decides which student and team records the teacher is allowed to read.
6. `PortfolioService` calculates the portfolio summary, including skill figures and task totals.
7. Java returns the report data in the shape expected by the existing report screen.

### Why the service is split in two

- `TeacherPortfolioService` is responsible for collecting the related records and assembling the detailed report.
- `PortfolioService` is responsible for calculating the summary from the collected records.
- `PortfolioController` handles the HTTP request and response; it should not contain all the report calculations itself.

### Concepts to explain

- **Service class:** Keeps feature work outside the controller.
- **Method calls:** The controller calls the report service, which calls the summary service.
- **List:** Holds related tasks, reviews, submissions and team records.
- **Map:** Holds a row of data using field names such as `id`, `name` or `status`.
- **for loop and if:** Match the student's tasks to the correct team and assignment.
- **Encapsulation:** Each service keeps its work in methods rather than making the controller responsible for every step.

### Security explanation

The teacher's access token is used for normal data reads. PostgreSQL RLS remains the final authority over which records that teacher can see. Java also checks that the requester has the teacher role. The service must not use a service-role key to fetch an unrestricted student report.

## 22. How to explain the Java migration honestly

A useful explanation for a presentation is:

> We moved the application-facing backend operations into Java using Spring Boot. The Java controllers receive requests, services validate and coordinate the work, and Supabase remains our authentication and database platform. PostgreSQL still enforces row-level security and performs selected multi-row transactions atomically. This avoids weakening the existing security just to claim that every database operation is Java.

Do not say that the entire application is written in Java. The frontend is still JavaScript, Supabase Auth still manages the browser session, and some protected database operations remain PostgreSQL functions called through Java.


---

## 23. Source-code map for quick teacher questions

The separate **SYSTEM_ARCHITECTURE_AND_CODE_MAP.md** is the detailed reference for the whole system. It includes architecture and UML diagrams, the full backend source tree, Java line ranges, API routes, frontend handoff, database migrations and test coverage.

Use this quick map when opening the code:

| Teacher asks about… | Open this file |
|---|---|
| Where Java starts | `KormochitroApplication.java` |
| How an API URL is connected | A controller in `controller/` |
| Where input is checked | The feature service in `service/` |
| How Supabase is called | `SupabaseService.java` |
| Student ID login | `AuthController.java` → `AuthService.java` |
| Creating an assignment | `AssignmentController.java` → `AssignmentService.java` |
| Joining a team | `TeamController.java` → `TeamService.java` |
| Creating/rebalancing task plans | `TaskPlanController.java` → `TaskPlanService.java` |
| Progress, submissions, reviews and handovers | `TaskActionController.java` → `TaskActionService.java` |
| Random task allocation | `TaskDistributionController.java` → `TaskDistributionService.java` |
| Dashboard numbers and teacher alerts | `WorkspaceAnalyticsService.java` |
| Loading database rows into the app format | `WorkspaceService.java` |
| Student portfolio report | `PortfolioController.java` → `TeacherPortfolioService.java` → `PortfolioService.java` |
| CSV roster import | `RosterImportController.java` → `RosterService.java` |
| Private evidence upload | `SubmissionStorageController.java` → `SupabaseService.java` |
| Error handling | `ApiException.java` and `ApiExceptionHandler.java` |
| Database tables and security | `supabase/migrations/` |

## 24. Important OOP relationship clarification

The four OOP pillars are not all represented by a custom class hierarchy:

- **Encapsulation:** private fields with getters/setters in AuthRequest and the task-distribution model classes.
- **Abstraction:** services provide named methods; callers do not need to know the whole internal workflow.
- **Inheritance:** ApiException extends RuntimeException.
- **Polymorphism:** CorsConfig implements WebMvcConfigurer; Comparator implementations override compare.

The task hierarchy uses **composition**: DistributionPlan contains ParentTask objects, and ParentTask contains TaskDefinition objects. The word “ParentTask” does not mean a Java superclass.

For the full UML relationship diagram and detailed file map, use **SYSTEM_ARCHITECTURE_AND_CODE_MAP.md**.

## 25. Current backend boundary — what to say accurately

The connected application API and feature logic run through Java/Spring Boot on this branch. The frontend remains JavaScript. Supabase Auth manages the browser session, Supabase PostgreSQL stores the data and enforces RLS, and Supabase Storage holds private evidence files. Selected database functions still perform final permission checks and atomic multi-row operations when called by Java.

The automated branch checks have passed, but that does not by itself prove that every real teacher/student workflow has been tested against live accounts. The backend must be configured and running locally for the connected local demonstration.
