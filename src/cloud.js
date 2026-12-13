import { supabase } from "./supabase-client.js";
import { parseRosterCsv } from "./roster.js";
import { assignmentTypeFor } from "./data.js";

let JAVA_API_URL = String(import.meta.env.VITE_JAVA_API_URL || "");

while (JAVA_API_URL.endsWith("/")) {
  JAVA_API_URL = JAVA_API_URL.substring(0, JAVA_API_URL.length - 1);
}

async function callJavaApi(path, method = "GET", body = null, authenticated = true) {
  const headers = { "Accept": "application/json" };

  if (authenticated) {
    const session = unwrap(await supabase.auth.getSession()).session;

    if (!session?.access_token) {
      throw new Error("Your session expired. Please sign in again.");
    }

    headers["Authorization"] = "Bearer " + session.access_token;
  }

  const options = { method, headers };

  if (body !== null) {
    if (body instanceof FormData) {
      options.body = body;
    } else {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
  }

  const response = await fetch(JAVA_API_URL + path, options);

  let result = {};
  const responseText = await response.text();

  if (responseText) {
    try {
      result = JSON.parse(responseText);
    } catch {
      result = {};
    }
  }

  if (!response.ok) {
    throw new Error(result.error || "Java backend request failed (HTTP " + response.status + ").");
  }

  return result;
}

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
    assignmentType: assignmentTypeFor({ assignmentType: row.assignment_type, templateKey: row.template_key }),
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
    expectedResult: row.expected_result || "",
    effortPoints: row.effort_points,
    workloadPoints: row.workload_points ?? 10,
    parentTaskId: row.parent_task_id || null,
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
  if (JAVA_API_URL) {
    return callJavaApi("/api/workspace");
  }

  const [profile, profiles, assignments, teams, members, tasks, progress, submissions, reviews, audit, notifications, handoverRequests, distributions, distributionParents] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", authUser.id).single(),
    supabase.from("profiles").select("*"),
    supabase.from("assignments").select("*"),
    supabase.from("teams").select("*"),
    supabase.from("team_members").select("*"),
    supabase.from("tasks").select("*"),
    supabase.from("progress_updates").select("*"),
    supabase.from("task_submissions").select("*").order("created_at", { ascending: true }),
    supabase.from("reviews").select("*"),
    supabase.from("audit_log").select("*"),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("task_handover_requests").select("*").order("created_at", { ascending: false }),
    supabase.from("task_distribution_allocations").select("*"),
    supabase.from("task_distribution_parent_tasks").select("*").order("display_order", { ascending: true })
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
    taskDistributions: (unwrap(distributions) || []).map(row => ({ id: row.id, teamId: row.team_id, templateKey: row.template_key, teamSize: row.team_size, generatedBy: row.generated_by, createdAt: row.created_at })),
    taskDistributionParents: (unwrap(distributionParents) || []).map(row => ({ id: row.id, allocationId: row.allocation_id, teamId: row.team_id, parentCode: row.parent_code, title: row.title, assigneeId: row.assignee_id, displayOrder: row.display_order, createdAt: row.created_at })),
    progress: (unwrap(progress) || []).map(row => ({
      id: row.id,
      taskId: row.task_id,
      memberId: row.member_id,
      hours: Number(row.hours),
      note: row.note,
      createdAt: row.created_at
    })),
    submissions: await Promise.all((unwrap(submissions) || []).map(async row => {
      let signedUrl = null;
      if (row.storage_path) {
        const signed = await supabase.storage.from("task-submissions").createSignedUrl(row.storage_path, 3600);
        signedUrl = signed.error ? null : signed.data?.signedUrl || null;
      }
      return {
        id: row.id,
        taskId: row.task_id,
        round: row.round,
        submittedBy: row.submitted_by,
        storagePath: row.storage_path,
        fileName: row.file_name,
        mimeType: row.mime_type,
        signedUrl,
        externalUrl: row.external_url,
        legacyReference: row.legacy_reference,
        note: row.note || "",
        createdAt: row.created_at
      };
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
    notifications: (unwrap(notifications) || []).map(row => ({
      id: row.id, recipientId: row.recipient_id, teamId: row.team_id, taskId: row.task_id,
      title: row.title, body: row.body || "", targetPage: row.target_page || "My Work",
      readAt: row.read_at, createdAt: row.created_at
    })),
    handoverRequests: (unwrap(handoverRequests) || []).map(row => ({
      id: row.id, taskId: row.task_id, requestedBy: row.requested_by, reason: row.reason,
      status: row.status, resolvedBy: row.resolved_by, resolvedTo: row.resolved_to,
      resolutionNote: row.resolution_note || "", resolvedAt: row.resolved_at, createdAt: row.created_at
    })),
    connected: true,
    profile: mapProfile(profileRow)
  };
}

export async function signInWithLoginId(loginId, password) {
  const identifier = String(loginId || "").trim();

  if (JAVA_API_URL) {
    const session = await callJavaApi("/api/auth/login", "POST", {
      loginId: identifier,
      password
    }, false);

    if (!session?.access_token || !session?.refresh_token) {
      throw new Error(session?.error || "Login failed.");
    }

    const saved = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token
    });

    if (saved.error) throw new Error(saved.error.message);
    return saved.data.user;
  }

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
  if (JAVA_API_URL) {
    const result = await callJavaApi("/api/auth/register", "POST", {
      loginId,
      name,
      email,
      password
    }, false);

    if (result?.access_token && result?.refresh_token) {
      const saved = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token
      });

      if (saved.error) throw new Error(saved.error.message);

      return {
        user: saved.data.user,
        session: saved.data.session
      };
    }

    return {
      user: result.user || null,
      session: null
    };
  }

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
  const maxTeamSize = Number(input.maxTeamSize);
  if (![3, 4, 5].includes(maxTeamSize)) throw new Error("Team size must be 3, 4 or 5 students.");
  const assignmentType = assignmentTypeFor(input);
  const payload = {
    teacher_id: user.id,
    title: String(input.title).trim(),
    course_name: String(input.courseName || "").trim(),
    description: String(input.description || "").trim(),
    template_key: "GENERAL",
    assignment_type: assignmentType,
    start_date: input.startDate,
    deadline: input.deadline,
    max_team_size: maxTeamSize
  };

  if (JAVA_API_URL) {
    return mapAssignment(await callJavaApi("/api/assignments", "POST", payload));
  }

  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let tail = "";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  for (const byte of bytes) tail += alphabet[byte % alphabet.length];
  payload.join_code = `KRM-${tail}`;

  const result = await supabase.from("assignments").insert(payload).select("*").single();
  return mapAssignment(unwrap(result));
}

export async function lookupCloudAssignment(code) {
  let assignmentRows;
  let teamRows = [];

  if (JAVA_API_URL) {
    const result = await callJavaApi("/api/assignments/lookup", "POST", { joinCode: code });
    assignmentRows = result.assignment ? [result.assignment] : [];
    teamRows = result.teams || [];
  } else {
    assignmentRows = unwrap(await supabase.rpc("lookup_assignment_by_code", { p_join_code: code }));
    if (assignmentRows?.length) {
      teamRows = unwrap(await supabase.rpc("list_joinable_teams", {
        p_assignment_id: assignmentRows[0].id
      })) || [];
    }
  }

  if (!assignmentRows?.length) throw new Error("No assignment found for that join code.");

  const assignment = mapAssignment(assignmentRows[0]);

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
  const cleanName = String(name).trim();
  const cleanTopic = String(topic).trim();

  if (JAVA_API_URL) {
    return callJavaApi("/api/assignments/" + encodeURIComponent(assignmentId) + "/teams", "POST", {
      name: cleanName,
      topic: cleanTopic
    });
  }

  return unwrap(await supabase.rpc("create_team_and_join", {
    p_assignment_id: assignmentId,
    p_name: cleanName,
    p_topic: cleanTopic
  }));
}

export async function joinCloudTeam(teamId) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/join", "POST");
  }

  return unwrap(await supabase.rpc("join_team_by_id", { p_team_id: teamId }));
}

export async function saveCloudSkills(teamId, userId, skills) {
  if (JAVA_API_URL) {
    return callJavaApi(
      "/api/teams/" + encodeURIComponent(teamId) + "/members/" + encodeURIComponent(userId) + "/skills",
      "PATCH",
      { skills }
    );
  }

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
  const rows = tasks.map(taskPayload);

  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/tasks/plan", "POST", {
      tasks: rows
    });
  }

  return unwrap(await supabase.rpc("create_task_plan", {
    p_team_id: teamId,
    p_tasks: rows
  }));
}

export async function rebalanceCloudPlan(teamId, tasks) {
  const rows = tasks.map(task => ({
    id: task.id,
    assignee_id: task.assigneeId,
    assign_reason: task.assignReason || ""
  }));

  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/tasks/plan", "PATCH", {
      tasks: rows
    });
  }

  return unwrap(await supabase.rpc("rebalance_pending_plan", {
    p_team_id: teamId,
    p_tasks: rows
  }));
}

export async function releaseCloudTask(taskId, newAssigneeId, reason) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/release", "PATCH", {
      newAssigneeId,
      reason: String(reason || "").trim()
    });
  }

  return unwrap(await supabase.rpc("release_pending_task", {
    p_task_id: taskId,
    p_new_assignee_id: newAssigneeId,
    p_assign_reason: reason
  }));
}

export async function addCloudTask(teamId, task) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/tasks", "POST", taskPayload(task));
  }

  return unwrap(await supabase.rpc("add_team_task", {
    p_team_id: teamId,
    p_task: taskPayload(task)
  }));
}


export async function createCloudTaskParts(teamId, tasks) {
  const rows = tasks.map(taskPayload);

  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/tasks/parts", "POST", {
      tasks: rows
    });
  }

  return unwrap(await supabase.rpc("add_team_task_parts", {
    p_team_id: teamId,
    p_tasks: rows
  }));
}

export async function reassignCloudTask(taskId, newAssigneeId, reason) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/reassign", "PATCH", {
      newAssigneeId,
      reason: String(reason || "").trim()
    });
  }

  return unwrap(await supabase.rpc("reassign_team_task", {
    p_task_id: taskId,
    p_new_assignee_id: newAssigneeId,
    p_reason: reason || "Team lead reassigned the task."
  }));
}

export async function createCloudFlexibleTask(teamId, task) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/tasks/flexible", "POST", {
      title: String(task.title || "").trim(),
      description: String(task.description || "").trim(),
      expectedResult: String(task.expectedResult || "").trim(),
      taskType: task.taskType || "OTHER",
      deadline: task.deadline,
      assigneeId: task.assigneeId || null
    });
  }

  return unwrap(await supabase.rpc("create_flexible_team_task", {
    p_team_id: teamId,
    p_task: {
      title: String(task.title || "").trim(),
      description: String(task.description || "").trim(),
      expected_result: String(task.expectedResult || "").trim(),
      task_type: task.taskType || "OTHER",
      deadline: task.deadline,
      assignee_id: task.assigneeId || null
    }
  }));
}

export async function requestCloudHandover(taskId, reason) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/handover", "POST", {
      reason: String(reason || "").trim()
    });
  }

  return unwrap(await supabase.rpc("request_task_handover", {
    p_task_id: taskId,
    p_reason: String(reason || "").trim()
  }));
}

export async function resolveCloudHandover(requestId, newAssigneeId, note) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/handovers/" + encodeURIComponent(requestId) + "/resolve", "POST", {
      newAssigneeId,
      resolutionNote: String(note || "").trim()
    });
  }

  return unwrap(await supabase.rpc("resolve_task_handover", {
    p_request_id: requestId,
    p_new_assignee_id: newAssigneeId,
    p_resolution_note: String(note || "").trim()
  }));
}

export async function markCloudNotificationRead(notificationId) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/notifications/" + encodeURIComponent(notificationId) + "/read", "PATCH");
  }

  return unwrap(await supabase.from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId));
}

export async function markAllCloudNotificationsRead() {
  if (JAVA_API_URL) {
    return callJavaApi("/api/notifications/read-all", "PATCH");
  }

  const session = unwrap(await supabase.auth.getSession()).session;

  if (!session?.user?.id) {
    throw new Error("Please sign in again before updating notifications.");
  }

  return unwrap(await supabase.from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", session.user.id)
    .is("read_at", null));
}

export async function logCloudProgress(taskId, hours, note) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/progress", "POST", {
      hours: Number(hours),
      note: String(note).trim()
    });
  }

  return unwrap(await supabase.rpc("log_task_progress", {
    p_task_id: taskId,
    p_hours: Number(hours),
    p_note: String(note).trim()
  }));
}

const SUBMISSION_BUCKET = "task-submissions";
const FILE_TYPES = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  odp: "application/vnd.oasis.opendocument.presentation"
};
const MAX_SUBMISSION_BYTES = 20 * 1024 * 1024;

export async function submitCloudTask(task, project, { file = null, externalUrl = "", note = "" } = {}) {
  const link = String(externalUrl || "").trim();
  const submissionNote = String(note || "").trim();

  // The Java backend owns these checks in connected mode.
  // Keep the browser checks only for the local Supabase fallback.
  if (!JAVA_API_URL) {
    if (!file && !link) throw new Error("Choose a document or add a web link before submitting.");
    if (link) {
      let parsed;
      try { parsed = new URL(link); } catch { throw new Error("Enter a valid web link."); }
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Web links must begin with http:// or https://.");
      if (link.length > 2048) throw new Error("The web link is too long.");
    }
    if (submissionNote.length > 2000) throw new Error("Submission note must be 2,000 characters or fewer.");
  }

  let storagePath = null;
  let fileName = null;
  let mimeType = null;

  if (file) {
    fileName = String(file.name || "").trim();
    const extension = fileName.split(".").pop()?.toLowerCase();

    if (JAVA_API_URL) {
      const uploadData = new FormData();
      uploadData.append("assignmentId", project.assignmentId);
      uploadData.append("teamId", project.id);
      uploadData.append("taskId", task.id);
      uploadData.append("file", file, fileName);

      const upload = await callJavaApi("/api/submissions/upload", "POST", uploadData);
      storagePath = upload.storagePath;
      fileName = upload.fileName;
      mimeType = upload.mimeType;
    } else {
      if (file.size <= 0 || file.size > MAX_SUBMISSION_BYTES) throw new Error("Choose a file no larger than 20 MB.");
      mimeType = FILE_TYPES[extension];
      if (!mimeType) throw new Error("Supported files: PDF, DOC/DOCX, PPT/PPTX, ODT and ODP.");

      // Mobile document providers can report an empty or generic MIME type.
      // Validate the supported extension, then send the matching bucket MIME type.
      const sessionResult = await supabase.auth.getSession();
      const session = unwrap(sessionResult).session;
      if (!session?.user?.id) throw new Error("Your session expired. Please sign in again.");
      const uniqueName = `${crypto.randomUUID()}.${extension}`;
      storagePath = `${project.assignmentId}/${project.id}/${task.id}/${session.user.id}/${uniqueName}`;
      const upload = await supabase.storage.from(SUBMISSION_BUCKET).upload(storagePath, file, {
        cacheControl: "3600",
        contentType: mimeType,
        upsert: false
      });
      unwrap(upload);
    }
  }

  try {
    const parameters = {
      p_task_id: task.id,
      p_storage_path: storagePath,
      p_file_name: fileName,
      p_mime_type: mimeType,
      p_external_url: link || null,
      p_note: submissionNote
    };

    if (JAVA_API_URL) {
      return await callJavaApi("/api/tasks/" + encodeURIComponent(task.id) + "/submission", "POST", {
        storagePath,
        fileName,
        mimeType,
        externalUrl: link || null,
        note: submissionNote
      });
    }

    return unwrap(await supabase.rpc("submit_task_with_evidence", parameters));
  } catch (error) {
    if (storagePath) {
      if (JAVA_API_URL) {
        try {
          await callJavaApi("/api/submissions/upload", "DELETE", { storagePath });
        } catch (cleanupError) {
          console.warn("Could not remove an unsubmitted evidence file:", cleanupError.message);
        }
      } else {
        const cleanup = await supabase.storage.from(SUBMISSION_BUCKET).remove([storagePath]);
        if (cleanup.error) console.warn("Could not remove an unsubmitted evidence file:", cleanup.error.message);
      }
    }
    throw error;
  }
}

export async function castCloudVote(taskId, decision, comment) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/review", "POST", {
      decision,
      comment: String(comment || "").trim()
    });
  }

  return unwrap(await supabase.rpc("cast_task_review_vote", {
    p_task_id: taskId,
    p_decision: decision,
    p_comment: String(comment || "").trim()
  }));
}

export async function teacherCloudDecision(taskId, decision, note) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/teacher-decision", "POST", {
      decision,
      note: String(note || "").trim()
    });
  }

  return unwrap(await supabase.rpc("teacher_override_task", {
    p_task_id: taskId,
    p_decision: decision,
    p_note: String(note || "").trim()
  }));
}


export async function importCloudRoster(assignmentId, csvText) {
  if (JAVA_API_URL) {
    return callJavaApi(
      "/api/assignments/" + encodeURIComponent(assignmentId) + "/roster",
      "POST",
      { csv: csvText }
    );
  }

  const students = parseRosterCsv(csvText);
  const rows = students.map(student => ({
    student_id: student.studentId,
    name: student.name,
    email: student.email,
    team: student.team,
    topic: student.topic
  }));
  const parameters = {
    p_assignment_id: assignmentId,
    p_rows: rows
  };

  return unwrap(await supabase.rpc("import_assignment_roster", parameters));
}


export async function generateCloudTaskDistribution(teamId) {
  if (JAVA_API_URL) {
    return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/task-distribution", "POST");
  }

  return unwrap(await supabase.rpc("generate_team_task_distribution", { p_team_id: teamId }));
}

export async function loadTeacherStudentPortfolio(studentId) {
  if (!studentId) throw new Error("Choose a student first.");

  if (JAVA_API_URL) {
    return callJavaApi("/api/teacher/students/" + encodeURIComponent(studentId) + "/portfolio");
  }

  return unwrap(await supabase.rpc("get_teacher_student_portfolio", {
    p_student_id: studentId
  }));
}
