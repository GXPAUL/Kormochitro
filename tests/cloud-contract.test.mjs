import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/202612080001_connected_mvp.sql", import.meta.url), "utf8");
const client = await readFile(new URL("../src/supabase-client.js", import.meta.url), "utf8");
const cloud = await readFile(new URL("../src/cloud.js", import.meta.url), "utf8");
const loginFunction = await readFile(new URL("../supabase/functions/login-by-id/index.ts", import.meta.url), "utf8");

test("connected migration enables RLS on every application table", () => {
  for (const table of ["profiles", "assignments", "teams", "team_members", "tasks", "progress_updates", "reviews", "audit_log"]) {
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
  assert.match(migration, /alter table public\.join_lookup_limits enable row level security/i);
});

test("teacher role is not accepted from public registration metadata", () => {
  assert.match(migration, /default 'STUDENT'/i);
  assert.match(migration, /values \(new\.id, requested_login,[\s\S]*'STUDENT'\)/i);
  assert.match(migration, /Role changes require administrator approval/i);
});

test("team and task mutations are routed through checked database functions", () => {
  for (const rpc of [
    "create_team_and_join", "join_team_by_id", "create_task_plan", "rebalance_pending_plan",
    "release_pending_task", "add_team_task", "log_task_progress", "submit_task_for_review",
    "cast_task_review_vote", "teacher_override_task"
  ]) {
    assert.match(migration, new RegExp(`function public\\.${rpc}\\(`, "i"));
    assert.match(cloud, new RegExp(`rpc\\(\\"${rpc}\\"`));
  }
  assert.match(migration, /team_members_one_team_per_assignment unique \(assignment_id, user_id\)/i);
  assert.match(migration, /Only students can browse joinable teams/i);
  assert.match(migration, /p_decision is null or p_decision not in \('ACCEPT','RETURN'\)/i);
});

test("public browser config contains no secret or service-role key", () => {
  assert.match(client, /sb_publishable_/);
  assert.doesNotMatch(client, /sb_secret_|service_role/i);
});

test("student-ID login does not return an account email lookup result", () => {
  assert.match(loginFunction, /Invalid student ID\/email or password/);
  assert.match(loginFunction, /The resolved email stays inside the function/);
  assert.doesNotMatch(loginFunction, /console\.(log|error)\(.*password/i);
});


test("student-ID login surfaces the Edge Function response instead of a generic SDK error", () => {
  assert.match(cloud, /response = result\.error\.context/);
  assert.match(cloud, /response\.clone\(\)\.json\(\)/);
  assert.match(cloud, /response\?\.status === 401/);
  assert.match(cloud, /Student ID sign-in failed \(HTTP \$\{response\.status\}\)/);
});

test("student-ID login reads current named Supabase key dictionaries with legacy fallbacks", () => {
  assert.match(loginFunction, /SUPABASE_SECRET_KEYS/);
  assert.match(loginFunction, /SUPABASE_PUBLISHABLE_KEYS/);
  assert.match(loginFunction, /keys\.default/);
  assert.match(loginFunction, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(loginFunction, /SUPABASE_ANON_KEY/);
});
