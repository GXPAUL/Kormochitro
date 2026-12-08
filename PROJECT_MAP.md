# Kormochitro project map — v0.2

Kormochitro is a static frontend deployed from the repository root. It uses Supabase Auth and Postgres for connected accounts and shared class workspaces.

```text
├── index.html
├── assets/styles.css                 # Responsive UI
├── src/
│   ├── app.js                        # Screens, navigation and action handlers
│   ├── data.js                       # Templates and demo sample data
│   ├── engine.js                     # Planning, skill scoring, reviews and reports
│   ├── store.js                      # Local demo state + current workspace mode
│   ├── supabase-client.js            # Project URL + browser publishable key
│   └── cloud.js                      # Supabase reads, Auth and checked RPC calls
├── supabase/
│   ├── migrations/202612080001_connected_mvp.sql
│   ├── functions/login-by-id/index.ts
│   └── config.toml
├── tests/
│   ├── engine.test.mjs
│   └── cloud-contract.test.mjs
├── SUPABASE_SETUP.md
└── package.json
```

## Where to edit

- Screens and form/event handlers: `src/app.js`.
- Supabase client initialization: `src/supabase-client.js`.
- Shared queries, Auth helpers and RPC calls: `src/cloud.js`.
- Assignment templates and demo identities: `src/data.js`.
- Planning, auto-assignment, workload, attention, reviews and reports: `src/engine.js`.
- Browser-only demo persistence: `src/store.js`.
- Database structure, RLS policies and server-side write rules: `supabase/migrations/202612080001_connected_mvp.sql`.
- Student-ID login email resolution: `supabase/functions/login-by-id/index.ts`.

## Workspace model

The UI uses a shared in-memory shape with `users`, `assignments`, `projects`, `tasks`, `progress`, `reviews`, `audit` and `sessionUserId`. In demo mode it is backed by localStorage. In connected mode it is rebuilt from Supabase queries and mutations are sent through RLS-protected table operations or checked Postgres functions.

## Important security boundary

Only the Supabase publishable key belongs in `src/supabase-client.js`. Secret keys must remain in Supabase's Edge Function environment. The migration must be applied before connected accounts are used. Teacher accounts are promoted manually after identity verification; public registration always creates Students.

## Deployment

GitHub Pages tests the repository-root source and deploys only `index.html`, `assets/` and `src/`. Database migrations and Edge Functions are deployed separately to Supabase.
