# Kormochitro Core Specification v1

**Status:** Product baseline for the next development cycle  
**Release audited:** v0.3  
**Core promise:** Make each student's contribution to team work visible, reviewable and fairly assessable without asking teachers to maintain a second spreadsheet.

## 1. Product boundary

Kormochitro is an **accountability and contribution-tracking system for student teamwork**. It is not a general-purpose project-management suite, learning-management system or automatic grading engine.

Every core feature must do at least one of four things:

1. **Capture** what a student worked on.
2. **Verify** whether submitted work is accepted by teammates or a teacher.
3. **Understand** how work and effort are distributed.
4. **Present** an evidence-backed contribution record to the teacher.

Anything outside those four jobs is an extension, not a core requirement.

## 2. The minimum workflow

### Teacher
1. Create an assignment: title, course/module, template, start date, deadline, team-size limit and brief.
2. Share the generated join code.
3. Open **Monitor** only when checking progress or resolving a problem.
4. Review the team's contribution, submitted evidence, peer decisions and audit history.
5. Export the assignment's class report.

The teacher does not create every task, distribute individual work, chase routine updates or manually maintain contribution percentages.

### Student
1. Register or sign in as a Student.
2. Join an assignment using its code, then join a team or create one.
3. Declare a small set of skills as planning hints.
4. The team lead generates the template-based task plan. Kormochitro assigns owners and deadlines.
5. When work is ready, the student opens the assigned task and submits a document, a web link, or both. A short submission note is optional. No hour log or progress entry is required.
6. Teammates other than the author review the submission and vote. A request for changes or rejection requires feedback. Review resolves once a strict majority accepts, or once an acceptance majority is mathematically impossible; a silent reviewer cannot indefinitely block the task.
7. When a review round returns work for rework, the author can see every reviewer's decision, feedback, timestamp and the previous submitted evidence before resubmitting.
8. Teacher overrides require a prior student submission and a recorded reason. A teacher may decide while a submitted task is in review or has been returned for rework; a Pending task cannot be accepted without evidence.
9. Accepted work updates the contribution record.

## 3. What the teacher must be able to see

For an assignment/team, the teacher must be able to inspect:

- Team, topic, members and task ownership.
- Task state, due date and effort.
- The submitted files/links, submission notes and version history.
- Every peer decision/comment with reviewer and timestamp.
- The actor and time for important actions and teacher overrides.
- Contribution indicators per member: assigned/completed tasks, effort share and first-time acceptance. Self-reported hours are not required or treated as verified contribution evidence.
- Basic overdue or stalled attention flags.
- A class CSV containing team/topic, student ID/name, completed work, effort share, hours, first-time and on-time completion, reviews given and flags.

Contribution indicators are evidence for the teacher, **not an automatic grade**. The teacher remains responsible for interpreting quality, context and evidence. A teacher override must require a reason and remain in the audit trail.

## 4. Core acceptance test

A release is not core-complete until this full flow passes with at least one teacher and two students, using separate accounts:

1. Teacher creates an assignment and shares its join code.
2. Students join the assignment and form a team.
3. The team lead generates a plan; tasks have owners, deadlines and assignment reasons.
4. A student submits a document or web link directly, without entering hours or completing a separate progress form.
5. Another team member can review but cannot review their own submission. Votes and feedback are stored; the task state changes correctly when the review round resolves.
6. If the review returns the task, the author can see decisions, comments, timestamps and the previous submitted evidence before revising it.
7. The teacher can open submitted files/links, inspect submission versions, timestamped votes and the audit trail, and can override a task only with a reason.
8. The teacher can inspect member contribution indicators and export the class report.
9. Both student and teacher can reload the workspace and see the saved state.
10. Role and assignment boundaries prevent students from performing teacher actions or viewing unrelated class data.

Automated unit tests are necessary but do not replace this connected, multi-account acceptance test.

## 5. Navigation contract

Keep the primary navigation deliberately small.

**Teacher**
- **Assignments** — create and manage assignment briefs and join codes.
- **Monitor** — one destination with internal views for Attention, Teams, Student records and Contribution.
- **Reports** — inspect and export the class report.

**Student**
- **My Work** — assigned work, due dates, progress entry and peer-review queue. Task/progress/review detail screens are subordinate work views, not separate primary destinations.
- **My Team** — membership, declared skills, task plan, owner/reason and team effort distribution.

Personal Portfolio may remain available as a subordinate record, but it is not a required primary destination in v1.

## 6. Keep, defer and do not build yet

### Keep in the core
- Authentication, Student/Teacher roles and assignment-level access control.
- Assignment creation, join codes, team creation/joining and capacity rules.
- Template-based plan generation and automatic task allocation.
- Task ownership, due dates and direct evidence submission with version history.
- Peer review with author exclusion, feedback and majority/impossibility resolution.
- Teacher review/override with mandatory prior evidence, current Teacher role, reason and audit history.
- Attention flags, team/member contribution inspection and class CSV export.

### Retain as supporting data, not a headline feature
- Declared skills as weak planning hints.
- Verified contribution history derived from accepted work.
- The normalized database, RLS policies and checked write RPCs that protect identity, assignment isolation and auditability.

### Defer as optional extensions
- CSV roster import (students must already have accounts).
- Advanced skill scoring, contradiction penalties and skill-based profile polish.
- A standalone portfolio destination.
- Realtime updates, file-storage uploads and notifications.
- Advanced anomaly detection, complex dashboards and presentation-specific polish.

Do not remove working code or database structures merely to make the interface smaller. Hide secondary destinations, consolidate the workflow and preserve backward-compatible data until a deliberate migration is justified.

## 7. v0.3 audit against this baseline

| Area | v0.3 position | Core decision |
|---|---|---|
| Identity, roles, RLS and assignment isolation | Implemented in the connected MVP schema and app flow | Keep; validate with real multi-account testing |
| Assignment setup and join code | Implemented | Keep |
| Team formation and declared skills | Implemented | Keep skills as hints, not proof |
| Template planning and automatic allocation | Implemented in the workflow engine and connected RPCs | Keep |
| Hours, progress notes and evidence | Legacy hour/progress records remain for compatibility. New submissions do not require hour logging and use private document/link evidence with version history | Keep evidence workflow; do not treat self-reported hours as contribution proof |
| Peer review and teacher override | Implemented; authors see returned feedback and teachers see timestamped votes | Keep; verify the complete connected round-trip |
| Attention, team inspection and audit trail | Implemented as separate teacher destinations | Consolidate under Monitor |
| Student records and contribution presentation | Implemented as separate teacher destinations | Make subordinate Monitor views |
| Class CSV report | Implemented | Keep |
| Roster import | Added in v0.3; requires the separate roster-import migration in Supabase | Optional; not a core release blocker |
| Advanced skill scoring and portfolio | Present in the app | Retain without making them primary navigation |
| Storage, realtime and advanced anomaly detection | Not enabled / not required | Defer |

## 8. Immediate development rule

Do not add another feature until the core acceptance test above passes in the connected deployment. The next work is workflow consolidation, regression testing and closing any gaps in evidence, review, persistence, permissions or reporting—not feature expansion.
