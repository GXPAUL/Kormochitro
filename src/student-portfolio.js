const SKILL_DEFINITIONS = {
  CODE: { label: "Programming & logic", detail: "Implementation, application logic and data handling" },
  DESIGN: { label: "Design & visual communication", detail: "Interfaces, layout and visual structure" },
  DOCUMENT: { label: "Technical documentation", detail: "Reports, structured writing and project documentation" },
  CALCULATION: { label: "Quantitative analysis", detail: "Calculations, data interpretation and analytical work" },
  PRESENTATION: { label: "Presentation & communication", detail: "Slides, demonstrations and explaining project work" },
  OTHER: { label: "Applied problem-solving", detail: "Testing, validation and other practical work" }
};

export const PORTFOLIO_SKILL_LEVELS = [
  { min: 1, max: 2, label: "Beginner" },
  { min: 3, max: 5, label: "Developing" },
  { min: 6, max: 9, label: "Proficient" },
  { min: 10, max: Infinity, label: "Advanced" }
];

export function getPortfolioSkillLevel(completedTaskCount) {
  const count = Math.max(0, Number(completedTaskCount) || 0);
  if (!count) return "No recorded activity";
  return PORTFOLIO_SKILL_LEVELS.find(level => count >= level.min && count <= level.max)?.label || "Beginner";
}

export function buildStudentPortfolioSummary(report) {
  if (report?.javaSummary) return report.javaSummary;

  const student = report?.student || {};
  const projects = [
    ...(Array.isArray(report?.projects) ? report.projects : []).map(project => ({ ...project, isDemo: false })),
    ...(Array.isArray(report?.sampleProjects) ? report.sampleProjects : []).map(project => ({ ...project, isDemo: true }))
  ];
  const tasks = projects.flatMap(project =>
    (Array.isArray(project.tasks) ? project.tasks : []).map(task => ({
      ...task,
      projectId: project.id,
      projectTitle: project.title,
      assignmentType: project.assignmentType,
      courseName: project.courseName || project.courseLabel || "",
      isDemo: Boolean(project.isDemo)
    }))
  );

  const completedTasks = tasks.filter(task => task.status === "COMPLETED");
  const recordedTasks = tasks.filter(task => !task.isDemo);
  const sampleTasks = tasks.filter(task => task.isDemo);
  const activeTasks = tasks.filter(task => task.status !== "COMPLETED");
  const taskTypes = [...new Set(completedTasks.map(task => task.taskType).filter(type => SKILL_DEFINITIONS[type]))];

  const skills = taskTypes.map(taskType => {
    const definition = SKILL_DEFINITIONS[taskType];
    const skillTasks = completedTasks.filter(task => task.taskType === taskType);
    const recordedCount = skillTasks.filter(task => !task.isDemo).length;
    const sampleCount = skillTasks.filter(task => task.isDemo).length;
    return {
      taskType,
      label: definition.label,
      detail: definition.detail,
      completedCount: skillTasks.length,
      recordedCount,
      sampleCount,
      level: getPortfolioSkillLevel(skillTasks.length)
    };
  }).sort((a, b) => b.completedCount - a.completedCount || a.label.localeCompare(b.label));

  const recordedProjects = projects.filter(project => !project.isDemo);
  const sampleProjects = projects.filter(project => project.isDemo);
  const presentationProjects = projects.filter(project => project.assignmentType === "PRESENTATION");
  const labProjects = projects.filter(project => project.assignmentType === "LAB_PROJECT");
  const strongest = skills.slice(0, 3).map(skill => skill.label);

  const summary = [
    `${student.name || "This student"} has ${projects.length} portfolio projects across ${presentationProjects.length} presentation-based and ${labProjects.length} lab-project entries.`,
    `${completedTasks.length} task items are marked completed in this preview: ${recordedTasks.filter(task => task.status === "COMPLETED").length} from connected assignment records and ${sampleTasks.filter(task => task.status === "COMPLETED").length} from clearly labelled sample showcases.`,
    strongest.length ? `The most represented areas are ${strongest.join(", ")}.` : "No completed task types are recorded yet."
  ].join(" ");

  return {
    student,
    projects,
    tasks,
    skills,
    summary,
    projectCount: projects.length,
    recordedProjectCount: recordedProjects.length,
    sampleProjectCount: sampleProjects.length,
    presentationProjectCount: presentationProjects.length,
    labProjectCount: labProjects.length,
    taskCount: tasks.length,
    completedTaskCount: completedTasks.length,
    recordedCompletedTaskCount: recordedTasks.filter(task => task.status === "COMPLETED").length,
    sampleCompletedTaskCount: sampleTasks.filter(task => task.status === "COMPLETED").length,
    activeTaskCount: activeTasks.length,
    generatedAt: report?.generatedAt || null
  };
}
