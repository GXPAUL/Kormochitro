import test from "node:test";
import assert from "node:assert/strict";
import { buildStudentPortfolioSummary, getPortfolioSkillLevel } from "../src/student-portfolio.js";

test("skill levels use completed task counts only", () => {
  assert.equal(getPortfolioSkillLevel(0), "No recorded activity");
  assert.equal(getPortfolioSkillLevel(1), "Beginner");
  assert.equal(getPortfolioSkillLevel(2), "Beginner");
  assert.equal(getPortfolioSkillLevel(3), "Developing");
  assert.equal(getPortfolioSkillLevel(5), "Developing");
  assert.equal(getPortfolioSkillLevel(6), "Proficient");
  assert.equal(getPortfolioSkillLevel(9), "Proficient");
  assert.equal(getPortfolioSkillLevel(10), "Advanced");
});

test("portfolio summary keeps recorded and sample work separate", () => {
  const view = buildStudentPortfolioSummary({
    student: { id: "student-1", name: "Gopal Halder", loginId: "186" },
    projects: [
      {
        id: "real-1",
        title: "Aquaguard",
        assignmentType: "LAB_PROJECT",
        tasks: [
          { id: "r1", taskType: "CALCULATION", status: "COMPLETED" },
          { id: "r2", taskType: "OTHER", status: "PENDING" }
        ]
      }
    ],
    sampleProjects: [
      {
        id: "sample-1",
        title: "Battery Health Report",
        assignmentType: "PRESENTATION",
        isDemo: true,
        tasks: [
          { id: "s1", taskType: "CALCULATION", status: "COMPLETED" },
          { id: "s2", taskType: "CALCULATION", status: "COMPLETED" },
          { id: "s3", taskType: "PRESENTATION", status: "COMPLETED" }
        ]
      }
    ]
  });

  assert.equal(view.projectCount, 2);
  assert.equal(view.recordedProjectCount, 1);
  assert.equal(view.sampleProjectCount, 1);
  assert.equal(view.completedTaskCount, 4);
  assert.equal(view.recordedCompletedTaskCount, 1);
  assert.equal(view.sampleCompletedTaskCount, 3);
  assert.equal(view.activeTaskCount, 1);

  const calculation = view.skills.find(skill => skill.taskType === "CALCULATION");
  assert.equal(calculation.completedCount, 3);
  assert.equal(calculation.recordedCount, 1);
  assert.equal(calculation.sampleCount, 2);
  assert.equal(calculation.level, "Developing");
});
