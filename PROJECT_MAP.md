# Project map

This is a no-build-tools static web application. It can be deployed as-is from the repository root.

```text
kormochitro-prototype/
├── index.html                  # App entry point
├── assets/
│   └── styles.css              # Responsive dashboard and auth styling
├── src/
│   ├── app.js                  # UI templates, navigation, event handling and CSV export/import
│   ├── data.js                 # Task templates, demo identities and seeded sample data
│   ├── engine.js               # Business rules: planning, skills, workload, reviews, attention, reports
│   └── store.js                # LocalStorage persistence and demo session
├── supabase/
│   └── schema.sql              # Starter schema for a future shared backend; RLS policies still need designing
├── tests/
│   └── engine.test.mjs         # Automated business-rule tests
├── README.md
├── DEPLOYMENT.md
├── PROJECT_MAP.md
└── package.json
```

## Where to edit

- Change assignment templates in `src/data.js` (`TEMPLATES`).
- Change scoring, task allocation and review outcomes in `src/engine.js`.
- Change screens and event handlers in `src/app.js`.
- Change visual design and responsive layout in `assets/styles.css`.
- Change seeded demo users/projects/tasks in `createDemoState()` in `src/data.js`.
- A future database integration should replace `src/store.js` with an adapter/API layer and move privileged checks into server-side database functions and row-level security policies.

## Current storage contract

The UI uses a single in-memory state shape persisted to `localStorage` under `kormochitro.prototype.v1`:

`users`, `assignments`, `projects`, `tasks`, `progress`, `reviews`, `audit`, and `sessionUserId`.

The future backend SQL is a separate starter and is not wired to this prototype yet.
