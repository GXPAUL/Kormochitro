import { TASK_TYPES, ASSIGNMENT_TYPE_LABELS, assignmentTypeFor } from "./data.js";
import { buildStudentPortfolioSummary } from "./student-portfolio.js";
import { createTaskDistributionPlan } from "./task-distribution.js";
import { parseRosterCsv } from "./roster.js";
import { loadState, getState, updateState, resetState, setSessionUser, getCurrentUser, uid, isCloudMode, setCloudWorkspace, useDemoWorkspace } from "./store.js";
import { supabase } from "./supabase-client.js";
import { signInWithLoginId, registerStudent, signOutCloud, getExistingSession, loadCloudWorkspace, createCloudAssignment, lookupCloudAssignment, createCloudTeam, joinCloudTeam, submitCloudTask, castCloudVote, teacherCloudDecision, importCloudRoster, reassignCloudTask, createCloudFlexibleTask, requestCloudHandover, resolveCloudHandover, markCloudNotificationRead, markAllCloudNotificationsRead, generateCloudTaskDistribution, loadTeacherStudentPortfolio } from "./cloud.js";
import {
  todayISO, nowISO, addDays, daysBetween, fmtDate, fmtDateTime, fullName, shortName,
  getUserProjects, getUserAssignments, joinableAssignment, createAssignment, createTeam,
  joinTeam, submitTask,
  reviewQueue, castVote, teacherDecision, attentionItems, portfolioForUser, teamCompletion,
  tasksForProject, assignmentForProject, membersForProject, projectForTask, taskVotes, memberTaskLoad, reassignTask,
  reportRows
} from "./engine.js";

const app = document.querySelector("#app");
const ui = { page: "", authMode: "login", authError: "", joinAssignmentId: "", joinAssignment: null, joinTeams: [], selectedAssignmentId: "", selectedTeamId: "", selectedStudentId: "", portfolioReport: null, statusFilter: "ALL", monitorView: "attention", toastTimer: null };

const esc = (value = "") => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const initials = (name = "?") => name.split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase();
const statusLabel = status => ({ PENDING: "Pending", IN_PROGRESS: "In progress", IN_REVIEW: "In review", COMPLETED: "Completed" }[status] || status);
const statusClass = status => `status-${String(status || "pending").toLowerCase()}`;
const safeHttpUrl = value => {
  try {
    const parsed = new URL(String(value || ""));
    return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
  } catch { return ""; }
};

function deadlineChip(dateValue) {
  if (!dateValue) return "";
  const days = daysBetween(todayISO(), dateValue);
  if (!Number.isFinite(days)) return "";
  const tone = days < 0 ? "overdue" : days <= 2 ? "urgent" : days <= 7 ? "soon" : "normal";
  const remaining = days < 0
    ? Math.abs(days) + " day" + (Math.abs(days) === 1 ? "" : "s") + " overdue"
    : days === 0 ? "Due today"
    : days === 1 ? "1 day left"
    : days + " days left";
  return '<span class="deadline-chip ' + tone + '"><span class="deadline-chip-label">Deadline ' + esc(fmtDate(dateValue)) + '</span><strong>' + remaining + '</strong></span>';
}
function renderSubmissionEntry(s, entry) {
  const file = entry.signedUrl
    ? `<a href="${esc(entry.signedUrl)}" target="_blank" rel="noopener noreferrer">${esc(entry.fileName || "Open uploaded file")} ↗</a>`
    : entry.fileName ? `<span class="muted tiny">${esc(entry.fileName)} · file unavailable</span>` : "";
  const url = safeHttpUrl(entry.externalUrl);
  const link = url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open web link ↗</a>` : "";
  const legacy = entry.legacyReference ? `<p>${esc(entry.legacyReference)}</p>` : "";
  const note = entry.note ? `<p>${esc(entry.note)}</p>` : "";
  return `<div class="submission-entry"><div class="submission-entry-head"><b>Round ${entry.round}</b><small>${fmtDateTime(entry.createdAt)} · ${esc(fullName(s, entry.submittedBy))}</small></div><div class="submission-entry-links">${file}${link}</div>${legacy}${note}</div>`;
}
function renderTaskSubmissions(s, task, round = null) {
  const entries = (s.submissions || []).filter(entry => entry.taskId === task.id && (round === null || entry.round === round))
    .slice().sort((a, b) => a.round - b.round || String(a.createdAt).localeCompare(String(b.createdAt)));
  if (!entries.length) return task.evidence
    ? `<div class="evidence-box">${esc(task.evidence)}</div>`
    : `<span class="muted tiny">No submission attached.</span>`;
  return `<div class="submission-history">${entries.map(entry => renderSubmissionEntry(s, entry)).join("")}</div>`;
}
const badge = (text, cls = "neutral") => `<span class="badge ${cls}">${esc(text)}</span>`;
const empty = (title, copy) => `<div class="empty-state"><div class="empty-icon">◇</div><h3>${esc(title)}</h3><p>${esc(copy)}</p></div>`;
const userById = (s, id) => s.users.find(x => x.id === id);
const userProjects = (s, user) => getUserProjects(s, user.id);
const ownTasks = (s, user) => s.tasks.filter(t => t.assigneeId === user.id);
const teacherAssignments = (s, user) => s.assignments.filter(a => a.teacherId === user.id);
const activeProjectId = (s, user) => userProjects(s, user)[0]?.id || "";

function toast(message, type = "success") {
  const region = document.querySelector("#toast-region");
  if (!region) return;
  region.innerHTML = `<div class="toast ${type}">${esc(message)}</div>`;
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => { region.innerHTML = ""; }, 3200);
}
function go(page) { ui.page = page; ui.selectedTeamId = ""; render(); }
function currentUser() { return getCurrentUser(); }
function selectedAssignment(s, user) {
  const list = user.role === "TEACHER" ? teacherAssignments(s, user) : getUserAssignments(s, user.id);
  if (!list.length) return null;
  return list.find(a => a.id === ui.selectedAssignmentId) || list.slice().sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))[0];
}
function selectedProject(s, user) {
  const projects = user.role === "TEACHER"
    ? s.projects.filter(p => teacherAssignments(s, user).some(a => a.id === p.assignmentId))
    : userProjects(s, user);
  return projects.find(p => p.id === ui.selectedTeamId) || projects[0] || null;
}


let notificationChannel = null;
let notificationChannelUserId = null;

function syncNotificationSubscription(user) {
  if (!isCloudMode() || !user) {
    if (notificationChannel) supabase.removeChannel(notificationChannel);
    notificationChannel = null;
    notificationChannelUserId = null;
    return;
  }
  if (notificationChannelUserId === user.id) return;
  if (notificationChannel) supabase.removeChannel(notificationChannel);
  notificationChannelUserId = user.id;
  notificationChannel = supabase.channel("kormochitro-notifications-" + user.id)
    .on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "notifications",
      filter: "recipient_id=eq." + user.id
    }, async () => {
      try {
        await refreshConnectedWorkspace();
        render();
        toast("You have a new notification.", "info");
      } catch (error) {
        console.warn("Notification refresh failed:", error);
      }
    })
    .subscribe();
}

function render() {
  const s = loadState();
  const user = currentUser();
  syncNotificationSubscription(user);
  if (!user) { app.innerHTML = renderAuth(s); return; }
  if (user.role === "TEACHER") {
    const monitorRoutes = { Attention: "attention", Teams: "teams", Students: "students", Presentation: "presentation" };
    if (monitorRoutes[ui.page]) {
      ui.monitorView = monitorRoutes[ui.page];
      ui.page = "Monitor";
    }
  } else if (ui.page === "Team") {
    ui.page = "My Team";
  }
  const pages = user.role === "TEACHER"
    ? ["Assignments", "Monitor", "Reports", "Resources", "Notifications"]
    : ["My Work", "My Team", "Resources", "Notifications"];
  const internalPages = user.role === "TEACHER"
    ? []
    : ["Tasks", "Progress", "Reviews", "Portfolio"];
  if (![...pages, ...internalPages].includes(ui.page)) ui.page = pages[0];
  const activePage = user.role === "STUDENT" && internalPages.includes(ui.page) ? "My Work" : ui.page;
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-lockup"><div class="brand-mark">K</div><div><div class="brand-name">kormochitro</div><div class="brand-tag">TEAMWORK, MADE VISIBLE</div></div></div>
        <div class="workspace-label">WORKSPACE</div>
        <nav class="side-nav">${pages.map(p => { const count = p === "Notifications" ? (s.javaAnalytics?.unreadNotificationCount ?? (s.notifications || []).filter(item => !item.readAt).length) : (p === "My Work" && user.role === "STUDENT" ? reviewQueue(s, user).length : 0); return `<button class="nav-item ${activePage === p ? "active" : ""}" data-action="navigate" data-page="${esc(p)}"><span class="nav-icon">${navIcon(p)}</span><span>${esc(p)}</span>${count ? `<span class="nav-count">${count}</span>` : ""}</button>`; }).join("")}</nav>
        <div class="sidebar-bottom"><div class="sidebar-demo"><span class="pulse-dot"></span><div><b>${isCloudMode() ? "Connected workspace" : "Demo mode"}</b><small>${isCloudMode() ? "Shared Supabase data" : "Data stays in this browser"}</small></div></div><button class="nav-item logout" data-action="logout"><span class="nav-icon">↪</span><span>Log out</span></button><div class="sidebar-version">KORMOCHITRO · ${isCloudMode() ? "CORE 0.6" : "DEMO"}</div></div>
      </aside>
      <main class="main-area">
        <header class="topbar"><div class="breadcrumb">Workspace <span>/</span> <b>${esc(ui.page)}</b></div><div class="topbar-right"><span class="demo-chip">${isCloudMode() ? "CONNECTED" : "DEMO DATA"}</span><div class="top-user"><div class="avatar">${initials(user.name)}</div><div class="top-user-info"><b>${esc(user.name)}</b><small>${user.role === "TEACHER" ? "Teacher" : "Student"} · ${esc(user.loginId)}</small></div></div><button class="icon-button" title="Switch account" data-action="logout">⇄</button></div></header>
        <div class="content-wrap">
          ${isCloudMode() ? `<div class="demo-notice connected-notice"><span class="notice-icon">✓</span><span><b>Connected workspace.</b> Your account and team data are stored in Supabase and shared with authorized teammates.</span></div>` : `<div class="demo-notice"><span class="notice-icon">i</span><span><b>Local demo environment.</b> Use fictional data only. Changes stay in this browser and are not shared across devices.</span><button data-action="reset-demo" class="notice-reset">Reset demo</button></div>`}
          ${renderStartupBanner(s, user)}
          ${renderPage(s, user)}
        </div>
      </main>
    </div>`;
}

function navIcon(page) {
  return ({ "My Work": "▦", "My Team": "♧", Tasks: "☷", Progress: "↗", Reviews: "✓", Portfolio: "▤", Assignments: "▣", Monitor: "◎", Reports: "⇩", Resources: "▤", Notifications: "♧" })[page] || "·";
}

function renderAuth(s) {
  const demoUsers = s.users;
  const demoView = ui.authMode === "demo";
  const registerView = ui.authMode === "register";
  const title = registerView ? "Create a student account" : demoView ? "Explore the local demo" : "Enter your workspace";
  const description = registerView
    ? "New registrations receive the Student role. Teacher accounts are approved separately."
    : demoView
      ? "Choose a sample identity to explore the teacher and student workflows."
      : "Sign in with your student ID or email. Your workspace follows you across devices.";
  const form = registerView
    ? `<form data-form="register" class="stack-form"><label>Student ID<input name="loginId" required placeholder="e.g. 2026123" minlength="3" maxlength="40" pattern="[A-Za-z0-9._-]+"></label><label>Full name<input name="name" required placeholder="Your full name" maxlength="100"></label><label>Email<input name="email" type="email" required placeholder="you@example.com"></label><label>Password<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></label><button class="primary-btn full-btn" type="submit">Create student account <span>→</span></button></form><button class="text-btn full-btn" data-action="auth-login">Back to sign in</button>`
    : demoView
      ? `<form data-form="login" class="stack-form"><label>Demo account<select name="userId" required>${demoUsers.map(u => `<option value="${esc(u.id)}">${esc(u.name)} — ${u.role === "TEACHER" ? "Teacher" : "Student"} (${esc(u.loginId)})</option>`).join("")}</select></label><button class="primary-btn full-btn" type="submit">Enter demo workspace <span>→</span></button></form><button class="text-btn full-btn" data-action="auth-login">Back to connected sign in</button>`
      : `<form data-form="cloud-login" class="stack-form"><label>Student ID or email<input name="loginId" required autocomplete="username" placeholder="e.g. 2026123 or you@example.com"></label><label>Password<input name="password" type="password" required autocomplete="current-password" placeholder="Your password"></label><button class="primary-btn full-btn" type="submit">Sign in <span>→</span></button></form><div class="auth-divider"><span>NEW TO KORMOCHITRO?</span></div><button class="outline-btn full-btn" data-action="auth-register">Create a student account</button><button class="text-btn full-btn" data-action="auth-demo">Explore the local demo</button>`;

  return `<div class="auth-screen"><div class="auth-left"><div class="auth-brand"><div class="brand-mark">K</div><div class="brand-name">kormochitro</div></div><div class="auth-copy"><span class="eyebrow">A BETTER WAY TO BUILD TOGETHER</span><h1>Good work deserves<br><em>to be visible.</em></h1><p>One connected workspace for assignments, teams, task ownership and feedback.</p><div class="auth-feature-list"><div><span>01</span><b>Plan together</b><small>Create tasks around the real work, then assign owners.</small></div><div><span>02</span><b>Show the work</b><small>Project progress, evidence and peer review.</small></div><div><span>03</span><b>Make it count</b><small>Accepted work becomes a shared team resource.</small></div></div></div><div class="auth-foot">KORMOCHITRO · CONNECTED MVP</div></div><div class="auth-right"><div class="auth-panel"><span class="eyebrow">${demoView ? "DEMO ENVIRONMENT" : "WELCOME TO KORMOCHITRO"}</span><h2>${title}</h2><p class="muted">${description}</p>${ui.authError ? `<div class="auth-warning"><b>Connected setup needs attention</b><span>${esc(ui.authError)}</span></div>` : ""}${form}<div class="auth-warning"><b>${registerView ? "Student accounts only" : demoView ? "Demo data only" : "Account security"}</b><span>${registerView ? "Do not register as a teacher. Ask the project administrator to approve teacher access." : demoView ? "This is fictional sample data stored in this browser only." : "Your password is sent to Supabase Auth over HTTPS and is never stored by Kormochitro."}</span></div></div></div></div>`;
}

function renderStartupBanner(s, user) {
  if (user.role !== "STUDENT") return "";
  const portfolio = portfolioForUser(s, user.id);
  const my = portfolio.attentionTasks || ownTasks(s, user).filter(t => t.status !== "COMPLETED" && (t.deadline < todayISO() || t.deadline <= addDays(todayISO(), 2)));
  if (!my.length) return "";
  return `<div class="startup-alert"><div class="alert-symbol">!</div><div><b>You have ${my.length} task${my.length === 1 ? "" : "s"} that need attention</b><p>${my.slice(0, 3).map(t => `${esc(t.title)} · ${t.deadline < todayISO() ? "overdue" : `due ${fmtDate(t.deadline)}`}`).join("  /  ")}</p></div><button data-action="navigate" data-page="My Work" class="alert-link">View my work →</button></div>`;
}

function pageHeading(eyebrow, title, subtitle, actions = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ""}</div>`;
}

function renderResources(s, user) {
  const projects = user.role === "TEACHER"
    ? s.projects.filter(project => teacherAssignments(s, user).some(assignment => assignment.id === project.assignmentId))
    : userProjects(s, user);
  const projectMap = new Map(projects.map(project => [project.id, project]));
  const resources = Array.isArray(s.javaAnalytics?.acceptedResources)
    ? s.javaAnalytics.acceptedResources
    : s.tasks.filter(task => task.status === "COMPLETED" && projectMap.has(task.projectId)).flatMap(task =>
      (s.submissions || []).filter(entry => entry.taskId === task.id && entry.round === task.reviewRound)
        .map(entry => ({ task, entry, project: projectMap.get(task.projectId) }))
    ).sort((a, b) => String(b.entry.createdAt).localeCompare(String(a.entry.createdAt)));
  const content = resources.length
    ? '<div class="resource-list">' + resources.map(({task,entry,project}) => '<section class="panel resource-card"><div class="resource-meta"><span>' + esc(project.name) + '</span>' + badge('Accepted', 'success') + '</div><h3>' + esc(task.title) + '</h3><p>Contributed by ' + esc(fullName(s, entry.submittedBy)) + ' · Accepted work · ' + fmtDate(entry.createdAt) + '</p>' + renderSubmissionEntry(s, entry) + '</section>').join("") + '</div>'
    : empty("No accepted resources yet", "When a team's submission is accepted, its file or link automatically appears here.");
  return pageHeading("SHARED KNOWLEDGE", "Team resources", "Accepted files and links are collected here automatically. No duplicate uploads.") + content;
}

function renderNotifications(s, user) {
  const notifications = (s.notifications || []).slice().sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const unread = s.javaAnalytics?.unreadNotificationCount ?? notifications.filter(item => !item.readAt).length;
  const content = notifications.length
    ? '<div class="notification-list">' + notifications.map(item => '<button class="notification-row ' + (item.readAt ? '' : 'unread') + '" data-action="open-notification" data-id="' + item.id + '" data-page="' + esc(item.targetPage || (user.role === "TEACHER" ? "Monitor" : "My Work")) + '" data-task="' + esc(item.taskId || '') + '" data-team="' + esc(item.teamId || '') + '"><span class="notification-dot"></span><span class="notification-copy"><b>' + esc(item.title) + '</b><small>' + fmtDateTime(item.createdAt) + '</small><span>' + esc(item.body) + '</span></span><span class="row-arrow">→</span></button>').join("") + '</div>'
    : empty("You're all caught up", "Task assignments, handovers, submissions and review updates will appear here.");
  return pageHeading("WORKSPACE INBOX", "Notifications", "Updates for your work, team and class.", unread ? '<button class="outline-btn" data-action="mark-all-notifications-read">Mark all as read</button>' + badge(unread + ' unread', 'warning') : badge("All caught up", "success")) + content;
}

function renderPage(s, user) {
  if (ui.page === "Resources") return renderResources(s, user);
  if (ui.page === "Notifications") return renderNotifications(s, user);
  if (user.role === "TEACHER") {
    return ({ Assignments: renderAssignments, Monitor: renderMonitor, Reports: renderReports })[ui.page](s, user);
  }
  return ({ "My Work": renderMyWork, "My Team": renderStudentTeam, Tasks: renderStudentTasks, Progress: renderProgress, Reviews: renderReviews, Portfolio: renderPortfolio })[ui.page](s, user);
}

function renderAssignments(s, user) {
  const assignments = teacherAssignments(s, user);
  const form = `<section class="panel form-panel"><div class="panel-title-row"><div><span class="eyebrow">START WITH THE BRIEF</span><h2>New assignment</h2><p>Create the brief once. Kormochitro handles the team workflow.</p></div><div class="form-step">01 <span>/</span> 01</div></div><form data-form="create-assignment" class="form-grid"><label class="span-2">Assignment title<input name="title" required placeholder="e.g. Sustainable Campus Design Project"></label><label>Course / module<input name="courseName" placeholder="e.g. CSE 210"></label><label>Assignment type<select name="assignmentType"><option value="PRESENTATION">Presentation</option><option value="LAB_PROJECT">Lab project</option></select></label><label>Start date<input type="date" name="startDate" value="${todayISO()}" required></label><label>Deadline<input type="date" name="deadline" value="${addDays(todayISO(), 14)}" required></label><label>Maximum team size<select name="maxTeamSize"><option value="3" selected>3 students</option><option value="4">4 students</option><option value="5">5 students</option></select></label><label class="span-2">Brief / instructions<textarea name="description" rows="2" placeholder="What should students deliver?"></textarea></label><div class="span-2 form-footer"><span class="muted tiny">The app creates a unique join code automatically.</span><button class="primary-btn" type="submit">Create assignment <span>→</span></button></div></form></section>`;
  const cards = assignments.length ? `<div class="assignment-list">${assignments.map(a => {
    const javaSummary = s.javaAnalytics?.assignmentSummaries?.[a.id];
    const teams = javaSummary?.teamCount ?? s.projects.filter(p => p.assignmentId === a.id).length;
    const tasks = javaSummary?.taskCount ?? s.tasks.filter(t => s.projects.some(p => p.assignmentId === a.id && p.id === t.projectId)).length;
    const done = javaSummary?.completedTaskCount
      ?? s.tasks.filter(t => t.status === "COMPLETED" && s.projects.some(p => p.assignmentId === a.id && p.id === t.projectId)).length;
    const assignmentType = assignmentTypeFor(a);
    return `<article class="assignment-card"><div class="assignment-card-main"><div class="assignment-icon">${assignmentType === "LAB_PROJECT" ? "⌬" : "▧"}</div><div><div class="card-overline">${esc(a.courseName || "CLASS ASSIGNMENT")} · ${esc(ASSIGNMENT_TYPE_LABELS[assignmentType])}</div><h3>${esc(a.title)}</h3><p>${esc(a.description || "No additional instructions provided.")}</p><div class="meta-line"><span>◷ ${fmtDate(a.startDate)} – ${fmtDate(a.deadline)}</span><span>♧ ${teams} teams</span><span>✓ ${done}/${tasks} tasks completed</span></div></div></div><div class="join-code-wrap"><span class="tiny muted">CLASS JOIN CODE</span><div class="join-code">${esc(a.joinCode)} <button title="Copy code" data-action="copy" data-value="${esc(a.joinCode)}">▢</button></div><button class="text-btn small" data-action="select-assignment" data-id="${a.id}">View teams →</button></div></article>`;
  }).join("")}</div>` : empty("No assignments yet", "Create your first class assignment above. Students will use its join code to form teams.");
  return `${pageHeading("TEACHER WORKSPACE", "Assignments", "Set the brief, share one code, and let teams take it from there.", `<span class="soft-stat">${assignments.length} active assignment${assignments.length === 1 ? "" : "s"}</span>`)}${form}<div class="section-heading"><div><h2>Your assignments</h2><p>Join codes and class progress at a glance.</p></div></div>${cards}<section class="panel import-panel"><div><div class="eyebrow">OPTIONAL SETUP</div><h3>Already have a class spreadsheet?</h3><p>Import <code>StudentID,Name,Email,Team,Topic</code>. Students must register first; Student ID and email must match their accounts.</p><button type="button" class="text-btn small" data-action="download-roster-template">Download CSV template</button></div><form data-form="import-roster" class="import-controls"><select name="assignmentId" required>${assignments.map(a => `<option value="${a.id}">${esc(a.title)}</option>`).join("")}</select><label class="file-button">Choose CSV<input type="file" name="roster" accept=".csv,text/csv" required></label><button type="submit" class="outline-btn">Import roster</button></form></section>`;
}

function renderMonitor(s, user) {
  const views = [
    { id: "attention", label: "Attention", render: renderAttention },
    { id: "teams", label: "Teams", render: renderTeacherTeams },
    { id: "students", label: "Student records", render: renderTeacherStudents },
    { id: "presentation", label: "Progress", render: renderPresentation }
  ];
  const active = views.find(view => view.id === ui.monitorView) || views[0];
  return `<div class="filter-tabs monitor-tabs">${views.map(view => `<button type="button" data-action="monitor-view" data-view="${view.id}" class="${active.id === view.id ? "active" : ""}">${view.label}</button>`).join("")}</div>${active.render(s, user)}`;
}
function renderAttention(s, user) {
  const items = attentionItems(s, user.id);
  const counts = { HIGH: items.filter(i => i.level === "HIGH").length, MEDIUM: items.filter(i => i.level === "MEDIUM").length, LOW: items.filter(i => i.level === "LOW").length };
  return `${pageHeading("TEACHER WORKSPACE", "Attention", "Only the teams and tasks that need your attention. No dashboard hunting.", `<span class="soft-stat">${items.length} flagged item${items.length === 1 ? "" : "s"}</span>`)}<div class="attention-summary"><div><span>HIGH PRIORITY</span><b>${counts.HIGH}</b></div><div><span>NEEDS A LOOK</span><b>${counts.MEDIUM}</b></div><div><span>MONITOR</span><b>${counts.LOW}</b></div></div>${items.length ? `<div class="attention-list">${items.map(i => `<button class="attention-row" data-action="open-team" data-id="${i.projectId}"><span class="level-dot ${i.level.toLowerCase()}"></span><span class="attention-copy"><b>${esc(i.type)}</b><small>${esc(i.team)} · ${esc(i.message)}</small></span>${badge(i.level, i.level.toLowerCase())}<span class="row-arrow">→</span></button>`).join("")}</div>` : empty("Nothing needs your attention", "There are no overdue, stalled or flagged activities right now.")}`;
}

function renderTeacherTeams(s, user) {
  const assignments = teacherAssignments(s, user);
  const current = selectedAssignment(s, user);
  const projects = current ? s.projects.filter(p => p.assignmentId === current.id) : [];
  const opened = projects.find(p => p.id === ui.selectedTeamId) || null;
  const teamCards = projects.length ? `<div class="team-grid">${projects.map(p => `<button class="team-card ${opened?.id === p.id ? "selected" : ""}" data-action="open-team" data-id="${p.id}"><div class="team-card-top"><div class="team-avatar">${initials(p.name)}</div>${badge(`${teamCompletion(s, p)}% complete`, teamCompletion(s, p) === 100 ? "success" : "neutral")}</div><h3>${esc(p.name)}</h3><p>${esc(p.topic)}</p><div class="team-card-footer"><span>${p.memberIds.length} members</span><span>${tasksForProject(s, p.id).length} tasks <b>→</b></span></div></button>`).join("")}</div>` : empty("No teams yet", "Share the assignment join code with students so they can create teams.");
  const assignmentSelect = `<select class="compact-select" data-change="assignment-select">${assignments.map(a => `<option value="${a.id}" ${a.id === current?.id ? "selected" : ""}>${esc(a.title)}</option>`).join("")}</select>`;
  return `${pageHeading("TEACHER WORKSPACE", "Teams", "Inspect contribution, evidence, peer votes and the complete activity trail.", assignmentSelect)}${teamCards}${opened && projects.some(p => p.id === opened.id) ? renderTeacherTeamDetail(s, opened, user) : ""}`;
}

function renderTeacherTeamDetail(s, project, teacher) {
  const tasks = tasksForProject(s, project.id).slice().sort((x, y) => x.deadline.localeCompare(y.deadline));
  const allocation = (s.taskDistributions || []).find(item => item.teamId === project.id);
  const members = membersForProject(s, project);
  const rows = tasks.length ? tasks.map(task => {
    const votes = taskVotes(s, task);
    const evidence = renderTaskSubmissions(s, task);
    const decision = task.status === "COMPLETED" ? "—" : task.reviewRound > 0 && ["IN_REVIEW", "IN_PROGRESS"].includes(task.status)
      ? '<div class="override-cell"><form data-form="override-task"><input type="hidden" name="taskId" value="' + task.id + '"><input name="note" placeholder="Reason required" required><div><button name="decision" value="ACCEPT" class="mini-btn accept" type="submit">Accept</button><button name="decision" value="RETURN" class="mini-btn return" type="submit">Return</button></div></form></div>'
      : '<span class="muted tiny">Awaiting first submission</span>';
    return '<tr><td><b>' + esc(task.title) + '</b><small>' + esc(task.taskType) + ' · ' + esc(task.description || "No instructions") + (task.expectedResult ? ' · Expected: ' + esc(task.expectedResult) : '') + '</small></td><td>' + esc(task.assigneeId ? fullName(s, task.assigneeId) : "Unassigned") + '</td><td>' + fmtDate(task.deadline) + '</td><td>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</td><td>' + evidence + '</td><td>' + (votes.length ? votes.map(vote => '<div class="vote-line"><b>' + esc(shortName(s, vote.reviewerId)) + '</b>: ' + esc(vote.decision.replaceAll("_", " ")) + '<small>Round ' + vote.round + ' · ' + fmtDateTime(vote.createdAt) + '</small><small>' + esc(vote.comment || (vote.decision === "ACCEPT" ? "Accepted without comment." : "—")) + '</small></div>').join("") : '<span class="muted tiny">No votes</span>') + '</td><td>' + decision + '</td></tr>';
  }).join("") : '<tr><td colspan="7">No tasks have been added to this team board board yet.</td></tr>';
  const audit = s.audit.filter(entry => entry.projectId === project.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const completion = teamCompletion(s, project);
  return '<section class="panel team-detail-panel"><div class="panel-title-row"><div><div class="eyebrow">TEAM INSPECTION</div><h2>' + esc(project.name) + '</h2><p>' + esc(project.topic) + ' · Created by ' + esc(fullName(s, project.createdBy)) + '</p></div>' + badge(completion + '% complete', "success") + '</div><div class="member-chips">' + members.map(member => '<span class="member-chip"><span class="avatar tiny-avatar">' + initials(member.name) + '</span><span><b>' + esc(member.name) + '</b><small>' + (member.id === project.createdBy ? "Team lead" : "Member") + '</small></span><button class="text-btn small" type="button" data-action="view-student-record" data-id="' + member.id + '" data-assignment-id="' + project.assignmentId + '">View record</button></span>').join("") + '</div><div class="team-progress-summary"><div class="team-progress-heading"><div><span class="eyebrow">ACCEPTED TASKS</span><strong>' + completion + '%</strong></div><span>' + tasks.filter(task => task.status === "COMPLETED").length + ' / ' + tasks.length + '</span></div><div class="progress-track large"><span style="width:' + completion + '%"></span></div></div>' + renderTaskDistributionPanel(s, project, teacher, tasks, true) + '<div class="table-wrap"><table class="data-table wide-table"><thead><tr><th>Task</th><th>Owner</th><th>Deadline</th><th>Status</th><th>Evidence</th><th>Peer votes</th><th>Teacher decision</th></tr></thead><tbody>' + rows + '</tbody></table></div><div class="audit-section"><div class="section-heading"><div><h3>Audit trail</h3><p>Assignments, reassignment, submissions and teacher decisions.</p></div></div>' + (audit.length ? audit.map(entry => '<div class="audit-row"><span class="audit-mark">↳</span><div><b>' + esc(entry.action.replaceAll("_", " ")) + '</b><small>' + esc(fullName(s, entry.actorId)) + ' · ' + fmtDateTime(entry.createdAt) + '</small><p>' + esc(entry.note || "—") + '</p></div></div>').join("") : '<span class="muted">No recorded activity yet.</span>') + '</div></section>';
}

function renderStudentPortfolioReport(report) {
  const view = buildStudentPortfolioSummary(report);
  const projectCards = view.projects.map(project => {
    const typeLabel = project.assignmentType === "PRESENTATION" ? "Presentation" : "Lab project";
    const tasks = Array.isArray(project.tasks) ? project.tasks : [];
    const done = tasks.filter(task => task.status === "COMPLETED").length;
    const sampleBadge = project.isDemo ? badge("Sample showcase", "warning") : badge("Recorded activity", "success");
    const technologyList = (project.technologies || []).map(item => '<span class="portfolio-tech-chip">' + esc(item) + '</span>').join("");
    const taskRows = tasks.length ? tasks.map(task =>
      '<tr><td><b>' + esc(task.title) + '</b><small>' + esc(task.description || "") + '</small></td><td>' + esc(task.taskType || "—") + '</td><td>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</td></tr>'
    ).join("") : '<tr><td colspan="3" class="muted">Participation is recorded; no individual task rows are attached to this project.</td></tr>';
    return '<article class="portfolio-project-card">' +
      '<div class="portfolio-project-top"><div><div class="portfolio-project-tags">' + badge(typeLabel, "indigo") + sampleBadge + '</div><h3>' + esc(project.title) + '</h3><p>' + esc(project.courseName || project.courseLabel || "Academic project") + ' · ' + esc(project.teamName || "Team not recorded") + '</p></div><div class="portfolio-project-count"><b>' + done + '/' + tasks.length + '</b><small>completed tasks</small></div></div>' +
      '<div class="portfolio-project-topic">' + esc(project.topic || "Project topic not recorded") + '</div>' +
      (project.roleTitle ? '<p class="portfolio-role"><b>Contribution area:</b> ' + esc(project.roleTitle) + '</p>' : '') +
      (project.summary ? '<p>' + esc(project.summary) + '</p>' : '') +
      (project.contribution ? '<p class="portfolio-contribution">' + esc(project.contribution) + '</p>' : '') +
      (technologyList ? '<div class="portfolio-tech-list">' + technologyList + '</div>' : '') +
      '<div class="portfolio-task-table"><table class="data-table"><thead><tr><th>Task / contribution</th><th>Task type</th><th>Status</th></tr></thead><tbody>' + taskRows + '</tbody></table></div>' +
      '<div class="portfolio-project-foot"><span>' + (project.startDate ? 'Started ' + fmtDate(project.startDate) : 'Project participation') + '</span><span>' + esc(project.source || (project.isDemo ? "Sample showcase" : "Recorded activity")) + '</span></div>' +
      '</article>';
  }).join("");

  const skillCards = view.skills.map(skill => {
    const progress = Math.min(100, Math.round(skill.completedCount / 10 * 100));
    const sourceText = skill.sampleCount
      ? skill.recordedCount + ' recorded · ' + skill.sampleCount + ' sample'
      : skill.recordedCount + ' recorded';
    return '<article class="portfolio-skill-card">' +
      '<div class="portfolio-skill-head"><div><h3>' + esc(skill.label) + '</h3><p>' + esc(skill.detail) + '</p></div><span class="portfolio-skill-level">' + esc(skill.level) + '</span></div>' +
      '<div class="portfolio-skill-meter"><span style="width:' + progress + '%"></span></div>' +
      '<div class="portfolio-skill-meta"><b>' + skill.completedCount + ' completed task' + (skill.completedCount === 1 ? '' : 's') + '</b><span>' + esc(sourceText) + '</span></div>' +
      '</article>';
  }).join("");

  return '<div class="portfolio-report-page">' +
    '<div class="portfolio-report-toolbar no-print"><button class="outline-btn" data-action="portfolio-back">← Back to student records</button><div><button class="outline-btn" data-action="portfolio-csv">Export CSV</button><button class="primary-btn" data-action="portfolio-print">Export PDF / Print</button></div></div>' +
    '<article class="portfolio-report-document">' +
      '<div class="portfolio-report-masthead"><div><span class="eyebrow">KORMOCHITRO · STUDENT PORTFOLIO</span><h1>' + esc(view.student.name || "Student") + '</h1><p>Student ID ' + esc(view.student.loginId || "—") + ' · ' + esc(view.student.email || "") + '</p></div><div class="portfolio-report-stamp"><b>TEACHER VIEW</b><span>Graduate portfolio preview</span></div></div>' +
      (view.sampleProjectCount ? '<div class="portfolio-sample-notice"><b>Preview includes sample showcase content.</b><span>' + view.sampleProjectCount + ' illustrative projects and ' + view.sampleCompletedTaskCount + ' sample task completions are marked separately and are not verified academic records.</span></div>' : '') +
      '<section class="portfolio-report-summary"><div class="eyebrow">QUICK SUMMARY</div><p>' + esc(view.summary) + '</p></section>' +
      '<section class="portfolio-report-metrics">' +
        '<div><span>PROJECTS</span><b>' + view.projectCount + '</b><small>' + view.recordedProjectCount + ' recorded · ' + view.sampleProjectCount + ' sample</small></div>' +
        '<div><span>COMPLETED TASKS</span><b>' + view.completedTaskCount + '</b><small>' + view.recordedCompletedTaskCount + ' recorded · ' + view.sampleCompletedTaskCount + ' sample</small></div>' +
        '<div><span>PRESENTATIONS</span><b>' + view.presentationProjectCount + '</b><small>Presentation-based projects</small></div>' +
        '<div><span>SKILL AREAS</span><b>' + view.skills.length + '</b><small>Based on completed task types</small></div>' +
      '</section>' +
      '<section class="portfolio-report-section"><div class="portfolio-section-heading"><div><span class="eyebrow">CAPABILITY SNAPSHOT</span><h2>Skills & activity levels</h2><p>Levels are activity indicators calculated from completed tasks, not formal examinations or professional certification.</p></div></div>' +
        (skillCards ? '<div class="portfolio-skill-grid">' + skillCards + '</div>' : '<p class="muted">No completed tasks have been recorded yet.</p>') +
        '<div class="portfolio-level-legend"><b>Level guide</b><span>1–2 Beginner</span><span>3–5 Developing</span><span>6–9 Proficient</span><span>10+ Advanced</span></div>' +
      '</section>' +
      '<section class="portfolio-report-section"><div class="portfolio-section-heading"><div><span class="eyebrow">PROJECT HISTORY</span><h2>Projects & presentations</h2><p>Recorded assignment participation is separated from illustrative sample showcase projects.</p></div><div class="portfolio-project-type-counts"><span>' + view.labProjectCount + ' lab projects</span><span>' + view.presentationProjectCount + ' presentations</span></div></div>' +
        '<div class="portfolio-project-list">' + (projectCards || '<p class="muted">No projects have been recorded yet.</p>') + '</div>' +
      '</section>' +
      '<footer class="portfolio-report-footer"><span>Generated from Kormochitro student and task records.</span><span>Generated ' + esc(view.generatedAt ? fmtDateTime(view.generatedAt) : fmtDateTime(nowISO())) + '</span></footer>' +
    '</article>' +
  '</div>';
}

function exportStudentPortfolioCsv(report) {
  const view = buildStudentPortfolioSummary(report);
  const rows = [
    ["Section","Student","Project","Course","Project Type","Role / Contribution","Task","Task Type","Status","Source"]
  ];
  rows.push(["Summary",view.student.name,"","","","","Projects: " + view.projectCount + "; Completed tasks: " + view.completedTaskCount,"","","Recorded projects: " + view.recordedProjectCount + "; Sample projects: " + view.sampleProjectCount]);
  view.projects.forEach(project => {
    const tasks = Array.isArray(project.tasks) ? project.tasks : [];
    if (!tasks.length) rows.push(["Project",view.student.name,project.title,project.courseName || project.courseLabel,project.assignmentType,project.roleTitle || "", "", "", "Participation",project.isDemo ? "Sample showcase" : "Recorded activity"]);
    tasks.forEach(task => rows.push([
      "Task",view.student.name,project.title,project.courseName || project.courseLabel,project.assignmentType,
      project.roleTitle || "",task.title,task.taskType,statusLabel(task.status),
      project.isDemo ? "Sample showcase" : "Recorded activity"
    ]));
  });
  view.skills.forEach(skill => rows.push([
    "Skill",view.student.name,"","","",skill.label,
    skill.completedCount + " completed tasks (" + skill.recordedCount + " recorded, " + skill.sampleCount + " sample)",
    skill.taskType,skill.level,"Activity-based level"
  ]));
  const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replaceAll('"','""') + '"').join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "kormochitro-portfolio-" + String(view.student.loginId || "student") + ".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast("Student portfolio CSV exported.");
}

function renderTeacherStudents(s, user) {
  const assignments = teacherAssignments(s, user);
  const current = selectedAssignment(s, user);
  const projects = current ? s.projects.filter(project => project.assignmentId === current.id) : [];
  const studentIds = [...new Set(projects.flatMap(project => project.memberIds))];
  const students = studentIds.map(id => userById(s, id)).filter(Boolean).sort((x, y) => x.name.localeCompare(y.name));
  const selected = students.find(student => student.id === ui.selectedStudentId) || students[0] || null;
  ui.selectedStudentId = selected?.id || "";
  const assignmentSelect = '<select class="compact-select" data-change="assignment-select">' + assignments.map(item => '<option value="' + item.id + '" ' + (item.id === current?.id ? "selected" : "") + '>' + esc(item.title) + '</option>').join("") + '</select>';
  if (!current) return pageHeading("TEACHER WORKSPACE", "Student records", "Review assigned and accepted work.", assignmentSelect) + empty("No assignments yet", "Create an assignment and invite students first.");
  if (!selected) return pageHeading("TEACHER WORKSPACE", "Student records", "Review assigned and accepted work.", assignmentSelect) + empty("No students yet", "Students appear after they join an assignment.");
  if (ui.portfolioReport?.student?.id === selected.id) return renderStudentPortfolioReport(ui.portfolioReport);
  const selectedProjects = projects.filter(project => project.memberIds.includes(selected.id));
  const tasks = s.tasks.filter(task => task.assigneeId === selected.id && selectedProjects.some(project => project.id === task.projectId));
  const completed = tasks.filter(task => task.status === "COMPLETED");
  const javaReportRow = s.javaAnalytics?.reportRows?.[current.id]?.find(row => row.studentId === selected.loginId);
  const assignedCount = javaReportRow?.assigned ?? tasks.length;
  const completedCount = javaReportRow?.completed ?? completed.length;
  const firstTime = javaReportRow?.firstTimePercent
    ?? (completed.length ? Math.round(completed.filter(task => task.reviewRound === 1).length / completed.length * 100) : 0);
  const studentSelect = '<select class="compact-select" data-change="student-select">' + students.map(student => '<option value="' + student.id + '" ' + (student.id === selected.id ? "selected" : "") + '>' + esc(student.name) + ' · ' + esc(student.loginId) + '</option>').join("") + '</select>';
  const taskRows = tasks.slice().sort((x, y) => y.deadline.localeCompare(x.deadline)).map(task => '<tr><td><b>' + esc(task.title) + '</b><small>' + esc(task.taskType) + '</small></td><td>' + esc(projectForTask(s, task)?.name || "Team") + '</td><td>' + fmtDate(task.deadline) + '</td><td>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</td></tr>').join("");
  const portfolioButton = isCloudMode()
    ? '<button class="primary-btn" data-action="open-student-portfolio" data-id="' + selected.id + '" data-assignment-id="' + current.id + '">Open graduate portfolio →</button>'
    : '';
  return pageHeading("TEACHER WORKSPACE", "Student records", "A clear record of tasks assigned and accepted in this class.", assignmentSelect) +
    '<section class="panel student-record-filters"><div><label>Student</label>' + studentSelect + '</div><div class="record-scope-note"><span class="eyebrow">RECORD SCOPE</span><p>Only teams and assignments you teach are included.</p></div><div class="student-portfolio-action">' + portfolioButton + '</div></section>' +
    '<section class="portfolio-hero teacher-student-hero"><div><span class="eyebrow">STUDENT WORK RECORD</span><h2>' + esc(selected.name) + '</h2><p>' + esc(selected.loginId) + ' · ' + esc(selected.email || "No email") + '</p></div><div class="portfolio-score"><b>' + completedCount + '</b><span>accepted tasks</span></div></section>' +
    '<div class="portfolio-stats"><div><span>ASSIGNED TASKS</span><b>' + assignedCount + '</b></div><div><span>ACCEPTED TASKS</span><b>' + completedCount + '</b></div><div><span>OPEN TASKS</span><b>' + (assignedCount - completedCount) + '</b></div><div><span>FIRST-TIME ACCEPTED</span><b>' + firstTime + '%</b></div></div>' +
    '<section class="panel"><div class="section-heading"><div><h2>Assigned work</h2><p>Each task has evidence and review history where submitted.</p></div></div>' + (taskRows ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Task</th><th>Team</th><th>Deadline</th><th>Status</th></tr></thead><tbody>' + taskRows + '</tbody></table></div>' : empty("No assigned work yet", "Tasks appear when a team lead distributes work.")) + '</section>';
}

function renderPresentation(s, user) {
  const assignments = teacherAssignments(s, user);
  const current = selectedAssignment(s, user);
  const projects = current ? s.projects.filter(project => project.assignmentId === current.id) : [];
  const project = projects.find(item => item.id === ui.selectedTeamId) || projects[0];
  const assignmentSelect = '<select class="compact-select" data-change="assignment-select">' + assignments.map(item => '<option value="' + item.id + '" ' + (item.id === current?.id ? "selected" : "") + '>' + esc(item.title) + '</option>').join("") + '</select>';
  if (!projects.length) return pageHeading("TEACHER WORKSPACE", "Progress", "A clear view of team and individual completion.", assignmentSelect) + empty("No team data yet", "Teams appear after students join an assignment.");
  if (!project) return pageHeading("TEACHER WORKSPACE", "Contribution", "A clear view of team and individual completion.", assignmentSelect);
  const tasks = tasksForProject(s, project.id);
  const members = membersForProject(s, project);
  const completion = teamCompletion(s, project);
  const memberLoads = memberTaskLoad(s, project);
  const rows = members.map(member => {
    const load = memberLoads.find(item => item.userId === member.id);
    const done = load?.completed || 0;
    const assigned = load?.assigned || 0;
    const percent = load?.percent || 0;
    return '<tr><td><b>' + esc(member.name) + '</b><small>' + (member.id === project.createdBy ? "Team lead" : "Member") + '</small></td><td>' + done + '/' + assigned + '</td><td><div class="progress-track"><span style="width:' + percent + '%"></span></div>' + percent + '%</td></tr>';
  }).join("");
  const evidence = tasks.filter(task => task.evidence || (s.submissions || []).some(entry => entry.taskId === task.id)).map(task => '<div class="evidence-row"><span class="evidence-check">✓</span><div><b>' + esc(task.title) + '</b><small>' + esc(fullName(s, task.assigneeId)) + ' · ' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</small>' + renderTaskSubmissions(s, task) + '</div></div>').join("");
  return pageHeading("TEACHER WORKSPACE", "Progress", "Accepted work and assigned task completion, without self-reported hours.", assignmentSelect) +
    '<div class="presentation-controls"><div><label>Presenting team</label><select data-change="team-select" class="compact-select">' + projects.map(item => '<option value="' + item.id + '" ' + (item.id === project.id ? "selected" : "") + '>' + esc(item.name) + '</option>').join("") + '</select></div><div class="present-topic"><span class="eyebrow">PROJECT TOPIC</span><b>' + esc(project.topic) + '</b></div></div>' +
    '<section class="panel"><div class="panel-title-row"><div><h2>Team progress</h2><p>Completion increases when submitted work is accepted.</p></div>' + badge(completion + '% complete', "success") + '</div><div class="progress-track large"><span style="width:' + completion + '%"></span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Member</th><th>Accepted / assigned</th><th>Completion</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>' +
    '<section class="panel"><div class="section-heading"><div><h2>Submitted evidence</h2><p>Open submitted work during the presentation.</p></div></div>' + (evidence || empty("No submitted evidence yet", "Evidence appears after a student submits work.")) + '</section>';
}

function renderReports(s, user) {
  const assignments = teacherAssignments(s, user);
  const current = selectedAssignment(s, user);
  const rows = current ? reportRows(s, current.id) : [];
  const options = assignments.map(item => '<option value="' + item.id + '" ' + (item.id === current?.id ? "selected" : "") + '>' + esc(item.title) + '</option>').join("");
  const body = rows.length ? '<div class="panel table-panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>Team / Topic</th><th>Student</th><th>Assigned</th><th>Accepted</th><th>First-time</th><th>On-time</th><th>Reviews</th><th>Flags</th></tr></thead><tbody>' + rows.map(row => '<tr><td><b>' + esc(row.team) + '</b><small>' + esc(row.topic) + '</small></td><td><b>' + esc(row.name) + '</b><small>' + esc(row.studentId) + '</small></td><td>' + row.assigned + '</td><td>' + row.completed + '</td><td>' + row.firstTime + '</td><td>' + row.onTime + '</td><td>' + row.reviewsGiven + '</td><td>' + row.flags + '</td></tr>').join("") + '</tbody></table></div></div>' : empty("No report rows yet", "Create teams and distribute tasks to populate the class report.");
  return pageHeading("TEACHER WORKSPACE", "Reports", "A simple class report based on task ownership and accepted work.", '<button class="primary-btn" data-action="export-report" ' + (current ? "" : "disabled") + '>↓ Export class CSV</button>') +
    '<section class="panel report-controls"><div><label>Assignment</label><select class="compact-select" data-change="assignment-select">' + options + '</select></div><div class="report-note"><span class="eyebrow">REPORT CONTENTS</span><p>Team, topic, student, assigned tasks, accepted tasks, first-time and on-time completion, reviews and attention flags.</p></div></section>' + body;
}

function renderMyWork(s, user) {
  const portfolio = portfolioForUser(s, user.id);
  const tasks = portfolio.openTasks || ownTasks(s, user).filter(task => task.status !== "COMPLETED");
  const review = reviewQueue(s, user);
  const projects = userProjects(s, user);
  const active = tasks.length ? '<div class="work-list">' + tasks.map(task => workRow(s, task, "mine")).join("") + '</div>' : empty("Your task list is clear", "When your team distributes work, your assigned tasks will show up here.");
  const pendingReview = review.length ? '<div class="work-list">' + review.map(task => workRow(s, task, "review")).join("") + '</div>' : empty("No reviews waiting", "Teammates' submissions that need your vote will appear here.");
  const progress = projects.map(project => {
    const load = memberTaskLoad(s, project).find(item => item.userId === user.id);
    const assigned = load?.assigned || 0;
    const done = load?.completed || 0;
    const percent = load?.percent || 0;
    return '<section class="panel project-progress"><div class="panel-title-row"><div><h3>' + esc(project.name) + '</h3><p>' + esc(project.topic) + '</p></div><b>' + percent + '%</b></div><div class="progress-track"><span style="width:' + percent + '%"></span></div><small>' + done + ' of ' + assigned + ' assigned tasks accepted</small></section>';
  }).join("");
  return pageHeading("STUDENT WORKSPACE", "Good " + greeting() + ", " + user.name.split(" ")[0], "Your tasks, team progress and reviews — all in one place.", '<span class="soft-stat">' + tasks.length + ' open tasks</span>') +
    '<div class="mywork-stats"><div><span>MY OPEN TASKS</span><b>' + tasks.length + '</b><small>Across your teams</small></div><div><span>REVIEW NEEDED</span><b>' + review.length + '</b><small>Waiting for your vote</small></div><div><span>ACCEPTED WORK</span><b>' + portfolio.completed.length + '</b><small>Across your teams</small></div></div>' +
    (progress ? '<div class="section-heading"><div><h2>My progress</h2><p>Completion is based on accepted tasks.</p></div></div>' + progress : '') +
    '<div class="section-heading"><div><h2>Do now</h2><p>Your assigned tasks, ordered by deadline.</p></div><button class="text-btn" data-action="navigate" data-page="Tasks">All team tasks →</button></div>' + active +
    '<div class="section-heading second-section"><div><h2>Review needed</h2><p>Give useful feedback. You can never review your own work.</p></div><button class="text-btn" data-action="navigate" data-page="Reviews">Open reviews →</button></div>' + pendingReview;
}
function greeting() { const hour = new Date().getHours(); return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"; }
function workRow(s, task, kind) {
  const project = projectForTask(s, task);
  const owner = fullName(s, task.assigneeId);
  const latestVotes = task.reviewRound ? taskVotes(s, task).filter(vote => vote.round === task.reviewRound) : [];
  const wasReturned = s.audit.some(entry => entry.taskId === task.id && ["PEER_RETURNED", "TEACHER_RETURN"].includes(entry.action));
  const needsRework = kind === "mine" && task.status === "IN_PROGRESS" && task.reviewRound > 0 && (latestVotes.some(vote => vote.decision !== "ACCEPT") || wasReturned);
  return '<button class="work-row" data-action="navigate" data-page="' + (kind === "review" ? "Reviews" : "Progress") + '" data-task="' + task.id + '"><span class="work-type ' + task.taskType.toLowerCase() + '">' + task.taskType.slice(0, 3) + '</span><span class="work-main"><b>' + esc(task.title) + '</b><small>' + esc(project?.name || "Team") + ' · ' + (kind === "review" ? 'Submitted by ' + esc(owner) : 'Assigned to you') + '</small></span><span class="work-due ' + (task.deadline < todayISO() ? "overdue-text" : "") + '">' + (task.deadline < todayISO() ? "Overdue" : "Due " + fmtDate(task.deadline)) + '</span>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + (needsRework ? badge("Changes requested", "warning") : "") + '<span class="row-arrow">→</span></button>';
}

function renderStudentTeam(s, user) {
  const projects = userProjects(s, user);
  const joinPanel = `<section class="panel join-panel"><div class="join-copy"><div class="eyebrow">JOIN YOUR CLASS</div><h2>Enter an assignment code</h2><p>Use the code your teacher shared to find your team space.</p></div><form data-form="lookup-code" class="join-form"><input name="joinCode" placeholder="e.g. KRM-8Q4M" required maxlength="8" value=""><button class="primary-btn" type="submit">Find assignment <span>→</span></button></form></section>`;
  let lookup = "";
  if (ui.joinAssignmentId) {
    const a = s.assignments.find(x => x.id === ui.joinAssignmentId) || ui.joinAssignment;
    if (a) {
      const aProjects = isCloudMode() ? ui.joinTeams : s.projects.filter(p => p.assignmentId === a.id);
      lookup = `<section class="panel lookup-panel"><div class="panel-title-row"><div><div class="eyebrow">ASSIGNMENT FOUND</div><h2>${esc(a.title)}</h2><p>${esc(a.courseName)} · Deadline ${fmtDate(a.deadline)} · Max ${a.maxTeamSize} per team</p></div><button class="icon-button" data-action="clear-lookup">×</button></div><div class="team-grid">${aProjects.map(p => { const count = p.memberCount ?? p.memberIds.length; const capacity = p.capacity ?? a.maxTeamSize; return `<div class="team-card static-team-card"><div class="team-card-top">${badge(`${count}/${capacity} members`, count >= capacity ? "warning" : "success")}</div><h3>${esc(p.name)}</h3><p>${esc(p.topic)}</p><div class="team-card-footer"><span>${isCloudMode() ? `${count} joined` : p.memberIds.map(id => esc(shortName(s, id))).join(", ")}</span>${count < capacity ? `<button class="text-btn small" data-action="join-team" data-id="${p.id}">Join team →</button>` : badge("Full", "neutral")}</div></div>`; }).join("")}${`<div class="team-card create-team-card"><h3>Create a new team</h3><form data-form="create-team"><input type="hidden" name="assignmentId" value="${a.id}"><label>Team name<input name="name" required placeholder="e.g. Byte Builders"></label><label>Project topic<input name="topic" required placeholder="What are you working on?"></label><button class="primary-btn full-btn" type="submit">Create team</button></form></div>`}</div></section>`;
    }
  }
  const ownTeams = projects.length ? projects.map(p => renderStudentTeamDetail(s, p, user)).join("") : empty("You haven't joined a team yet", "Enter the assignment code above, then join an existing team or create your own.");
  return `${pageHeading("STUDENT WORKSPACE", "Your team space", "Join an assignment and organize your team’s work.")}${joinPanel}${lookup}<div class="section-heading"><div><h2>Your teams</h2><p>Team roles, task ownership and project progress.</p></div></div>${ownTeams}`;
}

function renderTaskDistributionPanel(s, project, user, tasks, teacherView = false) {
  const allocation = (s.taskDistributions || []).find(item => item.teamId === project.id);
  const parents = (s.taskDistributionParents || []).filter(item => item.teamId === project.id).sort((a,b)=>a.displayOrder-b.displayOrder);
  if (!allocation) {
    if (tasks.length) return '<section class="panel distribution-setup-panel"><h3>Existing task board</h3><p>This team already has tasks from the previous workflow. The fixed distribution will not overwrite existing work.</p></section>';
    if (![3,4,5].includes(project.memberIds.length)) return '<section class="panel distribution-setup-panel"><h3>Task distribution unavailable</h3><p>Fixed templates support teams of exactly 3, 4 or 5 members. This team currently has '+project.memberIds.length+'.</p></section>';
    if (teacherView || project.createdBy !== user.id) return '<section class="panel distribution-setup-panel"><h3>Task distribution not generated</h3><p>The team lead can generate the fixed template.</p></section>';
    const key = ({3:"A",4:"B",5:"C"})[project.memberIds.length];
    return '<section class="panel distribution-setup-panel"><div class="eyebrow">FIXED TASK TEMPLATES</div><h3>Generate team task distribution</h3><p>Template '+key+' is selected automatically for '+project.memberIds.length+' members. Parent tasks are shuffled; each member receives one complete parent task.</p><div class="distribution-rule-list"><span>One parent task per member</span><span>10 points per individual task</span><span>Equal task counts and points per member</span><span>Saved allocation — no reshuffling on refresh</span></div><form data-form="generate-task-distribution"><input type="hidden" name="projectId" value="'+project.id+'"><button class="primary-btn" type="submit">Generate task distribution <span>→</span></button></form></section>';
  }
  const totalTasks = tasks.filter(task=>task.parentTaskId);
  const perMemberPoints = parents.length ? totalTasks.reduce((sum,task)=>sum+Number(task.workloadPoints || 10),0)/parents.length : 0;
  const cards = parents.map(parent=>{
    const children = totalTasks.filter(task=>task.parentTaskId===parent.id).sort((a,b)=>a.title.localeCompare(b.title));
    return '<article class="distribution-parent-card"><div class="distribution-parent-head"><div><span class="eyebrow">'+parent.parentCode+'</span><h3>'+esc(parent.title)+'</h3><small>Assigned to '+esc(fullName(s,parent.assigneeId))+(parent.assigneeId===user.id?' · You':'')+'</small></div><div class="distribution-points">'+children.reduce((sum,task)=>sum+Number(task.workloadPoints || 10),0)+'<small>points</small></div></div><div class="distribution-child-list">'+children.map(task=>'<div class="distribution-child-row"><div><b>'+esc(task.title)+'</b><small>'+esc(task.description || '')+'</small></div><div>'+badge(statusLabel(task.status),statusClass(task.status).replace("status-",""))+'<small>'+Number(task.workloadPoints || 10)+' pts</small></div></div>').join('')+'</div></article>';
  }).join('');
  return '<section class="distribution-section"><div class="section-heading"><div><div class="eyebrow">SAVED ALLOCATION · TEMPLATE '+esc(allocation.templateKey)+'</div><h3>Parent task distribution</h3><p>Each member owns one complete parent task. This allocation is stored and will not change on refresh.</p></div>'+badge(allocation.teamSize+' members','success')+'</div><div class="distribution-summary"><div><b>'+parents.length+'</b><small>Parent tasks</small></div><div><b>'+totalTasks.length+'</b><small>Individual tasks</small></div><div><b>'+perMemberPoints+'</b><small>Points per member</small></div></div><div class="distribution-parent-grid">'+cards+'</div></section>';
}

function renderStudentTeamDetail(s, project, user) {
  const assignment = assignmentForProject(s, project);
  const lead = project.createdBy === user.id;
  const tasks = tasksForProject(s, project.id).slice().sort((x, y) => x.deadline.localeCompare(y.deadline));
  const allocation = (s.taskDistributions || []).find(item => item.teamId === project.id);
  const loads = memberTaskLoad(s, project);
  const completion = teamCompletion(s, project);
  const openRequests = s.javaAnalytics?.openHandoverRequestsByTeam?.[project.id]
    || (s.handoverRequests || []).filter(request =>
      request.status === "OPEN" && tasks.some(task => task.id === request.taskId)
    );
  const requestForTask = taskId => openRequests.find(request => request.taskId === taskId);
  const taskTypeLabels = { CODE: "Coding", DESIGN: "Design", DOCUMENT: "Writing / research", CALCULATION: "Calculation", PRESENTATION: "Presentation", OTHER: "General" };
  const javaStatus = s.javaAnalytics?.teamStatusCounts?.[project.id];
  const statusCounts = javaStatus ? [
    ["Accepted", javaStatus.completed, "accepted"],
    ["In progress", javaStatus.inProgress, "in-progress"],
    ["In review", javaStatus.inReview, "in-review"],
    ["Not started", javaStatus.pending, "pending"]
  ] : [
    ["Accepted", tasks.filter(t => t.status === "COMPLETED").length, "accepted"],
    ["In progress", tasks.filter(t => t.status === "IN_PROGRESS").length, "in-progress"],
    ["In review", tasks.filter(t => t.status === "IN_REVIEW").length, "in-review"],
    ["Not started", tasks.filter(t => t.status === "PENDING").length, "pending"]
  ];
  const statusSegments = tasks.length
    ? statusCounts.filter(row => row[1] > 0).map(row =>
        '<span class="status-progress-segment ' + row[2] + '" style="width:' + (row[1] / tasks.length * 100).toFixed(2) + '%" title="' + row[0] + ': ' + row[1] + '"></span>'
      ).join("")
    : '<span class="status-progress-empty">No tasks to track yet</span>';
  const statusLegend = statusCounts.map(row =>
    '<span class="status-count-item ' + row[2] + '"><i aria-hidden="true"></i><span>' + row[0] + '</span><b>' + row[1] + '</b></span>'
  ).join("");
  const memberBars = loads.map(load => {
    const person = userById(s, load.userId);
    const percent = load.assigned ? Math.round(load.completed / load.assigned * 100) : 0;
    return '<div class="member-progress"><div><b>' + esc(person?.name || "Member") + (load.userId === user.id ? ' <span class="muted tiny">(you)</span>' : '') + '</b><small>' + load.completed + '/' + load.assigned + ' accepted · ' + load.open + ' open</small></div><div class="progress-track"><span style="width:' + percent + '%"></span></div></div>';
  }).join("");
  const taskRows = tasks.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Task</th><th>Owner</th><th>Deadline</th><th>Status</th><th>Action</th></tr></thead><tbody>' + tasks.map(task => {
    const openRequest = requestForTask(task.id);
    let action = '<span class="muted tiny">—</span>';
    if (lead && ["PENDING", "IN_PROGRESS"].includes(task.status) && project.memberIds.length > 1 && !openRequest) {
      action = '<form data-form="reassign-task" class="reassign-form"><input type="hidden" name="taskId" value="' + task.id + '"><select name="newAssigneeId">' + project.memberIds.filter(id => id !== task.assigneeId).map(id => '<option value="' + id + '">' + esc(fullName(s, id)) + '</option>').join("") + '</select><input name="reason" maxlength="240" placeholder="Reason"><button class="mini-btn" type="submit">Move</button></form>';
    } else if (task.assigneeId === user.id && ["PENDING", "IN_PROGRESS"].includes(task.status) && !openRequest) {
      action = '<form data-form="request-handover" class="handover-request-form"><input type="hidden" name="taskId" value="' + task.id + '"><input name="reason" maxlength="500" placeholder="Why do you need a handover?" required><button class="mini-btn" type="submit">Ask for handover</button></form>';
    } else if (openRequest && lead) {
      action = badge("Handover requested", "warning");
    }
    const expected = task.expectedResult ? '<small>Expected: ' + esc(task.expectedResult) + '</small>' : '';
    return '<tr><td><b>' + esc(task.title) + '</b><small>' + esc(taskTypeLabels[task.taskType] || task.taskType) + ' · ' + esc(task.description || "No extra instructions.") + '</small>' + expected + '</td><td>' + esc(task.assigneeId ? fullName(s, task.assigneeId) : "Unassigned") + (task.assigneeId === user.id ? ' ' + badge("You", "indigo") : '') + '</td><td>' + fmtDate(task.deadline) + '</td><td>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</td><td>' + action + '</td></tr>';
  }).join("") + '</tbody></table></div>' : empty("No tasks yet", "The team lead can add tasks as the assignment takes shape.");
  const taskForm = lead && !allocation && tasks.length > 0
    ? '<section class="panel task-create-panel"><div class="section-heading"><div><h3>Add a task</h3><p>Create the work that this specific course and topic actually needs. Assign it now or leave it unassigned.</p></div></div><form data-form="create-team-task" class="task-create-form"><input type="hidden" name="projectId" value="' + project.id + '"><label>Task title<input name="title" required maxlength="160" placeholder="e.g. Build the sensor calibration circuit"></label><label>Category<select name="taskType">' + TASK_TYPES.map(type => '<option value="' + type + '">' + esc(taskTypeLabels[type] || type) + '</option>').join("") + '</select></label><label class="full-span">Instructions<textarea name="description" rows="2" maxlength="2000" placeholder="What needs to be done?"></textarea></label><label class="full-span">Expected result<textarea name="expectedResult" rows="2" maxlength="2000" placeholder="What should be ready when this task is finished?"></textarea></label><label>Deadline<input name="deadline" type="date" min="' + todayISO() + '" max="' + assignment.deadline + '" value="' + assignment.deadline + '" required></label><label>Owner<select name="assigneeId"><option value="">Leave unassigned</option>' + project.memberIds.map(id => '<option value="' + id + '">' + esc(fullName(s, id)) + '</option>').join("") + '</select></label><button class="primary-btn" type="submit">Add task</button></form></section>' : '';
  const handoverPanel = lead && openRequests.length
    ? '<section class="panel handover-panel"><div class="section-heading"><div><h3>Handover requests</h3><p>Someone needs help. Choose who will take over; task history and evidence stay attached.</p></div>' + badge(openRequests.length + ' open', "warning") + '</div>' + openRequests.map(request => {
      const task = tasks.find(item => item.id === request.taskId);
      if (!task) return "";
      return '<div class="handover-request-row"><div><b>' + esc(task.title) + '</b><small>Requested by ' + esc(fullName(s, request.requestedBy)) + ' · ' + fmtDateTime(request.createdAt) + '</small><p>' + esc(request.reason) + '</p></div><form data-form="resolve-handover"><input type="hidden" name="requestId" value="' + request.id + '"><select name="newAssigneeId" required>' + project.memberIds.filter(id => id !== task.assigneeId).map(id => '<option value="' + id + '">' + esc(fullName(s, id)) + '</option>').join("") + '</select><input name="note" maxlength="240" placeholder="Handover note"><button class="primary-btn" type="submit">Transfer task</button></form></div>';
    }).join("") + '</section>' : '';
  return '<section class="panel student-team-card"><div class="panel-title-row"><div><div class="eyebrow">' + esc(assignment?.courseName || "ASSIGNMENT") + '</div><h2>' + esc(project.name) + '</h2><p>' + esc(project.topic) + ' · ' + project.memberIds.length + '/' + (assignment?.maxTeamSize || "—") + ' members</p>' + deadlineChip(assignment?.deadline) + '</div>' + badge(lead ? "Team lead" : "Member", lead ? "indigo" : "neutral") + '</div><section class="team-progress-summary"><div class="team-progress-heading"><div><span class="eyebrow">TEAM COMPLETION</span><strong>' + completion + '%</strong></div><span>' + tasks.filter(t => t.status === "COMPLETED").length + ' of ' + tasks.length + ' tasks accepted</span></div><div class="status-progress-bar" role="img" aria-label="' + esc(statusCounts.map(row => row[0] + ": " + row[1]).join(", ")) + '">' + statusSegments + '</div><div class="status-counts">' + statusLegend + '</div></section><div class="section-heading compact-heading"><div><h3>Individual progress</h3><p>Accepted tasks compared with each member’s assigned work.</p></div></div><div class="member-progress-list">' + memberBars + '</div>' + taskForm + (allocation ? '' : handoverPanel) + (allocation ? '' : '<div class="section-heading table-heading"><div><h3>Team task board</h3><p>Build the task list around the course. Owners can change as the work changes.</p></div>' + (tasks.length ? badge(tasks.length + ' tasks', "neutral") : '') + '</div>') + (allocation ? renderTaskDistributionPanel(s, project, user, tasks) : tasks.length ? taskRows : renderTaskDistributionPanel(s, project, user, tasks)) + '</section>'; 
}

function renderStudentTasks(s, user) {
  const projects = userProjects(s, user);
  const tasks = s.tasks.filter(task => projects.some(project => project.id === task.projectId)).sort((x, y) => x.deadline.localeCompare(y.deadline));
  const filter = ui.statusFilter;
  const shown = filter === "ALL" ? tasks : tasks.filter(task => task.status === filter);
  const states = ["ALL", "PENDING", "IN_PROGRESS", "IN_REVIEW", "COMPLETED"];
  return pageHeading("STUDENT WORKSPACE", "Team tasks", "A shared view of the work and who owns each part.", '<span class="soft-stat">' + tasks.length + ' total tasks</span>') +
    '<div class="filter-tabs">' + states.map(value => '<button data-action="filter-tasks" data-value="' + value + '" class="' + (filter === value ? "active" : "") + '">' + (value === "ALL" ? "All tasks" : statusLabel(value)) + '</button>').join("") + '</div>' +
    (shown.length ? '<div class="panel table-panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>Task</th><th>Team</th><th>Owner</th><th>Deadline</th><th>Status</th></tr></thead><tbody>' + shown.map(task => '<tr><td><b>' + esc(task.title) + '</b><small>' + esc(task.taskType) + ' · ' + esc(task.description) + '</small></td><td>' + esc(projectForTask(s, task)?.name || "—") + '</td><td>' + esc(task.assigneeId ? fullName(s, task.assigneeId) : "Unassigned") + (task.assigneeId === user.id ? ' ' + badge("You", "indigo") : '') + '</td><td>' + fmtDate(task.deadline) + '</td><td>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</td></tr>').join("") + '</tbody></table></div></div>' : empty("No tasks in this view", "Try another status filter or join an assignment first."));
}

function renderProgress(s, user) {
  const tasks = ownTasks(s, user).filter(t => ["PENDING", "IN_PROGRESS", "IN_REVIEW"].includes(t.status));
  const chosen = tasks.find(t => t.id === ui.selectedTask) || tasks[0];
  if (!tasks.length) return `${pageHeading("STUDENT WORKSPACE", "Submit work", "Choose an assigned task and attach the work when it is ready.")}${empty("No task to submit", "Your assigned pending tasks will appear here.")}`;
  const reviewHistory = taskVotes(s, chosen);
  const feedback = reviewHistory.length ? `<section class="panel review-feedback-panel"><div class="section-heading"><div><h2>Peer review feedback</h2><p>Use your teammates' decisions to guide revisions.</p></div></div><div class="review-feedback-list">${reviewHistory.map(v => `<div class="audit-row"><span class="audit-mark">${v.decision === "ACCEPT" ? "✓" : v.decision === "REJECT" ? "×" : "↻"}</span><div><b>${esc(fullName(s, v.reviewerId))} · ${esc(v.decision.replaceAll("_", " "))}</b><small>Round ${v.round} · ${fmtDateTime(v.createdAt)}</small><p>${esc(v.comment || (v.decision === "ACCEPT" ? "Accepted without additional comment." : "No comment recorded."))}</p></div></div>`).join("")}</div></section>` : "";
  const priorEvidence = (s.submissions || []).some(entry => entry.taskId === chosen.id) || chosen.evidence
    ? `<section class="panel prior-evidence-panel"><div class="section-heading"><div><h2>Submission history</h2><p>Each version stays available while your team reviews the work.</p></div></div>${renderTaskSubmissions(s, chosen)}</section>`
    : "";
  const submitPanel = chosen.status === "IN_REVIEW"
    ? `<section class="panel submit-panel"><div class="section-heading"><div><h2>Submitted</h2><p>Your work is with your teammates for review. You can submit another version after changes are requested.</p></div>${badge("In review", "warning")}</div></section>`
    : `<section class="panel submit-panel"><div class="section-heading"><div><h2>${chosen.reviewRound ? "Submit a revised version" : "Submit your work"}</h2><p>Upload a document or paste a web link. You can add both and include a short note.</p></div></div><form data-form="submit-task" class="submission-form" enctype="multipart/form-data"><input type="hidden" name="taskId" value="${chosen.id}"><label>Document or presentation <span class="muted tiny">PDF, DOC/DOCX, PPT/PPTX, ODT or ODP · max 20 MB. Choose a file, then press Submit for review to upload it.</span><input name="file" type="file" data-file-input>
<span class="file-selection-status" data-file-status aria-live="polite">No file selected</span></label><label>Web link <span class="muted tiny">Optional when a file is attached</span><input name="webUrl" type="url" placeholder="https://drive.google.com/..."></label><label>Submission note <span class="muted tiny">Optional</span><textarea name="note" rows="2" maxlength="2000" placeholder="What should your reviewers look at?"></textarea></label>${isCloudMode() ? "" : `<p class="muted tiny">Demo mode only supports web links. Sign in with your Student ID/email and confirm the header says CONNECTED to upload a document.</p>`}<button class="primary-btn" type="submit">Submit for review <span>→</span></button></form></section>`;
  return `${pageHeading("STUDENT WORKSPACE", "Submit work", "Pick an assigned task, attach your work and send it for review.")}<div class="progress-layout"><section class="panel task-picker-panel"><div class="eyebrow">YOUR ASSIGNED TASKS</div>${tasks.map(t => `<button class="task-pick ${t.id === chosen.id ? "active" : ""}" data-action="pick-task" data-id="${t.id}"><b>${esc(t.title)}</b><small>${esc(projectForTask(s, t)?.name || "Team")} · ${fmtDate(t.deadline)}</small>${badge(statusLabel(t.status), statusClass(t.status).replace("status-", ""))}</button>`).join("")}</section><div class="progress-main"><section class="panel selected-task-panel"><div class="task-type-line">${badge(chosen.taskType, "indigo")}</div><h2>${esc(chosen.title)}</h2><p>${esc(chosen.description)}</p><div class="selected-task-meta"><span>Deadline <b>${fmtDate(chosen.deadline)}</b></span><span>Team <b>${esc(projectForTask(s, chosen)?.name || "—")}</b></span></div></section>${feedback}${priorEvidence}${submitPanel}</div></div>`;
}

function renderReviews(s, user) {
  const queue = reviewQueue(s, user);
  const assignedProjects = userProjects(s, user);
  const allReview = s.tasks.filter(t => t.status === "IN_REVIEW" && t.assigneeId !== user.id && assignedProjects.some(p => p.id === t.projectId));
  return `${pageHeading("STUDENT WORKSPACE", "Peer reviews", "Review the evidence, leave useful feedback and help your team finish strong.", `<span class="soft-stat">${queue.length} waiting for you</span>`)}${queue.length ? `<div class="review-list">${queue.map(t => renderReviewCard(s, t, user)).join("")}</div>` : empty("You're all caught up", "There are no teammate submissions waiting for your vote.")}${allReview.length && queue.length === 0 ? `<div class="muted tiny review-footnote">Your team has ${allReview.length} submission${allReview.length === 1 ? "" : "s"} in review, but you have already voted on the ones assigned to you.</div>` : ""}`;
}
function renderReviewCard(s, task, user) {
  const project = projectForTask(s, task);
  const votes = taskVotes(s, task).filter(v => v.round === task.reviewRound);
  const reviewers = project.memberIds.filter(id => id !== task.assigneeId);
  return `<section class="panel review-card"><div class="review-card-head"><div><div class="eyebrow">${esc(project.name)} · ROUND ${task.reviewRound}</div><h2>${esc(task.title)}</h2><p>Submitted by ${esc(fullName(s, task.assigneeId))} · ${fmtDateTime(task.submittedAt)}</p></div>${badge("Review needed", "warning")}</div><div class="evidence-box review-evidence"><span class="evidence-label">SUBMITTED EVIDENCE</span>${renderTaskSubmissions(s, task, task.reviewRound)}</div><div class="vote-status"><span class="tiny muted">VOTES SO FAR</span><div class="vote-avatars">${reviewers.map(id => { const v = votes.find(v => v.reviewerId === id); return `<span class="vote-avatar ${v ? v.decision.toLowerCase() : "waiting"}" title="${esc(fullName(s, id))}">${v ? v.decision === "ACCEPT" ? "✓" : v.decision === "REJECT" ? "×" : "…" : initials(fullName(s, id))}</span>`; }).join("")}<small>${votes.length}/${reviewers.length} submitted</small></div></div><form data-form="cast-vote" class="vote-form"><input type="hidden" name="taskId" value="${task.id}"><label>Feedback <span class="muted tiny">Required unless accepting</span><input name="comment" placeholder="What is good, or what needs work?"></label><div class="vote-actions"><button class="outline-btn" type="submit" name="decision" value="NEEDS_CHANGES">Needs changes</button><button class="danger-outline-btn" type="submit" name="decision" value="REJECT">Reject</button><button class="primary-btn" type="submit" name="decision" value="ACCEPT">Accept work <span>✓</span></button></div></form></section>`;
}

function renderPortfolio(s, user) {
  const data = portfolioForUser(s, user.id);
  const firstTime = data.firstTimePercent ?? (data.completed.length ? Math.round(data.completed.filter(task => task.reviewRound === 1).length / data.completed.length * 100) : 0);
  const rows = data.tasks.slice().sort((x, y) => y.deadline.localeCompare(x.deadline)).map(task => '<tr><td><b>' + esc(task.title) + '</b><small>' + esc(projectForTask(s, task)?.name || "Team") + ' · ' + esc(task.taskType) + '</small></td><td>' + fmtDate(task.deadline) + '</td><td>' + badge(statusLabel(task.status), statusClass(task.status).replace("status-", "")) + '</td></tr>').join("");
  return pageHeading("STUDENT WORKSPACE", "My portfolio", "A simple record of the work assigned to you and accepted by your teams.") +
    '<div class="portfolio-hero"><div><span class="eyebrow">YOUR TEAMWORK RECORD</span><h2>' + esc(user.name) + '</h2><p>' + esc(user.loginId) + ' · ' + esc(user.email || "No email") + '</p></div><div class="portfolio-score"><b>' + data.completed.length + '</b><span>accepted tasks</span></div></div>' +
    '<div class="portfolio-stats"><div><span>PROJECTS</span><b>' + data.assignmentCount + '</b></div><div><span>ASSIGNED TASKS</span><b>' + data.tasks.length + '</b></div><div><span>ACCEPTED TASKS</span><b>' + data.completed.length + '</b></div><div><span>FIRST-TIME ACCEPTED</span><b>' + firstTime + '%</b></div></div>' +
    '<section class="panel"><div class="section-heading"><div><h2>Work history</h2><p>Accepted tasks are marked complete; revisions remain in review history.</p></div></div>' +
    (rows ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Task</th><th>Deadline</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : empty("Your work history is empty", "Tasks assigned to you will appear here.")) + '</section>';
}

// ---------- Events ----------

async function refreshConnectedWorkspace() {
  const session = await getExistingSession();
  if (!session) throw new Error("Your session expired. Please sign in again.");
  const workspace = await loadCloudWorkspace(session.user);
  setCloudWorkspace(workspace);
  return workspace;
}

document.addEventListener("click", async event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const s = getState();
  const user = currentUser();
  try {
    if (action === "navigate") {
      ui.page = button.dataset.page;
      if (button.dataset.task) ui.selectedTask = button.dataset.task;
      render();
    } else if (action === "logout") {
      if (isCloudMode()) await signOutCloud();
      useDemoWorkspace(); ui.page = ""; ui.authMode = "login"; ui.joinAssignmentId = ""; ui.joinAssignment = null; ui.joinTeams = []; render();
    } else if (action === "auth-register") { ui.authMode = "register"; ui.authError = ""; render(); }
    else if (action === "auth-login") { ui.authMode = "login"; render(); }
    else if (action === "auth-demo") { ui.authError = ""; useDemoWorkspace(); ui.authMode = "demo"; render(); }
    else if (action === "reset-demo") {
      if (isCloudMode()) throw new Error("Connected workspace data cannot be reset from the browser.");
      if (!confirm("Reset all local changes and restore the original demo workspace?")) return;
      const oldUserId = s.sessionUserId;
      resetState();
      if (oldUserId && getState().users.some(u => u.id === oldUserId)) setSessionUser(oldUserId);
      ui.page = user?.role === "TEACHER" ? "Assignments" : "My Work"; ui.joinAssignmentId = ""; render(); toast("Demo workspace restored.");
    } else if (action === "copy") {
      const value = button.dataset.value;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(value).then(() => toast("Join code copied.")).catch(() => toast(`Join code: ${value}`, "info"));
      else toast(`Join code: ${value}`, "info");
    } else if (action === "monitor-view") {
      ui.monitorView = button.dataset.view || "attention"; ui.page = "Monitor"; render();
    } else if (action === "select-assignment") {
      ui.selectedAssignmentId = button.dataset.id; ui.selectedTeamId = ""; ui.monitorView = "teams"; ui.page = "Monitor"; render();
      document.querySelector("[data-change='assignment-select']")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (action === "open-team") {
      const targetProject = s.projects.find(p => p.id === button.dataset.id);
      ui.selectedTeamId = button.dataset.id;
      if (targetProject) ui.selectedAssignmentId = targetProject.assignmentId;
      ui.monitorView = "teams"; ui.page = "Monitor"; render();
      document.querySelector(".team-detail-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (action === "clear-lookup") {
      ui.joinAssignmentId = ""; ui.joinAssignment = null; ui.joinTeams = []; render();
    } else if (action === "join-team") {
      const project = s.projects.find(p => p.id === button.dataset.id);
      if (isCloudMode()) {
        await joinCloudTeam(button.dataset.id);
        ui.joinAssignmentId = ""; ui.joinAssignment = null; ui.joinTeams = [];
        await refreshConnectedWorkspace(); render(); toast("You joined the team. Its shared workspace is ready.");
      } else {
        joinTeam(s, user, project); updateState(() => {}); ui.joinAssignmentId = ""; render(); toast(`You joined ${project.name}.`);
      }
    } else if (action === "open-notification") {
      const notice = (s.notifications || []).find(item => item.id === button.dataset.id);
      if (notice && !notice.readAt && isCloudMode()) {
        await markCloudNotificationRead(notice.id);
        await refreshConnectedWorkspace();
      } else if (notice && !isCloudMode()) {
        updateState(state => {
          const row = (state.notifications || []).find(item => item.id === notice.id);
          if (row) row.readAt = row.readAt || nowISO();
        });
      }
      if (notice?.taskId) ui.selectedTask = notice.taskId;
      const team = s.projects.find(project => project.id === (button.dataset.team || notice?.teamId));
      if (team && user.role === "TEACHER") {
        ui.selectedTeamId = team.id;
        ui.selectedAssignmentId = team.assignmentId;
        ui.monitorView = "teams";
      }
      const requestedPage = button.dataset.page || notice?.targetPage || "";
      ui.page = user.role === "TEACHER" && ["Reviews","Tasks","Progress","My Team"].includes(requestedPage)
        ? "Monitor"
        : requestedPage;
      render();
    } else if (action === "mark-all-notifications-read") {
      if (isCloudMode()) {
        await markAllCloudNotificationsRead();
        await refreshConnectedWorkspace();
      } else {
        updateState(state => { state.notifications = (state.notifications || []).map(item => ({ ...item, readAt: item.readAt || nowISO() })); });
      }
      render(); toast("Notifications marked as read.");
    } else if (action === "filter-tasks") { ui.statusFilter = button.dataset.value; render(); }
    else if (action === "pick-task") { ui.selectedTask = button.dataset.id; render(); }
    else if (action === "view-student-record") {
      if (user.role !== "TEACHER") throw new Error("Only teachers can open student records.");
      const targetId = button.dataset.id;
      const assignmentId = button.dataset.assignmentId;
      const targetProject = s.projects.find(project => project.assignmentId === assignmentId && project.memberIds.includes(targetId) && teacherAssignments(s, user).some(a => a.id === project.assignmentId));
      if (!targetProject) throw new Error("This student's record is not available in your assignments.");
      ui.selectedAssignmentId = targetProject.assignmentId;
      ui.selectedStudentId = targetId;
      ui.monitorView = "students";
      ui.page = "Monitor";
      render();
    } else if (action === "open-student-portfolio") {
      if (user?.role !== "TEACHER" || !isCloudMode()) throw new Error("Only signed-in teachers can open connected student portfolio reports.");
      const targetId = button.dataset.id;
      const assignmentId = button.dataset.assignmentId;
      const targetProject = s.projects.find(project => project.assignmentId === assignmentId && project.memberIds.includes(targetId) && teacherAssignments(s, user).some(a => a.id === project.assignmentId));
      if (!targetProject) throw new Error("This student is not part of an assignment you teach.");
      ui.selectedAssignmentId = targetProject.assignmentId;
      ui.selectedStudentId = targetId;
      toast("Building portfolio from recorded student activity…", "info");
      ui.portfolioReport = await loadTeacherStudentPortfolio(targetId);
      ui.monitorView = "students";
      ui.page = "Monitor";
      render();
    } else if (action === "portfolio-back") {
      ui.portfolioReport = null;
      render();
    } else if (action === "portfolio-print") {
      if (user?.role !== "TEACHER" || !ui.portfolioReport) throw new Error("Portfolio export is available from the teacher report view.");
      window.print();
    } else if (action === "portfolio-csv") {
      if (user?.role !== "TEACHER" || !ui.portfolioReport) throw new Error("Portfolio export is available from the teacher report view.");
      exportStudentPortfolioCsv(ui.portfolioReport);
    } else if (action === "download-roster-template") {
      const csv = "StudentID,Name,Email,Team,Topic\r\n";
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "kormochitro-roster-template.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("CSV template downloaded.");
    } else if (action === "export-report") { exportReport(s, user); }
  } catch (error) { toast(error.message || "Something went wrong.", "error"); }
});

document.addEventListener("change", event => {
  const field = event.target;
  if (field.type === "file" && field.hasAttribute("data-file-input")) {
    const file = field.files && field.files[0];
    const status = field.parentElement.querySelector("[data-file-status]");
    if (status) {
      if (!file) status.textContent = "No file selected";
      else {
        const size = file.size < 1024 * 1024
          ? Math.max(1, Math.round(file.size / 1024)) + " KB"
          : (file.size / (1024 * 1024)).toFixed(1) + " MB";
        status.textContent = file.name + " · " + size + " · ready when you press Submit for review";
      }
    }
    return;
  }
  if (field.dataset.change === "assignment-select") {
    ui.selectedAssignmentId = field.value; ui.selectedTeamId = ""; ui.portfolioReport = null; render();
  } else if (field.dataset.change === "team-select") {
    ui.selectedTeamId = field.value; render();
  } else if (field.dataset.change === "student-select") {
    ui.selectedStudentId = field.value; ui.portfolioReport = null; render();
  }
});



document.addEventListener("submit", async event => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const type = form.dataset.form;
  const data = new FormData(form);
  const s = getState();
  const user = currentUser();
  try {
    if (type === "cloud-login") {
      await signInWithLoginId(data.get("loginId"), data.get("password"));
      const workspace = await refreshConnectedWorkspace();
      ui.authMode = "login"; ui.joinAssignmentId = ""; ui.joinAssignment = null; ui.joinTeams = [];
      ui.page = workspace.profile.role === "TEACHER" ? "Assignments" : "My Work";
      render(); toast("Signed in. Your shared workspace is ready.");
    } else if (type === "login") {
      useDemoWorkspace();
      setSessionUser(String(data.get("userId")));
      ui.page = getCurrentUser()?.role === "TEACHER" ? "Assignments" : "My Work";
      ui.authMode = "login"; ui.joinAssignmentId = ""; render();
    } else if (type === "register") {
      const loginId = String(data.get("loginId")).trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,40}$/.test(loginId)) throw new Error("Student ID must use 3–40 letters, numbers, dots, underscores or hyphens.");
      const result = await registerStudent({ loginId, name: data.get("name"), email: data.get("email"), password: data.get("password") });
      if (result.session && result.user) {
        const workspace = await loadCloudWorkspace(result.user);
        setCloudWorkspace(workspace);
        ui.page = "My Work"; ui.authMode = "login"; render(); toast("Student account created.");
      } else {
        ui.authMode = "login"; render(); toast("Account created. Check your email for the confirmation link, then sign in.", "info");
      }
    } else if (type === "create-assignment") {
      if (isCloudMode()) {
        const assignment = await createCloudAssignment(user, {
          title: data.get("title"), courseName: data.get("courseName") || "", description: data.get("description") || "",
          assignmentType: data.get("assignmentType"), startDate: data.get("startDate"), deadline: data.get("deadline"), maxTeamSize: data.get("maxTeamSize")
        });
        await refreshConnectedWorkspace(); ui.selectedAssignmentId = assignment.id; render(); toast(`Assignment created. Join code: ${assignment.joinCode}`);
      } else {
        const assignment = updateState(state => createAssignment(state, user, {
          title: data.get("title"), courseName: data.get("courseName") || "", description: data.get("description") || "",
          assignmentType: data.get("assignmentType"), startDate: data.get("startDate"), deadline: data.get("deadline"), maxTeamSize: data.get("maxTeamSize")
        }));
        ui.selectedAssignmentId = assignment.id; render(); toast(`Assignment created. Join code: ${assignment.joinCode}`);
      }
    } else if (type === "lookup-code") {
      if (isCloudMode()) {
        const found = await lookupCloudAssignment(String(data.get("joinCode")));
        ui.joinAssignmentId = found.assignment.id; ui.joinAssignment = found.assignment; ui.joinTeams = found.teams; render();
      } else {
        const assignment = joinableAssignment(s, String(data.get("joinCode")));
        if (!assignment) throw new Error("No assignment found for that join code.");
        if (s.projects.some(p => p.assignmentId === assignment.id && p.memberIds.includes(user.id))) throw new Error("You already belong to a team for this assignment.");
        ui.joinAssignmentId = assignment.id; render();
      }
    } else if (type === "create-team") {
      if (isCloudMode()) {
        await createCloudTeam(data.get("assignmentId"), data.get("name"), data.get("topic"));
        ui.joinAssignmentId = ""; ui.joinAssignment = null; ui.joinTeams = [];
        await refreshConnectedWorkspace(); render(); toast("Your shared team space has been created.");
      } else {
        const assignment = s.assignments.find(a => a.id === data.get("assignmentId"));
        updateState(state => createTeam(state, user, assignment, data.get("name"), data.get("topic")));
        ui.joinAssignmentId = ""; render(); toast("Your team space has been created.");
      }
    } else if (type === "generate-task-distribution") {
      const project = s.projects.find(item => item.id === data.get("projectId"));
      if (!project || project.createdBy !== user.id) throw new Error("Only the team lead can generate the task distribution.");
      if (![3,4,5].includes(project.memberIds.length)) throw new Error("Task distribution supports teams of exactly 3, 4 or 5 members.");
      if (s.tasks.some(task => task.projectId === project.id)) throw new Error("This team already has tasks. Existing work will not be overwritten.");
      if ((s.taskDistributions || []).some(item => item.teamId === project.id)) throw new Error("A distribution has already been generated for this team.");
      if (isCloudMode()) {
        await generateCloudTaskDistribution(project.id);
        await refreshConnectedWorkspace();
      } else {
        const plan = createTaskDistributionPlan(project.memberIds);
        updateState(state => {
          state.taskDistributions ||= [];
          state.taskDistributionParents ||= [];
          const allocationId = uid("allocation");
          state.taskDistributions.push({ id: allocationId, teamId: project.id, templateKey: plan.templateKey, teamSize: plan.teamSize, generatedBy: user.id, createdAt: nowISO() });
          plan.parentTasks.forEach((parent,index) => {
            const parentId = uid("parent");
            state.taskDistributionParents.push({ id: parentId, allocationId, teamId: project.id, parentCode: parent.code, title: parent.title, assigneeId: parent.assigneeId, displayOrder: index+1, createdAt: nowISO() });
            parent.tasks.forEach(task => state.tasks.push({ id: uid("task"), projectId: project.id, parentTaskId: parentId, title: task[0], description: task[1], taskType: task[2], expectedResult: "", effortPoints: 1, workloadPoints: 10, deadline: assignmentForProject(state,project).deadline, assigneeId: parent.assigneeId, status: "PENDING", reviewRound: 0, assignReason: "Fixed parent-task allocation", submittedAt: null, completedAt: null, evidence: "", createdAt: nowISO(), priority: "MEDIUM" }));
          });
          state.audit.push({ id: uid("audit"), projectId: project.id, taskId: null, actorId: user.id, action: "TASKS_DISTRIBUTED", note: "Template "+plan.templateKey+" distributed across "+plan.teamSize+" members. Each member received one complete parent task.", createdAt: nowISO() });
        });
      }
      render(); toast("Task distribution generated and saved. Each member has one parent task.");
    } else if (type === "create-team-task") {
      const project = s.projects.find(item => item.id === data.get("projectId"));
      if (!project || project.createdBy !== user.id) throw new Error("Only the team lead can create team tasks.");
      if ((s.taskDistributions || []).some(item => item.teamId === project.id)) throw new Error("This team uses a fixed distribution. Individual task creation is disabled.");
      const task = {
        title: String(data.get("title") || "").trim(),
        description: String(data.get("description") || "").trim(),
        expectedResult: String(data.get("expectedResult") || "").trim(),
        taskType: String(data.get("taskType") || "OTHER"),
        deadline: String(data.get("deadline") || ""),
        assigneeId: String(data.get("assigneeId") || "") || null
      };
      if (task.title.length < 2 || task.title.length > 160) throw new Error("Enter a task title between 2 and 160 characters.");
      if (task.description.length > 2000 || task.expectedResult.length > 2000) throw new Error("Instructions and expected result must be 2,000 characters or fewer.");
      if (!task.deadline || task.deadline > assignmentForProject(s, project).deadline) throw new Error("Choose a deadline on or before the assignment deadline.");
      if (task.assigneeId && !project.memberIds.includes(task.assigneeId)) throw new Error("Choose a current team member.");
      if (isCloudMode()) {
        await createCloudFlexibleTask(project.id, task);
        await refreshConnectedWorkspace();
      } else {
        updateState(state => {
          const newTask = { id: uid("task"), projectId: project.id, ...task, effortPoints: 1, status: "PENDING", reviewRound: 0, assignReason: task.assigneeId ? "Assigned by team lead" : "Unassigned by team lead", submittedAt: null, completedAt: null, evidence: "", createdAt: nowISO(), priority: "MEDIUM" };
          state.tasks.push(newTask);
          state.audit.push({ id: uid("audit"), projectId: project.id, taskId: newTask.id, actorId: user.id, action: "TASK_ADDED", note: task.assigneeId ? "Task created and assigned by team lead." : "Task created without an owner.", createdAt: nowISO() });
        });
      }
      render(); toast("Task added to the team board.");
    } else if (type === "reassign-task") {
      const task = s.tasks.find(item => item.id === data.get("taskId"));
      if (!task) throw new Error("Task not found.");
      const newOwner = data.get("newAssigneeId");
      const reason = data.get("reason") || "";
      if (isCloudMode()) {
        await reassignCloudTask(task.id, newOwner, reason);
        await refreshConnectedWorkspace();
        render();
      } else {
        updateState(state => reassignTask(state, state.tasks.find(item => item.id === task.id), user, newOwner, reason));
        render();
      }
      toast("Task reassigned. Existing submissions and history remain attached.");
    } else if (type === "request-handover") {
      const task = s.tasks.find(item => item.id === data.get("taskId"));
      if (!task || task.assigneeId !== user.id || !["PENDING","IN_PROGRESS"].includes(task.status)) throw new Error("Only the current owner can request a handover for active work.");
      const reason = String(data.get("reason") || "").trim();
      if (reason.length < 2 || reason.length > 500) throw new Error("Add a short reason (2–500 characters).");
      if (isCloudMode()) {
        await requestCloudHandover(task.id, reason);
        await refreshConnectedWorkspace();
      } else {
        updateState(state => {
          state.handoverRequests ||= [];
          state.handoverRequests.push({ id: uid("handover"), taskId: task.id, requestedBy: user.id, reason, status: "OPEN", createdAt: nowISO() });
        });
      }
      render(); toast("Handover request sent to your team lead.");
    } else if (type === "resolve-handover") {
      const request = (s.handoverRequests || []).find(item => item.id === data.get("requestId") && item.status === "OPEN");
      if (!request) throw new Error("Open handover request not found.");
      const task = s.tasks.find(item => item.id === request.taskId);
      const project = task && projectForTask(s, task);
      const newOwner = String(data.get("newAssigneeId") || "");
      const note = String(data.get("note") || "").trim();
      if (!project || project.createdBy !== user.id) throw new Error("Only the team lead can resolve this handover.");
      if (!project.memberIds.includes(newOwner) || newOwner === task.assigneeId) throw new Error("Choose another current team member.");
      if (isCloudMode()) {
        await resolveCloudHandover(request.id, newOwner, note);
        await refreshConnectedWorkspace();
      } else {
        updateState(state => {
          const currentTask = state.tasks.find(item => item.id === task.id);
          currentTask.assigneeId = newOwner;
          currentTask.assignReason = "Handover: " + (note || request.reason);
          const currentRequest = (state.handoverRequests || []).find(item => item.id === request.id);
          currentRequest.status = "RESOLVED";
          currentRequest.resolvedBy = user.id;
          currentRequest.resolvedTo = newOwner;
          currentRequest.resolutionNote = note;
          currentRequest.resolvedAt = nowISO();
          state.audit.push({ id: uid("audit"), projectId: project.id, taskId: task.id, actorId: user.id, action: "HANDOVER_RESOLVED", note: "Task transferred to " + fullName(state, newOwner) + ". " + (note || request.reason), createdAt: nowISO() });
        });
      }
      render(); toast("Task transferred. Its history and evidence were preserved.");
    } else if (type === "submit-task") {
      const task = s.tasks.find(t => t.id === data.get("taskId"));
      const fileValue = data.get("file");
      const file = fileValue && fileValue.size > 0 ? fileValue : null;
      const externalUrl = String(data.get("webUrl") || "").trim();
      const note = String(data.get("note") || "").trim();
      if (!task) throw new Error("Task not found.");
      if (isCloudMode()) {
        const project = projectForTask(s, task);
        await submitCloudTask(task, project, { file, externalUrl, note });
        ui.selectedTask = task.id;
        await refreshConnectedWorkspace(); render(); toast("Submission saved. Your teammates can now review it.");
      } else {
        if (file) throw new Error("File uploads require the connected workspace. Submit a web link in the local demo.");
        updateState(state => submitTask(state, state.tasks.find(t => t.id === task.id), user, { externalUrl, note }));
        ui.selectedTask = task.id;
        render(); toast("Submission saved. Your teammates can now review it.");
      }
    } else if (type === "cast-vote") {
      const decision = event.submitter?.value || "ACCEPT";
      if (isCloudMode()) {
        const result = await castCloudVote(data.get("taskId"), decision, data.get("comment") || "");
        await refreshConnectedWorkspace(); render(); toast(result === "COMPLETED" ? "Peer review accepted the task." : result === "REWORK" ? "The task was returned for rework." : "Your review has been recorded.");
      } else {
        updateState(state => castVote(state, state.tasks.find(t => t.id === data.get("taskId")), user, decision, data.get("comment") || ""));
        render(); toast("Your review has been recorded.");
      }
    } else if (type === "override-task") {
      const decision = event.submitter?.value || "RETURN";
      if (isCloudMode()) {
        await teacherCloudDecision(data.get("taskId"), decision, data.get("note"));
        await refreshConnectedWorkspace(); render(); toast("Teacher decision saved to the audit trail.");
      } else {
        updateState(state => teacherDecision(state, state.tasks.find(t => t.id === data.get("taskId")), user, decision, data.get("note")));
        render(); toast("Teacher decision saved to the audit trail.");
      }
    } else if (type === "import-roster") {
      const file = data.get("roster");
      const assignment = s.assignments.find(a => a.id === data.get("assignmentId"));
      if (!file || !assignment) throw new Error("Choose an assignment and CSV file.");
      const csvText = await file.text();
      if (isCloudMode()) {
        const summary = await importCloudRoster(assignment.id, csvText);
        await refreshConnectedWorkspace();
        render();
        toast(`Roster imported: ${summary.memberships_added} student(s) added, ${summary.teams_created} team(s) created, ${summary.already_assigned} already assigned.`);
      } else {
        const students = parseRosterCsv(csvText);
        const rows = [["StudentID", "Name", "Email", "Team", "Topic"], ...students.map(student => [student.studentId, student.name, student.email, student.team, student.topic])];
        const summary = updateState(state => importRoster(state, assignment, rows));
        render();
        toast(`Imported ${summary.students} students across ${summary.teams} teams.`);
      }
    }
  } catch (error) { toast(error.message || "Something went wrong.", "error"); }
});

function importRoster(s, assignment, rows) {
  const headers = rows.shift().map(x => x.replace(/^\uFEFF/, "").trim().toLowerCase());
  const col = name => headers.indexOf(name.toLowerCase());
  for (const required of ["studentid", "name", "email", "team", "topic"]) if (col(required) < 0) throw new Error(`Missing CSV column: ${required}`);
  const groups = new Map(); let students = 0;
  rows.forEach(row => {
    const loginId = row[col("studentid")]; const name = row[col("name")]; const email = row[col("email")]; const team = row[col("team")]; const topic = row[col("topic")];
    if (!loginId || !name || !team) return;
    let person = s.users.find(u => u.loginId.toLowerCase() === loginId.toLowerCase());
    if (!person) { person = { id: uid("user"), loginId, name, email, role: "STUDENT" }; s.users.push(person); students++; }
    if (!groups.has(team)) groups.set(team, { topic, members: [] });
    groups.get(team).members.push(person);
  });
  let teams = 0;
  groups.forEach((group, name) => {
    let project = s.projects.find(p => p.assignmentId === assignment.id && p.name.toLowerCase() === name.toLowerCase());
    if (!project) {
      project = { id: uid("team"), assignmentId: assignment.id, name, topic: group.topic, createdBy: group.members[0].id, memberIds: [], skills: {} };
      s.projects.push(project); teams++;
    }
    group.members.forEach(person => {
      if (!project.memberIds.includes(person.id) && project.memberIds.length < assignment.maxTeamSize && !s.projects.some(p => p.assignmentId === assignment.id && p.memberIds.includes(person.id))) {
        project.memberIds.push(person.id); project.skills[person.id] = [];
      }
    });
  });
  return { students, teams };
}

function exportReport(s, user) {
  const assignment = selectedAssignment(s, user);
  if (!assignment) return toast("Choose an assignment first.", "error");
  const rows = reportRows(s, assignment.id);
  const headers = ["Team", "Topic", "Student ID", "Name", "Tasks Assigned", "Tasks Accepted", "First-time Acceptance", "On-time Completion", "Reviews Given", "Flags"];
  const keys = ["team", "topic", "studentId", "name", "assigned", "completed", "firstTime", "onTime", "reviewsGiven", "flags"];
  const csv = [headers, ...rows.map(row => keys.map(k => row[k]))].map(line => line.map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = `kormochitro-${assignment.joinCode.toLowerCase()}-report.csv`;
  document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  toast("Class report exported as CSV.");
}

window.addEventListener("kormochitro:changed", () => {
  // The explicit action handlers render after each mutation. This event is also
  // useful for local debugging and future storage-adapter integration.
});
window.addEventListener("storage", () => render());
window.addEventListener("focus", async () => {
  if (!isCloudMode()) return;
  // Never replace the submission form while a native file picker is returning.
  // Browsers may fire window focus before the input's change event attaches File.
  if (document.querySelector('form[data-form="submit-task"]')) return;
  try { await refreshConnectedWorkspace(); render(); }
  catch (error) { toast(error.message || "Could not refresh shared data.", "error"); }
});

async function bootstrap() {
  try {
    const session = await getExistingSession();
    if (session?.user) {
      const workspace = await loadCloudWorkspace(session.user);
      setCloudWorkspace(workspace);
      ui.page = workspace.profile.role === "TEACHER" ? "Assignments" : "My Work";
    } else {
      useDemoWorkspace();
    }
  } catch (error) {
    try { await supabase.auth.signOut({ scope: "local" }); } catch {}
    useDemoWorkspace();
    ui.authMode = "login";
    ui.authError = `The connected database is not ready or could not be reached. ${error.message}`;
    console.error("Kormochitro could not open the connected workspace:", error);
  }
  render();
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT" && !session) {
    useDemoWorkspace();
    ui.page = "";
    ui.authMode = "login";
    ui.joinAssignmentId = "";
    ui.joinAssignment = null;
    ui.joinTeams = [];
    render();
  }
});

bootstrap();
