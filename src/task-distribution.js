export const TASK_DISTRIBUTION_TEMPLATES = {
  3: {
    key: "A",
    teamSize: 3,
    parentTasks: [
      {
        code: "A1",
        title: "Planning & System Design",
        tasks: [
          ["Requirement Analysis & Problem Identification", "Identify the problem, users and project requirements.", "DOCUMENT"],
          ["System Architecture Design", "Define the main components and how they interact.", "DESIGN"],
          ["UML Design", "Prepare the UML diagrams needed to explain the system.", "DESIGN"]
        ]
      },
      {
        code: "A2",
        title: "Development & Implementation",
        tasks: [
          ["Database Design & Management", "Design the data model and plan how data is stored and managed.", "CODE"],
          ["Frontend / User Interface Development", "Build the user-facing screens and interactions.", "CODE"],
          ["Backend & Core Logic Development", "Implement the application logic and backend behaviour.", "CODE"]
        ]
      },
      {
        code: "A3",
        title: "Testing & Project Finalization",
        tasks: [
          ["Algorithm & Data Structure Implementation", "Implement the algorithms and data structures required by the project.", "CODE"],
          ["Testing, Debugging & Validation", "Test the system, identify defects and verify expected behaviour.", "OTHER"],
          ["Technical Documentation & Project Report", "Document the implementation and prepare the technical report.", "DOCUMENT"]
        ]
      }
    ]
  },
  4: {
    key: "B",
    teamSize: 4,
    parentTasks: [
      {
        code: "B1",
        title: "Planning & Architecture",
        tasks: [
          ["Requirement Analysis & Problem Identification", "Identify the problem, users and project requirements.", "DOCUMENT"],
          ["System Architecture & UML Design", "Define the system structure and prepare its UML diagrams.", "DESIGN"]
        ]
      },
      {
        code: "B2",
        title: "Database & Backend",
        tasks: [
          ["Database Design & Management", "Design the data model and plan how data is stored and managed.", "CODE"],
          ["Backend & Core Logic Development", "Implement the application logic and backend behaviour.", "CODE"]
        ]
      },
      {
        code: "B3",
        title: "Frontend & Algorithms",
        tasks: [
          ["Frontend / User Interface Development", "Build the user-facing screens and interactions.", "CODE"],
          ["Algorithm & Data Structure Implementation", "Implement the algorithms and data structures required by the project.", "CODE"]
        ]
      },
      {
        code: "B4",
        title: "Testing & Documentation",
        tasks: [
          ["Testing, Debugging & Validation", "Test the system, identify defects and verify expected behaviour.", "OTHER"],
          ["Technical Documentation & Project Report", "Document the implementation and prepare the technical report.", "DOCUMENT"]
        ]
      }
    ]
  },
  5: {
    key: "C",
    teamSize: 5,
    parentTasks: [
      {
        code: "C1",
        title: "Planning & Requirements",
        tasks: [
          ["Requirement Analysis & Problem Identification", "Identify the problem, users and project requirements.", "DOCUMENT"],
          ["Project Scope & Feasibility Analysis", "Define project boundaries and assess feasibility.", "DOCUMENT"]
        ]
      },
      {
        code: "C2",
        title: "System Design",
        tasks: [
          ["System Architecture Design", "Define the main components and how they interact.", "DESIGN"],
          ["UML Design", "Prepare the UML diagrams needed to explain the system.", "DESIGN"]
        ]
      },
      {
        code: "C3",
        title: "Development",
        tasks: [
          ["Frontend / User Interface Development", "Build the user-facing screens and interactions.", "CODE"],
          ["Backend & Core Logic Development", "Implement the application logic and backend behaviour.", "CODE"]
        ]
      },
      {
        code: "C4",
        title: "Database & Technical Implementation",
        tasks: [
          ["Database Design & Management", "Design the data model and plan how data is stored and managed.", "CODE"],
          ["Algorithm & Data Structure Implementation", "Implement the algorithms and data structures required by the project.", "CODE"]
        ]
      },
      {
        code: "C5",
        title: "Quality & Finalization",
        tasks: [
          ["Testing, Debugging & Validation", "Test the system, identify defects and verify expected behaviour.", "OTHER"],
          ["Technical Documentation & Project Report", "Document the implementation and prepare the technical report.", "DOCUMENT"]
        ]
      }
    ]
  }
};

export function getTaskDistributionTemplate(teamSize) {
  return TASK_DISTRIBUTION_TEMPLATES[Number(teamSize)] || null;
}

export function createTaskDistributionPlan(memberIds, random = Math.random) {
  const members = [...memberIds];
  const template = getTaskDistributionTemplate(members.length);
  if (!template) throw new Error("Task distribution supports teams of 3, 4 or 5 members only.");
  if (new Set(members).size !== members.length || members.some(id => !id)) {
    throw new Error("Every team member must have a unique valid ID.");
  }
  const parents = template.parentTasks.map(parent => ({ ...parent, tasks: parent.tasks.map(task => [...task]) }));
  for (let i = parents.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [parents[i], parents[j]] = [parents[j], parents[i]];
  }
  return {
    templateKey: template.key,
    teamSize: template.teamSize,
    parentTasks: parents.map((parent, index) => ({
      ...parent,
      assigneeId: members[index]
    }))
  };
}
