# Kormochitro Core Specification v2

**Release:** v0.5.1 — Final handoff

## Product purpose

Kormochitro is a lightweight workspace that helps student teams turn a course assignment into clear pieces of work, share responsibility, track accepted progress, and give teachers an evidence-backed view.

It is not a time tracker, automatic grading engine, or full project-management suite.

## Core student workflow

1. A teacher creates an assignment with a course, brief, and deadline.
2. Students create or join a team.
3. The team lead adds a task relevant to that assignment.
4. The lead chooses an editable starting preset: Slide making, Research, Report writing, Coding / implementation, Design & diagrams, Data collection, Testing, or Custom.
5. Kormochitro creates exactly one task part for every current team member.
6. The leader reviews the suggested allocation, reshuffles or edits owners, and confirms it.
7. Each member works on their assigned part and submits a document, web link, or both.
8. Teammates review the evidence. Accepted work contributes to individual and team progress.
9. Teachers can monitor ownership, deadlines, progress, submissions, reviews, and audit history.

## Task breakdown rules

- **Slide making:** the leader enters the total number of slides. The system splits the slide range into non-overlapping, near-equal ranges, one per team member.
- **Research, report, coding, design, data, testing, and custom:** the leader may enter topics, chapters, features, modules, components, or other work areas. These lines are grouped across one part per team member. With no scope list, the system creates numbered parts.
- Task titles, instructions, type, and deadline are editable starting points, not rigid course templates.
- Every generated part is a normal task with its own owner, deadline, status, submission, and review history.

## Workload-aware allocation

- The system checks each member's number of unfinished tasks in that team.
- Members with fewer unfinished tasks are considered first.
- Task parts are shuffled, and equal-workload ties are randomized.
- The team lead can preview, reshuffle, and change the owner of each part.
- Confirmation is blocked unless every current team member appears exactly once.

This is a lightweight workload check. Task counts cannot prove equal difficulty. The leader and team should use the preview to check whether topic-specific parts are reasonably balanced.

## Reassignment

- Only the team lead can reassign work.
- Pending or In progress tasks can be moved to another current team member.
- Reassignment records a reason in the audit trail.
- The task identity, status, submitted evidence, and review history are preserved.
- In-review and accepted tasks are protected from reassignment so an active review is not silently reassigned to a different author.

## Progress visualization

- Team completion is based on accepted tasks divided by all team tasks.
- Individual completion is based on accepted tasks divided by that member's assigned tasks.
- Dashboards show status counts and simple progress bars.
- Assignment alone is not presented as proof of a person's contribution.

## Removed from the user interface

- Hour entry and hour totals.
- Effort-point values, effort shares, and effort-based contribution scores.
- Skill-bonus-based task allocation.
- CSV columns derived from logged hours or effort points.

Legacy database columns, old progress records, and compatibility functions remain untouched for existing records. New screens and task distribution do not depend on them.

## Deferred after v0.5

- A recipient-specific student/teacher notification center with unread state and deep links.
- A team resource library for accepted files and shared links.
- Multi-owner tasks and task splitting after an assignment has already been confirmed.
- Automatic/AI-generated task breakdowns.

These should be designed after the core task lifecycle has been tested, not represented by placeholder controls.

## v0.5 acceptance checks

1. A team lead can create a task using each preset.
2. Slide ranges are balanced, complete, and non-overlapping.
3. Scope lines are preserved and grouped across the team.
4. Exactly one part is generated for every current member.
5. Workload counts affect who receives which part, with randomized ties.
6. Preview reshuffling and owner edits do not create database rows.
7. Confirmation creates all task parts atomically in Supabase.
8. A lead can reassign Pending/In progress work and the audit record is retained.
9. Reassignment preserves task identity, status, evidence, and review history.
10. Student and team progress bars update after acceptance.
11. Hours and effort scores are absent from student/teacher screens and CSV exports.
12. Existing auth, RLS, private uploads, versioned submissions, peer reviews, and teacher decisions still work with separate connected accounts.

A passing unit suite does not replace a connected multi-account acceptance test.


## v0.5.1 release state

- The task-distribution migration is applied to the connected Supabase project as version `20261211173857`.
- Both task-distribution RPCs are present. `authenticated` can execute them; `anon` and `PUBLIC` cannot.
- The submission bucket is private with a 20 MiB limit and the supported document/presentation MIME allowlist.
- GitHub Pages and CI workflows pass on the current `main` release.
- The remaining release gate is a manual connected test with separate student and teacher accounts. The exact steps and pass conditions are in `FINAL_HANDOFF.md`.

Do not mark the project as fully accepted until that connected test has been completed. This release is the capstone prototype handoff, not a claim of readiness for unrestricted public launch.
