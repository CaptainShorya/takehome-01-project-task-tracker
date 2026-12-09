# Submission

## Links

- **GitHub repository:** https://github.com/CaptainShorya/takehome-01-project-task-tracker
- **Live application:** https://task-tracker-wv5q.onrender.com

## Notes for the reviewer

- **The first load can be slow.** The app runs on Render's free tier, which puts it to sleep when idle. The first request after a quiet period can take up to about a minute. The sign-in page shows a "waking up" message if it takes longer than 3 seconds. After that it is fast.
- **Start with the demo data.** The seed creates 8 projects (one archived) and 120 tasks in every status, with blocker chains, overdue tasks, tasks with two people on them, comments, due-date changes and completions spread over 8 weeks, so the dashboard, chart and alerts all show something.
- **Sign in as the member to see the permission rules.** The member only sees the projects they belong to, cannot create projects or delete tasks, and has overdue alerts waiting.
- **Docs:** `docs/` holds the five required files (`architecture.md`, `schema.md`, `plan.md`, `decisions.md`, `ai-prompts.md`) and `docs/spec.md`, the full specification written before coding. `RUNNING.md` explains how to run the project locally (`README.md` is the assignment brief).
- **Tests:** `npm test` runs 151 automated tests against a real PostgreSQL database. They cover the status rules, who can see what (every route, as a signed-out user, an outsider and a member), bulk actions, search and filters, the dashboard numbers on a fixed clock, and overdue alerts.

## Demo credentials

These are fictional demo accounts. The password is the same for all of them.

| Role | Email | Password |
|------|-------|----------|
| Manager | manager@example.com | TaskDemo#2026 |
| Member | member@example.com | TaskDemo#2026 |

Other seeded accounts (same password): leo@example.com (manager), daniel@, amara@, tomas@, hannah@ (members, all `@example.com`).

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | React 19, Mantine 9 (components), TanStack Query (data fetching and caching), React Router, built with Vite. JavaScript, not TypeScript. | I know JavaScript best. Mantine gives accessible forms, tables and dialogs without writing CSS. TanStack Query keeps the server as the single source of truth. |
| Backend | Node.js + Express 5, plain SQL through the `pg` library, Zod for validation. Rules shared with the browser live in a `shared/` package. | Few moving parts and nothing hidden: every query can be read. Zod schemas are written once and used on both sides. |
| Database | PostgreSQL (Supabase free tier) | History that cannot be changed (trigger), assignment only to project members (foreign key), and Done needing a finish time (CHECK) are enforced by the database itself, so they hold even if the app code has a bug. |
| Hosting | One Render free web service serves both the API and the built React app, with Supabase for the database. | One URL means no cross-site cookie or CORS setup. Pushing to `main` redeploys; the server runs migrations and the seed on start. |

## Goal checklist

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Email and password sign-in, manager and member roles. Manager-only actions are checked on the server (403) and tested for every such route. Members only see their own projects; anything else is 404. Sessions are an HttpOnly cookie, passwords are hashed with bcrypt, and failed sign-ins are rate limited. |
| 2 | Projects | Done | Key, name, description, owner; edit; archive and restore. Archived projects are hidden by default and read-only, and nothing is deleted. |
| 3 | Tasks inside projects | Done | Create, edit, delete (managers; deleted tasks are hidden but their history is kept). Blockers must be in the same project, and loops of any length are refused. |
| 4 | Task lifecycle with rules | Done | One state machine in `shared/`, enforced by the server. Illegal jumps give a 409 with a plain explanation. Done is refused while a blocker is unfinished and the message names the blockers. Unblocking returns to the previous status. Reopen works. The page only offers legal moves. |
| 5 | Assignment | Done | Many people per task, many tasks per person, members of the project only (also enforced by a database foreign key). Removing someone from a project unassigns them and records it. "My tasks" lists everything assigned to you across projects. |
| 6 | Finding things | Done | Search, filters, sort and paging are all done in the database, and only one page is sent to the browser. The Assignee filter offers Me, Unassigned and each person you can see (everyone for managers, project colleagues for members). |
| 7 | Acting on many tasks | Done | Move status, assign, unassign, set or clear due date, with a result per task (updated, unchanged or rejected with the reason). CSV export of the filtered list, with protection against formula injection. Members can bulk-assign project colleagues; someone outside a task's project is rejected for that task. |
| 8 | Dashboard | Done | Open, overdue, due this week, completed this week; counts by status; workload per person; an 8-week completions chart (drawn with plain HTML, no chart library). Every number links to the list showing exactly those tasks. |
| 9 | History you cannot rewrite | Done | Every create, field change (old and new value, who), status move, assignment and comment is in the task timeline. A database trigger blocks update, delete and truncate on the history table, and no API route can edit it (tested). |
| 10 | Overdue alerts | Done | Alerts page and a count badge in the navigation. Only people assigned to a task can dismiss it. Any later due-date change brings it back (a counter, so D1 to D2 and back to D1 also brings it back). |

## How much time did you actually spend?

About 6 to 7 hours, against the 12-hour budget in the brief. The git history shows when: a short first sitting on 8 December (spec, project setup and sign-in), then most of the build on 9 December (the first deploy, then everything else). The first deploy took longer than planned because of the local database password, Windows blocking the Postgres extensions, and connecting Render to Supabase (details in `docs/plan.md`). I used AI heavily (Claude Code) to write most of the code, and I directed it, reviewed it and checked it with tests and by hand on the live site; every prompt is in `docs/ai-prompts.md`.

## What would you do next, with another 12 hours?

- Add browser-level end-to-end tests (Playwright) and a GitHub Actions run of `npm test`. Every check of the pages so far was done by hand on the live site.
- Replace OFFSET paging and the per-request dashboard counts with the faster designs listed in `docs/schema.md` ("what would break first at 100x"), if the data grew.
- Move the login rate limit out of memory (it resets on restart and does not work across several servers).
- Add user management for managers (creating users, resetting passwords) instead of seeding users.

## What are you least happy with in this codebase, and why?

- **The pages were checked by hand, not by automated browser tests.** The server rules have 151 automated tests, but the React pages do not. A broken button would only be found by clicking it. I accepted this to spend the time on the rules the brief cares about.
- **A rough edge in the interface:** the chart is plain HTML rather than a charting library. It reads fine, but is basic. The people list for the Assignee filter is loaded in one go (up to 500), which would need a search box in a much bigger company.
- **One service file is long.** `server/src/services/tasks.js` (about 400 lines) holds task editing, status moves, assignment, blockers and history reads. It is commented and tested, but I would split it with more time.
- **JavaScript without types.** Zod checks data at the edges, but inside the code nothing stops a wrong field name. I chose JavaScript because it is the language I can explain line by line.
