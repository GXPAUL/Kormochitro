# Kormochitro Core Specification v3

**Release:** v0.6.0 — Decluttered core + flexible teamwork

## Product purpose

Kormochitro helps student teams organise course-specific work, make ownership visible, submit evidence, review one another's work and give teachers a clear view of project progress.

It is not a time tracker, contribution-scoring system or automatic course-planning engine.

## Core workflow

1. A teacher creates an assignment brief with course, instructions and deadline.
2. Students create or join a team.
3. The team lead and members discuss what the assignment actually requires.
4. The lead creates as many tasks as needed. Each task has a title, optional instructions, an expected result, a deadline, a category and an optional owner.
5. Work can remain unassigned until the team decides who will take it.
6. Members complete work and submit a file, web link or both.
7. Teammates review evidence. A teacher can inspect submissions and make a documented decision.
8. Accepted submissions become available in the team's Resources page.
9. Students and teachers see completion through simple individual and team progress bars.

## Task planning principles

- There is no fixed task split and no assumption that every course or presentation is structured the same way.
- The team decides how many tasks are needed and how they should be divided.
- One accountable owner is supported per task. Other members can collaborate informally; multiple task owners are not required for the prototype.
- Tasks can be created without an owner and assigned later.
- Categories help organise the task board but do not determine who gets a task.
- Expected results make “finished” clearer without introducing points or scoring.
- The lead can reassign Pending or In progress tasks. Reassignment preserves the task's identity, status, evidence and review history.

## Handover and help

- The current owner can request a handover for a Pending or In progress task and must provide a reason.
- The team lead receives a notification and chooses another current member.
- The transfer is recorded in the audit trail.
- Task instructions, expected result, submissions, reviews and status remain attached.
- A task cannot be handed over while it is in review or after acceptance.

## Progress

- Team completion is accepted tasks divided by all tasks on that team's board.
- Individual completion is accepted tasks divided by tasks assigned to that student.
- Dashboards use progress bars and simple counts.
- These measures describe tracked task completion only. They do not claim to measure difficulty, hours worked or the value of someone's contribution.
- Tasks left unassigned appear on the team board and count toward the team's total, but not a member's individual assigned-work progress.

## Notifications

- Notifications are stored per recipient and can be marked read individually or all at once.
- Task assignment and reassignment notify the affected owners.
- New submissions notify teammates who can review and the assignment teacher.
- Review decisions notify the submitting student.
- Handover requests notify the team lead.
- Accepted tasks notify team members and the teacher.
- Realtime inserts refresh the notification centre while the app is open.
- Email and push notifications are not included in this release.

## Shared resources

- The Resources page is derived from accepted tasks and their latest submission round.
- It links to the already stored private file or external URL.
- The file is not copied or made public.
- Team members and the relevant teacher can view the resources already available to them under existing submission access rules.
- Earlier rejected/revision rounds remain in task history but are not presented as the accepted resource.

## Removed from active workflow

- Hour logging and hour totals.
- Effort points, contribution scores and effort shares.
- Skill-bonus-based allocation.
- Automatic one-part-per-member task generation.
- Automatic ranking or equal-workload claims.

Legacy fields and historical rows are retained for compatibility; they do not drive v0.6 functionality.

## v0.6 acceptance checks

1. A team lead can create multiple tasks for a course without following a preset or fixed task count.
2. Tasks can be assigned immediately or left unassigned.
3. Each task shows its instructions, expected result, owner, deadline and status.
4. Task creation validates team-lead authority, current-member ownership and assignment deadline.
5. A current owner can request a handover for active work with a reason.
6. The team lead can transfer that work to a different current member.
7. Handover preserves task status, evidence and review history and records an audit event.
8. Progress bars update after accepted tasks and show team and individual completion.
9. Notifications are recipient-scoped, persistent, markable as read and live-updating.
10. Submission, review, handover, assignment and acceptance events notify the appropriate students/teacher.
11. Latest accepted submission versions appear in Resources without copying files or weakening Storage privacy.
12. Existing authentication, RLS, private uploads, peer reviews, teacher decisions and reports remain functional.

Automated tests do not replace a connected multi-account acceptance run.
