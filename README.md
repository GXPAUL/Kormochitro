# Kormochitro — Functional Web Prototype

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

## Important: hosting and data limitations

This build is a **local-only educational prototype**. It uses browser `localStorage` so the same browser can sign in as a teacher and different students, complete the entire workflow, refresh the page, and retain the data.

It is **not** a shared online system. Two different browsers or devices do not share data. Authentication is simulated by selecting a demo identity; the prototype does not collect passwords. All information is stored in the current browser and can be inspected or reset by its user. Use fictional demo information only.

GitHub Pages serves static website files; it does not run an application server or host PostgreSQL. GitHub also warns against using Pages for sensitive transactions such as password submission. Keep this version as a no-real-data demonstration. A real multi-device deployment needs a separately hosted backend with proper authentication, authorization and database policies. See `DEPLOYMENT.md` and `supabase/schema.sql` for the next-step architecture.

## Run locally

No build tools are required.

1. Download or clone this folder.
2. Run a local static server from this folder, for example:

   ```bash
   python -m http.server 8000
   ```

3. Open `http://localhost:8000`.

Opening `index.html` directly with `file://` may prevent JavaScript modules from loading, so use a local server.

## Demo accounts

The login page lets you choose any demo identity. The data set starts with:

- Teacher: Dr. Nadia Rahman (`teacher`)
- Students: Ayesha Karim (`2026001`), Rafi Hasan (`2026002`), Samiha Noor (`2026003`), plus six additional students

There are two demo assignments and three teams in the current assignment. One task is already waiting for review, a second team has stalled/overdue work, and an earlier assignment contributes accepted work to the portfolio.

## Reset

Use **Reset demo** inside the app to restore the seeded state. Browser storage key: `kormochitro.prototype.v1`.

## CSV roster format

The optional roster importer accepts a header row with these columns (case-insensitive):

```csv
StudentID,Name,Email,Team,Topic
2026121,Student One,student1@example.test,Team Alpha,Campus Navigator
2026122,Student Two,student2@example.test,Team Alpha,Campus Navigator
```

The importer is intentionally simple. Use plain CSV without embedded newlines in cells.

## Run the automated business-rule tests

Node.js 18+ is sufficient for the test suite. From this folder:

```bash
npm test
```

The web app itself does not need npm install or a bundling step.
