import test from "node:test";
import assert from "node:assert/strict";
import { createDemoState } from "../src/data.js";
import { buildTaskParts, memberTaskLoad, reassignTask } from "../src/engine.js";

function fixture() {
  const state = createDemoState();
  const project = state.projects.find(item => item.id === "p-1");
  const lead = state.users.find(item => item.id === project.createdBy);
  const assignment = state.assignments.find(item => item.id === project.assignmentId);
  return { state, project, lead, assignment };
}

test("slide tasks split into one balanced, non-overlapping range per member", () => {
  const { state, project, lead, assignment } = fixture();
  const parts = buildTaskParts(state, project, lead, {
    preset: "SLIDES", title: "Make the presentation", slideCount: 16, deadline: assignment.deadline
  });
  assert.equal(parts.length, project.memberIds.length);
  assert.equal(new Set(parts.map(part => part.assigneeId)).size, project.memberIds.length);
  const ranges = parts.map(part => part.title.split(" — ")[1]);
  assert.deepEqual(ranges.sort(), ["Slides 1–6", "Slides 12–16", "Slides 7–11"].sort());
});

test("topic presets create one grouped part per member and preserve supplied scope", () => {
  const { state, project, lead, assignment } = fixture();
  const parts = buildTaskParts(state, project, lead, {
    preset: "RESEARCH", title: "Research", scope: "Existing solutions\nUser needs\nLocal constraints",
    deadline: assignment.deadline
  });
  assert.equal(parts.length, project.memberIds.length);
  assert.ok(parts.some(part => part.title.includes("Existing solutions")));
  assert.ok(parts.some(part => part.title.includes("User needs")));
  assert.ok(parts.some(part => part.title.includes("Local constraints")));
});

test("existing unfinished task counts are used in allocation", () => {
  const { state, project, lead, assignment } = fixture();
  const before = memberTaskLoad(state, project);
  const leastLoaded = before.slice().sort((a, b) => a.open - b.open)[0];
  const parts = buildTaskParts(state, project, lead, {
    preset: "CUSTOM", title: "Final package", scope: "A\nB\nC", deadline: assignment.deadline
  });
  assert.equal(parts.length, project.memberIds.length);
  assert.ok(parts.some(part => part.assigneeId === leastLoaded.userId));
  assert.equal(new Set(parts.map(part => part.assigneeId)).size, project.memberIds.length);
});

test("reassignment preserves task status, evidence and review round", () => {
  const { state, project, lead, assignment } = fixture();
  const task = buildTaskParts(state, project, lead, {
    preset: "CUSTOM", title: "Final package", deadline: assignment.deadline
  })[0];
  state.tasks.push(task);
  task.status = "IN_PROGRESS";
  task.reviewRound = 1;
  task.evidence = "https://example.test/evidence";
  const newOwner = project.memberIds.find(id => id !== task.assigneeId);
  reassignTask(state, task, lead, newOwner, "Original owner is sick.");
  assert.equal(task.assigneeId, newOwner);
  assert.equal(task.status, "IN_PROGRESS");
  assert.equal(task.reviewRound, 1);
  assert.equal(task.evidence, "https://example.test/evidence");
  assert.ok(state.audit.some(entry => entry.action === "TASK_REASSIGNED"));
});

test("only the lead can reassign active work; in-review or completed work is protected", () => {
  const { state, project, lead, assignment } = fixture();
  const task = buildTaskParts(state, project, lead, {
    preset: "CUSTOM", title: "Review package", deadline: assignment.deadline
  })[0];
  const member = state.users.find(person => person.role === "STUDENT" && person.id !== lead.id);
  assert.throws(() => reassignTask(state, task, member, project.memberIds.find(id => id !== task.assigneeId)), /team lead/i);
  task.status = "IN_REVIEW";
  assert.throws(() => reassignTask(state, task, lead, project.memberIds.find(id => id !== task.assigneeId)), /pending or in-progress/i);
  task.status = "COMPLETED";
  assert.throws(() => reassignTask(state, task, lead, project.memberIds.find(id => id !== task.assigneeId)), /pending or in-progress/i);
});

test("slide count and deadline validation prevent incomplete distributions", () => {
  const { state, project, lead, assignment } = fixture();
  assert.throws(() => buildTaskParts(state, project, lead, {
    preset: "SLIDES", title: "Slides", slideCount: 2, deadline: assignment.deadline
  }), /at least 3 slides/i);
  assert.throws(() => buildTaskParts(state, project, lead, {
    preset: "CUSTOM", title: "Custom work", deadline: "2099-01-01"
  }), /assignment deadline/i);
});
