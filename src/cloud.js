import { supabase } from "./supabase-client.js";
import { assignmentTypeFor } from "./data.js";

let JAVA_API_URL = String(import.meta.env.VITE_JAVA_API_URL || "");

while (JAVA_API_URL.endsWith("/")) {
  JAVA_API_URL = JAVA_API_URL.substring(0, JAVA_API_URL.length - 1);
}

function requireJavaApi() {
  if (!JAVA_API_URL) {
    throw new Error("The Java backend is not configured. Set VITE_JAVA_API_URL and restart the frontend.");
  }
}

async function callJavaApi(path, method = "GET", body = null, authenticated = true) {
  requireJavaApi();

  const headers = { Accept: "application/json" };

  if (authenticated) {
    const result = await supabase.auth.getSession();
    if (result.error) throw new Error(result.error.message);

    const session = result.data.session;
    if (!session?.access_token) {
      throw new Error("Your session expired. Please sign in again.");
    }

    headers.Authorization = "Bearer " + session.access_token;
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
  const responseText = await response.text();
  let result = {};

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

function mapAssignment(row) {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    title: row.title,
    courseName: row.course_name || "",
    description: row.description || "",
    templateKey: row.template_key,
    assignmentType: assignmentTypeFor({
      assignmentType: row.assignment_type,
      templateKey: row.template_key
    }),
    startDate: row.start_date,
    deadline: row.deadline,
    maxTeamSize: row.max_team_size,
    joinCode: row.join_code,
    createdAt: row.created_at
  };
}

// Supabase Auth continues to manage the browser session.
// All application data and feature operations go through Java.
export async function signInWithLoginId(loginId, password) {
  const identifier = String(loginId || "").trim();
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

export async function registerStudent({ loginId, name, email, password }) {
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

export async function signOutCloud() {
  const result = await supabase.auth.signOut();
  if (result.error) throw new Error(result.error.message);
}

export async function getExistingSession() {
  const result = await supabase.auth.getSession();
  if (result.error) throw new Error(result.error.message);
  return result.data.session;
}

export async function loadCloudWorkspace() {
  return callJavaApi("/api/workspace");
}

export async function createCloudAssignment(user, input) {
  const payload = {
    title: input.title,
    course_name: input.courseName || "",
    description: input.description || "",
    template_key: "GENERAL",
    assignment_type: assignmentTypeFor(input),
    start_date: input.startDate,
    deadline: input.deadline,
    max_team_size: input.maxTeamSize
  };

  return mapAssignment(await callJavaApi("/api/assignments", "POST", payload));
}

export async function lookupCloudAssignment(code) {
  const result = await callJavaApi("/api/assignments/lookup", "POST", {
    joinCode: code
  });

  if (!result.assignment) {
    throw new Error("No assignment found for that join code.");
  }

  const assignment = mapAssignment(result.assignment);

  return {
    assignment,
    teams: (result.teams || []).map(row => ({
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
  return callJavaApi(
    "/api/assignments/" + encodeURIComponent(assignmentId) + "/teams",
    "POST",
    {
      name: String(name || "").trim(),
      topic: String(topic || "").trim()
    }
  );
}

export async function joinCloudTeam(teamId) {
  return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/join", "POST");
}

export async function reassignCloudTask(taskId, newAssigneeId, reason) {
  return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/reassign", "PATCH", {
    newAssigneeId,
    reason: String(reason || "").trim()
  });
}

export async function createCloudFlexibleTask(teamId, task) {
  return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/tasks/flexible", "POST", {
    title: String(task.title || "").trim(),
    description: String(task.description || "").trim(),
    expectedResult: String(task.expectedResult || "").trim(),
    taskType: task.taskType || "OTHER",
    deadline: task.deadline,
    assigneeId: task.assigneeId || null
  });
}

export async function requestCloudHandover(taskId, reason) {
  return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/handover", "POST", {
    reason: String(reason || "").trim()
  });
}

export async function resolveCloudHandover(requestId, newAssigneeId, note) {
  return callJavaApi("/api/handovers/" + encodeURIComponent(requestId) + "/resolve", "POST", {
    newAssigneeId,
    resolutionNote: String(note || "").trim()
  });
}

export async function markCloudNotificationRead(notificationId) {
  return callJavaApi("/api/notifications/" + encodeURIComponent(notificationId) + "/read", "PATCH");
}

export async function markAllCloudNotificationsRead() {
  return callJavaApi("/api/notifications/read-all", "PATCH");
}

export async function submitCloudTask(task, project, { file = null, externalUrl = "", note = "" } = {}) {
  let storagePath = null;
  let fileName = null;
  let mimeType = null;

  if (file) {
    const uploadData = new FormData();
    uploadData.append("assignmentId", project.assignmentId);
    uploadData.append("teamId", project.id);
    uploadData.append("taskId", task.id);
    uploadData.append("file", file, file.name || "submission");

    const upload = await callJavaApi("/api/submissions/upload", "POST", uploadData);
    storagePath = upload.storagePath;
    fileName = upload.fileName;
    mimeType = upload.mimeType;
  }

  try {
    return await callJavaApi("/api/tasks/" + encodeURIComponent(task.id) + "/submission", "POST", {
      storagePath,
      fileName,
      mimeType,
      externalUrl: String(externalUrl || "").trim() || null,
      note: String(note || "").trim()
    });
  } catch (error) {
    if (storagePath) {
      try {
        await callJavaApi("/api/submissions/upload", "DELETE", { storagePath });
      } catch (cleanupError) {
        console.warn("Could not remove an unsubmitted evidence file:", cleanupError.message);
      }
    }
    throw error;
  }
}

export async function castCloudVote(taskId, decision, comment) {
  return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/review", "POST", {
    decision,
    comment: String(comment || "").trim()
  });
}

export async function teacherCloudDecision(taskId, decision, note) {
  return callJavaApi("/api/tasks/" + encodeURIComponent(taskId) + "/teacher-decision", "POST", {
    decision,
    note: String(note || "").trim()
  });
}

export async function importCloudRoster(assignmentId, csvText) {
  return callJavaApi(
    "/api/assignments/" + encodeURIComponent(assignmentId) + "/roster",
    "POST",
    { csv: csvText }
  );
}

export async function generateCloudTaskDistribution(teamId) {
  return callJavaApi("/api/teams/" + encodeURIComponent(teamId) + "/task-distribution", "POST");
}

export async function loadTeacherStudentPortfolio(studentId) {
  if (!studentId) throw new Error("Choose a student first.");

  return callJavaApi(
    "/api/teacher/students/" + encodeURIComponent(studentId) + "/portfolio"
  );
}
