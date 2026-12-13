# Kormochitro

Kormochitro is a connected student-team workspace for course assignments. Teachers create assignments and monitor team work; students organize tasks, submit evidence, review one another's work and build a shared record of accepted resources.

**Live frontend:** https://gxpaul.github.io/Kormochitro/  
**Repository:** https://github.com/GXPAUL/Kormochitro

## Current Java backend architecture

The `java-backend-mvp` branch moves connected application operations into a Java 17 + Spring Boot backend.

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | JavaScript, Vite, React/MUI shell | Screens, forms, navigation and display |
| Application backend | Java 17, Spring Boot | API endpoints, input validation, task workflows, workspace analytics and portfolio calculations |
| Authentication | Supabase Auth | Account credentials and browser session |
| Database | Supabase PostgreSQL | Persistent records, row-level security and selected atomic transactions |
| File storage | Supabase Storage | Private evidence documents and signed links |

`src/cloud.js` is the Java API adapter. It sends connected workspace and feature requests to named Java endpoints. It does not contain direct Supabase table, RPC or Storage operations. The browser still uses Supabase Auth to install/refresh the session and Supabase Realtime for notification events. Local demo data remains a browser-only simulation.

PostgreSQL functions still handle operations that must enforce database permissions or update several related records atomically. Java invokes these through an allowlisted service. These functions are the database transaction/security boundary, not a JavaScript backend.

## Main features

- Teacher-created Presentation and Lab project assignments.
- Student join-code lookup, team creation and joining.
- Fixed A/B/C task distribution for 3-, 4- and 5-member teams.
- Flexible tasks, reassignment and handover requests.
- Evidence uploads, versioned submissions and peer review.
- Teacher decisions, notification updates and activity audit trail.
- Teacher monitoring, class reports and student portfolio summaries.
- CSV roster import for existing registered Student accounts.

## Java backend code

- `backend/src/main/java/com/kormochitro/controller/` — HTTP API controllers.
- `backend/src/main/java/com/kormochitro/service/` — feature services and business logic.
- `backend/src/main/java/com/kormochitro/model/` and `dto/` — data objects and request models.
- `backend/src/test/java/` — Java unit and service tests.
- `src/cloud.js` — thin connected API adapter.
- `src/engine.js` — local-demo rules and frontend helpers; connected views use Java analytics where supplied.

## Run locally

Requirements: Java 17, Maven, Node.js and npm.

Start the backend from the repository root:

```powershell
cd backend
$env:SUPABASE_URL="YOUR_SUPABASE_URL"
$env:SUPABASE_PUBLISHABLE_KEY="YOUR_SUPABASE_PUBLISHABLE_KEY"
$env:SUPABASE_SECRET_KEY="YOUR_SUPABASE_SECRET_KEY"
$env:CORS_ALLOWED_ORIGINS="http://localhost:5173"
mvn spring-boot:run
```

Start the frontend in a second terminal. In `.env.local`, set:

```text
VITE_JAVA_API_URL=http://localhost:8080
```

Then run:

```powershell
npm install
npm run dev
```

Check the backend at `http://localhost:8080/api/health`.

## Deployment

GitHub Pages hosts only the static frontend. The Spring Boot API must run on a Docker-capable backend host. See [DEPLOYMENT.md](DEPLOYMENT.md) for the Dockerfile, server environment variables, GitHub Actions variable and deployment steps.

The Java task-distribution migration `20261213142441_java_generated_task_distribution.sql` has been applied to the configured Supabase project and verified as migration version `20261213142441`. A separate Supabase project must apply the migration independently.

## Project guides

- [Java migration guide](JAVA_MIGRATION_GUIDE.md) — what moved to Java and what remains in PostgreSQL.
- [Java learning guide](JAVA_LEARNING_GUIDE.md) — explains our actual Java code and OOP concepts.
- [System architecture and code map](SYSTEM_ARCHITECTURE_AND_CODE_MAP.md) — architecture, UML, file structure, Java line map, frontend/database flow and OOP examples.
- [Teacher demo guide](JAVA_DEMO_GUIDE.md) — demonstration sequence and likely questions.
- [Supabase setup](SUPABASE_SETUP.md) — Auth, keys, migrations and connected acceptance testing.
- [Deployment guide](DEPLOYMENT.md) — frontend and backend hosting configuration.

## Migration status

The Java-only connected API adapter and backend implementation are committed on `java-backend-mvp`; automated backend tests, frontend tests, syntax checks, frontend build and Docker image build pass in CI. A live multi-account acceptance test, remote migration check and backend hosting configuration are still required before calling the connected deployment complete.

The migration branch does not change `main` automatically. Merge only after the deployed Java API and connected acceptance flow have been verified.