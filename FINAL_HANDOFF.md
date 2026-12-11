# Kormochitro v0.6.0 — Final connected acceptance

**Live app:** https://gxpaul.github.io/Kormochitro/  
**Repository:** https://github.com/GXPAUL/Kormochitro

## Already completed
- [x] Flexible teamwork migration applied to Supabase as `20261211180022_flexible_teamwork_system`.
- [x] Private recipient-scoped notifications table and RLS policies created.
- [x] Handover request table, owner request RPC, team-lead transfer RPC and audit history created.
- [x] Realtime publication includes notifications.
- [x] Flexible task RPC accepts an optional owner and stores expected result.
- [x] Existing private submission bucket and submission version history remain in place.

## Connected acceptance run

Use separate browser profiles for **Teacher**, **Student A** (team lead) and **Student B**.

### 1. Team and task board
- [ ] Teacher creates an assignment; Student A creates a team; Student B joins.
- [ ] Student A creates two or more different tasks matching the actual course work (not a generated template).
- [ ] Create one task assigned to Student A and one left unassigned.
- [ ] Set expected result and deadline; verify both appear on the task board.
- [ ] Student B and Student A see the same board and current owner.
- [ ] Assign the previously unassigned task to Student B.

### 2. Task progress and handover
- [ ] Both students see the team completion bar and their own accepted-task progress.
- [ ] Student A requests a handover for an active task with a reason.
- [ ] The team lead receives a notification and transfers it to Student B.
- [ ] Student B sees the new ownership; instructions, status and submission/review history stay attached.
- [ ] Teacher sees the updated team and task information.

### 3. Submission and shared resources
- [ ] Student B submits a supported document or web link.
- [ ] Student A receives a notification and reviews the submission.
- [ ] A revision request includes feedback; the student can submit a revised version.
- [ ] After acceptance, the latest accepted version appears in Resources.
- [ ] The resource link opens for team members and the teacher; it is not publicly exposed.
- [ ] Earlier revision rounds remain available in task submission history but are not shown as the accepted resource.

### 4. Notifications
- [ ] Assignment/task ownership notification reaches the affected student.
- [ ] Handover request reaches the lead; the new owner receives the transfer notification.
- [ ] Submission creates review notifications for eligible teammates and a notice for the teacher.
- [ ] Review feedback reaches the submitter.
- [ ] Acceptance notifies team members and teacher.
- [ ] Notification unread count updates; opening a notice marks it read; Mark all as read works.
- [ ] Leave a session open in a second browser and verify an incoming event appears without manual refresh.

### 5. Teacher and access check
- [ ] Teacher can see team progress, assignments, submissions, reviews and audit history.
- [ ] Teacher can make a documented accept/return decision only after evidence is submitted.
- [ ] Existing CSV report still works and has no hour or effort-score columns.
- [ ] Students cannot read unrelated teams' submissions or notifications.

## Sign-off
Sections 1–5 should pass with separate connected accounts before calling the prototype fully accepted. If a check fails, record the account role, screen, action and exact error. Do not reset real production data to hide a failed check.

## Explicitly not included
Email/push notification delivery, AI-generated task breakdowns and multi-owner tasks are outside v0.6.
