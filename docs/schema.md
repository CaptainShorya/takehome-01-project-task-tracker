# Schema

PostgreSQL. The real definitions are in `server/src/db/migrations/001_initial_schema.sql` (and an optional search-index file, 002). This page explains them.

## Tables and columns

| Table | Columns (type) | Notes |
|---|---|---|
| `users` | id (uuid), email (text, unique), name (text), role (`manager`/`member`), password_hash (text), created_at | Email is stored lowercase. |
| `sessions` | token_hash (text, key), user_id, created_at, expires_at (timestamptz) | Only a hash of the cookie token is stored, so a database leak gives no working logins. |
| `projects` | id, key (text, unique, like `ACME`), name, description, owner_id, next_task_number (int), archived_at, archived_by, created_at, updated_at | Archived projects are read-only. Never really deleted. |
| `project_members` | project_id, user_id, added_at, added_by | Key is (project_id, user_id). |
| `tasks` | id, project_id, number (int), title, description, priority (`low`..`urgent`), status (5 values), blocked_from, due_date (date), due_date_revision (int), completed_at, created_by, created_at, updated_at, deleted_at, deleted_by | Shown as `KEY-number`. Unique on (project_id, number). Soft deleted. |
| `task_assignees` | task_id, user_id, project_id, assigned_at, assigned_by | Key is (task_id, user_id). |
| `task_dependencies` | task_id, blocker_task_id, project_id, created_at, created_by | A row means "task is blocked by blocker_task". |
| `task_events` | id (bigint, auto), task_id, actor_id, type (9 kinds), field, old_value (jsonb), new_value (jsonb), body, created_at | The history. Comments are events with a body. |
| `alert_dismissals` | user_id, task_id, due_date_revision, dismissed_at | One row per person and task they dismissed. The alert stays hidden only while the task's `due_date_revision` still equals the stored one. Written by the alerts service (Session 5). |

## Relationships

- **One-to-many:** a user owns many projects. A project has many tasks. A task has many events. A user writes many events. A user has many sessions.
- **Many-to-many:** users and projects (through `project_members`). Users and tasks (through `task_assignees`: a task can have several people, and a person can hold several tasks). Tasks and tasks (through `task_dependencies`: a task can have several blockers and can block several others).

## What the database enforces, and what the app enforces

**In the database** (the rule holds even if someone writes buggy code or edits data by hand):
- Unique email, project key, and task number per project.
- Only a project member can be assigned: `task_assignees` has a foreign key to `project_members`.
- A blocker must be in the same project, and a task can't block itself (two foreign keys on the same project_id, plus a CHECK).
- A task is Blocked exactly when `blocked_from` is set, and Done exactly when `completed_at` is set (CHECK rules).
- History can't be changed: triggers refuse update, delete and truncate on `task_events`.

**In the app** (needs a friendly message or reads several rows):
- Which status moves are legal, and "Done needs all blockers Done". The error has to explain why, which a database rule can't do well.
- No loops in blockers (a recursive query, run while the project is locked).
- Who can see what, and who can do what. The app uses one database login, so the rules are in one policy file instead.
- Archived projects are read-only.

I drew the line like this: simple, always-true facts go in the database because they can never be skipped. Rules that need explanations or cross-row logic stay in code where they are easier to read and test.

## What I deliberately denormalised

Some values are stored even though they could be worked out, to keep queries simple or safe:
- `tasks.completed_at`: could come from history, but dashboards need it fast.
- `tasks.blocked_from`: makes "unblock returns to where it was" one lookup, and lets the database check it.
- `tasks.due_date_revision`: counts due date changes, so a dismissed alert can come back when the date changes.
- `tasks.updated_at`: for sorting by last activity (the task list's default sort).
- `projects.next_task_number`: gives each task its number safely when two people create at once.
- `project_id` copied into `task_assignees` and `task_dependencies`: needed so the foreign keys can check membership and same-project.

## What would break first at 100 times the data

With about 200,000 tasks and a few million events:
1. **The total count on every list page.** Counting all matching rows gets slow. A cached or estimated count would help.
2. **Searching inside descriptions.** Search (built in Session 4) is a substring `ILIKE` on title and description. It is slow without the optional trigram index, and the index gets big.
3. **Deep pages.** Page numbers use OFFSET, which gets slower the further you go. Fix: paging by "after this row".
4. **Dashboard numbers** (built in Session 5) are counted on every request, with five queries. Fix: a summary table refreshed every minute. The alert badge also counts on every refresh (every 60 seconds per open tab), which would be the first thing to cache.
5. **CSV export** is capped at 10,000 rows (built in Session 4; the response says when it was cut). A larger export would need to run in the background.

Visibility for members stays cheap because `project_members` is indexed by user.
