# Deployment

Kormochitro needs two separate deployments:

1. A static JavaScript frontend on GitHub Pages.
2. A Java 17 + Spring Boot API on a server that can run Docker containers.

GitHub Pages cannot run the Java backend. The root `Dockerfile` packages the backend for a container host.

## 1. Deploy the Java backend first

Create a Docker-based web service from this repository's `java-backend-mvp` branch.

- Dockerfile: `./Dockerfile`
- Docker build context: repository root
- Health-check path: `/api/health`
- Expose the port supplied by the hosting platform. Spring Boot reads it from `PORT` and defaults to `8080`.

Set these environment variables in the backend hosting dashboard:

| Variable | Value |
|---|---|
| `SUPABASE_URL` | The Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | The Supabase publishable key |
| `SUPABASE_SECRET_KEY` | The Supabase secret key, server-side only |
| `CORS_ALLOWED_ORIGINS` | `https://gxpaul.github.io,http://localhost:5173` |

The secret key is required by Java's student-ID-to-email lookup. Never put it in the frontend, a Vite variable, GitHub Pages files or this repository.

Wait until the backend reports healthy at `https://YOUR-BACKEND-HOST/api/health`.

## 2. Configure the frontend

In the GitHub repository, add an Actions **variable** named:

`VITE_JAVA_API_URL`

Set its value to the public HTTPS base URL of the deployed Java service, without a trailing slash.

The Pages workflow builds the Vite frontend and injects this variable at build time. When it is missing, connected API calls intentionally show a configuration error instead of falling back to direct browser-to-database calls.

The Vite configuration sets the GitHub Pages base path to `/Kormochitro/` on GitHub Actions builds.

## 3. Publish from main

The Pages workflow is configured to run on `main` only. After the Java backend is healthy and the frontend variable is configured:

1. Open a pull request from `java-backend-mvp` into `main`.
2. Wait for the Java/backend and frontend checks.
3. Merge only after the teacher/student smoke test succeeds.
4. The Pages workflow builds and publishes the static frontend.

The current migration branch does not change `main` automatically.

## 4. Supabase setup

Before demonstrating every connected feature, confirm the required database migrations are applied to the project. In particular:

`supabase/migrations/20261213142441_java_generated_task_distribution.sql`

That migration adds the checked, atomic save function used by Java task distribution. A generated preview does not prove the save migration is installed on a different project.

In Supabase Auth settings, allow the deployed frontend URL as the Site URL / redirect destination used by the project. Keep email confirmation settings consistent with the accounts used for the demonstration.

The old `login-by-id` Edge Function source and configuration have been removed from this branch because Java now handles student-ID login. If that function was previously deployed to Supabase, remove the deployed function from the Supabase project as a separate cleanup step; deleting its source file does not uninstall the remote deployment.

## 5. Local test

From the repository root:

```powershell
docker build -t kormochitro-api .
docker run --rm -p 8080:8080 `
  -e SUPABASE_URL="YOUR_SUPABASE_URL" `
  -e SUPABASE_PUBLISHABLE_KEY="YOUR_PUBLISHABLE_KEY" `
  -e SUPABASE_SECRET_KEY="YOUR_SECRET_KEY" `
  -e CORS_ALLOWED_ORIGINS="http://localhost:5173" `
  kormochitro-api
```

In the frontend `.env.local`:

```text
VITE_JAVA_API_URL=http://localhost:8080
```

Run the frontend with `npm install` and `npm run dev`. Check that the backend health endpoint responds before logging in.

## 6. Final smoke test

Use one approved teacher account and at least two approved student accounts:

- Teacher login, assignment creation and class report.
- Student login, join-code lookup and team joining.
- Task distribution and team task board.
- Evidence upload, submission, peer review and teacher decision.
- Notifications and teacher-visible student portfolio.

Do not expose credentials, tokens or server environment variables during the demonstration.