# Kormochitro Java Backend

Beginner-friendly Java 17 + Spring Boot backend.

See the project-root `JAVA_MIGRATION_GUIDE.md` for setup, endpoints and migration status. Use `JAVA_LEARNING_GUIDE.md` for a beginner-friendly walkthrough of the actual Java classes, request flow and concepts used in this project.

## Start

Copy `.env.example` to your local environment settings and set the backend values. Keep `SUPABASE_SECRET_KEY` private and never commit its real value.

Then run:

```bash
mvn spring-boot:run
```

The backend listens on port 8080 by default.


## Roster import

The connected frontend sends the selected CSV text to `POST /api/assignments/{assignmentId}/roster`. Java parses the CSV, checks its columns, student details, duplicate IDs/emails and team topics, then calls the existing `import_assignment_roster` database function. The database function remains responsible for verifying the teacher, registered student accounts, matching emails, team capacity and saving all changes as one transaction.


## Task actions

Flexible task creation, progress updates and task handovers use dedicated Java endpoints. `TaskActionService` checks the input and prepares the database function parameters. The existing PostgreSQL functions still check the signed-in owner or team lead, task state and team membership before saving changes.


Task plan creation and rebalancing also use dedicated Java endpoints. Java checks task titles, categories, effort-point ranges, deadlines and task identifiers before calling the existing database functions. The database still checks the team lead, current team members and whether work has already started.


Extra tasks, task parts, task release, task reassignment, peer-review votes and teacher decisions now use dedicated Java methods in `TaskActionService`. Java checks required fields, task categories, effort points, task owners, review choices and decision reasons. The database still enforces the signed-in user's actual role, team relationship, task state and transaction rules.


## Team operations

Assignment-code lookup, team creation and team joining now use `TeamService`. It checks incoming text and prepares the database requests. Supabase still validates student roles, the assignment code, duplicate team membership and team capacity, and saves the team and membership together.


## Evidence submission

The frontend uploads supported files through the Java storage endpoint, then sends evidence details to `POST /api/tasks/{taskId}/submission`. Java checks the link, note, file name, MIME type and that the storage path belongs to the signed-in user. The database function still verifies the actual task owner, task status and the private storage object's ownership before saving the submission and starting peer review.


The frontend's generic `/api/rpc/{functionName}` gateway has been removed. Connected frontend operations now use named Java endpoints. Java service classes call only the database functions they need, using the signed-in user's access token.
