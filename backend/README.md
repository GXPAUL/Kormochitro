# Kormochitro Java Backend

Beginner-friendly Java 17 + Spring Boot backend.

See the project-root `JAVA_MIGRATION_GUIDE.md` for setup, endpoints, learning notes and migration status.

## Start

Copy `.env.example` to your local environment settings and set the backend values. Keep `SUPABASE_SECRET_KEY` private and never commit its real value.

Then run:

```bash
mvn spring-boot:run
```

The backend listens on port 8080 by default.
