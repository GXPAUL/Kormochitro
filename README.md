# Kormochitro — v0.1 Functional Web Prototype

A browser-based prototype based on **Kormochitro v2: Teacher Role, Smart Planning and a Connected MVP**.

## What is implemented

### Student workflow
- Demo sign-in and local student registration
- Join an assignment using a class code
- Create a team or join a team with available seats
- Declare skills
- Generate template-based plans as team lead
- Automatic task allocation using skill bonus minus current unfinished workload
- Assignment reasons and effort-share bars
- Release an unstarted task and reassign it
- View team tasks
- Log progress and hours
- Submit evidence for peer review
- Vote ACCEPT / NEEDS_CHANGES / REJECT (authors cannot vote on their own work)
- Portfolio with declared versus verified skills

### Teacher workflow
- Create assignments and unique join codes
- Optional CSV roster import
- Attention list: overdue, stalled, slow review, unbalanced workload, silent members and rubber-stamp voters
- Inspect teams, tasks, evidence, votes and audit trail
- Override a task result with a required note
- Presentation contribution summary
- Export class report to CSV

### Connected rules
- Four templates: POSTER, SOFTWARE, LAB_REPORT and GENERAL
- Dated tasks generated from the assignment timeline
- Largest tasks allocated first
- Skill claim: +3 unless contradicted
- Accepted work: +2 per completed task of that type, capped at +6
- Current unfinished effort is deducted from the assignment score
- Skill contradiction: at least 2 submissions and fewer than half accepted in the first round
- First progress update moves PENDING → IN_PROGRESS
- Evidence submission moves a task to IN_REVIEW
- All eligible teammates vote; a majority of ACCEPT votes completes the task, otherwise it returns for rework
- Completed tasks feed into the portfolio automatically

## Run locally

The `source/chunks/` folder contains the source archive as small base64 text fragments. Rebuild and extract it with:

```bash
cat source/chunks/*.b64 | base64 -d > kormochitro-source.zip
mkdir app
unzip kormochitro-source.zip -d app
cd app
python -m http.server 8000
```

Open `http://localhost:8000`. Run the automated business-rule tests with Node.js 18+ using `npm test` from the extracted folder.

## Demo data and reset

The login page lets you select any demo identity. The seeded set includes teacher Dr. Nadia Rahman, nine students, two assignments and three teams in the current assignment. One task is waiting for review, another team has stalled/overdue work, and an earlier assignment contributes accepted work to the portfolio.

Use **Reset demo** inside the app to restore the seeded data. Browser storage key: `kormochitro.prototype.v1`.

## CSV roster format

The optional roster importer accepts a header row with these columns (case-insensitive):

```csv
StudentID,Name,Email,Team,Topic
2026121,Student One,student1@example.test,Team Alpha,Campus Navigator
2026122,Student Two,student2@example.test,Team Alpha,Campus Navigator
```

The importer is intentionally simple. Use plain CSV without embedded newlines in cells.

## Important: hosting and data limitations

This build is a **local-only educational prototype**. It uses browser `localStorage` so the same browser can sign in as a teacher and different students, complete the entire workflow, refresh the page, and retain the data.

It is **not** a shared online system. Two different browsers or devices do not share data. Authentication is simulated by selecting a demo identity; the prototype does not collect passwords. All information is stored in the current browser and can be inspected or reset by its user. Use fictional demo information only.

GitHub Pages serves static website files; it does not run an application server or host PostgreSQL. Do not use this prototype with real student names, IDs, emails, passwords, grades or other personal information. A real multi-device deployment needs a separately hosted backend with proper authentication, authorization and database policies. See `DEPLOYMENT.md` and `supabase/schema.sql` in the reconstructed source for the next-step architecture.
