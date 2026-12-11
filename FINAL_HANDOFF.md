# Kormochitro v0.5.1 — Final handoff checklist

**Live app:** https://gxpaul.github.io/Kormochitro/  
**Repository:** https://github.com/GXPAUL/Kormochitro

## Already verified

- [x] v0.5 task-distribution migration applied to the connected Supabase project (recorded as `20261211173857_task_distribution`).
- [x] `add_team_task_parts` and `reassign_team_task` exist.
- [x] Both RPCs permit execution by `authenticated` and deny it to `anon` and `PUBLIC`.
- [x] Submission bucket `task-submissions` is private, has a 20 MiB size limit, and allows the supported PDF/Word/PowerPoint/OpenDocument types.
- [x] Student-ID/email login Edge Function is active.
- [x] JavaScript syntax checks, automated tests, and GitHub Pages deployment pass on `main`.

## Final connected acceptance run

Use separate browser profiles (or one normal window plus a private window) for **Student A**, **Student B**, and a **Teacher** account. Do not put real passwords or private student data into the repository or screenshots.

### 1. Assignment and team setup

- [ ] Teacher signs in, creates an assignment, and confirms its join code.
- [ ] Student A looks up the code and creates a team.
- [ ] Student B looks up the same code and joins that team.
- [ ] Both students see the same team roster; the teacher can see the team in Monitor.
- [ ] A student cannot join a second team for the same assignment.

### 2. Task distribution

- [ ] As Student A (team lead), create a Slide making task for 12 slides with two team members.
- [ ] Preview shows exactly two parts; the ranges do not overlap and cover slides 1–12.
- [ ] Change an owner, reshuffle, and cancel once. Confirm no task rows were created by preview/cancel.
- [ ] Confirm the distribution. Each student sees exactly one assigned part.
- [ ] Create a Research or Coding task with several scope lines. Confirm all scope lines appear across exactly two parts and each member owns one.
- [ ] Reassign one Pending or In progress part. Confirm the new owner sees it and the team audit history records the change.
- [ ] Confirm an In review or Completed task cannot be reassigned.

### 3. Submission and peer review

- [ ] The assigned student submits a supported document (or a web link; file and link may be combined).
- [ ] The other student can open the submission and leave a review. A change request/rejection includes a comment.
- [ ] The task moves through the expected review state; after a requested change, the owner can submit a new version.
- [ ] Prior submissions and feedback remain visible after resubmission.
- [ ] The teacher can inspect the submission, review history, and audit record.

### 4. Teacher reporting and access

- [ ] Teacher can monitor team/task status and use a teacher decision only with a required note.
- [ ] Team and individual accepted-task progress updates after a task is accepted.
- [ ] CSV export contains task/progress/review information but no hour or effort-score columns.
- [ ] Student A and Student B cannot see unrelated teams or assignments.

### 5. Device check

- [ ] Repeat one document upload on a phone if mobile upload is part of the demonstration.

## Sign-off rule

The project is ready for the final demonstration when sections 1–4 pass with connected accounts. Section 5 is a device-specific confidence check. If a connected check fails, record the exact account role, screen, action, and error message; do not reset production data to hide the failure.

## Explicitly deferred

The prototype does not include a recipient-specific notification center, a shared team resource library, multi-owner tasks, or AI-generated task breakdowns. These are intentionally out of scope for the final demonstration.
