import { supabase } from "./supabase-client.js";

function unwrap(result) {
  if (result.error) throw new Error(result.error.message || "Supabase request failed.");
  return result.data;
}

function mapProfile(row) {
  return {
    id: row.id,
    loginId: row.login_id,
    name: row.full_name,
    email: row.email,
    role: row.role
  };
}

function mapAssignment(row) {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    title: row.title,
    courseName: row.course_name || "",
    description: row.description || "",
    templateKey: row.template_key,
    startDate: row.start_date,
    deadline: row.deadline,
    maxTeamSize: row.max_team_size,
    joinCode: row.join_code,
    createdAt: row.created_at
  };
}

function mapTeam(row, memberships) {
  const members = memberships.filter(m => m.team_id === row.id);
  const skills = {};
  for (const member of members) skills[member.user_id] = member.skills || [];
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    name: row.name,
    topic: row.topic,
    createdBy: row.created_by,
    memberIds: members.map(m => m.user_id),
    skills
  };
}

function mapTask(row) {
  return {
    id: row.id,
    projectId: row.team_id,
    title: row.title,
    description: row.description || "",
    taskType: row.task_type,
    effortPoints: row.effort_points,
    deadline: row.deadline,
    assigneeId: row.assignee_id,
    status: row.status,
    reviewRound: row.review_round,
    assignReason: row.assign_reason || "",
    submittedAt: row.submitted_at,
    completedAt: row.completed_at,
    evidence: row.evidence || "",
    createdAt: row.created_at,
    priority: "MEDIUM"
  };
}

export async function loadCloudWorkspace(authUser) {
  const [profile, profiles, assignments, teams, members, tasks, progress, reviews, audit] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", authUser.id).single(),
    supabase.from("profiles").select("*"),
    supabase.from("assignments").select("*"),
    supabase.from("teams").select("*"),
    supabase.from("team_members").select("*"),
    supabase.from("tasks").select("*"),
    supabase.from("progress_updates").select("*"),
    supabase.from("reviews").select("*"),
    supabase.from("audit_log").select("*")
  ]);

  const profileRow = unwrap(profile);
  const allProfiles = unwrap(profiles) || [];
  const teamRows = unwrap(teams) || [];
  const memberRows = unwrap(members) || [];
  const taskRows = unwrap(tasks) || [];

  return {
    sessionUserId: authUser.id,
    users: allProfiles.map(mapProfile),
    assignments: (unwrap(assignments) || []).map(mapAssignment),
    projects: teamRows.map(row => mapTeam(row, memberRows)),
    tasks: taskRows.map(mapTask),
    progress: (unwrap(progress) || []).map(row => ({
      id: row.id,
      taskId: row.task_id,
      memberId: row.member_id,
      hours: Number(row.hours),
      note: row.note,
      createdAt: row.created_at
    })),
    reviews: (unwrap(reviews) || []).map(row => ({
      id: row.id,
      taskId: row.task_id,
      round: row.round,
      reviewerId: row.reviewer_id,
      decision: row.decision,
      comment: row.comment || "",
      createdAt: row.created_at
    })),
    audit: (unwrap(audit) || []).map(row => ({
      id: row.id,
      projectId: row.team_id,
      taskId: row.task_id,
      actorId: row.actor_id,
      action: row.action,
      note: row.note || "",
      createdAt: row.created_at
    })),
    connected: true,
    profile: mapProfile(profileRow)
  };
}

export async function signInWithLoginId(loginId, password) {
  const identifier = String(loginId || "").trim();
  if (identifier.includes("@")) {
    const result = await supabase.auth.signInWithPassword({ email: identifier, password });
    if (result.error) throw new Error("Invalid student ID/email or password.");
    return result.data.user;
  }
  const result = await supabase.functions.invoke("login-by-id", {
    body: { loginId: identifier, password }
  });
  if (result.error) {
    const response = result.error.context;
    let serverMessage = "";
    if (response && typeof response.clone === "function") {
      try {
        const payload = await response.clone().json();
        serverMessage = payload?.error || payload?.message || payload?.msg || "";
      } catch {
        // Some Edge Function failures return a non-JSON response.
      }
    }
    if (serverMessage) throw new Error(serverMessage);
    if (response?.status === 401) {
      throw new Error("Invalid Student ID or password. Check the credentials and confirm the account's email address before signing in.");
    }
    if (response?.status) {
      throw new Error(`Student ID sign-in failed (HTTP ${response.status}). Check the login-by-id Edge Function logs in Supabase.`);
    }
    throw new Error(result.error.message || "Student ID sign-in failed. Check the login-by-id Edge Function logs in Supabase.");
  }
  const session = result.data;
  if (!session?.access_token || !session?.refresh_token) throw new Error(session?.error || "Login failed.");
  const saved = await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token
  });
  if (saved.error) throw new Error(saved.error.message);
  return saved.data.user;
}

export async function registerStudent({ loginId, name, email, password }) {
  const result = await supabase.auth.signUp({
    email: String(email).trim().toLowerCase(),
    password,
    options: { data: { login_id: String(loginId).trim().toLowerCase(), full_name: String(name).trim() } }
  });
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function signOutCloud() {
  const result = await supabase.auth.signOut();
  if (result.error) throw new Error(result.error.message);
}

export async function getExistingSession() {
  const result = await supabase.auth.getSession();
  if (result.error) throw new Error(result.error.message);
  return result.data.session;
}

export async function createCloudAssignment(user, input) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let tail = "";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  for (const byte of bytes) tail += alphabet[byte % alphabet.length];
  const payload = {
    teacher_id: user.id,
    title: String(input.title).trim(),
    course_name: String(input.courseName || "").trim(),
    description: String(input.description || "").trim(),
    template_key: input.templateKey,
    start_date: input.startDate,
    deadline: input.deadline,
    max_team_size: Number(input.maxTeamSize),
    join_code: `KRM-${tail}`
  };
  const result = await supabase.from("assignments").insert(payload).select("*").single();
  return mapAssignment(unwrap(result));
}

export async function lookupCloudAssignment(code) {
  const assignmentRows = unwrap(await supabase.rpc("lookup_assignment_by_code", { p_join_code: code }));
  if (!assignmentRows?.length) throw new Error("No assignment found for that join code.");
  const assignment = mapAssignment(assignmentRows[0]);
  const teamRows = unwrap(await supabase.rpc("list_joinable_teams", { p_assignment_id: assignment.id })) || [];
  return {
    assignment,
    teams: teamRows.map(row => ({
      id: row.id,
      assignmentId: assignment.id,
      name: row.name,
      topic: row.topic,
      memberIds: [],
      memberCount: Number(row.member_count),
      capacity: Number(row.capacity),
      skills: {}
    }))
  };
}

export async function createCloudTeam(assignmentId, name, topic) {
  return unwrap(await supabase.rpc("create_team_and_join", {
    p_assignment_id: assignmentId,
    p_name: String(name).trim(),
    p_topic: String(topic).trim()
  }));
}

export async function joinCloudTeam(teamId) {
  return unwrap(await supabase.rpc("join_team_by_id", { p_team_id: teamId }));
}

export async function saveCloudSkills(teamId, userId, skills) {
  const result = await supabase.from("team_members").update({ skills }).eq("team_id", teamId).eq("user_id", userId);
  unwrap(result);
}

const taskPayload = task => ({
  title: task.title,
  description: task.description || "",
  task_type: task.taskType,
  effort_points: Number(task.effortPoints),
  deadline: task.deadline,
  assignee_id: task.assigneeId,
  assign_reason: task.assignReason || ""
});

export async function createCloudTaskPlan(teamId, tasks) {
  return unwrap(await supabase.rpc("create_task_plan", {
    p_team_id: teamId,
    p_tasks: tasks.map(taskPayload)
  }));
}

export async function rebalanceCloudPlan(teamId, tasks) {
  return unwrap(await supabase.rpc("rebalance_pending_plan", {
    p_team_id: teamId,
    p_tasks: tasks.map(task => ({ id: task.id, assignee_id: task.assigneeId, assign_reason: task.assignReason || "" }))
  }));
}

export async function releaseCloudTask(taskId, newAssigneeId, reason) {
  return unwrap(await supabase.rpc("release_pending_task", {
    p_task_id: taskId,
    p_new_assignee_id: newAssigneeId,
    p_assign_reason: reason
  }));
}

export async function addCloudTask(teamId, task) {
  return unwrap(await supabase.rpc("add_team_task", {
    p_team_id: teamId,
    p_task: taskPayload(task)
  }));
}

export async function logCloudProgress(taskId, hours, note) {
  return unwrap(await supabase.rpc("log_task_progress", {
    p_task_id: taskId,
    p_hours: Number(hours),
    p_note: String(note).trim()
  }));
}

export async function submitCloudTask(taskId, evidence) {
  return unwrap(await supabase.rpc("submit_task_for_review", {
    p_task_id: taskId,
    p_evidence: String(evidence).trim()
  }));
}

export async function castCloudVote(taskId, decision, comment) {
  return unwrap(await supabase.rpc("cast_task_review_vote", {
    p_task_id: taskId,
    p_decision: decision,
    p_comment: String(comment || "").trim()
  }));
}

export async function teacherCloudDecision(taskId, decision, note) {
  return unwrap(await supabase.rpc("teacher_override_task", {
    p_task_id: taskId,
    p_decision: decision,
    p_note: String(note).trim()
  }));
}


export async function importCloudRoster(assignmentId, students) {
  const rows = students.map(student => ({
    student_id: student.studentId,
    name: student.name,
    email: student.email,
    team: student.team,
    topic: student.topic
  }));
  return unwrap(await supabase.rpc("import_assignment_roster", {
    p_assignment_id: assignmentId,
    p_rows: rows
  }));
}
