# Kormochitro Core Specification v5

**Release:** v0.8.1 — Presentation and Lab project assignment types

## Product purpose

Kormochitro helps student teams organise course assignments, distribute predefined work bundles, submit evidence, review one another's work and give teachers a clear view of progress.

## Teacher assignment types

The teacher creates an assignment using exactly one of two types:

- **Presentation** — for presentation-based coursework, including slide, recorded-video and handmade-poster presentations.
- **Lab project** — for practical or implementation-based laboratory projects, including software and physical/electronic prototypes.

The old Poster, Software project, Lab report and General choices are removed from new assignment creation. Existing assignment records remain readable and are mapped to the closest new display type for backward compatibility.

New assignments support team sizes of exactly 3, 4 or 5. The fixed distribution template is selected automatically from the final team member count: 3 → A, 4 → B, 5 → C.

## Core workflow

1. A teacher creates an assignment brief with course, instructions and deadline.
2. Students create or join a team.
3. The team lead starts task distribution after the team reaches a supported size.
4. Kormochitro automatically selects the predefined template for the current team size.
5. The system randomly assigns complete parent tasks, one to each member.
6. Each parent task contains its predefined individual tasks. These remain together.
7. Members complete their individual tasks and submit evidence through the existing workflow.
8. Teammates review evidence. Teachers can inspect submissions and make documented decisions.
9. Accepted submissions become available in the team's Resources page.

## Supported team sizes

| Team members | Template |
|---:|---|
| 3 | A |
| 4 | B |
| 5 | C |

Other team sizes cannot generate a distribution.

## Workload rules

- Every individual task is worth 10 workload points.
- Each member receives exactly one parent task.
- All individual tasks belonging to a parent task remain assigned to that parent task's owner.
- Every member receives the same number of individual tasks and the same total workload points within the selected template.
- Points represent planned work share. They are not actual hours, performance scores or proof of identical task difficulty.

## Predefined templates

### Template A — 3 members

- A1 — Planning & System Design: Requirement Analysis & Problem Identification; System Architecture Design; UML Design.
- A2 — Development & Implementation: Database Design & Management; Frontend / User Interface Development; Backend & Core Logic Development.
- A3 — Testing & Project Finalization: Algorithm & Data Structure Implementation; Testing, Debugging & Validation; Technical Documentation & Project Report.

Each member: 3 individual tasks, 30 points. Team total: 9 tasks, 90 points.

### Template B — 4 members

- B1 — Planning & Architecture: Requirement Analysis & Problem Identification; System Architecture & UML Design.
- B2 — Database & Backend: Database Design & Management; Backend & Core Logic Development.
- B3 — Frontend & Algorithms: Frontend / User Interface Development; Algorithm & Data Structure Implementation.
- B4 — Testing & Documentation: Testing, Debugging & Validation; Technical Documentation & Project Report.

Each member: 2 individual tasks, 20 points. Team total: 8 tasks, 80 points.

### Template C — 5 members

- C1 — Planning & Requirements: Requirement Analysis & Problem Identification; Project Scope & Feasibility Analysis.
- C2 — System Design: System Architecture Design; UML Design.
- C3 — Development: Frontend / User Interface Development; Backend & Core Logic Development.
- C4 — Database & Technical Implementation: Database Design & Management; Algorithm & Data Structure Implementation.
- C5 — Quality & Finalization: Testing, Debugging & Validation; Technical Documentation & Project Report.

Each member: 2 individual tasks, 20 points. Team total: 10 tasks, 100 points.

## Random allocation and persistence

1. Count current team members.
2. Select Template A, B or C from the team size.
3. Shuffle the parent-task list randomly.
4. Assign one complete parent task to each member.
5. Save the allocation, parent-task ownership and child tasks in Supabase.
6. Display the saved allocation on student and teacher team views.

Randomization occurs at parent-task level only. Refreshing, signing in again or reopening the team must not reassign work. The server-side operation is atomic and can only be initiated by the team lead. Repeated requests return the existing allocation instead of generating another one.

Team membership is locked after distribution so the one-parent-per-member rule remains true. Parent-task swapping is not included.

## Existing task data

Existing tasks from the previous workflow are preserved. The fixed distribution cannot overwrite a team board that already contains tasks. Use a new empty team to generate a fixed distribution.

## Scope boundary

This release uses predefined task templates only. It does not generate tasks with AI, use skill profiles to assign work, distribute child tasks separately, or implement parent-task swapping.

## Acceptance checks

1. Teams of 3, 4 and 5 automatically select A, B and C respectively.
2. Other team sizes are rejected.
3. Every member receives exactly one parent task.
4. Parent tasks and all child tasks remain together.
5. Task counts and workload points match the template.
6. The parent-task list is randomized.
7. The saved allocation remains unchanged after refresh and subsequent sign-in.
8. Duplicate generation does not create additional allocations or tasks.
9. Students and the assignment teacher can view the saved allocation.
10. New members cannot join a team after distribution.
11. Existing submissions, reviews, teacher decisions, notifications, resources and reports continue to work.
