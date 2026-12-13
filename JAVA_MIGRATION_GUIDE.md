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
| POST /api/task-distribution/preview | Creates a non-saving Java preview using the A/B/C rules |
| POST /api/teams/{teamId}/task-distribution | Calls the existing checked database function to save the distribution |
| GET /api/teacher/students/{studentId}/portfolio | Calls the existing teacher-only portfolio function |

The preview endpoint is for learning and checking the allocation. It does not save anything. The generate endpoint performs the real saved distribution.\n\nThe frontend adapter now supports sending task-distribution and teacher-portfolio requests through Java when `VITE_JAVA_API_URL` is set. Without this setting, the existing Supabase path remains active. This lets us test the Java API without interrupting the currently deployed frontend.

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

Do not put a Supabase secret key or service-role key in this project.\n\nFor the frontend, copy `.env.example` to `.env.local` and set `VITE_JAVA_API_URL=http://localhost:8080`. Restart Vite after changing the environment file. For the deployed frontend, set the same variable in its build environment to the deployed Java API URL.

Check the server at:

```text
http://localhost:8080/api/health
```

Run Java tests:

```powershell
cd backend
mvn test
```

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

## Important current limitation

This is the first migration slice, not a complete Java replacement. The current frontend still uses its existing Supabase adapter for the other features. The new Java endpoints have not been connected to the live frontend or deployed.

Next migration work:

1. Connect task distribution and portfolio frontend calls to the Java API.
2. Move portfolio skill-level and summary calculations into Java.
3. Move assignment, team and task operations.
4. Move evidence submission, peer review, teacher decisions, notifications and roster import.
5. Complete student and teacher acceptance tests before switching the deployed frontend.

Keep the existing Supabase migrations and database functions until each corresponding Java integration is tested. Do not disable RLS to make the Java code easier.
