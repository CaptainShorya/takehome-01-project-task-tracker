# Architecture

## The moving pieces and how they talk

1. **Browser app (React).** Pages for sign-in, the dashboard, alerts, projects, project detail, task detail, and the task list (also used for My tasks). It uses Mantine for components and TanStack Query to fetch and cache data. It only talks to the server's JSON API.
2. **Server (Node.js + Express).** One program that does two jobs: it answers `/api/...` requests, and it serves the built React files. Inside it: routes (read the request), services (the real work and SQL: tasks, listing and search, bulk actions, CSV, dashboard, alerts), a policy file (who can see what), a small clock (today's date and this week's Monday and Sunday in the company timezone), and a history writer.
3. **Database (PostgreSQL).** Stores everything. The server talks to it with hand-written SQL through the `pg` library.
4. **Shared code (`shared/`).** Used by both sides: status and priority lists, error codes, validation schemas (including the list filters and the bulk request), and the status state machine. The server uses the state machine to enforce moves, and the browser only shows what the server says is allowed.

The browser and server talk over HTTPS with JSON. Sign-in sets an httpOnly cookie holding a session token. The server checks the cookie on every API call and rejects cross-site writes.

## Where each piece runs

- Browser app and server: together as **one Render free web service**. The server serves the built React files, so there is only one URL and no cross-site setup.
- Database: **Supabase** (free Postgres), reached through its session pooler over SSL.
- Locally: Vite serves the React app on port 5173 and proxies `/api` to the server, with a local Postgres.
- Deploying means pushing to `main`; Render rebuilds and runs the migrations and seed on start.

## One request, end to end: moving a task to In Review

1. On the task page, **StatusActions** shows a button for each move the server listed in the task's `allowedTransitions`. Clicking "Move to In Review" calls `POST /api/tasks/:id/transitions` with `{ "to": "in_review" }`.
2. Express checks the session cookie (`requireAuth`) and that the request came from our own site, then the route checks the body is a real status.
3. The **service** opens a database transaction and locks the task's row, so two people moving the same task take turns.
4. It loads the task only if the user may see it (the visibility rule). If not, the answer is 404, the same as for a task that doesn't exist.
5. It refuses if the project is archived.
6. It asks the **state machine** if In Progress to In Review is legal. If not, it answers 409 with a plain-language reason and the legal moves.
7. (For a move to Done it also checks that every blocker is Done, while locking those rows.)
8. It updates the status and related fields, then writes a `status_changed` history entry in the same transaction. Both are saved together or neither is.
9. The transaction commits and the server returns the updated task, including new `allowedTransitions`.
10. The browser refetches the task and its history, and the page updates.

## How access is protected (checked in Session 6)

- **Visibility lives in one place** (`server/src/policies/access.js`). Every project and task query is built from it, so a member only ever sees projects they belong to. Something they can't see answers 404, the same as something that doesn't exist, so the answer never confirms it is there.
- **The people list** (`GET /api/users/people`, for the Assignee filter and bulk assign) gives managers everyone, and gives members only themselves and project colleagues, with names but no emails.
- **Manager-only routes** (create, edit, archive and restore projects, change members, delete tasks, list users) check the role before doing anything and answer 403 to members.
- **Cross-site requests:** the session cookie is HttpOnly and SameSite=Lax, a write from another website's origin is refused (403), and a write must be sent as JSON (415 otherwise).
- **Data safety:** all SQL uses parameters, sort and filter values come from fixed lists, search wildcards are escaped, CSV cells that start with `=`, `+`, `-` or `@` are neutralised. Errors never include a stack trace.
- `server/test/security.test.js` calls every route as a signed-out user, as a member outside the project and as a member inside it, and checks the above.

## What I decided not to build

- Sign-up, password reset and email: users are seeded, because it is an internal tool.
- Deleting users or moving a task to another project: both would complicate history and same-project blockers.
- Restoring deleted tasks: history is kept anyway.
- Live updates (WebSockets): refreshing on a timer is enough.
- Database-level row security: the app has one policy file, which is easier to test.
- The brief's optional extras (board view, time tracking, saved views, mentions, email digests, custom fields) before the ten core goals are solid.

## Another path: filtering the task list, and bulk actions

1. The Tasks page keeps its search text, filters, sort and page number in the URL, so a filtered view can be bookmarked or shared. My tasks is the same page with the assignee fixed to "me".
2. The page calls `GET /api/tasks?...`. The route validates every value (unknown sort field or status is a 400) and the listing service builds one WHERE clause from the filters plus the visibility rule. The same clause gives the total count, the one page of rows, and the CSV export, so they always agree. The browser only ever receives one page.
3. Ticking tasks shows the bulk bar. Applying an action calls `POST /api/tasks/bulk`. The bulk service calls the normal single-task function once per task, each in its own transaction, and returns updated / unchanged / rejected for each, so one failure never undoes the rest.

## Another path: the dashboard and overdue alerts

1. The Dashboard page calls `GET /api/dashboard`. The service asks the **clock** for today and this week's Monday and Sunday (in `APP_TIMEZONE`) and passes them to SQL as plain values, never SQL `now()`. That is why the tests can pin the clock to a fixed moment.
2. All five queries (headline numbers, counts by status, completions per week, workload per person, unassigned) start from the same "projects this user can see, not archived" list, so a member only ever sees numbers about their own projects. Empty weeks, empty statuses and people with nothing open are filled in with zeros.
3. Every number links to the Tasks page with filters in the URL (status, overdue, due-date range, completed-since, one person). The list uses the same date rules, so the number on the dashboard and the count on the list match. A test checks this.
4. Alerts: `GET /api/alerts` lists visible tasks that are overdue and not dismissed *for their current due date*. The nav badge calls the cheap `GET /api/alerts/count`, which uses the same WHERE clause, so the badge always equals the list. It refreshes on every page change, after any change you make, and every 60 seconds. Dismissing (`POST /api/alerts/:id/dismiss`) is only for people assigned to the task, and it records the task's `due_date_revision`. Any later due-date change (single or bulk) raises that number, so the alert returns.
5. The seed script (run on every deploy) creates 8 demo projects with 120 tasks and about 540 history events, with completion dates spread over 8 weeks, only if the first demo project does not exist yet.
