# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.

## Decision 1: JavaScript instead of TypeScript

- **Chose:** JavaScript on both the server (Node + Express) and the client (React + Vite). The database is accessed with the `pg` library and plain SQL.
- **Rejected:** TypeScript, which the first draft of the spec used, and an ORM (Drizzle or Prisma).
- **Why:** I only know JavaScript, and I have to be able to explain every line. TypeScript mainly catches type mistakes before the code runs. I get most of that another way: Zod checks every request while the app runs, and the task-status rules live in one shared file that both the server and the UI use. An ORM is mostly useful because of TypeScript types, so without TypeScript I wrote plain SQL instead. It is easier for me to read and explain.

## Decision 2: Server-side sessions instead of JWTs

- **Chose:** On login the server makes a random token, sends it in an `httpOnly` cookie, and stores only a hash of it in a `sessions` table. Every request looks the session up.
- **Rejected:** JWTs, kept in `localStorage` or in a cookie.
- **Why:** Logout must really end the session. Deleting the database row makes the cookie useless straight away; a test logs out and then replays the old cookie and gets 401. A JWT stays valid until it expires unless I add a blocklist, which is a session table again. `httpOnly` means JavaScript on the page can't read the cookie, so a script-injection bug can't steal it. The cost is one database lookup per request, which is fine at this size.

## Decision 3: Case-insensitive emails

- **Chose (first):** The PostgreSQL `citext` extension for the email column, so `Bob@x.com` and `bob@x.com` count as the same address.
- **Rejected:** Plain text with lowercasing done only in the app code.
- **Why (first):** One column type, and the database handles it.
- **Later reversed:** The first migration failed on my laptop because Windows Application Control blocked the extension files (`citext.dll`, and `pg_trgm.dll` for search indexes). I didn't want to turn off a Windows security feature just for a dev database. So emails are now plain text with a database rule that only allows lowercase, and the login form lowercases input. The search indexes moved to an optional migration that is skipped where the extension can't load; they only affect speed, never results. The new design is better anyway, because the schema no longer depends on an extension.

## Decision 4: Delete tasks by hiding them (soft delete)

- **Chose:** A task's "delete" sets a `deleted_at` time, and lists hide those tasks. The row and its history stay.
- **Rejected:** Really deleting the row.
- **Why:** The brief wants deleting tasks and also wants a history that can never be changed or removed. Those two clash: a real delete would remove the history too. Soft delete satisfies both.

## Decision 5: The database enforces the important rules, not only the app

- **Chose:** Rules are also set in the database itself: task history can't be updated or deleted (triggers, including `TRUNCATE`), a task can only be assigned to a project member, a blocker must be in the same project, and the status fields must match each other (CHECK rules).
- **Rejected:** Checking these rules only in the API code.
- **Why:** App code can have bugs or be bypassed by a future endpoint. A database rule can't be skipped. Schema tests try to break each rule and check that it is refused. The API still validates first, so users get friendly error messages.

## Decision 6: "Not found" instead of "forbidden" for things you can't see

- **Chose:** If a member asks for a project or task they aren't allowed to see, the API answers 404 "not found", the same as for something that doesn't exist.
- **Rejected:** Answering 403 "forbidden".
- **Why:** A 403 tells the person the thing exists. With 404 a member can't even confirm that a project or task exists. One shared function (`server/src/policies/access.js`) decides visibility, and every project and task query uses it, so a new endpoint can't forget it. Tests T-005 and T-006 check it, and they fail when I break the rule on purpose.

## Decision 7: History is written by the app, in the same transaction as the change

- **Chose:** Every change calls one function, `recordEvent`, inside the same database transaction as the change itself. The change and its history entry are saved together or not at all.
- **Rejected:** Database triggers on the `tasks` table that write history automatically.
- **Why:** In app code I know who made the change and can write a readable entry ("changed the title from A to B"). Triggers would also catch changes made by hand in SQL, but they are harder to explain and test. To keep the history trustworthy anyway, the history table itself can't be edited or deleted (Decision 5).


## Decision 8: One state-machine file, and the server tells the UI which buttons to show

- **Chose:** The lifecycle rules live in one pure file, `shared/src/stateMachine.js`. The server uses it to refuse illegal moves, and also to build `allowedTransitions` for each task. The UI only draws those buttons. The "all blockers are Done" check needs the database, so it is done in the service, not in that file. A move that is legal but refused right now (Done while a blocker is unfinished) is shown disabled with the reason.
- **Rejected:** Copying the rules into the UI, or hiding the Done button.
- **Why:** With one copy of the rules, the UI and the server can't disagree. Showing a disabled button with the reason answers "why can't I finish this?" without a failed click.
- **Also decided:** Reopening goes to In Progress. In Review can't go back to In Progress. The Done check only runs at the moment of moving to Done, so adding an unfinished blocker to a task that is already Done does not move it back (the spec asks for this to be written down).

## Decision 9: Dependency edits take turns per project

- **Chose:** Adding or removing a blocker first locks the project row, then the task row. The cycle check is one recursive SQL query that finds every task the blocker already waits on, directly or through others.
- **Rejected:** Checking only for direct two-task loops, or no lock.
- **Why:** Without the lock, two people could add A-blocks-B and B-blocks-A at the same moment, each passing the check, and create a loop. The cost is that dependency edits in one project are slightly slower when many happen at once, which is fine at this size.

## Decision 10: Search and filters are built in SQL by one function

- **Chose:** One function (`buildWhere` in `server/src/services/listing.js`) builds the filter conditions. The list page, its total count and the CSV export all use it. Search is `ILIKE` with `%`, `_` and `\` escaped, so typing `50%` finds "50%" and not everything. Sort fields come from a fixed list and anything else is a 400. "Overdue" is checked against today's date in `APP_TIMEZONE`, computed in JavaScript and passed to SQL.
- **Rejected:** Filtering in the browser, or separate queries for the list and the export.
- **Why:** The brief says the browser must never receive more than one page, so filtering has to happen in the database. With one WHERE builder, the count, the page and the export can't disagree, and a visibility rule added there applies to all three. Using a date passed in (not SQL `now()`) means tests don't depend on the clock.

## Decision 11: Bulk actions run the single-task code once per task

- **Chose:** The bulk endpoint loops over the tasks and calls the same service function the single-task endpoint calls (move, assign, unassign, edit due date), each in its own transaction. The reply lists `updated`, `unchanged` or `rejected` (with the reason) per task, with HTTP 200. For "move to Done" it first orders the tasks so a blocker is handled before the task it blocks.
- **Rejected:** One big transaction for the whole batch, or a second copy of the rules for bulk.
- **Why:** One big transaction would let one bad task cancel the others, and a second copy of the rules would drift from the real ones. Reusing the same functions means bulk can't do anything a single edit can't, and it writes the same history. Without the ordering, ticking "A" and its blocker "B" gave a different result depending on the order they were ticked.
- **Also decided:** Tasks the user can't see come back as `rejected: NOT_FOUND` with no task reference, so bulk can't be used to peek. In the UI, managers can bulk-assign anyone. (Session 6 later lifted the limit that members could only assign themselves: see Decision 17.) The selection is per page and clears when the page or filters change.

## Decision 12: The dashboard counts in SQL with dates from the clock, and every number is a link

- **Chose:** `server/src/services/dashboard.js` runs five small queries over the projects the viewer can see (not archived, tasks not deleted). "Today", this week's Monday and Sunday, and the first of the 8 chart weeks come from `server/src/clock.js` in `APP_TIMEZONE` and are passed to SQL as values. "Completed this week" means the task is Done *now* and its `completed_at` is since Monday 00:00 local time. Each tile, status row, person and chart bar links to the Tasks page with filters in the URL. For that the list gained `dueFrom`, `dueTo`, `completedFrom` and `completedTo`. Everyone in a visible project appears in "Who has what", even with 0 open tasks, plus an Unassigned row.
- **Rejected:** Counting completions from "moved to Done" history events (it would also count reopened tasks), and computing the numbers in JavaScript after loading the tasks.
- **Why:** A reopened task should stop counting as completed. Passing dates in makes the tests deterministic, and the tests pin the clock to a fixed Wednesday, with a Sunday/Monday boundary test. Because the list and the dashboard use the same date rules, the number you click equals the number of rows you land on (a test checks this for all four tiles and for every chart bar). A task with two assignees counts once for each person, and the page says so.

## Decision 13: Alerts use a counter, and only assignees can dismiss

- **Chose:** `tasks.due_date_revision` goes up by one whenever the due date really changes (single edit and bulk edit both go through the same code). Dismissing stores the revision at that moment, per person. An alert is active when the task is overdue and the stored revision is not the current one. Dismissing is allowed only for people assigned to the task (403 `NOT_ASSIGNED` otherwise), and only if the task is overdue (409 `NOT_OVERDUE`). The badge count and the list use one WHERE clause.
- **Rejected:** Storing the dismissed date and comparing dates.
- **Why:** Moving a date from D1 to D2 and back to D1 is two changes, so the alert must come back both times, which a date comparison would miss. A test does exactly that. Saving the same date again is not a change, so the alert stays hidden.

## Decision 14: The seed runs on every deploy, so it creates the demo projects only once

- **Chose:** Users are updated in place each time. The projects, tasks and history are created only if the project `ATLAS` does not exist. Dates are relative to the day the seed first runs (some overdue, some due this week, completions over 8 weeks), and a fixed random seed makes the data the same every time. History is inserted with past timestamps, in time order, in one transaction.
- **Rejected:** Wiping and re-creating demo data on every deploy, and fixed calendar dates.
- **Why:** Render runs the seed at every start, and wiping would delete whatever the reviewer had just changed. Relative dates keep the story ("some overdue, some due this week") true on the day it is first deployed. The demo member (Priya) is guaranteed overdue tasks, so the alert badge is not empty. Consequence: the overdue count grows as the days pass, unless the demo database is reset.

## Decision 15: Security is proven with one test file that tries every route as an outsider

- **Chose:** `server/test/security.test.js` lists every route that names a project or task and calls each one as a signed-out user (must be 401), a member who is not on the project (must be 404, and the database must be unchanged), and a member of the project on manager-only routes (must be 403). It also checks that lists, search, CSV, dashboard and alerts leave out the other project, that a made-up id and a real-but-hidden id give the same answer, that no route edits or deletes history, and the cross-site, form-body and header protections.
- **Rejected:** Trusting the per-feature tests from earlier sessions to have covered it, and a 403 "forbidden" answer for hidden things.
- **Why:** The biggest risk in this app is a member seeing another project's data, and a new route is easy to add without the visibility rule. A single matrix makes a forgotten check show up as a failing test. A 403 would tell an outsider that the task exists, so hidden things answer 404.
- **Known limit:** The matrix is a list I wrote by hand, so a brand-new route must be added to it. The test for signed-out access would also not notice a new route that is missing from the list.

## Decision 16: The blocker picker searches on the server instead of loading the first 100 tasks

- **Chose:** The "Waiting on" picker asks the normal task list for up to 20 matches of what you typed (`q=`), limited to the task's project.
- **Rejected:** Raising the limit, or loading all the project's tasks in the browser.
- **Why:** The brief says the browser must not hold whole task lists. The old picker only offered the first 100 tasks, so in a bigger project some tasks could not be chosen. This was a known gap from Session 3.

## Decision 17: One "people I can see" endpoint feeds the Assignee filter and bulk assign

- **Chose:** `GET /api/users/people` is open to any signed-in user. Managers get everyone. A member gets only themselves and people who share a project with them, and only `id` and `name` (no emails). The Assignee filter and the bulk bar both use it.
- **Rejected:** Opening the manager-only `/api/users` to members, and letting members type an id.
- **Why:** `/api/users` returns emails and every account, which members should not see. The new list shows only what a colleague would already see on a shared project. If a member picks someone who is not on a task's project, the server still rejects that task with `NOT_A_PROJECT_MEMBER`, because the real rule is checked on the server, not by the list.
