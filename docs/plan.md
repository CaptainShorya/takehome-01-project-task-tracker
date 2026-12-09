# Plan

Answer each of these, in your own words.

- How did you break the work into sessions?
- What order did you build in, and why that order?
- What did you estimate versus what it actually took?
- What did you cut when you ran short?

<!-- Rewrite the summary in your own words at the end. The session log below is the raw record. -->

## The plan

Six sessions of about 2 hours, each ending with something working and committed (full detail in `docs/spec.md` §15):

| Session | Goal |
|---|---|
| 1 | Foundation: project structure, full database schema, sign-in, demo users, first deploy |
| 2 | Projects, membership, task create/edit/delete, history timeline and comments |
| 3 | Task lifecycle rules, blockers, assignment |
| 4 | Search, filters, sorting and pagination, My tasks, bulk actions, CSV export |
| 5 | Dashboard, overdue alerts, realistic demo data |
| 6 | Hardening, security tests, docs, submission |

The order puts the riskiest shared foundations first. Sign-in and "who can see what" sit under every other feature. The history table goes in the first schema, because every later change has to write history from day one rather than having it added afterwards.

## Session log

### Session 0: spec (2026-12-08)

- Read the brief and wrote `docs/spec.md` with AI help. Switched the stack from TypeScript to JavaScript (Decision 1).
- Set up git and the public GitHub repo.

### Session 1: foundation (2026-12-08)

**Planned:** structure, schema, sign-in, seed users, login page and shell, **first deploy**.

**Done:**
- npm workspaces: `shared/` (constants, error codes, login schema), `server/`, `client/`.
- The full schema as migration `001`, plus optional search indexes in `002`. Migration runner and a script that creates the databases.
- Sign-in: login, logout and "who am I" endpoints. Sessions in the database, bcrypt hashing, login rate limit, CSRF guard, health check.
- Seed script with 2 managers and 5 members.
- React login page, a signed-in navigation shell, and placeholder pages.
- 23 automated tests (sign-in, sessions, request guards, rules the database enforces). Checked by hand in the browser as both roles.

**First deploy (done after the local checks, still before session 2):** https://task-tracker-wv5q.onrender.com (Render free web service + Supabase Postgres via the session pooler, which works over IPv4). Build: `npm install --include=dev && npm run build`. Start: `npm run db:migrate && npm run db:seed && npm run start`, so every deploy applies migrations and the idempotent seed. Environment variables: `DATABASE_URL`, `DATABASE_SSL=true`, `NODE_ENV=production`, `NODE_VERSION=22`, `APP_TIMEZONE=UTC`. The free instance sleeps after inactivity, so the first request can take ~50 s.

**Where time went that wasn't planned:**
- I didn't know my local PostgreSQL password. Solved with a dedicated app database login (see `ai-prompts.md`).
- Windows blocked PostgreSQL extensions, so the schema changed to need none (Decision 3).
- A login form bug only showed up in the browser.

**Estimate vs actual:** Planned 2 hours for everything in session 1. Actual: about 1.5 hours including the spec (session 0), spread over two days. The code and tests went quickly; the slow parts were three things I didn't plan for: the local database password, Windows blocking the extensions, and the deploy (done in a separate sitting).

### Session 2: projects, membership, tasks (2026-12-09)

**Planned:** visibility rule, projects, membership, tasks (create, edit, delete), history and comments, three pages.

**Done (all of it):**
- One shared visibility rule: managers see everything, members only their projects.
- Projects: create, edit, archive and restore (archived is read-only).
- Membership: add and remove. Removing someone unassigns their tasks and logs it.
- Tasks: create (`KEY-n` references), edit, manager-only delete (hides the task, keeps history), paged list.
- History: every change writes a timeline entry in the same transaction. Comments are part of it.
- Pages: Projects, Project detail, Task detail. Deployed to the live site.
- 54 automated tests pass (31 new). I also checked the pages by hand as manager and member.

**Not in this session on purpose:** status changes, blockers and assigning (session 3), search and filters (4), overdue flags and dashboard (5).

**Estimate vs actual:** Planned 2 hours. Actual: about 1 hour (16:00 to 17:00 in the commit times).

### Session 3: lifecycle, blockers, assignment (2026-12-09)

**Planned:** state machine, transitions with the Done guard, blockers with cycle check, assign/unassign, three UI pieces.

**Done:**
- State machine in `shared/`, all 25 status pairs unit-tested; exactly 8 legal moves.
- `POST /tasks/:id/transitions` with row lock; Done refused while a blocker is unfinished (names the blockers).
- `allowedTransitions` on every task; the UI shows legal moves, and a disabled Done with its reason.
- Blockers: same project only, no self, no loops of any length (recursive SQL, project lock).
- Assign/unassign (members only), each recorded in history.
- Task page: StatusActions, AssigneePicker, BlockerPicker. 99 automated tests pass.

**Checked by hand:** after deploying, I went through the task page on the live site (status moves, Done guard, loop refused, reopen, assign/unassign, member view, archived project). Everything worked as required.

**Also done:** filled in `docs/schema.md` and `docs/architecture.md`, which had been left as empty stubs since session 1. From now on each session ends with a check that these two are still accurate.

**Not in this session on purpose:** search, filters and bulk actions (4), dashboard and overdue alerts (5).

**Estimate vs actual:** Planned 2 hours. Actual: about 1 hour.

### Session 4: finding things, bulk actions, CSV (2026-12-09)

**Planned:** search, filters, sorting, paging, My tasks, bulk actions, CSV export.

**Done:**
- `GET /tasks` now supports search (title and description), filters (project, status, assignee me/none/person, priority, overdue, include archived), sort (due date, priority, last update, either direction) and paging. Bad values are a 400.
- `POST /tasks/bulk`: move, assign, unassign, set or clear due date, with a result per task. `GET /tasks/export.csv`: every matching row (up to 10,000) with formula protection.
- Pages: Tasks (filter bar kept in the URL, selection, bulk bar, results dialog, Export CSV) and My tasks (the same page with the assignee fixed to me).
- 115 automated tests pass (16 new, covering T-050 to T-064 and a few extras).

**Not checked by me in a browser:** the client builds, but I did not open it. The manual checklist for the live site is the check.

**Left for later:** dashboard tiles linking into the list (session 5). A "my tasks" count in the nav. Picking one specific person in the Assignee filter (the server supports it; the dropdown offers Me and Unassigned).

**Checked by hand on the live site:** all 26 checklist steps pass (steps 1-16 by me, 17-26 run through the browser). Two cosmetic problems turned up and were fixed afterwards: the "REJECTED" badge was cut off in the bulk results dialog, and the Project filter looked empty when the URL had an empty `projectId=`.

**Estimate vs actual:** Planned 2 hours. Actual: about 1 hour.

### Session 5: dashboard, alerts, real seed (2026-12-09)

**Planned:** clock module, dashboard (tiles, status counts, workload, 8-week chart) with links into the task list, overdue alerts with nav badge and dismiss, and a rich seed.

**Done:**
- `clock.js` now also gives this week's Monday and Sunday; every date calculation takes "now" as an argument so tests can pin it.
- `GET /api/dashboard`, `GET /api/alerts`, `GET /api/alerts/count`, `POST /api/alerts/:taskId/dismiss`.
- The task list got `dueFrom`, `dueTo`, `completedFrom`, `completedTo` so every dashboard number and chart bar can link to its exact tasks. The Tasks page shows a note for these date filters and "Clear filters" removes them.
- Pages: Dashboard (4 tiles, status table, 8-week bar chart drawn with plain HTML, "Who has what" table) and Alerts (with Dismiss). A red badge on the Alerts nav item.
- Seed: 8 projects (one archived), 120 tasks across all statuses, blocker chains, tasks with two people, comments, due-date changes, and completions spread over 8 weeks. 134 automated tests pass (19 new, for T-070 to T-072 and T-090 to T-093 plus extras).

**Not checked by me in a browser:** I only ran the automated tests, built the client, and ran the seed against the test database. The manual checklist on the live site is the check.

**Left for later:** the Assignee filter dropdown still offers only Me and Unassigned (the dashboard links can choose any person). The chart is plain HTML, not a chart library, to avoid a new dependency.

**Checked by hand on the live site:** steps 1-12 (seed data, dashboard numbers, links into the list, chart bars) were checked by me and all work. Steps 13-22 (alerts, dismiss, per-person view, badge, phone layout) were run through the browser and pass. One cosmetic problem turned up on a phone-width screen: the Overdue column of "Who has what" was cut off, because the table's minimum width (320 px) was wider than the space on a 390 px phone. Fixed by lowering it to 260 px (commit 39aaf79) and checked again on the live site. While testing, DATA-5's due date and HIRE-2's status were changed on the live demo data.

**Estimate vs actual:** Planned 2 hours. Actual: about 1 hour.

### Session 6: harden and submit (2026-12-09)

**Planned:** security tests, bug fixes, empty/error/loading states, run instructions, finish all docs, fill in SUBMISSION.md, final deploy and manual check.

**Done:**
- `server/test/security.test.js`: 15 new tests (149 in total) that call every route as a signed-out user, an outsider member and a member inside the project, plus checks on history, cross-site writes, headers and injection. They all passed on the first run, so I read the matrix again to be sure it can fail: the checks compare status codes and then re-read the database.
- The blocker picker no longer stops at the first 100 tasks of a project: it searches on the server.
- Went through every page for loading, error and empty states (they were already there from earlier sessions: spinners, red error boxes with the server's message, and "no results" messages), so nothing needed changing.
- `SUBMISSION.md` filled in. `README.md` (the assignment brief) now points to `SUBMISSION.md` and `RUNNING.md`. `architecture.md` has a new section on how access is protected; `schema.md` was read against the migration and is still accurate; decisions 15 and 16 added.

**Added at the end of the session:** the two gaps listed in the first draft are closed. `GET /api/users/people` feeds the Assignee filter (now lists people) and the bulk bar (members can assign colleagues). 2 more tests (151 in total). Decision 17.

**Cut / left for later (honest list):** No Playwright browser test and no GitHub Actions run (first two items on the spec's cut list, cut from the start). The login rate limit stays in memory.

**Not checked by me in a browser:** the blocker picker change. It is in the manual checklist.

**Estimate vs actual:** Planned 2 hours. Actual: about 1 hour, including the extra check on the live site.
