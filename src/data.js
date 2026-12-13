export const TASK_TYPES = ["CODE", "DESIGN", "DOCUMENT", "CALCULATION", "PRESENTATION", "OTHER"];
export const ASSIGNMENT_TYPE_LABELS = {
  PRESENTATION: "Presentation",
  LAB_PROJECT: "Lab project"
};

export function assignmentTypeFor(assignment = {}) {
  if (["PRESENTATION", "LAB_PROJECT"].includes(assignment.assignmentType)) return assignment.assignmentType;
  return ["SOFTWARE", "LAB_REPORT"].includes(assignment.templateKey) ? "LAB_PROJECT" : "PRESENTATION";
}

export const TEMPLATE_LABELS = {
  POSTER: "Poster",
  SOFTWARE: "Software project",
  LAB_REPORT: "Lab report",
  GENERAL: "General"
};

export const TASK_PRESETS = {
  SLIDES: { label: "Slide making", taskType: "PRESENTATION", mode: "slides", hint: "Enter the total slide count. Kormochitro splits the slide ranges evenly." },
  RESEARCH: { label: "Research", taskType: "DOCUMENT", mode: "topics", hint: "List research topics or questions, one per line." },
  REPORT: { label: "Report writing", taskType: "DOCUMENT", mode: "topics", hint: "List chapters or sections, one per line." },
  CODING: { label: "Coding / implementation", taskType: "CODE", mode: "topics", hint: "List features or modules, one per line." },
  DESIGN: { label: "Design & diagrams", taskType: "DESIGN", mode: "topics", hint: "List screens, diagrams, or design components, one per line." },
  DATA: { label: "Data collection", taskType: "CALCULATION", mode: "topics", hint: "List datasets, categories, or collection areas, one per line." },
  TESTING: { label: "Testing", taskType: "OTHER", mode: "topics", hint: "List features or scenarios to test, one per line." },
  CUSTOM: { label: "Custom task", taskType: "OTHER", mode: "topics", hint: "Describe work areas, one per line. Leave blank for numbered parts." }
};

export const TEMPLATES = {
  POSTER: [
    ["Research and collect data", "Find sources and facts for the topic.", "DOCUMENT", 5, 25],
    ["Calculations and analysis", "Do the numbers and show the working.", "CALCULATION", 5, 45],
    ["Poster layout and visuals", "Design the poster and the charts.", "DESIGN", 5, 65],
    ["Write the poster text", "Short, clear text for each section.", "DOCUMENT", 3, 70],
    ["Presentation script", "Prepare what each person will say.", "PRESENTATION", 3, 85],
    ["Final team review and rehearsal", "Check everything together.", "OTHER", 2, 95]
  ],
  SOFTWARE: [
    ["Requirements", "Agree on the scope and document the requirements.", "DOCUMENT", 3, 15],
    ["UI design", "Prepare the main screens and interaction flow.", "DESIGN", 4, 35],
    ["Core code", "Implement the main application functionality.", "CODE", 8, 70],
    ["Testing", "Test the main flows and fix defects.", "CODE", 4, 85],
    ["Report", "Document the system and implementation.", "DOCUMENT", 4, 90],
    ["Presentation", "Prepare and rehearse the demonstration.", "PRESENTATION", 3, 95]
  ],
  LAB_REPORT: [
    ["Experiment setup", "Prepare the apparatus and procedure.", "OTHER", 3, 20],
    ["Data collection", "Collect and organize the observations.", "OTHER", 4, 40],
    ["Calculations", "Process the data and show calculations.", "CALCULATION", 5, 60],
    ["Write report", "Prepare the report and explain the results.", "DOCUMENT", 5, 80],
    ["Final review", "Verify the report and supporting evidence.", "OTHER", 2, 95]
  ],
  GENERAL: [
    ["Plan", "Agree on the approach and divide the scope.", "DOCUMENT", 2, 20],
    ["Do the main work", "Complete the main assignment work.", "OTHER", 8, 70],
    ["Write-up", "Prepare the final written output.", "DOCUMENT", 3, 90],
    ["Final review", "Review the complete submission.", "OTHER", 2, 95]
  ]
};

const day = (offset) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const dt = (offset, hour = 10) => {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.toISOString();
};

export function createDemoState() {
  const users = [
    { id: "u-teacher", loginId: "teacher", name: "Dr. Nadia Rahman", email: "nadia.demo@example.test", role: "TEACHER" },
    { id: "u-a", loginId: "2026001", name: "Ayesha Karim", email: "ayesha.demo@example.test", role: "STUDENT" },
    { id: "u-b", loginId: "2026002", name: "Rafi Hasan", email: "rafi.demo@example.test", role: "STUDENT" },
    { id: "u-c", loginId: "2026003", name: "Samiha Noor", email: "samiha.demo@example.test", role: "STUDENT" },
    { id: "u-d", loginId: "2026004", name: "Tanvir Ahmed", email: "tanvir.demo@example.test", role: "STUDENT" },
    { id: "u-e", loginId: "2026005", name: "Nafis Islam", email: "nafis.demo@example.test", role: "STUDENT" },
    { id: "u-f", loginId: "2026006", name: "Maliha Chowdhury", email: "maliha.demo@example.test", role: "STUDENT" },
    { id: "u-g", loginId: "2026007", name: "Arman Hossain", email: "arman.demo@example.test", role: "STUDENT" },
    { id: "u-h", loginId: "2026008", name: "Nusaiba Islam", email: "nusaiba.demo@example.test", role: "STUDENT" },
    { id: "u-i", loginId: "2026009", name: "Fahim Rahman", email: "fahim.demo@example.test", role: "STUDENT" }
  ];
  const assignments = [
    { id: "a-earlier", teacherId: "u-teacher", title: "Introduction to Computing — Poster", courseName: "CSE 101", description: "A poster explaining a computing concept.", templateKey: "POSTER", startDate: day(-40), deadline: day(-20), maxTeamSize: 3, joinCode: "KRM-OLD7", createdAt: dt(-42) },
    { id: "a-current", teacherId: "u-teacher", title: "Software Design Mini Project", courseName: "SWE 210", description: "Build and demonstrate a small software solution.", templateKey: "SOFTWARE", startDate: day(-8), deadline: day(12), maxTeamSize: 3, joinCode: "KRM-8Q4M", createdAt: dt(-9) }
  ];
  const projects = [
    { id: "p-old-1", assignmentId: "a-earlier", name: "Team Pixel", topic: "Computing in everyday life", createdBy: "u-a", memberIds: ["u-a", "u-b", "u-c"], skills: { "u-a": ["DESIGN", "DOCUMENT"], "u-b": ["CALCULATION", "CODE"], "u-c": ["PRESENTATION", "DOCUMENT"] } },
    { id: "p-1", assignmentId: "a-current", name: "Byte Builders", topic: "Campus task organizer", createdBy: "u-a", memberIds: ["u-a", "u-b", "u-c"], skills: { "u-a": ["DESIGN", "DOCUMENT"], "u-b": ["CODE", "CALCULATION"], "u-c": ["PRESENTATION", "DOCUMENT"] } },
    { id: "p-2", assignmentId: "a-current", name: "Null Pointers", topic: "Smart attendance tracker", createdBy: "u-d", memberIds: ["u-d", "u-e", "u-f"], skills: { "u-d": ["CODE"], "u-e": ["CALCULATION", "DOCUMENT"], "u-f": ["DESIGN", "PRESENTATION"] } },
    { id: "p-3", assignmentId: "a-current", name: "Debug Squad", topic: "Student resource finder", createdBy: "u-g", memberIds: ["u-g", "u-h", "u-i"], skills: { "u-g": ["CODE", "CALCULATION"], "u-h": ["DESIGN", "DOCUMENT"], "u-i": ["PRESENTATION", "OTHER"] } }
  ];
  const tasks = [];
  const addTask = (id, projectId, title, type, effort, deadline, assigneeId, status, extra = {}) => tasks.push({
    id, projectId, title, description: extra.description || "Complete the task and attach clear evidence.", taskType: type,
    effortPoints: effort, deadline, assigneeId, status, reviewRound: extra.reviewRound || 0,
    assignReason: extra.assignReason || "Demo assignment", submittedAt: extra.submittedAt || null,
    evidence: extra.evidence || "", createdAt: dt(-8), priority: "MEDIUM"
  });
  // A completed earlier assignment gives the demo portfolio verified work.
  addTask("old-1", "p-old-1", "Research and collect data", "DOCUMENT", 5, day(-34), "u-a", "COMPLETED", { reviewRound: 1, completedAt: dt(-33), evidence: "Research notes and source list", assignReason: "Skill bonus 3, workload 0 points" });
  addTask("old-2", "p-old-1", "Calculations and analysis", "CALCULATION", 5, day(-31), "u-b", "COMPLETED", { reviewRound: 1, completedAt: dt(-32), evidence: "Calculation sheet: drive link in class folder", assignReason: "Skill bonus 3, workload 0 points" });
  addTask("old-3", "p-old-1", "Poster layout and visuals", "DESIGN", 5, day(-29), "u-a", "COMPLETED", { reviewRound: 1, completedAt: dt(-28), evidence: "Final poster artwork", assignReason: "Skill bonus 3, workload 5 points" });
  addTask("old-4", "p-old-1", "Write the poster text", "DOCUMENT", 3, day(-27), "u-c", "COMPLETED", { reviewRound: 1, completedAt: dt(-26), evidence: "Poster text document", assignReason: "Skill bonus 3, workload 5 points" });
  addTask("old-5", "p-old-1", "Presentation script", "PRESENTATION", 3, day(-24), "u-c", "COMPLETED", { reviewRound: 1, completedAt: dt(-23), evidence: "Speaker notes", assignReason: "Skill bonus 3, workload 3 points" });
  addTask("old-6", "p-old-1", "Final team review and rehearsal", "OTHER", 2, day(-22), "u-b", "COMPLETED", { reviewRound: 2, completedAt: dt(-21), evidence: "Rehearsal checklist", assignReason: "Skill bonus 0, workload 8 points" });

  // Current team 1: active, review and overdue examples.
  addTask("t-1", "p-1", "Requirements", "DOCUMENT", 3, day(-5), "u-a", "COMPLETED", { reviewRound: 1, completedAt: dt(-6), evidence: "Feature list and user stories" });
  addTask("t-2", "p-1", "UI design", "DESIGN", 4, day(1), "u-c", "IN_PROGRESS", { assignReason: "Skill bonus 3, workload 0 points" });
  addTask("t-3", "p-1", "Core code", "CODE", 8, day(5), "u-b", "IN_REVIEW", { reviewRound: 1, submittedAt: dt(-3), evidence: "GitHub commit: demo implementation", assignReason: "Skill bonus 5, workload 3 points" });
  addTask("t-4", "p-1", "Testing", "CODE", 4, day(8), "u-b", "PENDING");
  addTask("t-5", "p-1", "Report", "DOCUMENT", 4, day(10), "u-a", "PENDING");
  addTask("t-6", "p-1", "Presentation", "PRESENTATION", 3, day(11), "u-c", "PENDING");

  // Current team 2: one overdue and one stalled task.
  addTask("t-7", "p-2", "Requirements", "DOCUMENT", 3, day(-4), "u-e", "IN_PROGRESS", { assignReason: "Skill bonus 3, workload 0 points" });
  addTask("t-8", "p-2", "UI design", "DESIGN", 4, day(2), "u-f", "IN_PROGRESS");
  addTask("t-9", "p-2", "Core code", "CODE", 8, day(6), "u-d", "PENDING");
  addTask("t-10", "p-2", "Testing", "CODE", 4, day(9), "u-d", "PENDING");

  // Current team 3: no activity, for attention list.
  addTask("t-11", "p-3", "Requirements", "DOCUMENT", 3, day(-1), "u-h", "PENDING");
  addTask("t-12", "p-3", "UI design", "DESIGN", 4, day(3), "u-h", "PENDING");
  addTask("t-13", "p-3", "Core code", "CODE", 8, day(7), "u-g", "PENDING");
  addTask("t-14", "p-3", "Testing", "CODE", 4, day(10), "u-g", "PENDING");

  const progress = [
    { id: "pr-1", taskId: "t-1", memberId: "u-a", hours: 2, note: "Collected comparable project examples.", createdAt: dt(-6) },
    { id: "pr-2", taskId: "t-2", memberId: "u-c", hours: 1.5, note: "Wireframe draft is ready.", createdAt: dt(-5) },
    { id: "pr-3", taskId: "t-3", memberId: "u-b", hours: 4, note: "Core navigation and data model implemented.", createdAt: dt(-3) },
    { id: "pr-4", taskId: "t-7", memberId: "u-e", hours: 1, note: "Started outlining requirements.", createdAt: dt(-5) }
  ];
  const reviews = [
    { id: "rv-1", taskId: "t-3", round: 1, reviewerId: "u-a", decision: "NEEDS_CHANGES", comment: "Please add validation for empty inputs.", createdAt: dt(-2) }
  ];
  const audit = [
    { id: "au-1", projectId: "p-1", taskId: null, actorId: "u-a", action: "PLAN_GENERATED", note: "Plan created from SOFTWARE template.", createdAt: dt(-8) },
    { id: "au-2", projectId: "p-1", taskId: "t-3", actorId: "u-b", action: "SUBMITTED", note: "Submitted evidence for review, round 1.", createdAt: dt(-3) }
  ];
  const submissions = tasks.filter(task => task.reviewRound > 0 && task.evidence).map(task => ({
    id: `demo-sub-${task.id}`, taskId: task.id, round: task.reviewRound,
    submittedBy: task.assigneeId, externalUrl: null, legacyReference: task.evidence,
    fileName: null, storagePath: null, mimeType: null, note: "", createdAt: task.submittedAt || task.createdAt
  }));
  return { version: 1, users, assignments, projects, tasks, progress, submissions, reviews, audit, taskDistributions: [], taskDistributionParents: [], sessionUserId: null };
}
