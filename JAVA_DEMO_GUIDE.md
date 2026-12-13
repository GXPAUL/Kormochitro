# Kormochitro — Teacher Demonstration Guide

This guide is for demonstrating the current `java-backend-mvp` branch. It describes what is implemented today and separates Java responsibilities from the existing JavaScript frontend and Supabase database.

## 1. What we built

Kormochitro helps teachers organize group assignments and lets students manage and demonstrate their contributions.

The connected application has three main technical layers:

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | JavaScript + Vite | Pages, forms, buttons, navigation and display |
| Backend | Java 17 + Spring Boot | API endpoints, input validation, task rules, workspace analytics and portfolio calculations |
| Authentication and database | Supabase Auth + PostgreSQL | User sessions, persistent records, row-level permissions and atomic multi-row operations |

The frontend sends HTTP requests to Java. Java services perform the application work and communicate with Supabase using the signed-in user's access token. PostgreSQL remains responsible for database permissions and operations that must succeed or fail together.

**Be accurate:** this is a Java backend migration, not a complete rewrite of the frontend or database in Java.

## 2. Suggested demonstration sequence

Use accounts that are already approved and tested. Do not rely on creating a brand-new account during the presentation.

### Part A — Teacher workflow

1. Sign in with a teacher account.
2. Open Assignments.
3. Show an existing assignment or create a short demonstration assignment.
4. Open Monitor and show teams, student participation and task status.
5. Open Reports and show the assignment-level metrics.
6. Open a student's portfolio report and explain how the project history, completed tasks and skill levels are summarized.

### Part B — Student workflow

1. Sign in with a student account that belongs to a team.
2. Show My Work and the student's assigned tasks.
3. Open My Team and show team members and task ownership.
4. Open a task, record progress or submit evidence if a suitable test task is available.
5. Show the review workflow if a task is already waiting for peer review.

### Part C — Explain one Java request

Use assignment creation or workspace loading as the example:

```text
Browser action
    |
    v
src/app.js
    |
    v
src/cloud.js
    |  HTTP request + Supabase access token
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
Supabase PostgreSQL / Storage
```

Explain the classes:
- Controller: receives the HTTP request and passes the data to a service.
- Service: contains the feature's Java logic and validation.
- SupabaseService: provides shared methods for communicating with Supabase.
- Model / DTO: represents data passed between parts of the Java application.

## 3. Java features we can point to in the code

| Feature | Java implementation | What it demonstrates |
|---|---|---|
| Login and registration | `AuthController`, `AuthService` | Classes, methods, validation and API requests |
| Assignment creation | `AssignmentController`, `AssignmentService` | Input validation, `LocalDate`, random join-code generation |
| Team lookup and joining | `TeamController`, `TeamService` | String handling, UUID validation, lists and maps |
| CSV roster import | `RosterImportController`, `RosterService` | File parsing, loops, conditions and validation |
| Task distribution | `TaskDistributionController`, `TaskDistributionService` | Objects, lists, templates, random allocation |
| Task actions | `TaskActionController`, `TaskActionService` | Business rules and request validation |
| Workspace loading | `WorkspaceController`, `WorkspaceService` | Reading records and converting database data into application objects |
| Dashboard calculations | `WorkspaceAnalyticsService` | Loops, collections, counting, grouping and percentages |
| Student portfolio | `TeacherPortfolioService`, `PortfolioService` | Combining records and calculating skill levels and summaries |

## 4. OOP concepts to explain using our code

- **Class:** a blueprint that groups related data and methods. Example: `AssignmentService`.
- **Object:** an instance of a class created while the application runs.
- **Encapsulation:** request/model classes keep fields private and expose them through methods such as getters and setters.
- **Abstraction:** the controller calls a service method without needing to know every internal step.
- **Composition:** a service uses another object, such as `WorkspaceService` using `SupabaseService`.
- **Dependency injection:** Spring provides the required service objects through constructors.
- **Collections:** `List` stores multiple records; `Map` stores values using keys; `HashMap` is a map implementation.
- **Exception handling:** invalid requests are rejected with clear API errors instead of continuing with bad data.

Do not claim that we used inheritance or polymorphism in a feature unless you can point to the actual code demonstrating it.

## 5. How to run the project locally

Open two terminals.

### Terminal 1 — Java backend

From the repository root:

```powershell
cd backend
$env:SUPABASE_URL="YOUR_SUPABASE_PROJECT_URL"
$env:SUPABASE_PUBLISHABLE_KEY="YOUR_SUPABASE_PUBLISHABLE_KEY"
$env:CORS_ALLOWED_ORIGINS="http://localhost:5173"
mvn spring-boot:run
```

The backend runs on port 8080 by default.

Check:

```text
http://localhost:8080/api/health
```

### Terminal 2 — Frontend

From the repository root, make sure `.env.local` contains:

```text
VITE_JAVA_API_URL=http://localhost:8080
```

Then run:

```powershell
npm install
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`.

Restart Vite after changing `.env.local`.

## 6. Before the teacher arrives

- [ ] Start the Java backend and confirm `/api/health` responds.
- [ ] Start the frontend and confirm it connects to the Java API.
- [ ] Sign in with the teacher account before the presentation.
- [ ] Confirm the student account is approved and can sign in.
- [ ] Confirm the student is part of the demonstration team.
- [ ] Open the student portfolio report once before presenting.
- [ ] Keep a known working assignment and team available; avoid depending on a brand-new account.
- [ ] Keep the terminal running so backend errors can be seen if a request fails.
- [ ] Do not expose passwords, Supabase keys or access tokens on screen.

### Task-distribution database migration

The Java-generated task-distribution save endpoint requires the migration:

`supabase/migrations/20261213142441_java_generated_task_distribution.sql`

This migration has been applied to the configured Supabase project and verified as version `20261213142441`. Do not reapply it there. The local Java preview and saved database operation are separate, so a working preview alone does not verify a different Supabase project.

## 7. Likely teacher questions

**Why did you use Java if the frontend is JavaScript?**

The existing user interface was already built in JavaScript. We migrated the backend application logic to Java with Spring Boot so the project can demonstrate Java classes, objects, services, controllers, validation and OOP concepts while keeping the existing interface.

**Does Java connect directly to the database?**

Java communicates with Supabase through the shared `SupabaseService`. It sends the signed-in user's access token so the database can apply the existing permissions.

**Why are some database functions still used?**

Operations such as joining a team, importing a roster and saving a task distribution involve multiple related database changes. PostgreSQL performs these operations together so partial writes do not leave inconsistent records. Java prepares and validates the request before calling the database function.

**Where is encapsulation used?**

Look at request and model classes with private fields and getter/setter methods. These keep the data inside the object and provide controlled access.

**What is the difference between a controller and a service?**

The controller receives the web request. The service contains the feature logic. Keeping them separate makes the code easier to understand, test and maintain.

**Is the entire application written in Java?**

No. The interface remains JavaScript, authentication and database services remain Supabase, and the migrated backend API and application logic are Java.

## 8. Be honest about the migration boundary

The Java backend handles the connected-mode API operations, validation, workspace data mapping, dashboard analytics and teacher portfolio calculations. The frontend still handles rendering, navigation, browser interactions and display formatting. Supabase Auth still manages browser sessions, PostgreSQL still stores the data and enforces RLS, and selected database functions still perform atomic operations.

This is the current architecture—not a claim that every line of JavaScript or every database function has been replaced.
