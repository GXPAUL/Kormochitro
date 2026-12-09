import { TEMPLATES } from "./data.js";
import { uid } from "./store.js";

const localDateISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayISO = () => localDateISO(new Date());
export const nowISO = () => new Date().toISOString();
export const addDays = (dateString, days) => {
  const d = new Date(`${dateString}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDateISO(d);
};
export const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000);
export const fmtDate = (value) => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
export const fmtDateTime = (value) => value ? new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
export const hoursForUser = (s, userId) => s.progress.filter(p => p.memberId === userId).reduce((n, p) => n + Number(p.hours || 0), 0);
export const fullName = (s, id) => s.users.find(u => u.id === id)?.name || "Unknown member";
export const shortName = (s, id) => fullName(s, id).split(" ")[0];
export const projectForTask = (s, task) => s.projects.find(p => p.id === task.projectId);
export const assignmentForProject = (s, project) => s.assignments.find(a => a.id === project.assignmentId);
export const membersForProject = (s, project) => project.memberIds.map(id => s.users.find(u => u.id === id)).filter(Boolean);
export const tasksForProject = (s, projectId) => s.tasks.filter(t => t.projectId === projectId);
export const tasksForUser = (s, userId) => s.tasks.filter(t => t.assigneeId === userId);
export const isTeacherOfProject = (s, user, project) => user?.role === "TEACHER" && assignmentForProject(s, project)?.teacherId === user.id;

export function getUserProjects(s, userId) {
  return s.projects.filter(p => p.memberIds.includes(userId));
}
export function getUserAssignments(s, userId) {
  if (s.users.find(u => u.id === userId)?.role === "TEACHER") return s.assignments.filter(a => a.teacherId === userId);
  const assignmentIds = getUserProjects(s, userId).map(p => p.assignmentId);
  return s.assignments.filter(a => assignmentIds.includes(a.id));
}
export function verifiedCount(s, userId, taskType) {
  return s.tasks.filter(t => t.assigneeId === userId && t.taskType === taskType && t.reviewRound > 0 && t.status === "COMPLETED").length;
}
export function skillRecord(s, userId, taskType) {
  const submitted = s.tasks.filter(t => t.assigneeId === userId && t.taskType === taskType && t.reviewRound > 0);
  const completed = submitted.filter(t => t.status === "COMPLETED");
  const firstTime = completed.filter(t => t.reviewRound === 1);
  return { submitted: submitted.length, completed: completed.length, firstTime: firstTime.length, contradicted: submitted.length >= 2 && firstTime.length * 2 < submitted.length };
}
export function skillBonus(s, project, userId, taskType) {
  const record = skillRecord(s, userId, taskType);
  const declared = (project.skills?.[userId] || []).includes(taskType);
  return Math.min(record.completed * 2, 6) + (declared && !record.contradicted ? 3 : 0);
}
function unfinishedEffort(s, userId, projectId) {
  return s.tasks.filter(t => t.projectId === projectId && t.assigneeId === userId && t.status !== "COMPLETED").reduce((sum, t) => sum + Number(t.effortPoints || 0), 0);
}

export function makeJoinCode(s) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    let tail = "";
    for (let i = 0; i < 4; i++) tail += chars[Math.floor(Math.random() * chars.length)];
    code = `KRM-${tail}`;
  } while (s.assignments.some(a => a.joinCode === code));
  return code;
}

export function createAssignment(s, teacher, input) {
  if (teacher?.role !== "TEACHER") throw new Error("Only a teacher can create an assignment.");
  if (!input.title.trim()) throw new Error("Assignment title is required.");
  if (!input.startDate || !input.deadline || input.deadline < input.startDate) throw new Error("Choose a valid start date and deadline.");
  const assignment = {
    id: uid("assignment"), teacherId: teacher.id, title: input.title.trim(), courseName: input.courseName.trim(),
    description: input.description.trim(), templateKey: input.templateKey, startDate: input.startDate,
    deadline: input.deadline, maxTeamSize: Number(input.maxTeamSize), joinCode: makeJoinCode(s), createdAt: nowISO()
  };
  s.assignments.unshift(assignment);
  return assignment;
}

export function joinableAssignment(s, code) {
  return s.assignments.find(a => a.joinCode.toUpperCase() === code.trim().toUpperCase());
}
export function createTeam(s, user, assignment, teamName, topic) {
  if (user?.role !== "STUDENT") throw new Error("Only students can create a team.");
  if (!teamName.trim() || !topic.trim()) throw new Error("Team name and topic are required.");
  const project = {
    id: uid("team"), assignmentId: assignment.id, name: teamName.trim(), topic: topic.trim(),
    createdBy: user.id, memberIds: [user.id], skills: { [user.id]: [] }
  };
  s.projects.push(project);
  return project;
}
export function joinTeam(s, user, project) {
  const assignment = assignmentForProject(s, project);
  if (project.memberIds.includes(user.id)) throw new Error("You are already in this team.");
  if (s.projects.some(p => p.assignmentId === assignment.id && p.memberIds.includes(user.id))) throw new Error("You already belong to a team for this assignment.");
  if (project.memberIds.length >= assignment.maxTeamSize) throw new Error("This team is full.");
  project.memberIds.push(user.id);
  project.skills[user.id] ||= [];
}

export function generatePlan(s, project, user) {
  if (project.createdBy !== user.id) throw new Error("Only the team lead can generate the plan.");
  if (project.memberIds.length < 2) throw new Error("Add at least 2 members first.");
  if (tasksForProject(s, project.id).length) throw new Error("A plan already exists. Use Re-balance instead.");
  const assignment = assignmentForProject(s, project);
  const totalDays = Math.max(0, daysBetween(assignment.startDate, assignment.deadline));
  for (const [title, description, taskType, effortPoints, duePercent] of TEMPLATES[assignment.templateKey]) {
    s.tasks.push({
      id: uid("task"), projectId: project.id, title, description, taskType, effortPoints,
      deadline: addDays(assignment.startDate, Math.round(totalDays * duePercent / 100)),
      assigneeId: null, status: "PENDING", reviewRound: 0, assignReason: "Awaiting planner",
      submittedAt: null, evidence: "", createdAt: nowISO(), priority: "MEDIUM"
    });
  }
  autoAssign(s, project.id, null);
  s.audit.push({ id: uid("audit"), projectId: project.id, taskId: null, actorId: user.id, action: "PLAN_GENERATED", note: `Plan created from ${assignment.templateKey} template.`, createdAt: nowISO() });
}

export function autoAssign(s, projectId, excludeMemberId = null) {
  const project = s.projects.find(p => p.id === projectId);
  if (!project) throw new Error("Team not found.");
  const candidates = project.memberIds.filter(id => id !== excludeMemberId);
  if (!candidates.length) throw new Error("No member is available for these tasks.");
  const open = tasksForProject(s, projectId).filter(t => !t.assigneeId && t.status !== "COMPLETED").sort((a, b) => b.effortPoints - a.effortPoints);
  for (const task of open) {
    const scored = candidates.map(userId => ({
      userId,
      bonus: skillBonus(s, project, userId, task.taskType),
      workload: unfinishedEffort(s, userId, projectId)
    })).sort((a, b) => (b.bonus - b.workload) - (a.bonus - a.workload) || a.workload - b.workload || fullName(s, a.userId).localeCompare(fullName(s, b.userId)));
    const chosen = scored[0];
    task.assigneeId = chosen.userId;
    task.assignReason = `Skill bonus ${chosen.bonus}, workload ${chosen.workload} points`;
  }
}

export function rebalancePlan(s, project, user) {
  if (project.createdBy !== user.id) throw new Error("Only the team lead can re-balance the plan.");
  const tasks = tasksForProject(s, project.id);
  if (!tasks.length) throw new Error("Generate a plan first.");
  if (tasks.some(t => t.status !== "PENDING")) throw new Error("Work has started, so re-balancing is blocked.");
  tasks.forEach(t => { t.assigneeId = null; });
  autoAssign(s, project.id, null);
  s.audit.push({ id: uid("audit"), projectId: project.id, taskId: null, actorId: user.id, action: "PLAN_REBALANCED", note: "The team lead re-balanced the pending plan.", createdAt: nowISO() });
}

export function effortShare(s, project) {
  const tasks = tasksForProject(s, project.id);
  const total = tasks.reduce((sum, t) => sum + t.effortPoints, 0) || 1;
  return project.memberIds.map(userId => {
    const effort = tasks.filter(t => t.assigneeId === userId).reduce((sum, t) => sum + t.effortPoints, 0);
    return { userId, effort, percent: Math.round(effort / total * 100) };
  });
}

export function releaseTask(s, task, user) {
  if (task.assigneeId !== user.id) throw new Error("You can release only your own task.");
  if (task.status !== "PENDING") throw new Error("Only tasks that have not started can be released.");
  const oldMember = task.assigneeId;
  task.assigneeId = null;
  task.assignReason = "Released by original assignee";
  autoAssign(s, task.projectId, oldMember);
  s.audit.push({ id: uid("audit"), projectId: task.projectId, taskId: task.id, actorId: user.id, action: "TASK_RELEASED", note: `${task.title} was released and assigned to another member.`, createdAt: nowISO() });
}

export function logProgress(s, task, user, hours, note) {
  if (task.assigneeId !== user.id) throw new Error("You can update only your own tasks.");
  if (!["PENDING", "IN_PROGRESS"].includes(task.status)) throw new Error("This task is not accepting progress updates.");
  if (!(Number(hours) > 0) || !note.trim()) throw new Error("Enter a positive number of hours and a progress note.");
  s.progress.push({ id: uid("progress"), taskId: task.id, memberId: user.id, hours: Number(hours), note: note.trim(), createdAt: nowISO() });
  if (task.status === "PENDING") task.status = "IN_PROGRESS";
}

export function submitTask(s, task, user, submission) {
  if (task.assigneeId !== user.id) throw new Error("You can submit only your own tasks.");
  if (!["PENDING", "IN_PROGRESS"].includes(task.status)) throw new Error("This task cannot be submitted right now.");
  const input = typeof submission === "string" ? { legacyReference: submission } : (submission || {});
  const externalUrl = String(input.externalUrl || "").trim();
  const legacyReference = String(input.legacyReference || "").trim();
  const note = String(input.note || "").trim();
  if (!externalUrl && !legacyReference) throw new Error("Add a web link before submitting in the local demo.");
  if (externalUrl) {
    let parsed;
    try { parsed = new URL(externalUrl); } catch { throw new Error("Enter a valid web link."); }
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Web links must begin with http:// or https://.");
  }
  if (note.length > 2000) throw new Error("Submission note must be 2,000 characters or fewer.");
  task.status = "IN_REVIEW";
  task.reviewRound += 1;
  task.submittedAt = nowISO();
  task.evidence = externalUrl || legacyReference;
  s.submissions ||= [];
  s.submissions.push({
    id: uid("submission"), taskId: task.id, round: task.reviewRound, submittedBy: user.id,
    externalUrl: externalUrl || null, legacyReference: legacyReference || null,
    fileName: null, storagePath: null, mimeType: null, note, createdAt: task.submittedAt
  });
  s.audit.push({ id: uid("audit"), projectId: task.projectId, taskId: task.id, actorId: user.id, action: "SUBMITTED", note: `Evidence submitted for review, round ${task.reviewRound}.`, createdAt: task.submittedAt });
}

export function reviewQueue(s, user) {
  const projects = getUserProjects(s, user.id);
  return s.tasks.filter(task => {
    if (task.status !== "IN_REVIEW" || task.assigneeId === user.id || !projects.some(p => p.id === task.projectId)) return false;
    return !s.reviews.some(r => r.taskId === task.id && r.round === task.reviewRound && r.reviewerId === user.id);
  });
}

export function castVote(s, task, user, decision, comment = "") {
  const project = s.projects.find(p => p.id === task.projectId);
  if (task.status !== "IN_REVIEW") throw new Error("This task is not awaiting review.");
  if (!project.memberIds.includes(user.id)) throw new Error("Only team members can review this task.");
  if (task.assigneeId === user.id) throw new Error("You cannot vote on your own task.");
  if (s.reviews.some(r => r.taskId === task.id && r.round === task.reviewRound && r.reviewerId === user.id)) throw new Error("You have already voted in this round.");
  if (decision !== "ACCEPT" && !comment.trim()) throw new Error("Add a comment when requesting changes or rejecting work.");
  s.reviews.push({ id: uid("review"), taskId: task.id, round: task.reviewRound, reviewerId: user.id, decision, comment: comment.trim(), createdAt: nowISO() });
  const voters = project.memberIds.filter(id => id !== task.assigneeId);
  const votes = s.reviews.filter(r => r.taskId === task.id && r.round === task.reviewRound);
  const accepts = votes.filter(v => v.decision === "ACCEPT").length;
  const requiredAccepts = Math.floor(voters.length / 2) + 1;
  const remainingVotes = voters.length - votes.length;
  if (accepts >= requiredAccepts) {
    task.status = "COMPLETED";
    task.completedAt = nowISO();
    s.audit.push({ id: uid("audit"), projectId: project.id, taskId: task.id, actorId: user.id, action: "PEER_ACCEPTED", note: `Task accepted by peer review in round ${task.reviewRound} after a majority decision.`, createdAt: nowISO() });
    return "COMPLETED";
  }
  if (accepts + remainingVotes < requiredAccepts) {
    task.status = "IN_PROGRESS";
    task.completedAt = null;
    task.submittedAt = null;
    s.audit.push({ id: uid("audit"), projectId: project.id, taskId: task.id, actorId: user.id, action: "PEER_RETURNED", note: `Task returned for rework after review round ${task.reviewRound}; an acceptance majority was no longer possible.`, createdAt: nowISO() });
    return "REWORK";
  }
  return "WAITING";
}

export function teacherDecision(s, task, teacher, decision, note) {
  if (teacher?.role !== "TEACHER") throw new Error("Only a teacher can override a result.");
  const project = s.projects.find(p => p.id === task.projectId);
  if (!isTeacherOfProject(s, teacher, project)) throw new Error("You do not teach this assignment.");
  if (!note?.trim()) throw new Error("A note is required for an override.");
  if (!["IN_REVIEW", "IN_PROGRESS"].includes(task.status) || task.reviewRound < 1 || !task.evidence?.trim()) {
    throw new Error("Teacher decisions are available only after a student has submitted evidence for review.");
  }
  if (!["ACCEPT", "RETURN"].includes(decision)) throw new Error("Choose Accept or Return.");
  if (decision === "ACCEPT") { task.status = "COMPLETED"; task.completedAt = nowISO(); }
  else { task.status = "IN_PROGRESS"; task.completedAt = null; task.submittedAt = null; }
  s.audit.push({ id: uid("audit"), projectId: project.id, taskId: task.id, actorId: teacher.id, action: decision === "ACCEPT" ? "TEACHER_ACCEPT" : "TEACHER_RETURN", note: note.trim(), createdAt: nowISO() });
}

export function attentionItems(s, teacherId) {
  const items = [];
  const now = Date.now();
  const today = todayISO();
  const assignments = s.assignments.filter(a => a.teacherId === teacherId);
  const assignmentIds = assignments.map(a => a.id);
  const projects = s.projects.filter(p => assignmentIds.includes(p.assignmentId));
  for (const project of projects) {
    const tasks = tasksForProject(s, project.id);
    for (const task of tasks) {
      if (task.status !== "COMPLETED" && task.deadline < today) items.push({ projectId: project.id, memberId: task.assigneeId, team: project.name, level: "HIGH", type: "Overdue task", message: `${task.title} passed its deadline (${fmtDate(task.deadline)}).` });
      if (task.status === "IN_PROGRESS") {
        const latest = s.progress.filter(p => p.taskId === task.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (latest && now - new Date(latest.createdAt).getTime() > 3 * 86400000) items.push({ projectId: project.id, memberId: task.assigneeId, team: project.name, level: "MEDIUM", type: "Stalled task", message: `No progress for 3+ days: ${task.title}.` });
      }
      if (task.status === "IN_REVIEW" && task.submittedAt && now - new Date(task.submittedAt).getTime() > 2 * 86400000) items.push({ projectId: project.id, memberId: task.assigneeId, team: project.name, level: "MEDIUM", type: "Slow review", message: `Waiting for votes for 2+ days: ${task.title}.` });
    }
    const effort = effortShare(s, project);
    const threshold = 100 / Math.max(project.memberIds.length, 1) + 20;
    effort.filter(x => x.percent > threshold).forEach(x => items.push({ projectId: project.id, memberId: x.userId, team: project.name, level: "MEDIUM", type: "Unbalanced team", message: `${shortName(s, x.userId)} holds ${x.percent}% of assigned effort.` }));
    const a = assignmentForProject(s, project);
    const elapsed = a.deadline === a.startDate ? 100 : Math.max(0, daysBetween(a.startDate, today) / Math.max(daysBetween(a.startDate, a.deadline), 1) * 100);
    if (elapsed > 30) {
      project.memberIds.forEach(userId => {
        const assigned = tasks.filter(t => t.assigneeId === userId);
        if (assigned.length && !s.progress.some(p => p.memberId === userId && assigned.some(t => t.id === p.taskId))) items.push({ projectId: project.id, memberId: userId, team: project.name, level: "MEDIUM", type: "Silent member", message: `${shortName(s, userId)} has no progress updates.` });
      });
    }
  }
  const allReviewsByUser = new Map();
  s.reviews.forEach(r => {
    const arr = allReviewsByUser.get(r.reviewerId) || [];
    arr.push(r); allReviewsByUser.set(r.reviewerId, arr);
  });
  allReviewsByUser.forEach((votes, userId) => {
    if (votes.length >= 3 && votes.every(v => v.decision === "ACCEPT")) {
      const project = s.projects.find(p => p.memberIds.includes(userId) && assignmentIds.includes(p.assignmentId));
      if (project) items.push({ projectId: project.id, memberId: userId, team: project.name, level: "LOW", type: "Rubber-stamp voter", message: `${shortName(s, userId)} accepted all ${votes.length} recorded reviews.` });
    }
  });
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return items.sort((a, b) => rank[a.level] - rank[b.level] || a.team.localeCompare(b.team));
}

export function portfolioForUser(s, userId) {
  const userTasks = s.tasks.filter(t => t.assigneeId === userId);
  const completed = userTasks.filter(t => t.status === "COMPLETED");
  const hours = hoursForUser(s, userId);
  const skillRows = ["CODE", "DESIGN", "DOCUMENT", "CALCULATION", "PRESENTATION", "OTHER"].map(type => {
    const declared = getUserProjects(s, userId).some(p => (p.skills?.[userId] || []).includes(type));
    const record = skillRecord(s, userId, type);
    return { type, declared, verified: record.completed, contradicted: record.contradicted, submitted: record.submitted, firstTime: record.firstTime };
  });
  return { tasks: userTasks, completed, hours, skillRows, assignmentCount: new Set(userTasks.map(t => projectForTask(s, t)?.assignmentId).filter(Boolean)).size };
}

export function teamCompletion(s, project) {
  const tasks = tasksForProject(s, project.id);
  if (!tasks.length) return 0;
  return Math.round(tasks.filter(t => t.status === "COMPLETED").length / tasks.length * 100);
}
export function taskVotes(s, task) {
  return s.reviews.filter(r => r.taskId === task.id).sort((a, b) => a.round - b.round || a.createdAt.localeCompare(b.createdAt));
}
export function progressForTask(s, task) {
  return s.progress.filter(p => p.taskId === task.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function reportRows(s, assignmentId) {
  const projects = s.projects.filter(p => p.assignmentId === assignmentId);
  const rows = [];
  for (const project of projects) {
    const tasks = tasksForProject(s, project.id);
    const totalEffort = tasks.reduce((n, t) => n + t.effortPoints, 0) || 1;
    for (const userId of project.memberIds) {
      const mine = tasks.filter(t => t.assigneeId === userId);
      const done = mine.filter(t => t.status === "COMPLETED");
      const effort = mine.reduce((n, t) => n + t.effortPoints, 0);
      const hours = s.progress.filter(p => p.memberId === userId && mine.some(t => t.id === p.taskId)).reduce((n, p) => n + Number(p.hours), 0);
      const acceptedFirst = done.filter(t => t.reviewRound === 1).length;
      const onTime = done.filter(t => t.completedAt && t.completedAt.slice(0, 10) <= t.deadline).length;
      const reviewsGiven = s.reviews.filter(r => r.reviewerId === userId && tasks.some(t => t.id === r.taskId)).length;
      const flags = attentionItems(s, s.assignments.find(a => a.id === assignmentId)?.teacherId || "").filter(i => i.projectId === project.id && i.memberId === userId).length;
      rows.push({ team: project.name, topic: project.topic, studentId: s.users.find(u => u.id === userId)?.loginId || "", name: fullName(s, userId), completed: done.length, effortShare: `${Math.round(effort / totalEffort * 100)}%`, hours: hours.toFixed(1), firstTime: done.length ? `${Math.round(acceptedFirst / done.length * 100)}%` : "0%", onTime: done.length ? `${Math.round(onTime / done.length * 100)}%` : "0%", reviewsGiven, flags });
    }
  }
  return rows;
}
