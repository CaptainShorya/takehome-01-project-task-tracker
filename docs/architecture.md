# Architecture

## The moving pieces and how they talk

1. **Browser app (React).** Pages for sign-in, projects, project detail, task detail, and the task list (also used for My tasks). It uses Mantine for components and TanStack Query to fetch and cache data. It only talks to the server's JSON API.
2. **Server (Node.js + Express).** One program that does two jobs: it answers `/api/...` requests, and it serves the built React files. Inside it: routes (read the request), services (the real work and SQL: tasks, listing and search, bulk actions, CSV), a policy file (who can see what), a small clock (today's date in the company timezone), and a history writer.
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

**Not built yet** (planned for later sessions): dashboard and overdue alerts (Session 5).
