# Kormochitro project map — v0.3

Kormochitro is a static frontend deployed from the repository root. It uses Supabase Auth and Postgres for connected accounts and shared class workspaces.

```text
├── index.html
├── assets/styles.css
├── src/
│   ├── app.js                        # Screens, navigation and action handlers
│   ├── data.js                       # Templates and demo sample data
│   ├── engine.js                     # Planning, skill scoring, reviews and reports
│   ├── roster.js                     # CSV parsing and client-side roster validation
│   ├── store.js                      # Local demo state + current workspace mode
│   ├── supabase-client.js            # Project URL + browser publishable key
│   └── cloud.js                      # Supabase reads, Auth and checked RPC calls
├── supabase/
│   ├── migrations/
│   │   ├── 202612080001_connected_mvp.sql
│   │   └── 202612090001_roster_import.sql
│   ├── functions/login-by-id/index.ts
│   └── config.toml
├── tests/
│   ├── engine.test.mjs
│   ├── roster.test.mjs
│   └── cloud-contract.test.mjs
├── SUPABASE_SETUP.md
└── package.json
```

## Where to edit

- Screens, navigation and event handlers: `src/app.js`.
- Supabase client initialization: `src/supabase-client.js`.
- Shared queries, Auth helpers and RPC calls: `src/cloud.js`.
- CSV parsing and validation: `src/roster.js`.
- Assignment templates and demo identities: `src/data.js`.
- Planning, auto-assignment, workload, attention, reviews and reports: `src/engine.js`.
- Browser-only demo persistence: `src/store.js`.
- Database structure, RLS policies and checked write rules: `supabase/migrations/`.
- Student-ID login email resolution: `supabase/functions/login-by-id/index.ts`.

## Workspace model

The UI uses a shared in-memory shape with `users`, `assignments`, `projects`, `tasks`, `progress`, `reviews`, `audit` and `sessionUserId`. In demo mode it is backed by localStorage. In connected mode it is rebuilt from Supabase queries and mutations are sent through RLS-protected table operations or checked Postgres functions.

## Feature boundaries

- Roster import assigns already-registered Student accounts to teams. It does not provision Auth users or set passwords.
- Teacher Student Records are scoped to data visible in the teacher's own assignments, not a university-wide transcript.
- Evidence is text/link only; Supabase Storage uploads are not enabled.
- Connected data is reloaded after actions and when the tab regains focus; realtime push is not enabled.

## Important security boundary

Only the Supabase publishable key belongs in `src/supabase-client.js`. Secret keys must remain in Supabase's Edge Function environment. Teacher accounts are promoted manually after identity verification; public registration always creates Students.

## Deployment

GitHub Pages tests the repository-root source and deploys only `index.html`, `assets/` and `src/`. Database migrations and Edge Functions are deployed separately to Supabase.
