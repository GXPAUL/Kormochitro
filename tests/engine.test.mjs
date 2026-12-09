import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from '../src/data.js';
import {
  addDays, todayISO, createAssignment, createTeam, joinTeam, generatePlan,
  effortShare, releaseTask, logProgress, submitTask, castVote, portfolioForUser,
  rebalancePlan, teacherDecision, attentionItems, skillBonus
} from '../src/engine.js';

function freshTeam(template = 'POSTER') {
  const s = createDemoState();
  s.assignments = [];
  s.projects = [];
  s.tasks = [];
  s.progress = [];
  s.submissions = [];
  s.reviews = [];
  s.audit = [];
  const teacher = s.users.find(u => u.role === 'TEACHER');
  const students = s.users.filter(u => u.role === 'STUDENT').slice(0, 3);
  const assignment = createAssignment(s, teacher, {
    title: 'Test assignment', courseName: 'CSE TEST', description: '', templateKey: template,
    startDate: todayISO(), deadline: addDays(todayISO(), 14), maxTeamSize: 3
  });
  const project = createTeam(s, students[0], assignment, 'Test Team', 'A test project');
  joinTeam(s, students[1], project);
  joinTeam(s, students[2], project);
  project.skills[students[0].id] = ['DOCUMENT', 'DESIGN'];
  project.skills[students[1].id] = ['CALCULATION', 'CODE'];
  project.skills[students[2].id] = ['PRESENTATION'];
  return { s, teacher, students, assignment, project };
}

test('poster template generates six dated, assigned tasks with reasons and balanced effort', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const tasks = s.tasks.filter(t => t.projectId === project.id);
  assert.equal(tasks.length, 6);
  assert.ok(tasks.every(t => t.assigneeId && t.assignReason));
  const shares = effortShare(s, project).map(x => x.effort);
  assert.ok(Math.max(...shares) - Math.min(...shares) <= 2, `unexpected effort split: ${shares}`);
  assert.throws(() => generatePlan(s, project, students[0]), /already exists/i);
});

test('a pending task can be released and reassigned to another teammate', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[0].id);
  assert.ok(task);
  releaseTask(s, task, students[0]);
  assert.notEqual(task.assigneeId, students[0].id);
  assert.ok(s.audit.some(a => a.action === 'TASK_RELEASED'));
});

test('progress, evidence, peer acceptance and portfolio are connected', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[1].id);
  assert.equal(task.status, 'PENDING');
  submitTask(s, task, students[1], { externalUrl: 'https://example.test/commit/123', note: 'Implemented the first module.' });
  assert.equal(s.progress.length, 0, 'submissions must not require unverifiable hours');
  assert.equal(task.status, 'IN_REVIEW');
  assert.equal(task.reviewRound, 1);
  assert.throws(() => castVote(s, task, students[1], 'ACCEPT', ''), /own task/i);
  const reviewers = students.filter(u => u.id !== students[1].id);
  castVote(s, task, reviewers[0], 'ACCEPT', 'Looks good.');
  castVote(s, task, reviewers[1], 'ACCEPT', 'Verified.');
  assert.equal(task.status, 'COMPLETED');
  const portfolio = portfolioForUser(s, students[1].id);
  assert.ok(portfolio.completed.some(t => t.id === task.id));
  assert.ok(task.completedAt);
});


test('direct link submission works without hours and each resubmission keeps its own version', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[1].id);
  assert.equal(s.progress.filter(p => p.taskId === task.id).length, 0);

  submitTask(s, task, students[1], { externalUrl: 'https://example.test/v1', note: 'Initial version.' });
  assert.equal(task.status, 'IN_REVIEW');
  assert.equal(s.submissions.length, 1);
  assert.equal(s.submissions[0].round, 1);

  const reviewers = students.filter(student => student.id !== students[1].id);
  assert.equal(castVote(s, task, reviewers[0], 'NEEDS_CHANGES', 'Please add the missing explanation.'), 'REWORK');
  assert.equal(task.status, 'IN_PROGRESS');

  submitTask(s, task, students[1], { externalUrl: 'https://example.test/v2', note: 'Added the explanation.' });
  assert.equal(task.reviewRound, 2);
  assert.equal(s.submissions.length, 2);
  assert.deepEqual(s.submissions.map(item => item.externalUrl), [
    'https://example.test/v1',
    'https://example.test/v2'
  ]);
  assert.equal(s.progress.filter(p => p.taskId === task.id).length, 0);
});

test('demo submissions reject non-web protocols and blank evidence', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[1].id);
  assert.throws(() => submitTask(s, task, students[1], { externalUrl: 'javascript:alert(1)' }), /http|https/i);
  assert.throws(() => submitTask(s, task, students[1], { note: 'No evidence' }), /web link/i);
  assert.equal(task.status, 'PENDING');
});

test('peer review resolves as soon as a strict acceptance majority is reached', () => {
  const { s, students, project } = freshTeam();
  const extraReviewer = { id: 'student-extra-reviewer', name: 'Extra Reviewer', email: 'extra@example.test', role: 'STUDENT' };
  s.users.push(extraReviewer);
  project.memberIds.push(extraReviewer.id);
  project.skills[extraReviewer.id] = [];
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[0].id);
  logProgress(s, task, students[0], 1, 'Prepared the first version.');
  submitTask(s, task, students[0], 'Initial evidence.');
  const reviewers = [students[1], students[2], extraReviewer];
  assert.equal(castVote(s, task, reviewers[0], 'ACCEPT', 'Verified.'), 'WAITING');
  assert.equal(task.status, 'IN_REVIEW');
  assert.equal(castVote(s, task, reviewers[1], 'ACCEPT', 'Looks correct.'), 'COMPLETED');
  assert.equal(task.status, 'COMPLETED');
  assert.equal(s.reviews.filter(v => v.taskId === task.id).length, 2);
  assert.equal(s.audit.at(-1).action, 'PEER_ACCEPTED');
});

test('peer review returns work as soon as an acceptance majority is impossible', () => {
  const { s, students, project } = freshTeam();
  const extraReviewer = { id: 'student-extra-reviewer', name: 'Extra Reviewer', email: 'extra@example.test', role: 'STUDENT' };
  s.users.push(extraReviewer);
  project.memberIds.push(extraReviewer.id);
  project.skills[extraReviewer.id] = [];
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[0].id);
  logProgress(s, task, students[0], 1, 'Prepared the first version.');
  submitTask(s, task, students[0], 'Initial evidence.');
  const reviewers = [students[1], students[2], extraReviewer];
  assert.equal(castVote(s, task, reviewers[0], 'NEEDS_CHANGES', 'Please add the missing test.'), 'WAITING');
  assert.equal(castVote(s, task, reviewers[1], 'REJECT', 'This does not meet the brief.'), 'REWORK');
  assert.equal(task.status, 'IN_PROGRESS');
  assert.equal(s.reviews.filter(v => v.taskId === task.id).length, 2);
  assert.equal(s.audit.at(-1).action, 'PEER_RETURNED');
});

test('a non-majority vote returns the task for rework; a later round can complete it', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id && t.assigneeId === students[1].id);
  logProgress(s, task, students[1], 1, 'Initial pass.');
  submitTask(s, task, students[1], 'Initial evidence');
  const reviewers = students.filter(u => u.id !== students[1].id);
  assert.equal(castVote(s, task, reviewers[0], 'NEEDS_CHANGES', 'Add validation.'), 'REWORK');
  assert.equal(task.status, 'IN_PROGRESS');
  logProgress(s, task, students[1], 2, 'Added validation and corrected the output.');
  submitTask(s, task, students[1], 'Updated evidence');
  castVote(s, task, reviewers[0], 'ACCEPT', 'Fixed.');
  castVote(s, task, reviewers[1], 'ACCEPT', 'Now matches the brief.');
  assert.equal(task.status, 'COMPLETED');
  assert.equal(task.reviewRound, 2);
  const row = portfolioForUser(s, students[1].id).skillRows.find(x => x.type === task.taskType);
  assert.equal(row.firstTime, 0);
});

test('rebalancing is blocked once a task has left PENDING', () => {
  const { s, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks.find(t => t.projectId === project.id);
  task.status = 'IN_PROGRESS';
  assert.throws(() => rebalancePlan(s, project, students[0]), /Work has started/i);
});

test('teacher override requires a note and records the actor in the audit log', () => {
  const { s, teacher, students, project } = freshTeam();
  generatePlan(s, project, students[0]);
  const task = s.tasks[0];
  const author = students.find(student => student.id === task.assigneeId);
  assert.throws(() => teacherDecision(s, task, teacher, 'ACCEPT', 'Reviewed evidence.'), /only after a student has submitted evidence/i);
  assert.throws(() => teacherDecision(s, task, teacher, 'ACCEPT', ''), /note is required/i);
  logProgress(s, task, author, 1, 'Prepared supporting material.');
  submitTask(s, task, author, 'Initial evidence for teacher review.');
  teacherDecision(s, task, teacher, 'ACCEPT', 'Reviewed submitted evidence during presentation.');
  assert.equal(task.status, 'COMPLETED');
  assert.equal(s.audit.at(-1).action, 'TEACHER_ACCEPT');
});

test('attention list identifies overdue and stalled tasks in the seeded demo', () => {
  const s = createDemoState();
  const teacher = s.users.find(u => u.role === 'TEACHER');
  const items = attentionItems(s, teacher.id);
  assert.ok(items.some(i => i.type === 'Overdue task'));
  assert.ok(items.some(i => i.type === 'Stalled task'));
});

test('declared skills are only a small bonus and accepted tasks add verified points', () => {
  const { s, students, project } = freshTeam();
  project.skills[students[0].id] = ['DOCUMENT'];
  assert.equal(skillBonus(s, project, students[0].id, 'DOCUMENT'), 3);
  s.tasks.push({ id: 'past-accepted', projectId: 'other-team', title: 'Old task', taskType: 'DOCUMENT', effortPoints: 2, assigneeId: students[0].id, status: 'COMPLETED', reviewRound: 1 });
  assert.equal(skillBonus(s, project, students[0].id, 'DOCUMENT'), 5);
});
