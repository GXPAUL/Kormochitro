# Kormochitro — System Architecture & Code Map

> **Purpose:** A practical technical reference for the team and the OOP / Java project demonstration. It explains what runs where, how a request travels through the system, which Java classes are involved, where to find their methods, how the database protects data, and which course concepts are genuinely used.
>
> **Source snapshot:** The line references below were checked against `java-backend-mvp` at source commit `7b2d1d2f8ddf543ac384b22ccaf4f83e1116ed15`. Documentation changes do not alter application source. Line numbers may shift with later code changes; search for the class or method name if a later version differs.

---

## 1. What did we actually migrate?

Kormochitro is a student-team workspace. Teachers create assignments and monitor teams; students join teams, receive tasks, record progress, submit evidence, review teammates' work and build a record of their contributions.

**The connected application-facing backend has been reimplemented in Java 17 + Spring Boot on this branch.** The product is not entirely Java:

| Layer | Technology | Responsibility |
|---|---|---|
| User interface | JavaScript, React, Material UI, Vite | Pages, forms, navigation, clicks and display |
| Connected API backend | Java 17, Spring Boot | HTTP endpoints, input validation, workflow coordination, workspace mapping, analytics and portfolio calculations |
| Authentication | Supabase Auth | Password authentication, access token and refresh token |
| Persistent database | Supabase PostgreSQL | Tables, relationships, row-level security (RLS), triggers and protected transactions |
| Private files | Supabase Storage | Evidence files and signed download links |
| Local demo | JavaScript + browser localStorage | Sample/demo data and browser-only simulation |

**What moved:** connected feature requests that previously depended on browser-side backend code now go through named Java API endpoints.

**What did not move:** screen rendering remains JavaScript; Supabase still provides Auth, PostgreSQL and Storage; selected sensitive multi-row operations still run as PostgreSQL functions called by Java. The old JavaScript simulation also remains for local demo mode.

### Correct wording for a teacher

> “We migrated the connected application backend to Java using Spring Boot. The frontend remains JavaScript. Java receives requests, validates inputs and coordinates application workflows. Supabase remains our authentication and database platform, and PostgreSQL still protects records with RLS and performs selected atomic operations.”

Do not say “the entire project is written in Java” or “all SQL has been converted to Java.”

---

## 2. System architecture

### 2.1 Main component diagram

```mermaid
flowchart TB
    U[Teacher / Student]
    subgraph Browser[Browser — Frontend]
      UI[src/app.js — screens and events]
      MUI[src/material-ui-shell.jsx — navigation shell]
      ADAPTER[src/cloud.js — Java API adapter]
      AUTHCLIENT[src/supabase-client.js — Supabase Auth session]
      STORE[src/store.js — demo / connected state]
    end
    subgraph JavaServer[Java Backend — Spring Boot :8080]
      HTTP[REST Controllers]
      FEATURE[Feature Services]
      COMMON[SupabaseService]
      MODELS[DTOs and Models]
      ERR[ApiException + global handler]
    end
    subgraph SupabaseCloud[Supabase Cloud]
      AUTH[Supabase Auth]
      DB[(PostgreSQL tables + RLS)]
      RPC[Allowlisted SQL functions]
      STORAGE[(Private Storage bucket)]
      REALTIME[Realtime notification events]
    end
    U --> UI
    UI --> ADAPTER
    UI --> STORE
    MUI -. observes and decorates .-> UI
    ADAPTER -->|HTTP + Bearer access token| HTTP
    AUTHCLIENT -->|session get / set / sign out| AUTH
    ADAPTER --> AUTHCLIENT
    HTTP --> FEATURE
    HTTP --> MODELS
    FEATURE --> COMMON
    FEATURE --> ERR
    COMMON -->|user token + publishable key| AUTH
    COMMON -->|user token + REST| DB
    COMMON -->|approved RPC names only| RPC
    COMMON -->|upload / delete / signed URL| STORAGE
    RPC --> DB
    DB --> REALTIME
    REALTIME --> UI
```

**How to read it:**

1. The browser shows the interface and reacts to clicks.
2. In connected mode, **cloud.js** sends the operation to a named Java API URL.
3. A Java controller receives the HTTP request.
4. A feature service checks and prepares the operation.
5. **SupabaseService** communicates with Supabase.
6. PostgreSQL RLS and database functions enforce final database permissions and transactional rules.
7. Java returns JSON; the frontend updates its state and renders the result.

The notification Realtime subscription is the deliberate exception: the browser subscribes to Supabase Realtime for notification insert events. The browser does not use Realtime as a replacement for Java's connected feature API.

### 2.2 Where the servers run

For local development:

| Process | Address | Runs on |
|---|---|---|
| Vite frontend | http://localhost:5173 | Developer's computer |
| Spring Boot API | http://localhost:8080 | Developer's computer |
| Supabase Auth / database / storage | Supabase project URL | Internet / Supabase cloud |

This is a **locally hosted frontend and Java backend with a cloud database**. It is not a fully offline system.

---

## 3. The Java backend request pattern

```mermaid
flowchart TD
    A[Browser action] --> B[src/cloud.js]
    B --> C[HTTP request to Java]
    C --> D[Controller]
    D --> E[Authenticate / validate request]
    E --> F[Feature Service]
    F --> G[SupabaseService]
    G --> H[Supabase REST / Storage / approved RPC]
    H --> I[(PostgreSQL or private Storage)]
    I --> J[JSON response]
    J --> K[Browser state refresh]
    K --> L[Updated screen]
```

| Layer | Main question it answers | Example |
|---|---|---|
| Controller | Which HTTP request arrived, and where should it go? | AssignmentController |
| Service | What rules and steps does this feature need? | AssignmentService |
| DTO | What fields are expected in a request? | AuthRequest |
| Model | How should an application object be represented? | DistributionPlan |
| Shared integration service | How do we contact Supabase consistently? | SupabaseService |
| Exception handler | How do errors become HTTP responses? | ApiExceptionHandler |

Not every controller has its own feature service. For example, **WorkspaceActionController** calls the shared SupabaseService directly for a small set of simple updates. That is the current implementation, not a missing class.

---

## 4. UML diagrams

UML is a standard way to describe a system before or while implementing it. A class diagram shows classes and relationships; a sequence diagram shows the order of messages in one scenario.

### 4.1 Class diagram — important Java classes

```mermaid
classDiagram
    class KormochitroApplication {
      +main(String[] args) void
    }
    class AssignmentController
    class AuthController
    class WorkspaceController
    class TeamController
    class TaskActionController
    class TaskPlanController
    class TaskDistributionController
    class PortfolioController
    class SubmissionStorageController
    class RosterImportController
    class WorkspaceActionController
    class AssignmentService
    class AuthService
    class TeamService
    class WorkspaceService
    class WorkspaceAnalyticsService
    class TaskActionService
    class TaskPlanService
    class TaskDistributionService
    class TeacherPortfolioService
    class PortfolioService
    class RosterService
    class SupabaseService
    class AuthRequest {
      -String loginId
      -String name
      -String email
      -String password
      +getLoginId() String
      +setLoginId(String) void
    }
    class DistributionPreviewRequest {
      -List~String~ memberIds
      +getMemberIds() List
      +setMemberIds(List) void
    }
    class DistributionPlan {
      -String templateKey
      -int teamSize
      -List~ParentTask~ parentTasks
      -boolean previewOnly
    }
    class ParentTask {
      -String code
      -String title
      -List~TaskDefinition~ tasks
      -String assigneeId
    }
    class TaskDefinition {
      -String title
      -String description
      -String taskType
    }
    class ApiException {
      -int statusCode
      +getStatusCode() int
    }
    class RuntimeException
    class WebMvcConfigurer
    class CorsConfig

    AssignmentController --> AssignmentService
    AssignmentController --> SupabaseService
    AuthController --> AuthService
    WorkspaceController --> WorkspaceService
    WorkspaceController --> SupabaseService
    TeamController --> TeamService
    TaskActionController --> TaskActionService
    TaskActionController --> SupabaseService
    TaskPlanController --> TaskPlanService
    TaskDistributionController --> TaskDistributionService
    TaskDistributionController --> SupabaseService
    PortfolioController --> TeacherPortfolioService
    PortfolioController --> PortfolioService
    PortfolioController --> SupabaseService
    SubmissionStorageController --> SupabaseService
    RosterImportController --> RosterService
    RosterImportController --> SupabaseService
    WorkspaceActionController --> SupabaseService
    WorkspaceService --> SupabaseService
    WorkspaceService --> WorkspaceAnalyticsService
    TeamService --> SupabaseService
    TaskActionService --> SupabaseService
    TaskPlanService --> SupabaseService
    TeacherPortfolioService --> SupabaseService
    DistributionPlan o-- ParentTask : has a list
    ParentTask o-- TaskDefinition : has a list
    RuntimeException <|-- ApiException : inheritance
    WebMvcConfigurer <|.. CorsConfig : implements
```

**Notation:**

- A solid arrow indicates that one class uses another class (a dependency / association in the application design).
- The hollow diamond means an aggregation / has-a relationship: a DistributionPlan holds ParentTask objects; each ParentTask holds TaskDefinition objects.
- The hollow triangle means inheritance: ApiException extends RuntimeException.
- The dashed hollow triangle means interface implementation: CorsConfig implements WebMvcConfigurer.

These relationships explain how code is structured; they do not mean that every object is permanently stored inside another.

### 4.2 Sequence diagram — Student ID login

```mermaid
sequenceDiagram
    actor Student
    participant UI as app.js
    participant JS as cloud.js
    participant API as AuthController
    participant AUTH as AuthService
    participant DB as Supabase REST / Auth

    Student->>UI: Enter Student ID and password
    UI->>JS: signInWithLoginId()
    JS->>API: POST /api/auth/login
    API->>AUTH: login(loginId, password, IP)
    AUTH->>DB: Find email by login_id (server secret key)
    DB-->>AUTH: Matching account email
    AUTH->>DB: Supabase Auth password sign-in
    DB-->>AUTH: access_token + refresh_token
    AUTH-->>API: Session JSON
    API-->>JS: Session JSON
    JS->>DB: supabase.auth.setSession(tokens)
    DB-->>JS: Browser session stored
    JS-->>UI: Signed-in user
    UI->>JS: Load connected workspace
```

**Important:** the secret key is used only in Java for the Student ID-to-email lookup. Supabase Auth still verifies the password. Java does not store or compare passwords itself.

### 4.3 Sequence diagram — load a connected workspace

```mermaid
sequenceDiagram
    actor User
    participant UI as app.js
    participant JS as cloud.js
    participant C as WorkspaceController
    participant W as WorkspaceService
    participant S as SupabaseService
    participant PG as Supabase Auth + PostgreSQL

    User->>UI: Open / refresh workspace
    UI->>JS: loadCloudWorkspace()
    JS->>PG: Read current Auth session
    PG-->>JS: access token
    JS->>C: GET /api/workspace + Bearer token
    C->>S: checkUser(token)
    S->>PG: Validate token at Auth /user
    PG-->>S: Authenticated identity
    C->>S: getAuthenticatedUserId(token)
    C->>W: loadWorkspace(userId, token)
    W->>S: Read profile, assignments, teams, tasks, reviews, etc.
    S->>PG: REST requests using same user token
    PG-->>S: Rows permitted by RLS
    S-->>W: Database rows
    W->>W: Map rows to frontend field names
    W->>W: WorkspaceAnalyticsService.buildAnalytics()
    W-->>C: Workspace map + javaAnalytics
    C-->>JS: JSON
    JS-->>UI: setCloudWorkspace(workspace)
    UI->>UI: Render updated interface
```

**Why do we pass the user's token?** PostgreSQL can apply the permissions of the person who is actually signed in. Java does not fetch unrestricted records and then decide what the user should see.

### 4.4 Sequence diagram — task submission

```mermaid
sequenceDiagram
    actor Student
    participant UI as app.js
    participant JS as cloud.js
    participant Upload as SubmissionStorageController
    participant Action as TaskActionController
    participant Logic as TaskActionService
    participant S as SupabaseService
    participant Cloud as Supabase Storage + PostgreSQL

    Student->>UI: Select file / link and submit
    UI->>JS: submitCloudTask()
    opt File selected
      JS->>Upload: POST multipart /api/submissions/upload
      Upload->>S: Validate token and upload file
      S->>Cloud: Store private file
      Cloud-->>S: Stored path
      S-->>Upload: Upload complete
      Upload-->>JS: storagePath + file metadata
    end
    JS->>Action: POST /api/tasks/{taskId}/submission
    Action->>Logic: submitTask(token, taskId, data)
    Logic->>Logic: Validate link, note, file path and owner
    Logic->>S: callRpc(submit_task_with_evidence)
    S->>Cloud: Execute approved DB function with user token
    Cloud->>Cloud: Check role, ownership and task state; save atomically
    Cloud-->>S: Saved submission result
    S-->>Logic: Result
    Logic-->>Action: Result
    Action-->>JS: JSON response
    JS-->>UI: Reload workspace and render
```

A file upload and a task submission are two separate actions. If the metadata submission fails after an upload, **cloud.js** asks Java to delete the unsubmitted file.

### 4.5 Sequence diagram — Java task distribution with database transaction

```mermaid
sequenceDiagram
    actor Lead as Team lead
    participant UI as app.js
    participant JS as cloud.js
    participant C as TaskDistributionController
    participant Plan as TaskDistributionService
    participant S as SupabaseService
    participant DB as PostgreSQL function

    Lead->>UI: Generate task distribution
    UI->>JS: generateCloudTaskDistribution(teamId)
    JS->>C: POST /api/teams/{teamId}/task-distribution
    C->>S: Validate token
    C->>S: Read current team members with user's token
    S-->>C: Current member IDs
    C->>Plan: createPreview(memberIds)
    Plan->>Plan: Validate 3–5 unique members
    Plan->>Plan: Select template A/B/C and shuffle parent tasks
    Plan-->>C: DistributionPlan object
    C->>S: callRpc(save_team_task_distribution_java)
    S->>DB: Team ID + parent-code/member mapping
    DB->>DB: Verify team lead, members, template and uniqueness
    DB->>DB: Insert allocation, parent tasks, child tasks and audit
    DB-->>S: One transaction result
    S-->>C: Saved result
    C-->>JS: JSON
    JS-->>UI: Refresh workspace
```

This is our clearest split of responsibilities: **Java chooses the random allocation; PostgreSQL checks it and commits all related rows in one transaction.**

---

## 5. Repository file structure

The following is the useful source structure, not every generated file or dependency folder.

```text
Kormochitro/
├── backend/
│   ├── pom.xml
│   ├── README.md
│   └── src/
│       ├── main/
│       │   ├── java/com/kormochitro/
│       │   │   ├── KormochitroApplication.java
│       │   │   ├── config/CorsConfig.java
│       │   │   ├── controller/
│       │   │   │   ├── AssignmentController.java
│       │   │   │   ├── AuthController.java
│       │   │   │   ├── HealthController.java
│       │   │   │   ├── PortfolioController.java
│       │   │   │   ├── RosterImportController.java
│       │   │   │   ├── SubmissionStorageController.java
│       │   │   │   ├── TaskActionController.java
│       │   │   │   ├── TaskDistributionController.java
│       │   │   │   ├── TaskPlanController.java
│       │   │   │   ├── TeamController.java
│       │   │   │   ├── WorkspaceActionController.java
│       │   │   │   └── WorkspaceController.java
│       │   │   ├── dto/
│       │   │   │   ├── AuthRequest.java
│       │   │   │   └── DistributionPreviewRequest.java
│       │   │   ├── exception/
│       │   │   │   ├── ApiException.java
│       │   │   │   └── ApiExceptionHandler.java
│       │   │   ├── model/
│       │   │   │   ├── DistributionPlan.java
│       │   │   │   ├── ParentTask.java
│       │   │   │   └── TaskDefinition.java
│       │   │   └── service/
│       │   │       ├── AssignmentService.java
│       │   │       ├── AuthService.java
│       │   │       ├── PortfolioService.java
│       │   │       ├── RosterService.java
│       │   │       ├── SupabaseService.java
│       │   │       ├── TaskActionService.java
│       │   │       ├── TaskDistributionService.java
│       │   │       ├── TaskPlanService.java
│       │   │       ├── TeacherPortfolioService.java
│       │   │       ├── TeamService.java
│       │   │       ├── WorkspaceAnalyticsService.java
│       │   │       └── WorkspaceService.java
│       │   ├── resources/application.properties
│       │   └── test/java/com/kormochitro/
│       │       ├── controller/ (2 test classes)
│       │       └── service/ (11 test classes)
│       ├── .env.example
│       └── README.md
├── src/
│   ├── app.js
│   ├── cloud.js
│   ├── data.js
│   ├── engine.js
│   ├── material-ui-shell.jsx
│   ├── material-ui-shell.js (legacy alternative; not loaded by index.html)
│   ├── roster.js
│   ├── store.js
│   ├── student-portfolio.js
│   ├── supabase-client.js
│   └── task-distribution.js
├── assets/styles.css
├── supabase/
│   ├── config.toml
│   ├── schema.sql
│   └── migrations/ (database schema, rules and feature migrations)
├── tests/ (frontend / JavaScript tests)
├── index.html
├── package.json
├── vite.config.js
├── Dockerfile
└── .github/workflows/
```

### Root folders and files

| File / folder | Purpose |
|---|---|
| **backend/** | Independent Java Spring Boot Maven application |
| **src/** | Browser frontend and local/demo JavaScript helpers |
| **assets/styles.css** | Visual styling |
| **supabase/migrations/** | SQL schema changes, policies, triggers and functions in chronological order |
| **supabase/schema.sql** | Entry-point note pointing to the initial migration |
| **tests/** | Node-based tests for frontend contracts and demo logic |
| **index.html** | Browser page; creates app mount points and loads the frontend |
| **package.json** | Frontend dependencies and npm commands |
| **vite.config.js** | Vite build configuration and GitHub Pages base path |
| **Dockerfile** | Packages the Java backend for a container host |
| **.github/workflows/** | Automated tests, backend build and Pages deployment workflows |

---

## 6. Java source code reference — exact places to inspect

Line references are based on the source snapshot stated at the top. “Why it exists” describes the responsibility, not a promise that every line is called by every feature.

### 6.1 Application startup and configuration

| File and lines | What it does |
|---|---|
| **KormochitroApplication.java: 1–11** | Java entry point. Line 6 uses **@SpringBootApplication**; lines 8–10 start the server through **SpringApplication.run**. |
| **CorsConfig.java: 1–22** | Configures which browser origins can call the Java API. It implements **WebMvcConfigurer** and overrides **addCorsMappings**. |
| **application.properties: 1–12** | Reads server port and Supabase configuration from environment variables; limits multipart file size. |
| **pom.xml: 1–15** | Maven project configuration: Spring Boot 3.5.16, Java 17, web starter, test starter and executable Spring Boot plugin. |

### 6.2 Controllers — HTTP entry points

| File | Main methods / routes | Purpose |
|---|---|---|
| **AuthController.java: 13–37** | POST **/api/auth/login** (23–26); POST **/api/auth/register** (28–35) | Receives authentication forms as AuthRequest and delegates to AuthService. |
| **HealthController.java: 9–18** | GET **/api/health** (11–17) | Returns a health response for startup / host checks. |
| **AssignmentController.java: 13–35** | POST **/api/assignments** (26–34) | Verifies the signed-in teacher ID and asks AssignmentService to validate and create the assignment. |
| **TeamController.java: 15–51** | POST **/api/assignments/lookup** (27–33); POST **/api/assignments/{assignmentId}/teams** (35–42); POST **/api/teams/{teamId}/join** (44–50) | Entry points for assignment-code lookup, team creation and joining. |
| **RosterImportController.java: 18–51** | POST **/api/assignments/{assignmentId}/roster** (30–50) | Receives CSV text, parses it through RosterService and calls the protected roster-import database function. |
| **WorkspaceController.java: 12–32** | GET **/api/workspace** (24–30) | Validates the session, gets the actual user ID and loads the workspace. |
| **WorkspaceActionController.java: 15–76** | PATCH **/api/teams/{teamId}/members/{userId}/skills** (25–42); PATCH **/api/notifications/{notificationId}/read** (44–58); PATCH **/api/notifications/read-all** (60–75) | Performs three small updates through SupabaseService. This class does not have its own feature-specific service. |
| **TaskPlanController.java: 16–45** | POST and PATCH **/api/teams/{teamId}/tasks/plan** (28–44) | Routes task-plan creation and pending-plan rebalancing to TaskPlanService. |
| **TaskActionController.java: 16–126** | Routes listed below | Receives individual task actions and delegates them to TaskActionService. |
| **TaskDistributionController.java: 21–75** | POST **/api/task-distribution/preview** (34–37); POST **/api/teams/{teamId}/task-distribution** (39–73) | Creates a preview or generates a saved distribution using Java's planner. |
| **SubmissionStorageController.java: 20–121** | POST **/api/submissions/upload** (39–95); DELETE **/api/submissions/upload** (97–120) | Validates evidence files and handles private storage uploads/removal. |
| **PortfolioController.java: 15–42** | GET **/api/teacher/students/{studentId}/portfolio** (31–40) | Loads the teacher-visible records and attaches the Java-generated portfolio summary. |

#### TaskActionController routes

All routes below are in **TaskActionController.java**. Each handler first checks the Bearer token and then calls the matching method in TaskActionService.

| Method | Route | Service method |
|---|---|---|
| PATCH | **/api/tasks/{taskId}/release** | releasePendingTask |
| PATCH | **/api/tasks/{taskId}/reassign** | reassignTask |
| POST | **/api/teams/{teamId}/tasks** | addTask |
| POST | **/api/teams/{teamId}/tasks/parts** | addTaskParts |
| POST | **/api/tasks/{taskId}/submission** | submitTask |
| POST | **/api/tasks/{taskId}/review** | castReviewVote |
| POST | **/api/tasks/{taskId}/teacher-decision** | teacherDecision |
| POST | **/api/teams/{teamId}/tasks/flexible** | createFlexibleTask |
| POST | **/api/tasks/{taskId}/handover** | requestHandover |
| POST | **/api/handovers/{requestId}/resolve** | resolveHandover |
| POST | **/api/tasks/{taskId}/progress** | logProgress |

### 6.3 DTOs, models and exceptions

| File | Important lines | What to explain |
|---|---|---|
| **AuthRequest.java: 3–20** | Fields 4–7; getters/setters 9–19 | Request data object. Private fields are exposed through getters/setters; Spring maps JSON properties into it. |
| **DistributionPreviewRequest.java: 6–11** | List field 7; getter/setter 9–10 | Holds a collection of team-member IDs from the preview request. |
| **DistributionPlan.java: 5–22** | Fields 6–9; constructor 11–16; getters 18–21 | Represents the final plan, its template, team size and collection of parent tasks. |
| **ParentTask.java: 5–22** | Fields 6–9; constructor 11–15; getters/setter 17–21 | Represents one major work package, with child TaskDefinition items and its assigned member. |
| **TaskDefinition.java: 3–17** | Fields 4–6; constructor 8–12; getters 14–16 | Represents one smaller task inside a parent task. |
| **ApiException.java: 3–14** | extends RuntimeException at line 3; constructor 6–9; getter 11–13 | Custom child exception carrying an HTTP status code. |
| **ApiExceptionHandler.java: 11–33** | ApiException handler 13–18; IllegalArgumentException 20–25; generic exception 27–32 | Converts Java exceptions into consistent JSON error responses. |

**Important vocabulary:** ParentTask is a product/domain term for a higher-level work package. It is not the Java superclass of TaskDefinition. The actual Java inheritance example is **ApiException extends RuntimeException**.

### 6.4 Services — the feature logic

#### AssignmentService.java — 92 lines

- **createAssignment** (23–67): reads form data; checks title; parses start/deadline with LocalDate; rejects a deadline before the start; permits team sizes 3, 4 or 5; permits PRESENTATION or LAB_PROJECT; builds database fields and saves the assignment.
- **readTeamSize** (69–75): converts incoming team size to an integer or returns a clear validation error.
- **createJoinCode** (77–86): uses SecureRandom to create a code prefixed with KRM-.
- **text** (88–90): converts null values safely to strings.

**Teacher explanation:** the controller identifies the logged-in teacher; the service validates the assignment; SupabaseService inserts the record.

#### AuthService.java — 244 lines

| Lines | Method / responsibility |
|---|---|
| 21–34 | Spring service, injected settings, RestTemplate and in-memory attempt map |
| 36–93 | **login**: checks ID/email and password input; applies IP and login attempt limits; maps a Student ID to email when needed; calls Supabase Auth password sign-in; returns tokens |
| 95–152 | **register**: validates Student ID, name, email and password; calls Supabase Auth signup |
| 154–184 | **findStudentEmail**: uses the server-only secret key to find the email for a Student ID |
| 186–214 | **rateLimited**: synchronised HashMap counter with a one-minute reset window |
| 216–221 | Builds publishable-key headers for Auth requests |
| 223–232 | Checks configuration and normalises the project URL |
| 234–242 | Small inner RateLimitEntry class: count and reset time |

**Integration note:** AuthService is the exception to the shared database helper pattern. It creates its own RestTemplate and calls the Supabase Auth endpoints plus the profiles REST endpoint for Student ID lookup; it does not call SupabaseService. The feature services use SupabaseService for their normal data/storage/RPC work.

**Login attempt limits:** the current in-memory limiter allows up to 30 attempts per IP and 8 attempts per normalised login identifier in a one-minute window. Because this counter is held in the running Java process, it resets when that process restarts and is not a shared distributed limiter across multiple backend instances.

**Security point:** the secret key never belongs in frontend JavaScript. Ordinary feature reads/writes use the user's access token through SupabaseService; the secret key here has a narrow Student ID lookup purpose.

#### SupabaseService.java — 361 lines

| Lines | Method / responsibility |
|---|---|
| 21–30 | Service configuration and shared RestTemplate |
| 32–52 | **checkUser**: extracts Bearer token and verifies it with Supabase Auth |
| 54–88 | **insertAssignment**: inserts assignment and returns saved row |
| 90–108 | **selectRows**: reads an approved table |
| 110–128 | **updateRows**: updates an approved table |
| 130–160 | **uploadStorageFile**: uploads bytes to private bucket |
| 162–187 | **removeStorageFile**: deletes a stored file |
| 189–220 | **createSignedUrl**: creates a time-limited link (3600 seconds) for a private file |
| 222–245 | **getAuthenticatedUserId**: asks Supabase Auth who owns the token |
| 247–263 | **checkTable**: allowlist of tables that this service can access |
| 265–295 | **callRpc**: calls a database function and maps common HTTP failures |
| 297–328 | **checkFunction**: allowlist of approved SQL functions; rejects unknown names |
| 330–342 | **readToken**: requires a non-empty Bearer token |
| 344–350 | **createHeaders**: sends publishable apikey plus signed-in user's Bearer token |
| 352–360 | **checkSettings**: checks required Supabase URL and publishable key |

**Why this class matters:** it centralises Supabase HTTP communication. Feature services do not each construct their own HTTP client or invent their own token headers.

**Why the allowlists matter:** the shared service refuses table names and RPC names outside the approved lists. The browser cannot choose arbitrary database function names through a generic public Java RPC endpoint.

#### TeamService.java — 99 lines

- **lookupAssignment** (20–67): trims and normalises join code; calls lookup_assignment_by_code; checks the returned structure and UUID; then calls list_joinable_teams; returns assignment plus joinable teams.
- **createTeam** (69–87): validates name and topic lengths, then calls create_team_and_join.
- **joinTeam** (89–94): calls join_team_by_id.
- **text** (96–98): null-safe text helper.

**Database boundary:** PostgreSQL maintains the persistent join-code attempt limit and proof that allows a student to see eligible teams. Do not claim that this rate limit exists only in Java.

#### RosterService.java — 238 lines

- **parseCsv** (16–135): checks size and empty input; removes UTF-8 BOM; calls parseRows; finds required headers and aliases; limits import to 500 students; validates columns, names, email addresses, team names and topics; rejects duplicate Student IDs/emails and conflicting topics for one team; returns a list of row maps.
- **parseRows** (137–196): handles quoted CSV fields, commas inside quotes, escaped quotes and new lines; rejects unfinished or malformed quotes.
- **hasText** (198–206): ignores empty rows.
- **normalizeHeader** (208–210): normalises header spelling.
- **findColumn** (212–236): accepts header aliases such as StudentNumber or SID.

The Java parser checks whether the CSV structure is usable. The database function checks actual registered accounts, assignment membership rules and saves the import atomically.

#### TaskPlanService.java — 175 lines

- **createPlan** (26–76): checks a list of tasks, validates each task's title/type/date/effort/assignee, converts it to database field names and calls create_task_plan.
- **rebalancePlan** (78–106): checks IDs and duplicate task IDs, then calls rebalance_pending_plan.
- **readTaskList** (108–114): confirms the input is a list.
- **readTask** (116–129): confirms each list item is a map.
- **readEffort** (131–146): accepts only whole effort points from 1–8.
- **readUuid** (148–160): parses a UUID or returns a validation error.
- **isTaskType** (162–169): checks the allowed task categories.
- **text** (171–173): null-safe conversion.

#### TaskActionService.java — 418 lines

| Lines | Method / responsibility |
|---|---|
| 22–75 | **createFlexibleTask**: validates title, description, category, deadline and optional assignee |
| 77–89 | **requestHandover**: requires a useful handover reason |
| 91–109 | **resolveHandover**: validates the new assignee and prepares resolution |
| 111–133 | **logProgress**: accepts finite positive hours within the limit and a note |
| 135–145 | **releasePendingTask**: validates the new task owner |
| 147–165 | **reassignTask**: validates the new owner and reason |
| 167–175 | **addTask**: cleans task data before the database action |
| 177–211 | **addTaskParts**: validates a list and prevents duplicate owners |
| 213–274 | **submitTask**: checks file/link/note details, URL scheme/host and storage path ownership |
| 276–284 | **isSubmissionMimeType**: limits file types to supported document and presentation formats |
| 286–306 | **castReviewVote**: only ACCEPT, NEEDS_CHANGES or REJECT; non-accept decisions require a comment |
| 308–326 | **teacherDecision**: only ACCEPT or RETURN; requires a note |
| 328–380 | **cleanTask**: common task-field validation and conversion |
| 382–396 | **readTask**: checks an incoming task map |
| 397–403 | **readUuid**: validates a UUID |
| 405–412 | **isTaskType**: task-category allowlist |
| 414–416 | **text**: null-safe text conversion |

This service validates what the user is asking to do. The SQL function is still responsible for final role, ownership and task-state checks when the change is committed.

#### TaskDistributionService.java — 134 lines

- **createPreview** (17–55): checks 3–5 unique members; chooses A/B/C template; shuffles parent tasks with Collections.shuffle; assigns one parent task per member; returns DistributionPlan.
- **getTemplate** (57–118): creates the three task structures.
- **parent** (120–128): builds a ParentTask and its list of TaskDefinition objects.
- **task** (130–132): creates one TaskDefinition.

This is the best Java demonstration for constructor, object, List, loop, Set, HashSet, Collections.shuffle, method calls and has-a relationships.

#### WorkspaceService.java — 351 lines

- **loadWorkspace** (22–62): reads the user's visible profile and connected records using the user's token; maps records to names expected by the UI; calls WorkspaceAnalyticsService; returns one workspace object.
- **mapProfile** (64–72): converts one profile row.
- **mapProfiles** (74–82): converts the profile list.
- **mapAssignments** (84–105): maps assignments, including type and join code.
- **mapTeams** (107–134): maps teams and gathers member IDs and declared skills.
- **mapTasks** (136–164): maps tasks, task owners, status, dates and type.
- **mapDistributions** (166–181): maps saved distributions.
- **mapDistributionParents** (183–200): maps saved parent task rows.
- **mapProgress** (202–217): maps logged progress.
- **mapSubmissions** (219–247): maps submissions and creates signed URLs for private evidence.
- **mapReviews** (249–265): maps review votes.
- **mapAudit** (267–283): maps the audit trail.
- **mapNotifications** (285–303): maps user notifications.
- **mapHandovers** (305–324): maps handover requests.
- **Null/default helpers** (326–351): safely handles absent values and lists.

**Important mapping example:** database column full_name becomes frontend property name; team_id becomes projectId on a task. This is a translation layer between the database schema and the existing browser data model.

#### WorkspaceAnalyticsService.java — 719 lines

This is a large calculation class. It receives workspace data already allowed by RLS; it does not replace database security.

| Lines | Method / responsibility |
|---|---|
| 21–25 | Application time zone is Asia/Dhaka; date formatter |
| 27–215 | **buildAnalytics**: builds connected dashboard calculations |
| 217–260 | **buildAcceptedResources**: returns resources from completed task submissions in the matching review round |
| 262–285 | **groupOpenHandovers**: groups open handover requests by team |
| 287–296 | **countUnreadNotifications** |
| 298–416 | **buildStudentPortfolio**: student's tasks, completed/open work, hours, skill evidence, deadlines and first-time completion |
| 418–426 | **readMap**: safely reads a map value |
| 428–517 | **buildAttentionItems**: teacher alerts for overdue tasks, stalled work and slow review |
| 519–530 | **addAttention**: creates one attention item |
| 532–633 | **buildReportRows**: assignment/team/student metrics for teacher reports |
| 635–645 | **tasksForTeam** |
| 647–665 | **readMaps**: safely converts a collection of maps |
| 666–675 | **readStrings** |
| 676–687 | **readDate** |
| 688–703 | **readInstant** |
| 704–714 | **number** |
| 715–719 | **text** |

The result map contains values such as teamCompletion, teamStatusCounts, assignmentSummaries, memberTaskLoads, taskVotes, reviewQueueTaskIds, attentionItems, reportRows, studentPortfolio, acceptedResources, unreadNotificationCount and openHandoverRequestsByTeam.

#### TeacherPortfolioService.java — 307 lines

- **loadReport** (26–211): confirms requester is a teacher; reads the target student, teams/assignments the teacher can access, assigned tasks, submissions and reviews; groups and maps data; combines recorded projects with labelled sample portfolio projects.
- **mapStudent** (213–220): database profile to report student shape.
- **mapTask** (222–235): database task to report task shape.
- **mapSubmissions** (237–249): maps submission evidence.
- **mapReviews** (251–262): maps peer reviews.
- **mapSampleProject** (264–283): maps explicitly labelled sample-project data.
- **groupRows** (285–293): groups rows by task ID.
- **safeRows** (295–297): empty-list fallback.
- **valueOrEmpty / text** (299–305): null-safe values.

Teacher report reads use the teacher's access token. PostgreSQL RLS still restricts which records are visible.

#### PortfolioService.java — 259 lines

- **Constructor** (19–26): defines skill labels and explanations for CODE, DESIGN, DOCUMENT, CALCULATION, PRESENTATION and OTHER.
- **buildSummary** (28–187): combines real and sample projects, attaches project details to tasks, counts activity, calculates skill levels, chooses the top three skill areas and creates the report summary.
- **addProjects** (189–197): adds project rows with recorded/sample label.
- **getMapList** (199–220), **getMap** (222–234): safely converts maps/lists.
- **addCount / getCount** (236–249): category counters.
- **getSkillLevel** (251–257): 0 = no activity; 1–2 = Beginner; 3–5 = Developing; 6–9 = Proficient; 10+ = Advanced.

#### Small but useful method/class facts

- Controllers and services that need collaborators use constructor injection: constructor parameters become private final fields.
- The code mostly uses Java maps for API/database JSON records rather than a JPA entity class for every database table.
- The only small domain-model group in the current backend is the task-distribution model: DistributionPlan → ParentTask → TaskDefinition.
- There is no Java class named Student, Teacher, AssignmentEntity or TaskEntity in this backend. These database rows are presently represented as Map objects. Do not invent entity classes when explaining the source.

---

## 7. The 4 pillars of OOP — where we use them

The four standard OOP pillars are **encapsulation, abstraction, inheritance and polymorphism**. We use them in different ways and should explain the real examples.

### 7.1 Encapsulation — protect the object's data

**Meaning:** keep data inside a class and provide controlled access through methods.

Real examples:

- **AuthRequest.java: 4–7, 9–19** — fields are private; getters and setters provide access.
- **DistributionPlan.java: 6–9, 11–21** — private fields and public read methods.
- **ParentTask.java: 6–9, 11–21** — private fields; it has a setter for the assignee.
- **TaskDefinition.java: 4–6, 8–16** — private task details and getters.
- **ApiException.java: 4, 6–13** — statusCode is private and read through getStatusCode.

If a field is private, unrelated classes cannot directly write to it. They must use the public methods provided by the class.

### 7.2 Abstraction — expose what a part does, hide its internal steps

**Meaning:** a caller uses a method or interface without needing to know its full implementation.

Real examples:

- **AssignmentController** calls **AssignmentService.createAssignment**; it does not contain date validation, join-code generation and database payload construction itself.
- **TaskActionController** calls a named **TaskActionService** method; the service hides validation and database-function parameter details.
- Feature services call **SupabaseService.selectRows / callRpc / updateRows** rather than manually building the HTTP request every time.
- The frontend calls **loadCloudWorkspace()** or **submitCloudTask()** rather than knowing the internal Java service or SQL function name.

We do not currently have a custom abstract base class for these features. Abstraction is demonstrated mainly through methods, responsibilities and interface contracts.

### 7.3 Inheritance — child class extends parent class

**Meaning:** a child class receives members/behaviour from a parent class using extends.

Our clear example:

```java
public class ApiException extends RuntimeException
```

- **RuntimeException** is the parent/superclass.
- **ApiException** is the child/subclass.
- Its constructor calls **super(message)** to pass the message to the parent constructor.
- ApiException adds its own statusCode field.

Do not confuse this with ParentTask. ParentTask does not extend TaskDefinition; “parent” is just part of the feature's task naming.

### 7.4 Polymorphism — same interface, different implementation

**Meaning:** code can be used through a common interface while the actual class supplies the implementation.

Real examples:

- **CorsConfig.java: 9–20** implements Spring's **WebMvcConfigurer** and overrides **addCorsMappings**.
- **PortfolioService.java: 113–125** uses an anonymous **Comparator** implementation that overrides **compare** to sort skill rows.
- **WorkspaceAnalyticsService.java** also uses Comparator implementations for ordering review history and alerts.

The same interface method contract can have a different implementation. This is interface-based polymorphism / method overriding.

### OOP summary table

| Course term | Actual project example | Where to point |
|---|---|---|
| Class | AssignmentService, TaskDefinition, WorkspaceController | Java package files |
| Object | new DistributionPlan(...), new ParentTask(...), new TaskDefinition(...) | TaskDistributionService 120–132 |
| Encapsulation | private fields + getters/setters | AuthRequest 4–19; models |
| Abstraction | controller calls a service; service calls SupabaseService | AssignmentController 26–34 |
| Inheritance | ApiException extends RuntimeException | ApiException 3–9 |
| Polymorphism | CorsConfig implements WebMvcConfigurer; Comparator.compare overrides | CorsConfig 9–20; PortfolioService 113–125 |
| Constructor | constructor receives dependencies or fills object fields | AssignmentService 19–21; models |
| Method | named unit of work | e.g. createAssignment |
| Association / dependency | WorkspaceService uses SupabaseService and WorkspaceAnalyticsService | WorkspaceService 13–19 |
| Composition / has-a | DistributionPlan contains ParentTask list; ParentTask contains TaskDefinition list | model classes |
| Getter | reads a private field | AuthRequest.getLoginId |
| Setter | changes a private field | AuthRequest.setLoginId |
| Exception | ApiException signals a rejected request | ApiException / handler |
| Collection | List, Map, Set | distribution, workspace and analytics services |

---

## 8. Basic Java concepts used in actual code

### 8.1 Class and object

A class defines shape and behaviour. An object is one instance created from the class.

```java
TaskDefinition child = new TaskDefinition(title, description, taskType);
```

TaskDefinition is the class. The variable child refers to one actual object.

### 8.2 Constructor

A constructor runs when an object is created. It receives starting values.

Examples:
- **AssignmentService(SupabaseService)** stores its required shared service.
- **DistributionPlan(String, int, List)** stores template information and parent tasks.
- **ApiException(int, String)** stores a status code and passes its message to RuntimeException.

### 8.3 Methods and parameters

A method is a named block of work. Parameters are the values it receives; its return type describes what it gives back.

Example:
- **createAssignment(token, teacherId, input)** receives three parameters.
- It returns **Map<String,Object>** containing the saved assignment record.

### 8.4 Collections

| Collection | Use | Project example |
|---|---|---|
| List / ArrayList | Ordered group of items | Parent tasks, CSV rows and workspace records |
| Map / HashMap | Key-value pairs | JSON request/response and workspace fields |
| Set / HashSet | Unique values; avoids duplicates | Unique team member IDs and duplicate CSV checks |
| Collections.shuffle | Randomises list order | Task distribution parent allocation |
| Comparator | Defines custom sort order | Portfolio skill ranking and attention alerts |

Example:

```java
Set<String> uniqueMembers = new HashSet<>();
for (String memberId : memberIds) {
    if (!uniqueMembers.add(memberId)) {
        throw new IllegalArgumentException("A member appears twice.");
    }
}
```

HashSet.add returns false when the value already exists. This makes duplicate checking straightforward.

### 8.5 Conditions and loops

- **if / else** chooses a path based on a condition.
- **for** repeats work for each collection item.
- Nested loops are used when comparing tasks with team members, assignments or review rows.

Example: WorkspaceAnalyticsService loops through teams and then through each team's tasks to count completed, in-progress, in-review and pending work.

### 8.6 Exception handling

The project uses:
- **throw** when validation fails.
- **try / catch** around operations that may fail, such as parsing dates, UUIDs, URLs or HTTP calls.
- **ApiException** to carry an HTTP status and a safe error message.
- **ApiExceptionHandler** to convert exceptions into JSON responses.

The handler prevents each controller from needing to write its own error response code.

### 8.7 UUID and date/time classes

- **UUID** represents unique user, team, task and assignment IDs; parsing checks whether an incoming identifier is valid.
- **LocalDate** is used for calendar dates such as assignment start date and task deadline.
- **Instant** is used for precise timestamps, such as progress and review activity.
- **SecureRandom** creates the join code in AssignmentService.

---

## 9. Frontend files — how the browser connects to Java

### 9.1 Important frontend file map

| File | Important line ranges | Responsibility |
|---|---|---|
| **index.html: 1–19** | App mount points 12–14; scripts 15–16 | Loads styles and both frontend entry points. |
| **src/app.js: 1–17** | Imports | Connects UI code to state, local helper functions and cloud API methods. |
| **src/app.js: 94–120** | Notification subscription | Browser subscribes to Supabase Realtime notification inserts; on event it reloads workspace through Java. |
| **src/app.js: 122–165** | render / navigation | Chooses page layout for teacher or student. |
| **src/app.js: 167–629** | Page rendering functions | Generates assignment, monitor, team, task, review, report, portfolio, resource and notification screens. |
| **src/app.js: 630–637** | refreshConnectedWorkspace | Gets current session, calls Java through cloud.js and installs returned workspace. |
| **src/app.js: 638–769** | Click handling | Handles delegated click actions and connected/local branches. |
| **src/app.js: 770–796** | Change handling | Responds to dropdown/select changes. |
| **src/app.js: 797–1025** | Form handling | Login, assignment creation, team actions, task distribution, submissions, reviews, decisions and roster import. |
| **src/app.js: 1027–1082** | Import/export and event updates | Local import helper, report export, state-change/storage/focus events. |
| **src/app.js: 1084–1117** | bootstrap and Auth listener | Restores session, loads connected workspace or falls back to demo; responds to sign-out. |
| **src/cloud.js: 4–61** | API URL and callJavaApi | Requires Java API URL, reads session token, sends HTTP and converts error responses. |
| **src/cloud.js: 63–81** | mapAssignment | Converts database-style snake_case assignment fields to frontend camelCase fields. |
| **src/cloud.js: 85–131** | Login / registration | Calls Java auth endpoints; stores returned tokens with Supabase Auth client. |
| **src/cloud.js: 133–146** | Session / signout / workspace | Maintains Supabase browser session and asks Java for workspace data. |
| **src/cloud.js: 148–241** | Assignments / teams / task updates / notifications | Named Java API functions. |
| **src/cloud.js: 243–279** | submitCloudTask | Uploads evidence to Java, posts the submission, and cleans up if saving fails. |
| **src/cloud.js: 281–313** | Review / teacher decision / roster / distribution / portfolio | Named Java API functions. |
| **src/supabase-client.js: 1–15** | Client creation | Holds Supabase URL + publishable key and creates the browser Auth client. |
| **src/engine.js: 1–470** | Demo logic and shared helpers | Local/demo simulation; connected-mode selectors prefer Java analytics where available. |
| **src/store.js: 1–66** | Browser state | localStorage demo persistence and demo/connected mode switch. |
| **src/data.js: 1–153** | Demo data and templates | Supplies fake local demo accounts, sample assignments/tasks and task-type definitions. |
| **src/roster.js: 1–124** | CSV parser | Used by local/demo roster import; connected CSV parsing is performed in Java. |
| **src/student-portfolio.js: 1–94** | Portfolio presentation helper | Returns report.javaSummary if Java supplied it; otherwise computes a local/demo summary. |
| **src/task-distribution.js: 1–146** | Local distribution templates and shuffle | Used by local demo; connected distribution is calculated by TaskDistributionService. |
| **src/material-ui-shell.jsx: 1–28** | React / MUI shell | Active file imported by index.html; provides the navigation shell around the existing app. |
| **src/material-ui-shell.js: 1–28** | Alternative legacy shell | Not the entry file loaded by the current index.html. |
| **assets/styles.css** | Styles | Styling only; no backend processing. |
| **package.json** | scripts and dependencies | npm dev/build/test/check commands; React, React DOM, MUI and Vite dependencies. |
| **vite.config.js: 1–10** | Build base path | Uses root path locally and the GitHub Pages project path in Actions builds. |

### 9.2 Why cloud.js is important

The adapter does four main jobs:

1. Reads the configured Java base URL from VITE_JAVA_API_URL.
2. Reads the current Supabase Auth session and attaches its access token as a Bearer header.
3. Sends the request to a named Java endpoint.
4. Parses the JSON result or converts the returned error into a frontend error.

It deliberately throws a configuration error if the Java API URL is empty. There is no silent switch back to direct Supabase table or RPC access.

### 9.3 Connected mode versus local demo mode

| Feature | Connected mode | Local demo mode |
|---|---|---|
| Sign-in | Java endpoint → Supabase Auth | Sample demo user in browser |
| Workspace data | Java API → Supabase | Browser demo state |
| Database writes | Java API → Supabase | Local JavaScript simulation |
| Analytics | Java workspace analytics | JavaScript engine calculations |
| Task distribution | Java TaskDistributionService + DB save function | task-distribution.js |
| CSV import | Java RosterService + DB import function | roster.js + browser state |
| Portfolio summary | Java supplies javaSummary | student-portfolio.js |
| Persistence | Supabase cloud database | browser localStorage |

In **student-portfolio.js**, line 24 returns report.javaSummary immediately if it exists. So the connected portfolio summary comes from Java; the helper retains the local calculation for demo mode.

In **engine.js**, functions such as reviewQueue, portfolioForUser, memberTaskLoad, teamCompletion, taskVotes and reportRows prefer Java analytics when they are available. The original JS calculations remain useful for a local sample demo.

---

## 10. Database and storage — what remains in Supabase

### 10.1 Main tables

| Table | What it stores |
|---|---|
| **profiles** | Student / teacher identity and profile information |
| **assignments** | Teacher-created assignment briefs and deadlines |
| **teams** | Team name, project topic and assignment relationship |
| **team_members** | Team membership and member skill declarations |
| **tasks** | Assigned work, owners, dates, status, task category and parent-task link |
| **progress_updates** | Hours and notes logged against tasks |
| **task_submissions** | Evidence metadata, file paths, links and submission rounds |
| **reviews** | Peer-review votes and comments |
| **audit_log** | History of task/team actions |
| **notifications** | In-app notifications |
| **task_handover_requests** | Requests to move a task to another member |
| **join_lookup_limits** | Persistent join-code lookup attempt protection |
| **task_distribution_template_parents** | Parent-task templates |
| **task_distribution_template_items** | Child-task template items |
| **task_distribution_allocations** | Saved allocation records |
| **task_distribution_parent_tasks** | Parent task assigned to each member |
| **student_portfolio_demo_projects** | Clearly labelled sample showcase entries |

### 10.2 Main migration timeline

Migrations run in timestamp order. Their names explain the feature or security change.

| Migration | Purpose |
|---|---|
| **202612080001_connected_mvp.sql** | Initial connected schema: profiles, assignments, teams, members, tasks, progress, reviews, audit log, core RLS and initial database functions. |
| **202612090001_roster_import.sql** | Atomic roster import function. |
| **20261209180055_core_review_integrity.sql** | Strengthens review voting and teacher decisions. |
| **20261209180703_rls_helper_isolation.sql** | Moves helper security functions into private schema and adjusts policies. |
| **20261209181057_assignment_join_code_gate.sql** | Strengthens assignment join-code lookup and team-list access. |
| **20261209192943_submission_storage.sql** | Submission metadata table, storage policies and submission function. |
| **20261211162009_mobile_storage_path_policies.sql** | Refines storage policies for the browser upload path. |
| **20261211173857_task_distribution.sql** | Task-parts creation and reassignment functions. |
| **20261211180022_flexible_teamwork_system.sql** | Notifications, handovers, flexible tasks and notification triggers. |
| **20261212220000_fixed_task_distribution.sql** | Parent/child task templates, saved distributions and original database-generated distribution function. |
| **20261212230000_lock_distribution_membership_identity.sql** | Prevents membership changes after distribution under the defined database rule. |
| **20261213030000_teacher_assignment_types.sql** | Adds PRESENTATION / LAB_PROJECT assignment type and team-size constraint. |
| **20261213043736_student_portfolio_report.sql** | Sample portfolio project table and original report function. The current Java report endpoint assembles its report using the teacher token rather than relying on that old function. |
| **20261213142441_java_generated_task_distribution.sql** | Adds save_team_task_distribution_java: Java picks the allocation; PostgreSQL validates and commits it atomically. |

The configured Supabase project already has migration version **20261213142441** applied and verified. Do not reapply it to that same project. A different Supabase project must apply its own migrations.

### 10.3 What SQL functions are still called by Java?

Examples of the allowlisted functions inside SupabaseService include:

- Join and team: lookup_assignment_by_code, list_joinable_teams, create_team_and_join, join_team_by_id.
- CSV roster: import_assignment_roster.
- Task plan: create_task_plan, rebalance_pending_plan.
- Task creation and lifecycle: create_flexible_team_task, add_team_task, add_team_task_parts, release_pending_task, reassign_team_task.
- Progress and handover: log_task_progress, request_task_handover, resolve_task_handover.
- Submission and review: submit_task_with_evidence, cast_task_review_vote, teacher_override_task.
- Task distribution: save_team_task_distribution_java.

These names are deliberately restricted by the Java allowlist. There is no generic public browser route that lets a user select an arbitrary SQL function.

### 10.4 Why keep some database functions?

Some operations affect several connected rows. For example, team join, roster import and saved task distribution must either save all related changes or save none.

If Java replaced one atomic database function with multiple independent REST writes, early writes might succeed and a later write might fail. That could leave partial or inconsistent data.

The division is:

- **Java:** validates the request, prepares data and coordinates the feature.
- **PostgreSQL:** rechecks role/ownership/state and performs the multi-row transaction.
- **RLS:** limits normal reads and writes to the signed-in user's permissions.

This is a deliberate safety boundary, not an unfinished JavaScript backend.

---

## 11. One complete example — creating an assignment

This feature is easy to explain because the responsibilities are separated.

1. Teacher fills the assignment form in the browser.
2. **app.js** sees the form submission and checks that connected mode is active.
3. **cloud.js:createCloudAssignment** creates the request payload and sends POST /api/assignments.
4. **AssignmentController.createAssignment** receives the payload.
5. Controller uses **SupabaseService.checkUser** to validate the Bearer token.
6. Controller uses **getAuthenticatedUserId** to obtain the real teacher identity.
7. Controller calls **AssignmentService.createAssignment**.
8. AssignmentService validates dates, team size and type; creates a KRM join code; builds the fields.
9. **SupabaseService.insertAssignment** sends the insert with the user's token.
10. PostgreSQL checks RLS/constraints and stores the assignment.
11. Java returns the saved row; cloud.js maps field names; app.js reloads the workspace and renders the assignment.

If a teacher asks “Where is the validation?” point to AssignmentService lines 23–67. If they ask “Where does the API receive the request?” point to AssignmentController lines 26–34. If they ask “Where is the database called?” point to SupabaseService.insertAssignment lines 54–88.

---

## 12. Tests — what has actually been tested

### Java test files

| Test file | What it checks |
|---|---|
| **TaskDistributionControllerTest** | Controller builds parent-code/member mapping from Java plan and sends it to the database save function. |
| **WorkspaceActionControllerTest** | Mark-all notifications uses the authenticated user ID. |
| **AssignmentServiceTest** | Teacher identity, assignment fields, join code format, invalid dates and allowed assignment type. |
| **AuthServiceTest** | Rejects empty login and invalid registration fields. |
| **PortfolioServiceTest** | Project/task counts, recorded-versus-sample work and skill thresholds. |
| **RosterServiceTest** | CSV header aliases, quoted commas, duplicate Student IDs, topic consistency and malformed quotes. |
| **SupabaseServiceTest** | Rejects non-allowlisted tables/functions and reports missing configuration. |
| **TaskActionServiceTest** | Validates flexible tasks, handovers, hours, submissions, URLs, review choices, task effort and task-part ownership. |
| **TaskDistributionServiceTest** | Templates A/B/C, one parent per member, duplicate members and team-size limits. |
| **TaskPlanServiceTest** | Task plan values, effort limits, duplicate IDs and missing task list. |
| **TeacherPortfolioServiceTest** | Report assembly, teacher role checks and restricted student visibility. |
| **TeamServiceTest** | Team creation, join-code lookup, team join and invalid database responses. |
| **WorkspaceAnalyticsServiceTest** | Team completion, workload, attention alerts, teacher reports, portfolio and review queue. |

These are unit/service tests using test doubles where appropriate. A passing test is not the same as a live end-to-end test against real user accounts.

### Frontend tests

- **cloud-contract.test.mjs** — protects the Java-only connected adapter boundary and checks that browser feature code does not regain direct Supabase table/RPC/Storage calls.
- **engine.test.mjs** — tests local/demo JavaScript calculations and simulation.
- **roster.test.mjs** — tests local/demo CSV handling.
- **student-portfolio.test.mjs** — tests portfolio helper calculations.
- **task-distribution.test.mjs** — tests local/demo task distribution logic.

CI has passed backend tests, Docker image build, frontend tests, syntax checks and frontend production build on the migration branch. Real multi-account acceptance testing is still needed before deploying the connected application publicly.

---

## 13. Teacher questions — concise answers

**Q: Is the whole application Java now?**  
A: No. The connected application backend is Java/Spring Boot. The frontend is JavaScript, and Supabase still handles authentication, database and storage.

**Q: What is the controller?**  
A: The controller receives an HTTP request at a URL and passes it to the correct service.

**Q: What is a service?**  
A: A service contains the feature's rules and steps, such as checking an assignment or building analytics.

**Q: What is a DTO?**  
A: A Data Transfer Object carries data between the browser and Java. AuthRequest is an example.

**Q: Where is encapsulation?**  
A: AuthRequest keeps fields private and provides public getters and setters.

**Q: What is our inheritance example?**  
A: ApiException extends RuntimeException. RuntimeException is its parent class.

**Q: What is polymorphism in our code?**  
A: CorsConfig implements WebMvcConfigurer and overrides addCorsMappings. Our sorting code also provides Comparator implementations.

**Q: Does ParentTask inherit from TaskDefinition?**  
A: No. It contains a List of TaskDefinition children. That is a has-a / composition relationship, not inheritance.

**Q: Why use List, Map and Set?**  
A: List stores multiple records in order; Map stores key-value data; Set stores unique values and is useful for duplicate checking.

**Q: Why do we have both Controller and Service?**  
A: To separate receiving HTTP requests from business rules. This makes code easier to read, test and maintain.

**Q: Does Java talk directly to PostgreSQL?**  
A: Java talks to Supabase using REST. Supabase connects those requests to PostgreSQL. We pass the signed-in user's access token so RLS can enforce permissions.

**Q: Why are some SQL functions still present?**  
A: Sensitive multi-row changes need to happen atomically. Java prepares the request, while PostgreSQL performs final permission checks and the transaction.

**Q: Why is there no Student.java or Assignment.java entity?**  
A: The current integration maps Supabase JSON rows using Map<String,Object> for flexibility. The task-distribution planner has dedicated model classes because that feature benefits from a clear object structure.

**Q: What does Spring Boot do for us?**  
A: It starts the web server, discovers annotated controllers/services, maps HTTP routes, converts JSON into Java objects and injects required dependencies.

**Q: What remains before the live website can use this branch?**  
A: Host the Java API, configure server environment variables and CORS, set VITE_JAVA_API_URL for the Pages build, then perform real teacher/student acceptance tests. GitHub Pages alone cannot run the Spring Boot server.

---

## 14. Local run reference

### Backend terminal

From the repository root:

```powershell
cd backend
$env:SUPABASE_URL="YOUR_SUPABASE_URL"
$env:SUPABASE_PUBLISHABLE_KEY="YOUR_SUPABASE_PUBLISHABLE_KEY"
$env:SUPABASE_SECRET_KEY="YOUR_SUPABASE_SECRET_KEY"
$env:CORS_ALLOWED_ORIGINS="http://localhost:5173"
mvn spring-boot:run
```

Health check: http://localhost:8080/api/health

### Frontend terminal

In the repository root, create **.env.local** containing:

```text
VITE_JAVA_API_URL=http://localhost:8080
```

Then:

```powershell
npm install
npm run dev
```

Open the Vite address printed in the terminal, normally http://localhost:5173. Keep both terminals running.

Never place SUPABASE_SECRET_KEY in a VITE_ variable, frontend file, screenshot or Git commit.

---

## 15. How to study this code efficiently

Do not memorise every file separately. Follow a complete request and explain each boundary.

Recommended order:

1. **Assignment creation:** app.js → cloud.js → AssignmentController → AssignmentService → SupabaseService.
2. **Workspace loading:** app.js → cloud.js → WorkspaceController → WorkspaceService → WorkspaceAnalyticsService.
3. **One task action:** TaskActionController → TaskActionService → SupabaseService → named SQL function.
4. **Task distribution:** TaskDistributionController → TaskDistributionService → DistributionPlan / ParentTask / TaskDefinition → SQL save function.
5. **Portfolio report:** PortfolioController → TeacherPortfolioService → PortfolioService → report UI.

For every feature, answer these seven questions:

1. What does the user want to do?
2. Which frontend function sends the request?
3. Which controller receives it?
4. Which service contains the Java logic?
5. Which collections, objects, conditions or exceptions are used?
6. Which database table, storage area or SQL function is called?
7. Where are the final permission and transaction checks performed?

**The objective is understanding the flow, not memorising line numbers.** Use this document as a map, then open the actual method and read it from top to bottom.
