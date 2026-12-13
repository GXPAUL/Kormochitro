import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/202612080001_connected_mvp.sql", import.meta.url), "utf8");
const rosterMigration = await readFile(new URL("../supabase/migrations/202612090001_roster_import.sql", import.meta.url), "utf8");
const reviewIntegrityMigration = await readFile(new URL("../supabase/migrations/20261209180055_core_review_integrity.sql", import.meta.url), "utf8");
const rlsHardeningMigration = await readFile(new URL("../supabase/migrations/20261209180703_rls_helper_isolation.sql", import.meta.url), "utf8");
const joinCodeMigration = await readFile(new URL("../supabase/migrations/20261209181057_assignment_join_code_gate.sql", import.meta.url), "utf8");
const submissionMigration = await readFile(new URL("../supabase/migrations/20261209192943_submission_storage.sql", import.meta.url), "utf8");
const mobileStorageMigration = await readFile(new URL("../supabase/migrations/20261211162009_mobile_storage_path_policies.sql", import.meta.url), "utf8");
const taskDistributionMigration = await readFile(new URL("../supabase/migrations/20261211173857_task_distribution.sql", import.meta.url), "utf8");
const flexibleTeamworkMigration = await readFile(new URL("../supabase/migrations/20261211180022_flexible_teamwork_system.sql", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
const client = await readFile(new URL("../src/supabase-client.js", import.meta.url), "utf8");
const cloud = await readFile(new URL("../src/cloud.js", import.meta.url), "utf8");
const loginFunction = await readFile(new URL("../supabase/functions/login-by-id/index.ts", import.meta.url), "utf8");
const javaSupabase = await readFile(new URL("../backend/src/main/java/com/kormochitro/service/SupabaseService.java", import.meta.url), "utf8");
const javaRoster = await readFile(new URL("../backend/src/main/java/com/kormochitro/service/RosterService.java", import.meta.url), "utf8");
const javaStorage = await readFile(new URL("../backend/src/main/java/com/kormochitro/controller/SubmissionStorageController.java", import.meta.url), "utf8");
const javaTaskActions = await readFile(new URL("../backend/src/main/java/com/kormochitro/service/TaskActionService.java", import.meta.url), "utf8");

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
    "release_pending_task", "add_team_task", "log_task_progress",
    "cast_task_review_vote", "teacher_override_task"
  ]) {
    assert.match(migration, new RegExp(`function public\\.${rpc}\\(`, "i"));
    assert.match(javaSupabase, new RegExp(`\\"${rpc}\\"`));
  }
  assert.match(submissionMigration, /function public\.submit_task_with_evidence\(/i);
  assert.match(javaSupabase, /"submit_task_with_evidence"/);
  assert.match(migration, /team_members_one_team_per_assignment unique \(assignment_id, user_id\)/i);
  assert.match(migration, /Only students can browse joinable teams/i);
  assert.match(migration, /p_decision is null or p_decision not in \('ACCEPT','RETURN'\)/i);
});


test("connected application data never bypasses the Java backend", () => {
  assert.doesNotMatch(cloud, /supabase\\.(from|rpc|storage|functions)\\s*\\(/);
  assert.match(cloud, /requireJavaApi/);
  assert.match(cloud, /callJavaApi\\("\\/api\\/workspace"/);
  assert.match(cloud, /callJavaApi\\("\\/api\\/tasks\\//);
  assert.match(cloud, /callJavaApi\\("\\/api\\/teacher\\/students\\//);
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


test("student-ID login is handled by Java and Supabase only stores the returned session", () => {
  assert.match(cloud, /callJavaApi\("\/api\/auth\/login", "POST"/);
  assert.match(cloud, /supabase\.auth\.setSession/);
  assert.doesNotMatch(cloud, /supabase\.functions\.invoke|signInWithPassword|login-by-id/);
});

test("student-ID login reads current named Supabase key dictionaries with legacy fallbacks", () => {
  assert.match(loginFunction, /SUPABASE_SECRET_KEYS/);
  assert.match(loginFunction, /SUPABASE_PUBLISHABLE_KEYS/);
  assert.match(loginFunction, /keys\.default/);
  assert.match(loginFunction, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(loginFunction, /SUPABASE_ANON_KEY/);
});


test("connected roster import is restricted to the assignment teacher", () => {
  assert.match(rosterMigration, /function public\.import_assignment_roster\(p_assignment_id uuid, p_rows jsonb\)/i);
  assert.match(rosterMigration, /role = 'TEACHER'/i);
  assert.match(rosterMigration, /teacher_id = auth\.uid\(\)/i);
  assert.match(rosterMigration, /lower\(login_id\) = lower\(trim\(v_row->>'student_id'\)\)/i);
  assert.match(rosterMigration, /lower\(trim\(v_profile\.email\)\) <> lower\(trim\(v_row->>'email'\)\)/i);
  assert.match(rosterMigration, /v_existing_members \+ v_new_members > v_assignment\.max_team_size/i);
  assert.match(rosterMigration, /on conflict \(assignment_id, user_id\) do nothing/i);
  assert.match(rosterMigration, /grant execute on function public\.import_assignment_roster\(uuid, jsonb\) to authenticated/i);
  assert.doesNotMatch(rosterMigration, /insert into auth\.users/i);
  assert.match(app, /id: "students", label: "Student records", render: renderTeacherStudents/);
  assert.match(app, /id: "presentation", label: "Progress", render: renderPresentation/);
  assert.match(app, /\["Assignments", "Monitor", "Reports", "Resources", "Notifications"\]/);
  assert.match(app, /\["My Work", "My Team", "Resources", "Notifications"\]/);
  assert.match(app, /view-student-record/);
  assert.doesNotMatch(app, /CSV roster import is still demo-only/);
});

test("connected roster client sends CSV to the Java roster API", async () => {
  assert.match(cloud, /export async function importCloudRoster/);
  assert.match(cloud, /\/api\/assignments\/" \+ encodeURIComponent\(assignmentId\) \+ "\/roster/);
  assert.match(javaRoster, /parseCsv/);
});

test("teacher inspection shows evidence and timestamped peer decisions without hour logging", () => {
  assert.ok(app.includes("const votes = taskVotes(s, task)"));
  assert.ok(app.includes("renderTaskSubmissions(s, task)"));
  assert.ok(app.includes("fmtDateTime(vote.createdAt)"));
  assert.ok(app.includes("vote.comment"));
  assert.doesNotMatch(app, /HOURS LOGGED|HOURS CONTRIBUTED|effort points|effort share/i);
});

test("students can see previous peer-review feedback and evidence when a task is returned", () => {
  assert.match(app, /const reviewHistory = taskVotes\(s, chosen\)/);
  assert.match(app, /Peer review feedback/);
  assert.match(app, /Changes requested/);
  assert.match(app, /const priorEvidence = \(s\.submissions \|\| \[\]\)\.some/);
  assert.match(app, /Submission history/);
  assert.match(app, /fmtDateTime\(v\.createdAt\)/);
});

test("core database workflow enforces author, reviewer and teacher boundaries", () => {
  const logProgress = migration.slice(migration.indexOf("create or replace function public.log_task_progress("), migration.indexOf("create or replace function public.submit_task_for_review("));
  const submit = migration.slice(migration.indexOf("create or replace function public.submit_task_for_review("), migration.indexOf("create or replace function public.cast_task_review_vote("));
  const vote = reviewIntegrityMigration.slice(reviewIntegrityMigration.indexOf("create or replace function public.cast_task_review_vote("), reviewIntegrityMigration.indexOf("create or replace function public.teacher_override_task("));
  const override = reviewIntegrityMigration.slice(reviewIntegrityMigration.indexOf("create or replace function public.teacher_override_task("));
  assert.match(logProgress, /v_task\.assignee_id is distinct from auth\.uid\(\)/);
  assert.match(logProgress, /v_task\.status not in \('PENDING','IN_PROGRESS'\)/);
  assert.match(submit, /v_task\.assignee_id is distinct from auth\.uid\(\)/);
  assert.match(submit, /public\.progress_updates where task_id=p_task_id/);
  assert.match(vote, /v_task\.assignee_id=auth\.uid\(\)/);
  assert.match(vote, /public\.team_members where team_id=v_task\.team_id and user_id=auth\.uid\(\)/);
  assert.match(vote, /p_decision <> 'ACCEPT'.*length\(trim\(coalesce\(p_comment,''\)\)\)=0/s);
  assert.match(vote, /v_required_accepts := \(v_members \/ 2\) \+ 1/);
  assert.match(vote, /v_accepts >= v_required_accepts/);
  assert.match(vote, /v_accepts \+ v_remaining < v_required_accepts/);
  assert.match(override, /a\.teacher_id=auth\.uid\(\)/);
  assert.match(override, /p\.role\s*=\s*'TEACHER'/);
  assert.match(override, /review_round < 1/);
  assert.match(override, /status not in \('IN_REVIEW','IN_PROGRESS'\)/);
  assert.match(override, /length\(trim\(coalesce\(p_note,''\)\)\)=0/);
  assert.match(migration, /unique \(task_id, round, reviewer_id\)/i);
});

test("teacher UI only offers overrides after a task has been submitted for review", () => {
  assert.ok(app.includes('task.reviewRound > 0 && ["IN_REVIEW", "IN_PROGRESS"].includes(task.status)'));
  assert.ok(app.includes("Awaiting first submission"));
  assert.ok(app.includes('data-form="override-task"'));
});


test("RLS helper functions are isolated from the public API", () => {
  assert.match(rlsHardeningMigration, /create schema if not exists private/i);
  for (const helper of ["can_view_profile", "is_team_member", "is_teacher_of_team"]) {
    assert.match(rlsHardeningMigration, new RegExp(`function private\\.${helper}\\(`));
    assert.match(rlsHardeningMigration, new RegExp(`function public\\.${helper}\\(uuid\\) from public, anon, authenticated`));
  }
  assert.match(rlsHardeningMigration, /function public\.is_assignment_teacher\(uuid\) from public, anon, authenticated/);
  assert.match(rlsHardeningMigration, /profiles_select_visible[\s\S]*private\.can_view_profile\(id\)/);
  assert.match(rlsHardeningMigration, /teams_select_related[\s\S]*private\.is_team_member\(id\)/);
  assert.match(rlsHardeningMigration, /grant execute on function private\.is_team_member\(uuid\) to authenticated/);
});

test("RLS policies use statement-scoped auth identity and foreign keys have covering indexes", () => {
  assert.match(rlsHardeningMigration, /teacher_id = \(select auth\.uid\(\)\)/);
  assert.match(rlsHardeningMigration, /id = \(select auth\.uid\(\)\)/);
  for (const index of [
    "audit_log_actor_id_idx", "audit_log_task_id_idx",
    "progress_updates_member_id_idx", "reviews_reviewer_id_idx",
    "team_members_team_assignment_fk_idx", "teams_created_by_idx"
  ]) {
    assert.match(rlsHardeningMigration, new RegExp(`create index if not exists ${index}`));
  }
});


test("assignment join code is verified server-side before listing, creating or joining a team", () => {
  assert.match(joinCodeMigration, /verified_assignment_id uuid references public\.assignments/);
  assert.match(joinCodeMigration, /verified_at timestamptz/);
  assert.match(joinCodeMigration, /Only students can look up assignment join codes/);
  for (const fn of ["list_joinable_teams", "create_team_and_join", "join_team_by_id"]) {
    const start = joinCodeMigration.indexOf(`create or replace function public.${fn}(`);
    assert.notEqual(start, -1, `${fn} function must be replaced`);
    const next = joinCodeMigration.indexOf("create or replace function public.", start + 1);
    const body = joinCodeMigration.slice(start, next === -1 ? undefined : next);
    assert.match(body, /verified_assignment_id/);
    assert.match(body, /verified_at >= now\(\) - interval '10 minutes'/);
  }
  assert.match(joinCodeMigration, /A failed\/new lookup invalidates any previous assignment proof/);
  assert.match(joinCodeMigration, /Too many assignment-code attempts/);
});

test("submissions do not require unverifiable hour logs and preserve every round", () => {
  const legacySubmit = submissionMigration.slice(
    submissionMigration.indexOf("create or replace function public.submit_task_for_review("),
    submissionMigration.indexOf("create or replace function public.submit_task_with_evidence(")
  );
  const directSubmit = submissionMigration.slice(
    submissionMigration.indexOf("create or replace function public.submit_task_with_evidence(")
  );
  assert.doesNotMatch(legacySubmit, /public\.progress_updates/);
  assert.doesNotMatch(directSubmit, /public\.progress_updates/);
  assert.match(submissionMigration, /create table if not exists public\.task_submissions/);
  assert.match(submissionMigration, /unique \(task_id, round\)/i);
  assert.match(submissionMigration, /on conflict \(task_id, round\) do nothing/i);
  assert.match(submissionMigration, /task_submissions_select_related[\s\S]*private\.is_team_member[\s\S]*private\.is_teacher_of_team/);
  assert.match(submissionMigration, /bucket_id = 'task-submissions'/);
  assert.match(submissionMigration, /sub\.submitted_by::text = \(storage\.foldername\(name\)\)\[4\]/);
  assert.match(submissionMigration, /t\.assignee_id = \(select auth\.uid\(\)\)/);
  assert.match(submissionMigration, /grant execute on function public\.submit_task_with_evidence\([\s\S]*to authenticated/i);
});

test("student submission UI accepts common documents or a web link without a progress form", () => {
  assert.match(app, /name="file" type="file" data-file-input/);
  assert.doesNotMatch(app, /name="file" type="file" accept=/);
  assert.match(app, /data-file-status/);
  assert.match(app, /header says CONNECTED/);
  assert.match(app, /name="webUrl" type="url"/);
  assert.match(app, /name="note" rows="2" maxlength="2000"/);
  assert.match(app, /Submit a revised version/);
  assert.match(app, /function renderTaskSubmissions/);
  assert.doesNotMatch(app, /data-form="log-progress"/);
  assert.match(cloud, /\/api\/submissions\/upload/);
  assert.match(cloud, /\/submission/);
  assert.match(javaStorage, /file.getSize\(\) > 20 \* 1024 \* 1024/);
  assert.match(javaStorage, /fileTypes.get\(extension\)/);
  assert.match(javaTaskActions, /isSubmissionMimeType/);
  assert.doesNotMatch(cloud, /supabase\.storage/);
});

test("mobile Storage policies qualify the object path instead of the team's name", () => {
  assert.match(mobileStorageMigration, /storage\.foldername\(storage\.objects\.name\)/);
  assert.match(mobileStorageMigration, /where sub\.storage_path = storage\.objects\.name/);
  assert.match(mobileStorageMigration, /sub\.submitted_by::text = \(storage\.foldername\(storage\.objects\.name\)\)\[4\]/);
  assert.doesNotMatch(mobileStorageMigration, /storage\.foldername\(tm\.name\)/);
});

test("returning from the native file picker never redraws an open submission form", () => {
  const focusHandler = app.slice(app.indexOf('window.addEventListener("focus"'));
  assert.match(focusHandler, /if \(document\.querySelector\('form\[data-form="submit-task"\]'\)\) return/);
  assert.doesNotMatch(focusHandler, /selectedFileInput/);
  assert.match(focusHandler, /await refreshConnectedWorkspace\(\); render\(\)/);
});

test("submission UI explains that selecting a file attaches it until submit is pressed", () => {
  assert.match(app, /Choose a file, then press Submit for review to upload it/);
  assert.match(app, /ready when you press Submit for review/);
});


test("task reassignment keeps its team-lead and active-task boundaries and audit trail", () => {
  const start = taskDistributionMigration.indexOf("create or replace function public.reassign_team_task(");
  const body = taskDistributionMigration.slice(start);
  assert.notEqual(start, -1);
  assert.match(body, /v_team_lead is distinct from auth\.uid\(\)/i);
  assert.match(body, /v_task\.status not in \('PENDING','IN_PROGRESS'\)/i);
  assert.match(body, /where m\.team_id = v_task\.team_id and m\.user_id = p_new_assignee_id/i);
  assert.match(body, /action, note[\s\S]*'TASK_REASSIGNED'/i);
  const update = body.slice(body.indexOf("update public.tasks"), body.indexOf("insert into public.audit_log"));
  assert.match(update, /set assignee_id = p_new_assignee_id,[\s\S]*assign_reason = v_reason/i);
  assert.doesNotMatch(update, /status\s*=|evidence\s*=|review_round\s*=/i);
  assert.match(body, /revoke all on function public\.reassign_team_task\(uuid,uuid,text\) from public, anon/i);
  assert.match(body, /grant execute on function public\.reassign_team_task\(uuid,uuid,text\) to authenticated/i);
  assert.match(cloud, /export async function reassignCloudTask[\\s\\S]*\\/api\\/tasks\\//);
  assert.match(app, /await reassignCloudTask\(task\.id, newOwner, reason\)/);
});


test("flexible task creation supports course-specific work, optional owners and expected outcomes", () => {
  assert.match(flexibleTeamworkMigration, /add column if not exists expected_result text/i);
  assert.match(flexibleTeamworkMigration, /create or replace function public\.create_flexible_team_task\(p_team_id uuid, p_task jsonb\)/i);
  assert.match(flexibleTeamworkMigration, /Only the team lead can create team tasks/i);
  assert.match(flexibleTeamworkMigration, /v_assignee := nullif\(p_task->>'assignee_id',''\)::uuid/i);
  assert.match(flexibleTeamworkMigration, /case when v_assignee is null then 'Unassigned by team lead'/i);
  assert.match(flexibleTeamworkMigration, /grant execute on function public\.create_flexible_team_task\(uuid,jsonb\) to authenticated/i);
  assert.match(cloud, /export async function createCloudFlexibleTask[\\s\\S]*\\/tasks\\/flexible/);
  assert.match(app, /data-form="create-team-task"/);
  assert.match(app, /expectedResult/);
  assert.match(app, /Leave unassigned/);
  assert.doesNotMatch(app, /createCloudTaskParts|buildTaskParts|TASK_PRESETS/);
});

test("handover requests are owner-initiated and only team leads can transfer active work", () => {
  const requestStart = flexibleTeamworkMigration.indexOf("create or replace function public.request_task_handover(");
  const resolveStart = flexibleTeamworkMigration.indexOf("create or replace function public.resolve_task_handover(");
  const requestBody = flexibleTeamworkMigration.slice(requestStart, resolveStart);
  const resolveBody = flexibleTeamworkMigration.slice(resolveStart);
  assert.notEqual(requestStart, -1);
  assert.notEqual(resolveStart, -1);
  assert.match(requestBody, /v_task\.assignee_id is distinct from auth\.uid\(\)/i);
  assert.match(requestBody, /v_task\.status not in \('PENDING','IN_PROGRESS'\)/i);
  assert.match(requestBody, /HANDOVER_REQUESTED/i);
  assert.match(resolveBody, /tm\.created_by=auth\.uid\(\)/i);
  assert.match(resolveBody, /m\.team_id=v_task\.team_id and m\.user_id=p_new_assignee_id/i);
  const taskUpdate = resolveBody.slice(resolveBody.indexOf("update public.tasks"), resolveBody.indexOf("update public.task_handover_requests"));
  assert.match(taskUpdate, /set assignee_id=p_new_assignee_id,[\s\S]*assign_reason=/i);
  assert.doesNotMatch(taskUpdate, /status\s*=|evidence\s*=|review_round\s*=/i);
  assert.match(resolveBody, /HANDOVER_RESOLVED/i);
  assert.match(cloud, /export async function requestCloudHandover/);
  assert.match(cloud, /export async function resolveCloudHandover/);
  assert.match(app, /data-form="request-handover"/);
  assert.match(app, /data-form="resolve-handover"/);
});

test("notifications are persistent, recipient-scoped, event-driven and realtime-enabled", () => {
  assert.match(flexibleTeamworkMigration, /create table if not exists public\.notifications/i);
  assert.match(flexibleTeamworkMigration, /notifications_select_own[\s\S]*recipient_id = \(select auth\.uid\(\)\)/i);
  assert.match(flexibleTeamworkMigration, /notifications_update_own[\s\S]*recipient_id = \(select auth\.uid\(\)\)/i);
  assert.match(flexibleTeamworkMigration, /notify_task_events/);
  assert.match(flexibleTeamworkMigration, /notify_review_events/);
  assert.match(flexibleTeamworkMigration, /notify_handover_request/);
  assert.match(flexibleTeamworkMigration, /alter publication supabase_realtime add table public\.notifications/i);
  assert.match(cloud, /\\/api\\/notifications\\/read-all/);
  assert.match(cloud, /markCloudNotificationRead/);
  assert.match(app, /function renderNotifications/);
  assert.match(app, /function syncNotificationSubscription/);
  assert.match(app, /postgres_changes/);
});

test("accepted task submissions are surfaced as shared team resources", () => {
  assert.match(app, /function renderResources/);
  assert.match(app, /task\.status === "COMPLETED"/);
  assert.match(app, /entry\.round === task\.reviewRound/);
  assert.match(app, /Team resources/);
  assert.match(app, /Resources/);
});
