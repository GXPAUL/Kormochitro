# Deployment

## Frontend — GitHub Pages

The app is a static frontend. GitHub Pages deploys the repository's root files with the existing Pages workflow. Supabase does not deploy automatically with the Pages workflow.

## Backend — Supabase

Follow `SUPABASE_SETUP.md` to apply the SQL migration, configure Auth redirect URLs, deploy the `login-by-id` Edge Function and approve the teacher account. Keep the existing v0.1 site available until the connected setup has passed the two-student/one-teacher smoke test.

The only key used by the public browser app is the Supabase publishable key in `src/supabase-client.js`. Secret/service-role keys must remain in Supabase's server-side Edge Function secrets.
