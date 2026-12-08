# Application Specification — Project & Task Tracker

> **Status:** Draft for review. Proposes the build. It does not record decisions already made.
> **Written:** 2026-12-08, before any code exists.
> **Binding source:** `README.md` (the assignment brief). Where this spec and the brief disagree, the brief wins.

### How to read this document

Every requirement, rule and design choice carries a tag that says where it comes from:

| Tag | Meaning |
|---|---|
| **[C]** Confirmed | Stated in the brief (`README.md`). Cited as **G1–G10** for the ten goals, or by brief section name. |
| **[I]** Inferred | Not stated, but follows from the brief's wording or intent. The reasoning is given. |
| **[R]** Recommended | A design choice made in this spec. Can be changed, and should be logged in `docs/decisions.md` if kept. |
| **[Q]** Open question | Needs a decision by the developer. A default is proposed so work isn't blocked. |

---

## 1. Executive Summary

### 1.1 Application overview
An internal web application for a services company that runs about a dozen client projects at once. Managers set up projects, decide who works on each, and see the whole portfolio. Staff (members) see the work assigned to them and move it forward through a defined lifecycle. [C — brief "The scenario"]

### 1.2 Problem statement
Today, coordination is spread across spreadsheets, chat threads and people's memories. As a result: [C]
- Missed deadlines are discovered when the client complains, not before.
- Nobody can confidently answer **"what is overdue?"** across the portfolio.
- Nobody can see **who is overloaded** and who is idle.
- **"Why did this task stall?"** can only be answered by asking around.

### 1.3 Core objective
One place that gives a straight answer to *what is overdue*, *who is overloaded*, and *what happened to this task*. It enforces the rules (roles, lifecycle, assignment, immutable history) on the server. [C]

### 1.4 Target users
| User | Need |
|---|---|
| **Manager** | Create and archive projects, manage membership, delete tasks, see the whole portfolio, spot overdue work and overloaded people. [C G1, scenario] |
| **Member** (staff) | See their own projects and assigned work, update tasks, move them through the lifecycle, comment. [C G1, G5] |
| **Assessor** (secondary, but real) | Opens the live URL with demo credentials, checks the 10 goals, then reads `docs/` and the git history to judge the developer's reasoning. [C "What we are assessing"] |

### 1.5 Expected outcome
- A deployed, seeded, working application that meets all 10 goals **solidly**.
- A public GitHub repo with incremental history.
- Five completed `docs/` files plus `SUBMISSION.md`.

The brief states that **judgement and documented reasoning are the main differentiators**. App features are not. [C]

---

## 2. Project Scope

### 2.1 In scope (binding) [C]
The ten goals in the brief:

| # | Goal |
|---|---|
| G1 | Accounts & roles (email/password, manager and member, enforced on the server) |
| G2 | Projects (key, name, description, owner; edit; archive and restore) |
| G3 | Tasks inside projects (title, description, priority, optional due date, same-project blockers; create, edit, delete) |
| G4 | Task lifecycle with server-enforced rules |
| G5 | Assignment (many-to-many, members only, unassign on removal, "my tasks") |
| G6 | Finding things (server-side search, filters, sort, paginate with total) |
| G7 | Bulk actions with per-task results, plus CSV export of the filtered list |
| G8 | Dashboard (headline numbers, by status, by assignee, 8-week completions chart) |
| G9 | Immutable task history, with comments in the timeline |
| G10 | Overdue alerts with a nav badge, dismissal, and the alert returning when the due date changes |

### 2.2 Delivery requirements (binding) [C]
- Public GitHub repo with **incremental commits**. A single "initial commit" scores zero on history.
- A live URL on **free tiers only**, seeded with demo data, with demo credentials for every role in `SUBMISSION.md`.
- Secrets in environment variables, never in the repo.
- Note in `SUBMISSION.md` if the host sleeps when idle.
- `docs/architecture.md`, `schema.md`, `plan.md`, `decisions.md` (at least 5 decisions, at least 1 reversed) and `ai-prompts.md` (real prompts, at least 1 that went wrong) filled in **as work happens**.

### 2.3 Out of scope
| Item | Reason |
|---|---|
| Brief "stretch ideas" (board view, time tracking, saved views, @-mentions, email digest, custom fields, activity feed, keyboard navigation) | Optional by the brief. Only after all 10 goals are solid. Cycle detection is the exception: §13 shows it is almost free. [C] |
| Self-service sign-up, password reset, email verification, SSO | Not asked for. It's an internal tool and demo users are seeded. [R] |
| User deactivation and deletion | Not asked for. It would complicate history attribution. [R] |
| Moving a task to another project | Not asked for. It would break same-project blockers and membership-scoped assignees. [R] |
| Restoring a deleted task | Not asked for. History is kept regardless (§8.6). [R] |
| Real-time push (WebSockets) | Polling every 60 s is enough for a badge count. [R] |
| Multi-tenant or multiple organisations | One company. [C scenario] |
| AI or "smart" features | Off-purpose. They don't help answer *overdue / overloaded / why stalled*. [R] |

### 2.4 Constraints [C]
- **About 12 hours total**, roughly 2 hours a day for a week. This shapes everything in §15.
- Any stack, and **"use whatever you are fastest and most confident in."**
- Free hosting only. Free tiers sleep when idle.
- Filtering, searching and pagination **must run on the server**. Loading every task into the browser is forbidden (G6).
- "Doing 8 goals well beats doing 10 goals badly." Depth matters more than breadth.

### 2.5 Current repository state (discovered)
| Finding | Implication |
|---|---|
| Only stubs exist: `README.md` (brief), `SUBMISSION.md` (template), five `docs/*.md` templates, `.gitignore` | Greenfield. No stack has been chosen. |
| **The directory is not a git repository** | `git init` and a first commit of the stubs and this spec should be the very first action. History is graded (§15). |
| `.gitignore` covers Node, Python, Rust and Next.js output, plus `.env*` | It's a generic template, not a stack signal. It already protects `.env` files. |
| No tests, CI, env examples or package manifests | All are created in Phase A. |

---

## 3. Product Understanding

### 3.1 Core value proposition
The rules are trustworthy because the server enforces them. Three questions get honest answers:

1. **"What is overdue?"** The overdue filter, alerts and dashboard all use the same server-side definition (§8.4).
2. **"Who is overloaded?"** The by-assignee breakdown shows open and overdue counts per person across projects (§8.8).
3. **"Why did this stall?"** An append-only timeline per task, which nobody can rewrite (§8.6).

No comparable products were researched for this spec, so no competitor claims are made. General-purpose trackers are more flexible. This tool's case is that its specific rules are **guaranteed**: illegal moves are impossible, history can't be edited, and a removed person is cleanly unassigned. That is **[R] product reasoning, not verified market research.**

### 3.2 Primary user journeys
| # | Journey | Actor | Goals |
|---|---|---|---|
| J1 | Sign in, land on the dashboard, see headline numbers and the alert badge | Any | G1, G8, G10 |
| J2 | Create a project, add members, open it and see its tasks | Manager | G2, G1, G3 |
| J3 | Create a task with priority, due date, blockers and assignees | Any (in their projects) | G3, G5 |
| J4 | Open "My tasks", pick a task, move it Backlog → In Progress → In Review → Done, comment along the way | Member | G5, G4, G9 |
| J5 | Try an illegal move (Done while a blocker is unfinished) and get a clear rejection | Any | G4 |
| J6 | Search and filter across projects (e.g. overdue + high priority), bulk-reassign, read the per-task results, export CSV | Manager mostly | G6, G7 |
| J7 | See overdue alerts, dismiss own ones, watch one come back after its due date changes | Member | G10 |
| J8 | Remove a person from a project and confirm they're unassigned, with history recorded | Manager | G1, G5, G9 |
| J9 | Archive a project. It disappears from default views. Restore it and everything is back | Manager | G2 |

### 3.3 Main workflows (diagrams)

**W1 — Status transition (the most rule-heavy single action)**

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Browser (SPA)
    participant API as API server
    participant SM as State machine (shared, pure)
    participant DB as PostgreSQL

    U->>UI: Click "Move to Done" (only offered if legal)
    UI->>API: POST /api/tasks/:id/transitions {to:"done"}
    API->>API: Authenticate session, validate body
    API->>DB: BEGIN; SELECT task FOR UPDATE
    API->>API: Visibility check (404 if not visible), archived check (409)
    API->>SM: evaluate(status, blockedFrom, "done")
    SM-->>API: structurally legal? else reason
    API->>DB: SELECT unfinished blockers FOR SHARE
    alt illegal or unfinished blockers
        API->>DB: ROLLBACK
        API-->>UI: 409 {code, message, details}
        UI-->>U: Inline error explaining why
    else allowed
        API->>DB: UPDATE tasks (status, blocked_from, completed_at, updated_at)
        API->>DB: INSERT task_events (status_changed old→new, actor)
        API->>DB: COMMIT
        API-->>UI: 200 {task, allowedTransitions}
        UI-->>U: Updated status, new timeline entry
    end
```

**W2 — Bulk action with per-task results**

```mermaid
flowchart TD
    A[User selects N tasks on list page] --> B[Chooses action: status / assign / unassign / due date]
    B --> C["POST /api/tasks/bulk {taskIds, action}"]
    C --> D{Validate request: 1..100 ids, action schema}
    D -- invalid --> E[400 VALIDATION_FAILED, nothing applied]
    D -- valid --> F[De-duplicate ids; for status-to-done, order blockers first]
    F --> G[For each task: own transaction]
    G --> H{Visible? Not deleted? Project active?}
    H -- no --> R[result: rejected + code + message]
    H -- yes --> I{Same rules as the single-task endpoint}
    I -- illegal --> R
    I -- no-op --> S[result: unchanged + reason]
    I -- ok --> T[apply + write events → result: updated]
    R --> N[Next task]
    S --> N
    T --> N
    N --> O[200 with summary counts + per-task results]
    O --> P[UI shows results panel; 'select rejected' to retry]
```

**W3 — Remove a member from a project**

```mermaid
sequenceDiagram
    actor M as Manager
    participant API
    participant DB
    M->>API: DELETE /api/projects/:id/members/:userId
    API->>API: role = manager? else 403
    API->>DB: BEGIN
    API->>DB: Reject if user is the project owner (409)
    API->>DB: SELECT task_assignees for (project, user) FOR UPDATE
    loop each assignment
        API->>DB: DELETE assignment
        API->>DB: INSERT task_events 'unassigned' (actor = manager)
    end
    API->>DB: DELETE project_members row
    API->>DB: COMMIT
    API-->>M: 200 {unassignedTaskCount}
```

**W4 — Overdue alert lifecycle**

```mermaid
flowchart LR
    A["Task due_date before today and status is not done"] --> B[Alert active for every viewer who can see the task]
    B -->|assignee dismisses| C["alert_dismissals row stores task.due_date_revision"]
    C --> D{"dismissal.revision = task.due_date_revision?"}
    D -- yes --> E[Hidden for that user]
    D -- "no: due date changed later" --> B
    A -->|task done / due date cleared or moved to future| F[No alert]
```

### 3.4 Success criteria
1. Every one of the ten goals can be demonstrated on the live URL with seeded data, logged in as either role.
2. Every rule in §8 is enforced by the server and covered by an automated test (§14). Any illegal move attempted directly through the API is rejected with an explanation.
3. A reviewer can trace any feature from requirement (§4) to code area to test (§18).
4. The `docs/` files and git history honestly show the order of work and the decisions made.

---

## 4. Functional Requirements

Priority: **P0** = explicit requirement or essential; **P1** = significantly improves the product; **P2** = valuable, within scope; **P3** = deferrable.

### 4.1 G1 — Accounts, roles, visibility
*Rationale: role separation and visibility are the security boundary of the whole application. The brief explicitly says it must be enforced on the server.*

| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-001 | Users sign in with email and password. A successful login creates a server-side session (httpOnly cookie). | P0 | C G1 | — |
| FR-002 | Users can sign out. Sessions expire after 7 days (absolute). | P0 | C G1 / R expiry | FR-001 |
| FR-003 | `GET /api/auth/me` returns the current user with their role. The UI adapts to the role. | P0 | I | FR-001 |
| FR-004 | Each user has exactly one role: `manager` or `member`. | P0 | C G1 | — |
| FR-005 | Manager-only operations are enforced on the server: create, edit, archive and restore projects; add and remove project members; delete tasks. Members get **403**. | P0 | C G1, G2 | FR-004 |
| FR-006 | Members see **only** projects they belong to, and only tasks in those projects. This applies to **every** read path: project list and detail, task list, search, task detail, timeline, dashboard, alerts, CSV, bulk. Managers see all projects. | P0 | C G1 / I "managers see the whole portfolio" | FR-016 |
| FR-007 | Demo users for both roles are provisioned by the seed script. | P0 | C "Host it" | — |
| FR-008 | Managers can create user accounts (email, name, role, initial password). | P2 | R / [Q-5] | FR-005 |

**Acceptance criteria**
- FR-001: correct credentials → 200 and `Set-Cookie` (HttpOnly, Secure in prod, SameSite=Lax). Wrong email **or** wrong password → the same 401 `INVALID_CREDENTIALS` message, so accounts can't be enumerated. Email matching is case-insensitive.
- FR-002: after logout, the old cookie gets 401 on any API call. An expired session gets 401.
- FR-005: every manager-only endpoint returns 403 `FORBIDDEN` for a member session, **even when the UI hides the control.** Tested by direct API calls.
- FR-006: a member calling any endpoint for a project or task outside their projects gets **404** (existence isn't revealed). List, count, dashboard, alerts and CSV results never include those tasks.

**Edge cases:** a member with zero projects (empty states everywhere, not errors); a manager who isn't a member of a project (can see and manage it, but can't be *assigned* in it, see FR-041); an expired session mid-use (UI redirects to login and keeps the intended URL); login brute force (rate limit, §12).

### 4.2 G2 — Projects and membership
*Rationale: projects are the unit of ownership, visibility and assignment eligibility.*

| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-010 | A manager creates a project with **key**, **name**, **description** and **owner** (a user). | P0 | C G2 | FR-005 |
| FR-011 | A manager edits a project's key, name, description and owner. | P0 | C G2 | FR-010 |
| FR-012 | A manager archives and restores a project. An archived project and its tasks are hidden from **default** views (project list, task list, my tasks, dashboard, alerts). Nothing is deleted. Views offer an "include archived" option. | P0 | C G2 | FR-010 |
| FR-013 | An archived project is **read-only**: project edits (other than restore), task create, edit, transition, assign, comment, blocker changes, bulk changes and membership changes return 409 `PROJECT_ARCHIVED` until it is restored. | P1 | R [Q-8] | FR-012 |
| FR-014 | A project list shows the projects visible to the viewer. Opening a project shows its tasks (the task list pre-filtered to that project), its members and its details. | P0 | C G2, G3 | FR-006 |
| FR-015 | The owner is automatically added as a member on create and on owner change. The current owner can't be removed from membership (409 `OWNER_MUST_REMAIN_MEMBER`). | P1 | R | FR-016 |
| FR-016 | A manager adds members to and removes members from a project. Removal also performs FR-042. | P0 | C G1, G5 | FR-005 |

**Acceptance criteria**
- FR-010/011: the key matches `^[A-Z][A-Z0-9]{1,9}$` and is **upper-cased on input**. It is unique across all projects, archived ones included, otherwise 409 `DUPLICATE_KEY`. Name: 1–100 characters. Description: 0–2000. The owner must be an existing user.
- FR-012: after archiving, the project is missing from the default `GET /api/projects` and its tasks are missing from default task, dashboard and alert queries. With `includeArchived=true` it appears with an "Archived" marker. Restore brings everything back unchanged. Archiving an already-archived project, or restoring an active one → 409.
- FR-016: adding an existing member → 200 unchanged (idempotent). Adding an unknown user → 404.

**Edge cases:** changing the key while task references like `ACME-12` appear in old comments. References are computed from the *current* key (§8.2), so free text in old comments goes stale. That's accepted and documented. Also: concurrent creation of the same key (the DB unique constraint decides, the loser gets 409).

### 4.3 G3 — Tasks and blockers
*Rationale: the core data object. Blockers drive the Done guard.*

| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-020 | Any user who can see an active project can create a task in it: title (required), description, priority, optional due date, optional blockers and assignees. New tasks start in **Backlog**. | P0 | C G3, G4 / I who may create | FR-006 |
| FR-021 | Users who can see the task can edit its title, description, priority and due date. Status **cannot** be changed through edit, only through transitions (FR-030). | P0 | C G3 / R | FR-020 |
| FR-022 | A manager can delete a task. Deletion is a **soft delete**: the task disappears from every view and count, and its timeline is kept. Its dependency edges (both directions) are removed and recorded as events on the other tasks. | P0 | C G3, G9 / R §8.6 | FR-005 |
| FR-023 | A task can have any number of blockers. Each blocker must be a different, non-deleted task **in the same project**. A dependency that creates a cycle is rejected. | P0 (same-project, no self, no 2-cycle) / P1 (any-length cycle) | C G3 / C stretch list / R | FR-020 |
| FR-024 | Each task has a human-readable reference `KEY-<n>` (e.g. `ACME-42`), with `n` allocated per project. | P1 | R (uses the required project key) | FR-010 |

**Acceptance criteria**
- FR-020: title is 1–200 characters after trimming. Description is 0–10,000 characters. Priority is one of `low | medium | high | urgent`, default `medium`. The due date is a calendar date (`YYYY-MM-DD`) or null. Past dates are allowed, and the task is then immediately overdue. A `created` event is written in the same transaction.
- FR-021: only changed fields produce `field_changed` events, each with old and new values and the actor. A no-op PATCH writes no event and doesn't bump `updated_at`. Including `status` in a PATCH → 400.
- FR-022: after deletion, `GET /api/tasks/:id` → 404. The task is missing from lists, dashboard, alerts and CSV. Its `task_events` rows still exist in the DB. Any task it was blocking is no longer blocked by it, and that task's timeline shows `blocker_removed (task deleted)`. A member gets 403.
- FR-023: self-dependency → 400 `SELF_DEPENDENCY`. A blocker in another project → 400 `CROSS_PROJECT_DEPENDENCY`. A cycle → 409 `DEPENDENCY_CYCLE`, with the chain in `details` if available. A duplicate edge → 200 unchanged.

**Edge cases:** adding an unfinished blocker to a task that is already Done is allowed. The Done guard only applies at the moment of transition (§8.3), and this is documented. Also: deleting a task that blocks others; editing a task whose project was archived in the meantime (409); a whitespace-only title (400).

### 4.4 G4 — Lifecycle
*Rationale: the brief says the specific rules "are the actual ask".*

| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-030 | Only these transitions are legal: Backlog→In Progress; In Progress→In Review; In Review→Done; In Progress→Blocked; In Review→Blocked; Blocked→(the state it was blocked from); Done→In Progress (reopen). Everything else is rejected by the server. | P0 | C G4 / R reopen target [Q-2] | FR-020 |
| FR-031 | Blocking records `blocked_from`. Unblocking returns to exactly that state. | P0 | C G4 | FR-030 |
| FR-032 | A Done task can be reopened. | P0 | C G4 | FR-030 |
| FR-033 | Moving to Done is rejected while **any** blocker is not Done. | P0 | C G4 | FR-023 |
| FR-034 | Every rejection returns a human-readable message explaining **why**, plus a machine code and the legal alternatives. | P0 | C G4 | FR-030 |
| FR-035 | The UI only offers the moves that are currently legal. The server provides `allowedTransitions` for each task, computed by the same state-machine module the server uses for enforcement. | P0 | C G4 / R mechanism | FR-030 |

**Acceptance criteria**
- FR-030: all 25 (from, to) pairs are unit-tested against the table in §8.3. Exactly the 8 legal pairs pass (counting "Blocked→X" as legal only when X = `blocked_from`).
- FR-033: In Review→Done with one blocker in In Progress → 409 `BLOCKERS_UNFINISHED`. The message names the blockers (`ACME-3 "Set up CI" (In Progress)`).
- FR-034: Backlog→Done → 409 `ILLEGAL_TRANSITION` with the message *"A task in Backlog can only move to In Progress."*
- FR-035: the task detail and list rows only render enabled buttons for moves where `allowedTransitions[].enabled = true`. A Done blocked only by unfinished blockers is shown **disabled with its reason** (see D1 in §13).

**Edge cases:** transition to the current status (409 `NO_OP_TRANSITION` for single requests, "unchanged" in bulk); two users moving the same task at once (a row lock serialises them, the second one's evaluation sees the new state); a blocker reopened concurrently with a Done move (blocker rows locked FOR SHARE during the check, §8.3).

### 4.5 G5 — Assignment
| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-040 | A task has zero or more assignees, and a user can hold many tasks. Assign and unassign are individual operations, each recorded in the timeline. | P0 | C G5, G9 | FR-020 |
| FR-041 | Only members of the task's project can be assigned. Enforced in application code **and** by a composite foreign key (§9). | P0 | C G5 | FR-016 |
| FR-042 | Removing a user from a project unassigns them from **all** of that project's (non-deleted) tasks, including Done ones, in the same transaction. Each unassignment is recorded with the removing manager as the actor. | P0 | C G5 | FR-016, FR-080 |
| FR-043 | "My tasks" lists everything assigned to the current user across all visible, non-archived projects. It is the G6 list with `assignee=me` fixed. | P0 | C G5 | FR-050 |

**Acceptance:** assigning a non-member → 409 `NOT_A_PROJECT_MEMBER`. Assigning an existing assignee → 200 unchanged, with no event. FR-042: after removal, zero `task_assignees` rows exist for (project, user), and N `unassigned` events exist.

### 4.6 G6 — Finding things
| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-050 | One list of tasks across every project the viewer can see (FR-006), excluding deleted tasks and, by default, archived projects. | P0 | C G6 | FR-006 |
| FR-051 | Case-insensitive substring text search over title **and** description. | P0 | C G6 | FR-050 |
| FR-052 | Filters: project (multi), status (multi), assignee (user id, `me`, `none`), priority (multi), overdue (boolean). Filters combine with AND. Values inside one filter combine with OR. | P0 | C G6 / R semantics | FR-050 |
| FR-053 | Sort by due date (nulls last), priority, or last update, ascending or descending, with a stable tie-breaker. | P0 | C G6 | FR-050 |
| FR-054 | Pagination with page and pageSize, returning `total` (the count of all matches). | P0 | C G6 | FR-050 |
| FR-055 | All list state (filters, sort, page) lives in the URL query string, so views are shareable and bookmarkable, and dashboard tiles can deep-link into the list. | P1 | R (D3) | FR-050 |

**Acceptance:** all filtering, sorting and counting happen in SQL. The browser only ever receives one page. `total` equals the row count of the same WHERE clause. `%` and `_` in search input are treated as literal characters. An unknown sort field → 400. A page beyond the end → 200 with empty `items` and the correct `total`. `pageSize` is capped at 100.

### 4.7 G7 — Bulk actions and CSV
| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-060 | Select several tasks in the list and apply **one** status move to all of them. | P0 | C G7 | FR-030, FR-050 |
| FR-061 | Bulk assignee change: **add** one user to, or **remove** one user from, every selected task. | P0 | C G7 / R semantics [Q-9] | FR-040 |
| FR-062 | Bulk due date: set a date, or clear it, on every selected task. | P0 | C G7 | FR-021 |
| FR-063 | The response reports **per task** `updated` / `unchanged` / `rejected`, with code and message. One task's failure never rolls back the others. | P0 | C G7 | FR-060..062 |
| FR-064 | Export the **currently filtered and sorted list (all matching rows, not just the current page)** as CSV. | P0 | C G7 / I "all rows" | FR-050 |

**Acceptance:** bulk applies exactly the same rules and events as the single-task endpoints (the same service functions are reused). Batch size is 1–100 ids. Unknown or invisible ids come back as `rejected: NOT_FOUND`. Duplicate ids are de-duplicated. CSV: UTF-8 with BOM, header row, RFC 4180 quoting, formula-injection protection (§12), capped at 10,000 rows (with a `X-Export-Truncated` header if exceeded).

### 4.8 G8 — Dashboard
| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-070 | Headline numbers: **open**, **overdue**, **due this week**, **completed this week** (definitions in §8.4). | P0 | C G8 | FR-050 |
| FR-071 | Count of tasks by status (all five statuses, zero-filled). | P0 | C G8 | — |
| FR-072 | Breakdown by assignee: open and overdue counts per person, plus an "Unassigned" row, sorted by open count descending (the "who is overloaded" view). | P0 | C G8, scenario | FR-040 |
| FR-073 | A chart of completions per week for the last 8 weeks (current week plus 7 earlier ones, zero-filled). | P0 | C G8 | FR-030 |
| FR-074 | Every number and bar links to the task list with the matching filters. | P1 | R (D3) | FR-055 |

**Acceptance:** all figures are scoped to the viewer's visibility and exclude archived projects and deleted tasks. Numbers match the task list run with the equivalent filters (a test asserts this). A task with 2 assignees counts once for each in FR-072, and the UI says so.

### 4.9 G9 — Immutable history
| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-080 | Every task has a timeline of events: `created`; `field_changed` (field, old, new); `status_changed`; `assigned` and `unassigned`; `blocker_added` and `blocker_removed`; `deleted`; `comment`. Each event has an actor and a timestamp. | P0 | C G9 (+ blockers and deleted: R) | — |
| FR-081 | Users who can see a task can add comments (1–5000 characters). Comments appear in the timeline. | P0 | C G9 | FR-080 |
| FR-082 | No event, comments included, can be edited or deleted by anyone. There is **no API for it**, and the **database rejects** UPDATE, DELETE and TRUNCATE on the events table. | P0 | C G9 / R mechanism | FR-080 |
| FR-083 | The timeline view shows events oldest→newest (or newest-first, as one consistent choice), with actor name, absolute and relative time, and a readable before→after for changes. | P0 | C G9 | FR-080 |

**Acceptance:** every mutating endpoint writes its events **in the same DB transaction** as the change, so there's never a change without history or history without a change. A raw `UPDATE task_events …` run in psql fails with an exception (integration test). Comment text is rendered as plain text.

### 4.10 G10 — Overdue alerts
| ID | Requirement | Pri | Source | Depends on |
|---|---|---|---|---|
| FR-090 | The alerts area lists tasks that are overdue (§8.4) and visible to the viewer, excluding those the viewer has dismissed for the current due date. | P0 | C G10 / I scope [Q-4] | FR-006 |
| FR-091 | The navigation shows a count badge of the viewer's active alerts, refreshed on navigation, after mutations, and every 60 s. | P0 | C G10 | FR-090 |
| FR-092 | A user can dismiss an alert **only for tasks they are assigned to**. Dismissal is per user, so it doesn't hide the alert from others. | P0 | C G10 / I per-user | FR-040 |
| FR-093 | If the task's due date changes after dismissal (to any different value), the alert reappears whenever the task is overdue. | P0 | C G10 | FR-021 |

**Acceptance:** dismissing a non-assigned task → 403 `NOT_ASSIGNED`. Dismissing a non-overdue task → 409 `NOT_OVERDUE`. Changing the due date to D2 and then back to the original D1 **still** brings the alert back (both are changes; §8.5 uses a revision counter, not a date comparison). Completing the task removes it from alerts. Bulk due-date changes trigger reappearance just like single edits.

### 4.11 Delivery and operations
| ID | Requirement | Pri | Source |
|---|---|---|---|
| FR-100 | The seed script creates: 2 managers, 5–6 members, about 8 projects (1 archived), about 120 tasks across all statuses and priorities, some overdue, some due this week, blocker chains, multi-assignee tasks, comments, and **backdated completions spread over 8 weeks** so the chart isn't empty. | P0 | C "Host it" |
| FR-101 | Deployed on free tiers at a working URL. All secrets come from env vars. `SUBMISSION.md` lists credentials and cold-start notes. | P0 | C |
| FR-102 | The five `docs/` files are maintained during development (§15.6). | P0 | C |
| FR-103 | `GET /api/health` returns 200 and confirms DB connectivity (used for warm-up and diagnosis). | P1 | R |

---

## 5. Non-Functional Requirements

Sized for one company, about 12 projects, tens of users and thousands of tasks. Not enterprise scale. [R]

| Area | Requirement |
|---|---|
| **Performance** | With seed-scale data (≤ 2k tasks), list, search, dashboard and alerts API calls take p95 < 300 ms when the server is warm. A list page transfers ≤ 100 rows. CSV export is streamed. No N+1 queries in the list: assignees are loaded with one aggregated query per page. |
| **Reliability / data integrity** | Every mutation and its events commit in one transaction. Invariants are enforced by DB constraints wherever practical (§9.4). Rows are locked for concurrent transitions and dependency edits (§8.9). |
| **Security** | §12. Server-side authorisation on every endpoint. Passwords hashed. Secrets only in env vars. |
| **Privacy** | Personal data is limited to name, email and password hash. Passwords, cookies and session tokens are never logged. Demo data uses `example.com` addresses. |
| **Maintainability** | JavaScript ES modules, with ESLint + Prettier. Zod validation at every API boundary. JSDoc on shared and domain functions. Pure domain modules (state machine, overdue and week calculations) with no I/O. Thin route handlers → services → SQL. Shared validation schemas between client and server. |
| **Accessibility** | Semantic HTML. Every control can be reached and operated by keyboard. Form inputs have labels. Status and priority aren't conveyed by colour alone (text labels). WCAG AA contrast. Bulk results and errors are announced through an `aria-live` region. |
| **Responsiveness** | Fully usable at ≥ 1024 px. Usable at ≥ 768 px (the task list collapses columns). Viewing tasks, "my tasks" and transitions work on mobile widths. Bulk editing on mobile isn't required. |
| **Observability** | Structured JSON request logs (method, path, status, duration, user id, request id). Unhandled errors are logged with stack traces on the server and a generic 500 goes to the client. A health endpoint. |
| **Error handling** | One consistent error envelope (§10.1). Every rejection a user can trigger has a human-readable message. |
| **Compatibility** | Current Chrome, Edge, Firefox and Safari. |
| **Deployment** | Free tier. Reproducible from the repo plus env vars. Migrations run before the server starts serving. Note cold starts in `SUBMISSION.md`. |
| **Time determinism** | All "today", "this week" and "overdue" logic goes through one `Clock` that uses a configured `APP_TIMEZONE`. Tests can inject a fixed clock. |

---

## 6. User Roles and Permissions

Two roles. [C G1] A manager doesn't need to be a project member to *see or manage* the project, but must be a member to be *assigned* there. [I from G1 and G5 wording]

| Capability | Manager | Member (own projects) | Member (other projects) |
|---|---|---|---|
| Sign in, see own profile | ✅ | ✅ | — |
| List and view projects | ✅ all | ✅ | ❌ 404 |
| Create project | ✅ | ❌ 403 | ❌ |
| Edit project (key, name, description, owner) | ✅ | ❌ 403 | ❌ 404 |
| Archive / restore project | ✅ | ❌ 403 | ❌ 404 |
| Add / remove project members | ✅ | ❌ 403 | ❌ 404 |
| View tasks, timelines | ✅ | ✅ | ❌ 404 |
| Create / edit task, transition, add or remove blockers | ✅ | ✅ [I, Q-6] | ❌ 404 |
| Assign / unassign project members | ✅ | ✅ [I] | ❌ 404 |
| Delete task | ✅ | ❌ 403 | ❌ 404 |
| Comment | ✅ | ✅ | ❌ 404 |
| Edit or delete any timeline entry or comment | ❌ (no such operation) | ❌ | ❌ |
| Bulk actions | ✅ | ✅ (per-task rules apply) | rejected per task as NOT_FOUND |
| CSV export | ✅ (visible scope) | ✅ (visible scope) | — |
| Dashboard | ✅ portfolio | ✅ own projects | — |
| See alerts | ✅ portfolio | ✅ own projects [Q-4] | — |
| Dismiss alert | only if assigned | only if assigned | — |
| Create users (FR-008, P2) | ✅ | ❌ 403 | — |

**Rule for 403 vs 404** [R]: a resource the caller can't *see* → **404**, so its existence isn't leaked. An action the caller's *role* can't perform on a resource they can see → **403**.

---

## 7. System Architecture

### 7.1 Technology stack

> **[Q-1] — resolved 2026-12-08: JavaScript, not TypeScript.** The developer knows JavaScript and not TypeScript. The brief says to use your fastest stack, and warns that time spent learning tools shows and that unexplainable code is the most common way to fail. What TypeScript would have added is recovered as follows: **Zod** validates every request at runtime (types only exist at compile time, but Zod checks real data), the **shared state-machine module** still keeps UI and server rules identical, and **JSDoc comments** document function shapes where that helps. Everything outside §7.1 and the file paths is language-neutral anyway (PostgreSQL DDL, HTTP API, rules).

| Layer | Choice | Why | Alternatives considered |
|---|---|---|---|
| Language | **JavaScript (ES modules, Node ≥ 20)** everywhere | The developer's fluent language. One language on both sides, so the state machine and validation schemas are **shared** between UI and server and the UI can't drift from the server rules (FR-035). | TypeScript (compile-time safety, but a new language to learn inside a 12 h budget); Python/Django (transition logic would be duplicated in JS) |
| Database | **PostgreSQL** (Supabase or Neon free tier) | Needed features: row locks, CHECK and composite FKs, partial indexes, optional `pg_trgm` indexes for substring search, triggers for append-only history, recursive CTEs for cycle detection. **This choice holds whatever language is picked.** | SQLite (no host-friendly persistence on free tiers, weaker concurrency); MongoDB (relational data, poor fit) |
| DB access | **`pg` (node-postgres) with hand-written, parameterised SQL** + plain `.sql` migration files run by a small script that records applied files in a `schema_migrations` table | Every query is visible SQL, so it's easy to explain in the interview. The DDL in §9.3 is used as-is. Row locks, CTEs and triggers need raw SQL anyway. Without TypeScript, an ORM's main benefit (typed queries) is gone. | Drizzle/Prisma (their value is mostly TypeScript types); Knex (query builder, fine but one more API to learn) |
| API server | **Node + Express** (or Fastify) | Minimal, well known, easy to serve the SPA from the same process. | NestJS (too much ceremony for 12 h); Next.js route handlers (viable, but mixes concerns) |
| Validation | **Zod** in the `shared/` package | One schema validates requests on the server and forms on the client. | Hand-written validation |
| Auth | **Session cookie**, sessions table in Postgres, **bcrypt** (cost 12) | Server-side revocation on logout, httpOnly cookie (no token in JS), trivial with same-origin hosting. | JWT (no revocation, storage pitfalls); Passport (unneeded); argon2 (fine, but native builds can be painful on Windows) |
| Frontend | **React + Vite**, **React Router**, **TanStack Query** | SPA. Query caching and invalidation keep the badge and lists fresh after mutations. | Next.js (SSR not needed) |
| UI kit | **Mantine** (or similar) | Ready-made table, multi-select, date picker, notifications and modal. Saves hours. | shadcn/ui (more assembly), plain CSS |
| Chart | **Recharts** (one bar chart) | Small and declarative. | Chart.js, hand-drawn SVG |
| Tests | **Vitest** + **supertest** against a real Postgres test DB. Optional **Playwright** smoke test. | Rules live in SQL and transactions, so mocking the DB would hide the bugs that matter. | Jest |
| Hosting | **One Render web service** (API + built SPA, same origin) + **Supabase Postgres** | One origin means no CORS and no cross-site cookie problems. One deploy. | The brief's Vercel + Render split: allowed, but adds CORS, `SameSite=None` cookies and third-party cookie blocking risk. See §16 R-4. |

### 7.2 Architecture overview

```mermaid
flowchart LR
    subgraph Browser
        SPA["React SPA<br/>(pages, components, TanStack Query)"]
    end
    subgraph Render["Render web service (Node)"]
        direction TB
        STATIC["Static file serving<br/>(built SPA)"]
        MW["Middleware<br/>request-id · logging · session auth · JSON-only guard"]
        ROUTES["Route handlers<br/>(parse + validate with shared Zod)"]
        POL["Access policies<br/>(visibility · role checks)"]
        SVC["Services<br/>(transactions · business rules · event writer)"]
        DOM["Pure domain modules<br/>(state machine · clock/overdue · csv)"]
        DAL["Data access (pg + SQL)"]
    end
    subgraph Supabase
        PG[("PostgreSQL<br/>constraints · triggers · indexes")]
    end
    SHARED["shared/ package<br/>Zod schemas · state machine · constants"]

    SPA -- "HTTPS, same origin, cookie" --> MW
    SPA -. "GET /" .-> STATIC
    MW --> ROUTES --> POL --> SVC
    SVC --> DOM
    SVC --> DAL --> PG
    SHARED -. imported by .- SPA
    SHARED -. imported by .- ROUTES
    SHARED -. imported by .- DOM
```

**What's deliberately left out** [R]: background job workers or cron (alerts are computed at query time, so there's nothing to schedule); cache layers (the data is small); file storage (no attachments); message queues; WebSockets.

### 7.3 Component responsibilities

| Component | Responsibility | Must not |
|---|---|---|
| `shared/` | Zod schemas for every request body and query, status/priority enums, **state-machine transition table and `evaluateTransition()`**, error codes. | Touch the DB or React. |
| Route handlers | Parse and validate input, call **one** service function, map the result to HTTP. | Contain business rules or SQL. |
| Access policies | `scopeTasks(user)`, `assertCanSeeProject`, `assertManager`, and similar. **Every** task and project query is built from the scoped base query. | Be bypassed: no ad-hoc `SELECT * FROM tasks` elsewhere. |
| Services | Open transactions, lock rows, enforce rules, write events through `recordEvent(tx, …)`. Bulk reuses the single-task service functions. | Know about HTTP. |
| Domain modules | Pure functions: transitions, `today()`/week bounds from the Clock, overdue predicate, CSV escaping. | Do I/O. |
| Data access | `pg` pool, a `withTransaction(fn)` helper, SQL migrations, query functions. | Hold business rules. |
| PostgreSQL | The last line of defence for invariants (§9.4) and the append-only trigger. | — |
| SPA | Rendering, URL-driven list state, optimistic UX only where safe (not for transitions). | Be trusted for any rule. |

### 7.4 Proposed repository layout [R]

```text
/
├── package.json              # npm workspaces: shared, server, client
├── .env.example              # DATABASE_URL, SESSION_SECRET?, APP_TIMEZONE, NODE_ENV, PORT
├── shared/src/
│   ├── stateMachine.js       # transition table + evaluateTransition()
│   ├── schemas.js            # zod: requests, filters, bulk actions
│   ├── enums.js  errors.js
├── server/src/
│   ├── index.js  app.js  config.js
│   ├── db/  (pool.js, transaction.js, migrate.js, migrations/*.sql)
│   ├── auth/ (password.js, sessions.js, requireAuth.js, rateLimit.js)
│   ├── policies/access.js
│   ├── domain/ (clock.js, overdue.js, csv.js)
│   ├── services/ (projects, members, tasks, transitions, assignments,
│   │              dependencies, timeline, comments, bulk, listing, dashboard, alerts).js
│   ├── routes/ (auth, projects, tasks, bulk, dashboard, alerts, users).js
│   └── errors.js             # AppError → envelope
├── server/seed/seed.js
├── server/test/ (unit/, integration/, helpers/)
├── client/src/
│   ├── api/ (client.js, hooks per resource)
│   ├── pages/ (Login, Dashboard, Tasks, MyTasks, Projects, ProjectDetail, TaskDetail, Alerts, Users)
│   └── components/ (AppShell+AlertBadge, TaskTable, FilterBar, BulkBar, BulkResults,
│                    StatusActions, Timeline, CommentBox, AssigneePicker, BlockerPicker, Charts)
└── docs/ (spec.md + the five required files)
```

### 7.5 Communication flow (representative: "move a task to In Review")
1. The SPA's `StatusActions` renders buttons from `task.allowedTransitions` (from the server).
2. Click → `POST /api/tasks/:id/transitions {to:"in_review"}` with the session cookie. It's same-origin, with `Content-Type: application/json`.
3. Middleware: request id, session lookup (sessions JOIN users), 401 if missing.
4. Route: Zod-validate the body → `transitionService.transition(user, id, to)`.
5. Service: BEGIN → `SELECT … FOR UPDATE` on a task scoped to the user (404 if not visible) → archived check → `evaluateTransition` → guard check (Done only) → UPDATE → `recordEvent` → COMMIT.
6. Response 200 `{task}` with fresh `allowedTransitions`. TanStack Query invalidates `task:id`, `tasks:list`, `dashboard` and `alerts:count`.

This is the "request path end to end" that `docs/architecture.md` asks for.

---

## 8. Core Business Logic

### 8.1 Visibility (applies everywhere)
```
visibleProjects(user) =
  user.role = 'manager' → all projects
  else                  → projects p WHERE EXISTS (project_members m WHERE m.project_id = p.id AND m.user_id = user.id)
defaultScope additionally: p.archived_at IS NULL (unless includeArchived)
tasks always: t.deleted_at IS NULL
```
Implemented **once** (`policies/access.js`) as a base query that every task and project read builds on. A test suite (§14, T-SEC-*) hits every endpoint as an outsider member.

### 8.2 Task numbering
In the create-task transaction: `UPDATE projects SET next_task_number = next_task_number + 1 WHERE id = $1 RETURNING next_task_number - 1 AS n`. The row lock serialises concurrent creates. `UNIQUE(project_id, number)` is the backstop. The reference `KEY-n` is computed at read time from the current project key. Numbers are never reused, even after deletion.

### 8.3 Lifecycle state machine [C G4]

```mermaid
stateDiagram-v2
    [*] --> Backlog: create
    Backlog --> InProgress: start
    InProgress --> InReview: submit for review
    InReview --> Done: complete (only if every blocker is Done)
    InProgress --> Blocked: block (blocked_from = in_progress)
    InReview --> Blocked: block (blocked_from = in_review)
    Blocked --> InProgress: unblock (if blocked_from = in_progress)
    Blocked --> InReview: unblock (if blocked_from = in_review)
    Done --> InProgress: reopen
```

**Transition table** (the single source of truth, in `shared/stateMachine.js`):

| From \ To | backlog | in_progress | in_review | blocked | done |
|---|---|---|---|---|---|
| **backlog** | no-op | ✅ start | ❌ | ❌ | ❌ |
| **in_progress** | ❌ | no-op | ✅ submit | ✅ block | ❌ |
| **in_review** | ❌ | ❌ [Q-3] | no-op | ✅ block | ✅ complete + guard |
| **blocked** | ❌ | ✅ iff blocked_from = in_progress | ✅ iff blocked_from = in_review | no-op | ❌ |
| **done** | ❌ | ✅ reopen [Q-2] | ❌ | ❌ | no-op |

**Interface**
```js
// Status is one of: 'backlog' | 'in_progress' | 'in_review' | 'blocked' | 'done'

/**
 * @param {string} from         current status
 * @param {string|null} blockedFrom  set only when from === 'blocked'
 * @param {string} to           requested status
 * @returns {{ legal: true, action: 'start'|'submit_for_review'|'complete'|'block'|'unblock'|'reopen' }
 *         | { legal: false, code: 'ILLEGAL_TRANSITION'|'NO_OP_TRANSITION', message: string, legalTargets: string[] }}
 */
export function evaluateTransition(from, blockedFrom, to) { /* … */ }

/** @returns {string[]} the statuses this task may legally move to right now (ignoring the blocker guard) */
export function legalTargets(from, blockedFrom) { /* … */ }
```
The blocker guard is **not** in the pure module, because it needs the DB. The service applies it after structural legality passes.

**State side effects** (done in the same UPDATE):
| Action | `status` | `blocked_from` | `completed_at` |
|---|---|---|---|
| block | `blocked` | previous status | unchanged (null) |
| unblock | `blocked_from` | null | unchanged |
| complete | `done` | null | `now()` |
| reopen | `in_progress` | null | **null** |
| start, submit | target | null | unchanged |

**Message catalogue** (examples, FR-034):
- `ILLEGAL_TRANSITION`: "Can't move from Backlog to Done. A task in Backlog can only move to In Progress."
- Unblock to the wrong target: "This task was blocked from In Progress, so unblocking returns it to In Progress, not In Review."
- `BLOCKERS_UNFINISHED`: "Can't complete ACME-7: it's blocked by unfinished tasks ACME-3 'Set up CI' (In Progress), ACME-5 'Pick vendor' (Backlog)." `details.blockers` = `[{id, ref, title, status}]`.

**Guard and concurrency** (§8.9): inside the transition transaction:
```sql
SELECT t.id, t.number, t.title, t.status
FROM task_dependencies d JOIN tasks t ON t.id = d.blocker_task_id
WHERE d.task_id = $1 AND t.deleted_at IS NULL AND t.status <> 'done'
FOR SHARE OF t;
```
`FOR SHARE` stops a blocker from being reopened between the check and the commit.

**Invariant, stated plainly** [R]: the Done guard is evaluated **at the moment of transition**. Later events (a blocker reopened, or an unfinished blocker added to a Done task) don't retroactively move the Done task. The UI shows a "has unfinished blockers" warning on such tasks. This needs an entry in `decisions.md`.

**"Blocked" status vs "blocked by" dependencies** [R]: these are separate concepts in the brief. The status is set manually, and dependencies are relationships. The UI labels them **"Status: Blocked"** and **"Waiting on: ACME-3…"** so they aren't confused. Status doesn't change automatically because of dependencies. The brief doesn't ask for that.

### 8.4 Time definitions (Clock) [R]
`APP_TIMEZONE` env var (an IANA name, default `UTC`; set it to the company's zone) [Q-7]. All the following are computed in that zone. Weeks are ISO weeks (Mon–Sun).

| Term | Definition |
|---|---|
| `today` | The calendar date now in APP_TIMEZONE. |
| **Open** | `status <> 'done'` (Blocked counts as open). |
| **Overdue** | `due_date IS NOT NULL AND due_date < today AND status <> 'done'`. A task due today isn't overdue. |
| **Due this week** | Open and `today <= due_date <= sunday_of_current_week`. Overdue tasks are excluded so they aren't counted twice. |
| **Completed this week** | `status = 'done' AND completed_at >= start_of_current_week` (Monday 00:00 local, as a timestamptz). A reopened task stops counting. |
| **Completions by week** | For each of the 8 ISO weeks ending with the current one: count of currently-Done tasks whose `completed_at` falls in that week. Zero-filled with `generate_series`. |

The service computes `today` and the week bounds in JavaScript through the Clock and passes them to SQL as **parameters**. It doesn't use SQL `now()` in predicates. That makes tests deterministic.

*Alternative noted:* counting `status_changed → done` events instead would count every completion, reopened ones included. The denormalised `completed_at` was chosen for simplicity. It's a candidate for `decisions.md`.

### 8.5 Alert dismissal and reappearance [C G10]
- `tasks.due_date_revision` (int) is incremented **only** when `due_date` actually changes value, in single edits and bulk edits alike.
- Dismiss: verify the task is visible, the caller is currently assigned (else 403 `NOT_ASSIGNED`) and it's currently overdue (else 409 `NOT_OVERDUE`). Then upsert `alert_dismissals(user_id, task_id, due_date_revision = task.due_date_revision)`.
- Active alerts for user U:
```sql
SELECT t.* FROM <visible tasks for U> t
WHERE t.due_date < $today AND t.status <> 'done'
  AND NOT EXISTS (SELECT 1 FROM alert_dismissals a
                  WHERE a.user_id = $U AND a.task_id = t.id
                    AND a.due_date_revision = t.due_date_revision)
ORDER BY t.due_date ASC, t.id;
```
- Why a revision counter rather than storing the dismissed date: going D1→D2→D1 is two changes, so the alert must come back. A date snapshot would compare equal and wrongly keep it hidden.
- If a user is unassigned after dismissing, the dismissal row stays. It's harmless and only affects that user's view.

### 8.6 History (timeline) rules [C G9]
- **One write path:** `recordEvent(tx, {taskId, actorId, type, field?, oldValue?, newValue?, body?})`. It's called inside the same transaction as every change.
- **Value snapshots:** user and task references are stored as snapshots, e.g. `{"userId": "...", "name": "Priya Shah"}` and `{"taskId": "...", "ref": "ACME-3", "title": "..."}`, so the history shows what was true when it was recorded.
- **What creates events:**

| Operation | Events |
|---|---|
| Create task | `created` (new_value = initial fields), plus `assigned`/`blocker_added` for each initial assignee and blocker |
| Edit field | one `field_changed` per changed field (`title`, `description`, `priority`, `due_date`) |
| Transition | `status_changed` (old_value/new_value = status; includes `blocked_from` on block) |
| Assign / unassign (incl. membership removal) | `assigned` / `unassigned` |
| Add / remove blocker | `blocker_added` / `blocker_removed` on the **blocked** task |
| Delete task | `deleted` on the task, plus `blocker_removed` (reason `task_deleted`) on each task it blocked |
| Comment | `comment` (body) |

- **Delete vs immutability:** this is a tension in the brief. Hard-deleting a task would delete its timeline, and G9 says nothing in the timeline may be deleted "including by managers". **Resolution [R]: soft delete.** `tasks.deleted_at` is set, and every read excludes it. Events stay. The FK from `task_events` to `tasks` (no cascade) makes a hard delete fail at the DB level. This goes in `decisions.md`.
- **`updated_at`** ("last update" sort) is bumped by every operation that writes an event, comments included. It means "last activity". [R]
- **Append-only enforcement:** no update or delete endpoints exist, plus a DB trigger (§9.3) that also blocks TRUNCATE.
- **Event generation choice** [R]: generated in application code (has the actor in hand, readable diffs). The alternative, DB triggers on `tasks` with the actor passed via `set_config('app.user_id')`, would capture even raw SQL changes but is harder to explain and test. It's a `decisions.md` candidate.

### 8.7 Assignment and membership rules
- Assign: the task is visible and active, and the target user is in `project_members` for the task's project (app check → 409 `NOT_A_PROJECT_MEMBER`, composite FK as backstop).
- Membership removal follows W3 (§3.3): owner check → lock and delete assignments, writing events → delete the membership. All in one transaction.
- A manager needs membership to be assigned, not to act.

### 8.8 Dashboard and workload computation
- All queries use the visibility scope plus `archived_at IS NULL` and `deleted_at IS NULL`.
- Headline: one query using `COUNT(*) FILTER (WHERE …)` for open, overdue, due this week and completed this week.
- By status: `GROUP BY status`, zero-filled in code for all 5 statuses.
- By assignee: `task_assignees` JOIN tasks, `GROUP BY user`, with `COUNT(*) FILTER (WHERE open)` and `FILTER (WHERE overdue)`. Plus one count of open tasks with no assignee. Sorted by open count descending. It covers every user with ≥ 1 open assignment. Members of visible projects with 0 open tasks should also appear, because "has nothing this week" is part of the brief's question. Union them in with zero counts. [I from scenario]
- Completions: §8.4.

### 8.9 Concurrency and consistency
| Risk | Control |
|---|---|
| Two transitions on the same task | `SELECT … FOR UPDATE` on the task row |
| Blocker reopened during a Done check | `FOR SHARE` on blocker rows (§8.3) |
| Concurrent dependency edits creating a cycle (A→B and B→A at once) | Lock the project row (`SELECT … FROM projects WHERE id=$1 FOR UPDATE`) at the start of any dependency mutation, which serialises dependency edits per project |
| Concurrent task creates in one project | Row lock from the `next_task_number` UPDATE |
| Assignment racing with membership removal | Composite FK: an insert fails if the membership is gone; a membership delete fails if an assignment exists. The service locks assignments FOR UPDATE before deleting. |
| Lost update on concurrent edits of the same field | Accepted for v1: last write wins, and **both** writes appear in history. Optional P2: `expectedUpdatedAt` precondition → 409 `STALE_WRITE`. |

### 8.10 Dependency cycle check (FR-023)
Adding the edge "B blocks A" (`task_id = A, blocker_task_id = B`) creates a cycle iff A is already among B's transitive blockers:
```sql
WITH RECURSIVE chain(id) AS (
  SELECT blocker_task_id FROM task_dependencies WHERE task_id = $B
  UNION
  SELECT d.blocker_task_id FROM task_dependencies d JOIN chain c ON d.task_id = c.id
)
SELECT EXISTS (SELECT 1 FROM chain WHERE id = $A) AS creates_cycle;
```
`UNION` (not `UNION ALL`) guarantees termination. The direct 2-cycle check (P0) is the depth-1 case of this query, so the full check costs about the same. It's implemented as part of the same feature (differentiator D5).

### 8.11 Bulk processing rules (FR-063)
1. Validate the envelope (1–100 ids, action schema). If invalid → 400, nothing applied.
2. De-duplicate ids, keeping first-occurrence order.
3. For `transition → done`: reorder so that selected tasks which block other selected tasks are processed first (topological order within the batch, falling back to input order on any cycle). Without this, "complete A and its blocker B together" fails depending on selection order. [R]
4. For each id: **its own transaction**, calling the **same service function** as the single-task endpoint. Map the outcome:
   - success with change → `updated`
   - no-op (already in target status, already assigned, same due date) → `unchanged` + reason
   - AppError → `rejected` + code + message
5. Response is 200 with `summary {updated, unchanged, rejected}` and `results[]` in processing order.

### 8.12 Validation rules summary
| Field | Rule |
|---|---|
| email | Valid format, ≤ 254 characters. Trimmed and lowercased on input; the DB requires lowercase, so comparisons are case-insensitive |
| password | ≥ 8 characters (for user creation, FR-008) |
| project.key | `^[A-Z][A-Z0-9]{1,9}$` after upper-casing, unique |
| project.name | 1–100 characters after trim |
| project.description | ≤ 2000 |
| task.title | 1–200 after trim |
| task.description | ≤ 10,000 |
| task.priority | `low│medium│high│urgent` |
| task.dueDate | ISO date `YYYY-MM-DD` or null. Valid calendar date. Year 2000–2100. |
| comment.body | 1–5000 characters after trim |
| list `q` | ≤ 200 characters, trimmed, LIKE wildcards escaped |
| `pageSize` | 1–100 (default 25) |
| `sort` | Whitelist `dueDate│priority│updatedAt`, `order` = `asc│desc` |

---

## 9. Database Design

### 9.1 Entity overview
| Entity | Purpose | Key relationships |
|---|---|---|
| `users` | Accounts and role | 1–N sessions, owned projects, memberships, assignments, events |
| `sessions` | Server-side sessions (hashed token) | N–1 users |
| `projects` | Key, name, description, owner, archived state, task counter | N–1 owner; 1–N tasks; N–M users via `project_members` |
| `project_members` | Who is on which project (join table) | N–M users ↔ projects |
| `tasks` | Work items, lifecycle state, soft delete | N–1 project; N–M users via `task_assignees`; N–M tasks via `task_dependencies` |
| `task_assignees` | Assignments (join table) | N–M tasks ↔ users, **constrained to project members** |
| `task_dependencies` | "X is blocked by Y" (self-referencing join table) | N–M tasks ↔ tasks, same project |
| `task_events` | Immutable timeline, comments included | N–1 task; N–1 actor |
| `alert_dismissals` | Per-user dismissal with due-date revision | N–1 user; N–1 task |

No other tables are needed. Comments are events (a single timeline, which by itself makes them immutable). Alerts are **derived**, not stored.

### 9.2 ER diagram

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ PROJECTS : owns
    USERS ||--o{ PROJECT_MEMBERS : "belongs via"
    PROJECTS ||--o{ PROJECT_MEMBERS : has
    PROJECTS ||--o{ TASKS : contains
    TASKS ||--o{ TASK_ASSIGNEES : has
    PROJECT_MEMBERS ||--o{ TASK_ASSIGNEES : "eligible assignee"
    TASKS ||--o{ TASK_DEPENDENCIES : "is blocked by"
    TASKS ||--o{ TASK_DEPENDENCIES : blocks
    TASKS ||--o{ TASK_EVENTS : "timeline of"
    USERS ||--o{ TASK_EVENTS : "actor of"
    USERS ||--o{ ALERT_DISMISSALS : dismisses
    TASKS ||--o{ ALERT_DISMISSALS : "dismissed for"

    USERS {
        uuid id PK
        text email UK
        text name
        user_role role
        text password_hash
        timestamptz created_at
    }
    SESSIONS {
        text token_hash PK
        uuid user_id FK
        timestamptz created_at
        timestamptz expires_at
    }
    PROJECTS {
        uuid id PK
        text key UK
        text name
        text description
        uuid owner_id FK
        int next_task_number
        timestamptz archived_at
        uuid archived_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    PROJECT_MEMBERS {
        uuid project_id PK, FK
        uuid user_id PK, FK
        timestamptz added_at
        uuid added_by FK
    }
    TASKS {
        uuid id PK
        uuid project_id FK
        int number
        text title
        text description
        task_priority priority
        task_status status
        task_status blocked_from
        date due_date
        int due_date_revision
        timestamptz completed_at
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
        uuid deleted_by FK
    }
    TASK_ASSIGNEES {
        uuid task_id PK, FK
        uuid user_id PK, FK
        uuid project_id FK
        timestamptz assigned_at
        uuid assigned_by FK
    }
    TASK_DEPENDENCIES {
        uuid task_id PK, FK
        uuid blocker_task_id PK, FK
        uuid project_id FK
        timestamptz created_at
        uuid created_by FK
    }
    TASK_EVENTS {
        bigint id PK
        uuid task_id FK
        uuid actor_id FK
        task_event_type type
        text field
        jsonb old_value
        jsonb new_value
        text body
        timestamptz created_at
    }
    ALERT_DISMISSALS {
        uuid user_id PK, FK
        uuid task_id PK, FK
        int due_date_revision
        timestamptz dismissed_at
    }
```

**Cardinalities:** one-to-many: users→sessions, users→projects (owner), projects→tasks, tasks→task_events, users→task_events (actor). Many-to-many: users↔projects (`project_members`), users↔tasks (`task_assignees`), tasks↔tasks (`task_dependencies`). `alert_dismissals` is a per-(user, task) state table.

### 9.3 Reference DDL (PostgreSQL ≥ 14)

> **Implemented 2026-12-08** as `server/src/db/migrations/001_initial_schema.sql` and `002_optional_search_indexes.sql`. Those files are now authoritative. One change from the original design: **no extension is required.** The local Windows machine's Application Control policy blocks PostgreSQL extension DLLs, so `citext` was replaced by lowercase `text` with a CHECK constraint, and the `pg_trgm` search indexes moved to an optional migration that skips itself where the extension can't load (they only affect speed). See `docs/decisions.md`.

```sql
CREATE TYPE user_role       AS ENUM ('manager', 'member');
CREATE TYPE task_status     AS ENUM ('backlog', 'in_progress', 'in_review', 'blocked', 'done');
CREATE TYPE task_priority   AS ENUM ('low', 'medium', 'high', 'urgent');   -- declaration order = sort order
CREATE TYPE task_event_type AS ENUM ('created', 'field_changed', 'status_changed', 'assigned', 'unassigned',
                                     'blocker_added', 'blocker_removed', 'comment', 'deleted');

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text   NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254),
  name          text   NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  role          user_role NOT NULL DEFAULT 'member',
  password_hash text   NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,                       -- sha256(random 32-byte token); raw token only in cookie
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE projects (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key              text NOT NULL UNIQUE CHECK (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name             text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  description      text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  owner_id         uuid NOT NULL REFERENCES users(id),
  next_task_number integer NOT NULL DEFAULT 1 CHECK (next_task_number >= 1),
  archived_at      timestamptz,
  archived_by      uuid REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((archived_at IS NULL) = (archived_by IS NULL))
);

CREATE TABLE project_members (
  project_id uuid NOT NULL REFERENCES projects(id),
  user_id    uuid NOT NULL REFERENCES users(id),
  added_at   timestamptz NOT NULL DEFAULT now(),
  added_by   uuid REFERENCES users(id),           -- null for seed / owner auto-add
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX project_members_user_idx ON project_members (user_id);

CREATE TABLE tasks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        uuid NOT NULL REFERENCES projects(id),
  number            integer NOT NULL,
  title             text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  description       text NOT NULL DEFAULT '' CHECK (char_length(description) <= 10000),
  priority          task_priority NOT NULL DEFAULT 'medium',
  status            task_status   NOT NULL DEFAULT 'backlog',
  blocked_from      task_status,
  due_date          date,
  due_date_revision integer NOT NULL DEFAULT 0,
  completed_at      timestamptz,
  created_by        uuid NOT NULL REFERENCES users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  deleted_by        uuid REFERENCES users(id),
  UNIQUE (project_id, number),
  UNIQUE (project_id, id),                         -- target for composite FKs below
  CHECK ((status = 'blocked') = (blocked_from IS NOT NULL)),
  CHECK (blocked_from IS NULL OR blocked_from IN ('in_progress', 'in_review')),
  CHECK ((status = 'done') = (completed_at IS NOT NULL)),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE INDEX tasks_project_status_idx ON tasks (project_id, status)     WHERE deleted_at IS NULL;
CREATE INDEX tasks_open_due_idx       ON tasks (due_date)               WHERE deleted_at IS NULL AND status <> 'done';
CREATE INDEX tasks_updated_idx        ON tasks (updated_at DESC, id)    WHERE deleted_at IS NULL;
CREATE INDEX tasks_completed_idx      ON tasks (completed_at)           WHERE deleted_at IS NULL AND status = 'done';
-- Optional (002): created only where pg_trgm can load.
--   CREATE INDEX tasks_title_trgm_idx ON tasks USING gin (title gin_trgm_ops);
--   CREATE INDEX tasks_desc_trgm_idx  ON tasks USING gin (description gin_trgm_ops);

CREATE TABLE task_assignees (
  task_id     uuid NOT NULL,
  user_id     uuid NOT NULL,
  project_id  uuid NOT NULL,                       -- denormalised to enable the membership FK
  assigned_at timestamptz NOT NULL DEFAULT now(),
  assigned_by uuid NOT NULL REFERENCES users(id),
  PRIMARY KEY (task_id, user_id),
  FOREIGN KEY (project_id, task_id) REFERENCES tasks (project_id, id),
  FOREIGN KEY (project_id, user_id) REFERENCES project_members (project_id, user_id)  -- only members assignable
);
CREATE INDEX task_assignees_user_idx    ON task_assignees (user_id);
CREATE INDEX task_assignees_proj_user_idx ON task_assignees (project_id, user_id);

CREATE TABLE task_dependencies (
  task_id         uuid NOT NULL,                   -- the blocked task
  blocker_task_id uuid NOT NULL,                   -- the task that must be Done first
  project_id      uuid NOT NULL,                   -- denormalised to enforce same-project
  created_at      timestamptz NOT NULL DEFAULT now(),
  created_by      uuid NOT NULL REFERENCES users(id),
  PRIMARY KEY (task_id, blocker_task_id),
  FOREIGN KEY (project_id, task_id)         REFERENCES tasks (project_id, id),
  FOREIGN KEY (project_id, blocker_task_id) REFERENCES tasks (project_id, id),
  CHECK (task_id <> blocker_task_id)
);
CREATE INDEX task_dependencies_blocker_idx ON task_dependencies (blocker_task_id);

CREATE TABLE task_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,   -- total order within the timeline
  task_id    uuid NOT NULL REFERENCES tasks(id),               -- no cascade: tasks are soft-deleted
  actor_id   uuid NOT NULL REFERENCES users(id),
  type       task_event_type NOT NULL,
  field      text CHECK (field IS NULL OR field IN ('title', 'description', 'priority', 'due_date')),
  old_value  jsonb,
  new_value  jsonb,
  body       text CHECK (body IS NULL OR char_length(btrim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((type = 'comment') = (body IS NOT NULL)),
  CHECK ((type = 'field_changed') = (field IS NOT NULL))
);
CREATE INDEX task_events_task_idx ON task_events (task_id, id);

CREATE FUNCTION task_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'task_events is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER task_events_no_update_delete BEFORE UPDATE OR DELETE ON task_events
  FOR EACH ROW EXECUTE FUNCTION task_events_append_only();
CREATE TRIGGER task_events_no_truncate BEFORE TRUNCATE ON task_events
  FOR EACH STATEMENT EXECUTE FUNCTION task_events_append_only();

CREATE TABLE alert_dismissals (
  user_id           uuid NOT NULL REFERENCES users(id),
  task_id           uuid NOT NULL REFERENCES tasks(id),
  due_date_revision integer NOT NULL,
  dismissed_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, task_id)
);
```

> **Seeding consequence:** the TRUNCATE/DELETE trigger also blocks naive "wipe and reseed". The reset script must `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` and re-run migrations (dev/demo only), or drop the triggers temporarily as the owner. Write this down. It's an honest consequence of the design.

### 9.4 Where constraints live [R] (answers a `schema.md` question)
| Invariant | DB | App | Why there |
|---|---|---|---|
| Unique email (case-insensitive), unique project key, unique task number per project | ✅ | pre-check for friendly errors | Races are possible, so only the DB is authoritative |
| Only project members can be assigned | ✅ composite FK | ✅ friendly 409 | Cheap to declare, and closes the race with membership removal |
| Blockers in the same project, no self-block | ✅ composite FK + CHECK | ✅ friendly 400 | Same as above |
| `blocked_from` consistency, `completed_at` ⇔ done | ✅ CHECK | ✅ state machine | The DB catches state machine bugs |
| History is append-only | ✅ trigger | ✅ no endpoints | The brief says "cannot", so it needs a guarantee that doesn't rely on the app |
| Legal transitions, Done guard | ❌ | ✅ | Needs messages, legal alternatives and cross-row reads. Expressing it as a trigger would be opaque. |
| No dependency cycles | ❌ | ✅ (recursive CTE + project lock) | Not expressible as a constraint |
| Visibility and role authorisation | ❌ (no RLS) | ✅ policy layer | The app connects as one DB role. RLS would duplicate the policy layer and is harder to test. Noted as a trade-off. |
| Archived = read-only | ❌ | ✅ | Business rule with a user-facing message |
| Owner is a member | ❌ | ✅ | Cross-table rule, and low risk |

### 9.5 Deliberate denormalisation [R] (answers a `schema.md` question)
| Column | Derivable from | Why it's stored |
|---|---|---|
| `tasks.completed_at` | the last `status_changed→done` event | Dashboard and chart queries without scanning events |
| `tasks.blocked_from` | the last `status_changed→blocked` event | Unblocking is O(1) and enforceable by CHECK |
| `tasks.due_date_revision` | count of `field_changed(due_date)` events | Equality join for alert dismissal |
| `tasks.updated_at` | max event time | Sort index |
| `projects.next_task_number` | `max(number)+1` | Race-free allocation via row lock |
| `task_assignees.project_id`, `task_dependencies.project_id` | `tasks.project_id` | Makes the composite FKs (DB-enforced membership and same-project) possible |

### 9.6 Data lifecycle
- Users: never deleted (out of scope). FKs are RESTRICT by default, which protects history attribution.
- Projects: never hard-deleted. Archived with `archived_at`, restored by setting it to null.
- Tasks: soft-deleted. Hard deletes are blocked by the `task_events` FK.
- Assignments and dependencies: current-state tables. Rows are hard-deleted, and their history lives in `task_events`.
- Sessions: deleted on logout. Expired rows are purged opportunistically on login.
- Events: forever.

### 9.7 What breaks first at 100× (≈ 200k tasks, 2–5M events) (answers a `schema.md` question)
1. **`COUNT(*)` for `total`** on broad filters. Every list request does a full count. Mitigation: an estimated count above a threshold, or caching counts per filter for a short time.
2. **Substring search on `description`** (trigram GIN works, but the index gets large and selectivity drops for short queries). Mitigation: a minimum query length of 3, or full-text `tsvector` for descriptions.
3. **Deep OFFSET pagination.** Mitigation: keyset pagination on `(sort_key, id)`.
4. **Dashboard aggregates computed per request.** Mitigation: a materialised summary refreshed every minute.
5. **The manager visibility scope** is fine. The member scope relies on `project_members_user_idx` and stays cheap.
6. **CSV export** is capped at 10k. It would need to become an async export job.

---

## 10. API Specification

Base path `/api`. JSON in and out (except CSV). Auth is a session cookie `sid`. All endpoints except `POST /auth/login` and `GET /health` require a session (401 otherwise). Mutating requests must have `Content-Type: application/json` (CSRF defence, §12).

### 10.1 Conventions
**Error envelope**
```json
{ "error": { "code": "BLOCKERS_UNFINISHED",
             "message": "Can't complete ACME-7: it's blocked by unfinished tasks ACME-3 'Set up CI' (In Progress).",
             "details": { "blockers": [ { "id": "…", "ref": "ACME-3", "title": "Set up CI", "status": "in_progress" } ] } } }
```

| HTTP | Codes |
|---|---|
| 400 | `VALIDATION_FAILED` (details = field errors), `SELF_DEPENDENCY`, `CROSS_PROJECT_DEPENDENCY` |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN` (role), `NOT_ASSIGNED` (dismiss) |
| 404 | `NOT_FOUND` (also used for "exists but you can't see it") |
| 409 | `ILLEGAL_TRANSITION`, `NO_OP_TRANSITION`, `BLOCKERS_UNFINISHED`, `PROJECT_ARCHIVED`, `NOT_A_PROJECT_MEMBER`, `DEPENDENCY_CYCLE`, `DUPLICATE_KEY`, `OWNER_MUST_REMAIN_MEMBER`, `NOT_OVERDUE` |
| 429 | `RATE_LIMITED` (login) |
| 500 | `INTERNAL` (generic message, details only in server logs) |

**Task DTO** (used in list, detail and mutation responses)
```json
{
  "id": "6f1c…", "ref": "ACME-42", "number": 42,
  "project": { "id": "…", "key": "ACME", "name": "Acme Retainer", "archived": false },
  "title": "Migrate billing exports", "description": "…",
  "priority": "high", "status": "blocked", "blockedFrom": "in_progress",
  "dueDate": "2026-12-04", "isOverdue": true,
  "assignees": [ { "id": "…", "name": "Priya Shah" } ],
  "blockers":  [ { "id": "…", "ref": "ACME-40", "title": "Get API keys", "status": "in_review" } ],
  "blocking":  [ { "id": "…", "ref": "ACME-45", "title": "…", "status": "backlog" } ],
  "completedAt": null, "createdAt": "…", "updatedAt": "…",
  "allowedTransitions": [
    { "to": "in_progress", "action": "unblock", "label": "Unblock → In Progress", "enabled": true }
  ]
}
```
The list endpoint returns a slimmer row (no description, blockers or blocking; `blockerCount` instead) to keep pages small.

### 10.2 Auth
| Method | Route | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/auth/login` | none | `{email, password}` | 200 `{user}` + Set-Cookie | 400, 401 `INVALID_CREDENTIALS`, 429 |
| POST | `/auth/logout` | session | — | 204, cookie cleared | — |
| GET | `/auth/me` | session | — | 200 `{user:{id,email,name,role}}` | 401 |

### 10.3 Users
| Method | Route | Auth | Notes |
|---|---|---|---|
| GET | `/users` | manager | All users (for owner and member pickers). `?q=` name/email search. |
| POST | `/users` | manager | P2 (FR-008). `{email, name, role, password}` → 201. 409 on duplicate email. |

### 10.4 Projects and membership
| Method | Route | Auth | Body / Query | Success | Rules / errors |
|---|---|---|---|---|---|
| GET | `/projects` | any | `?includeArchived=bool` | 200 `{items:[{id,key,name,description,owner,archived,memberCount,openTaskCount}]}` | Visibility scoped |
| POST | `/projects` | manager | `{key,name,description,ownerId}` | 201 `{project}` | 403, 400, 409 `DUPLICATE_KEY`. Owner auto-added as member. |
| GET | `/projects/:id` | any visible | — | 200 `{project, members}` | 404 |
| PATCH | `/projects/:id` | manager | any of `{key,name,description,ownerId}` | 200 | 409 `PROJECT_ARCHIVED` (edit while archived), `DUPLICATE_KEY` |
| POST | `/projects/:id/archive` | manager | — | 200 | 409 if already archived |
| POST | `/projects/:id/restore` | manager | — | 200 | 409 if not archived |
| GET | `/projects/:id/members` | any visible | — | 200 `{items:[{id,name,email?}]}` | Email shown to managers only [R] |
| POST | `/projects/:id/members` | manager | `{userId}` | 200 `{added:boolean}` | 404 user, 409 archived |
| DELETE | `/projects/:id/members/:userId` | manager | — | 200 `{unassignedTaskCount}` | 409 `OWNER_MUST_REMAIN_MEMBER`, 409 archived |

### 10.5 Tasks
| Method | Route | Auth | Body / Query | Success | Rules / errors |
|---|---|---|---|---|---|
| GET | `/tasks` | any | see list query below | 200 `{items, total, page, pageSize}` | 400 on bad params |
| GET | `/tasks/export.csv` | any | same filters + sort (page ignored) | 200 `text/csv`, `Content-Disposition: attachment; filename="tasks-YYYYMMDD.csv"` | ≤ 10k rows |
| POST | `/projects/:projectId/tasks` | visible project | `{title, description?, priority?, dueDate?, assigneeIds?, blockerIds?}` | 201 `{task}` | 409 archived, 409 `NOT_A_PROJECT_MEMBER`, 400 cross-project. All in one transaction. |
| GET | `/tasks/:id` | visible | — | 200 `{task}` (full DTO) | 404 |
| PATCH | `/tasks/:id` | visible | any of `{title, description, priority, dueDate}` | 200 `{task}` | 400 if `status` present, 409 archived |
| DELETE | `/tasks/:id` | manager | — | 204 | 403, 404 |
| POST | `/tasks/:id/transitions` | visible | `{to: Status}` | 200 `{task}` | 409 `ILLEGAL_TRANSITION`, `NO_OP_TRANSITION`, `BLOCKERS_UNFINISHED`, `PROJECT_ARCHIVED` |
| PUT | `/tasks/:id/assignees/:userId` | visible | — | 200 `{task, changed}` | 409 `NOT_A_PROJECT_MEMBER` |
| DELETE | `/tasks/:id/assignees/:userId` | visible | — | 200 `{task, changed}` | — |
| PUT | `/tasks/:id/blockers/:blockerId` | visible | — | 200 `{task, changed}` | 400 self/cross-project, 409 cycle |
| DELETE | `/tasks/:id/blockers/:blockerId` | visible | — | 200 `{task, changed}` | — |
| GET | `/tasks/:id/timeline` | visible | — | 200 `{items:[event]}` (ascending by id) | 404 |
| POST | `/tasks/:id/comments` | visible | `{body}` | 201 `{event}` | 400, 409 archived |
| POST | `/tasks/bulk` | any | see below | 200 | 400 envelope only |

**List query parameters** (`GET /tasks`, `GET /tasks/export.csv`)
| Param | Format | Meaning |
|---|---|---|
| `q` | string | ILIKE substring over title OR description |
| `projectId` | comma-separated uuids | Restricted to visible projects. Invisible ids silently match nothing. |
| `status` | comma-separated statuses | |
| `assignee` | `me` \| `none` \| uuid | `none` = no assignees |
| `priority` | comma-separated | |
| `overdue` | `true` | Only overdue (§8.4) |
| `includeArchived` | `true` | Include archived projects |
| `sort` | `dueDate` \| `priority` \| `updatedAt` | default `updatedAt` |
| `order` | `asc` \| `desc` | defaults: dueDate asc, priority desc, updatedAt desc |
| `page`, `pageSize` | ints | defaults 1, 25. pageSize ≤ 100 |

Ordering always ends with `, t.id` for stability. `dueDate` sorts NULLs last in both directions.

**Bulk request and response**
```json
POST /api/tasks/bulk
{ "taskIds": ["…", "…", "…"],
  "action": { "type": "transition", "to": "done" } }
// other action shapes:
// { "type": "assign",   "userId": "…" }
// { "type": "unassign", "userId": "…" }
// { "type": "setDueDate", "dueDate": "2026-12-20" | null }

200
{ "summary": { "updated": 1, "unchanged": 1, "rejected": 1 },
  "results": [
    { "taskId": "…", "ref": "ACME-3", "outcome": "updated" },
    { "taskId": "…", "ref": "ACME-7", "outcome": "rejected", "code": "BLOCKERS_UNFINISHED",
      "message": "Can't complete ACME-7: it's blocked by unfinished task ACME-9 'Draft SOW' (Backlog)." },
    { "taskId": "…", "ref": "BETA-2", "outcome": "unchanged", "message": "Already Done." } ] }
```
200 is used rather than 207 because the batch request itself succeeded, and outcomes are in the body. [R]

**CSV columns:** `Ref, Project, Title, Status, Priority, Due date, Overdue, Assignees, Blocked by, Created, Updated, Completed`. Assignees are joined with `; `. Dates are ISO.

### 10.6 Dashboard and alerts
| Method | Route | Response |
|---|---|---|
| GET | `/dashboard` | `{ asOf: "2026-12-08", weekStart: "2026-12-07", headline: {open, overdue, dueThisWeek, completedThisWeek}, byStatus: [{status, count}×5], byAssignee: [{user:{id,name}|null, open, overdue}], completionsByWeek: [{weekStart, count}×8] }` |
| GET | `/alerts` | `{ items: [{task: TaskRow, daysOverdue, canDismiss}], count }` |
| GET | `/alerts/count` | `{ count }` (cheap, for the badge) |
| POST | `/alerts/:taskId/dismiss` | 200 `{dismissed:true}` · 403 `NOT_ASSIGNED` · 409 `NOT_OVERDUE` · 404 |

### 10.7 Health
`GET /health` → 200 `{ok:true, db:"up"}` or 503.

---

## 11. User Interface and Experience

### 11.1 Screens
| Screen | Route | Purpose | Key elements |
|---|---|---|---|
| Login | `/login` | Sign in | Email, password, error message, redirect back to the intended URL. A demo hint box listing the demo accounts is optional (credentials are in SUBMISSION.md anyway). |
| Dashboard (landing) | `/` | Portfolio at a glance | 4 headline tiles; status breakdown; **workload table** (person · open · overdue, bar); 8-week bar chart. Tiles and rows link to filtered task lists. |
| Tasks | `/tasks` | G6 + G7 | FilterBar (search, project, status, assignee, priority, overdue, include archived), sortable columns, pagination with "N results", row checkboxes, BulkBar, BulkResults panel, Export CSV button. |
| My tasks | `/my-tasks` | G5 | The Tasks screen with assignee=me fixed; default sort by due date ascending. |
| Projects | `/projects` | G2 | Cards or table, "Show archived" toggle, "New project" (manager), archive/restore actions (manager). |
| Project detail | `/projects/:id` | G2/G3 | Header (key, name, owner, archived banner), Tasks tab (the Tasks component locked to this project, plus "New task"), Members tab (manager: add/remove with a confirmation showing "will unassign N tasks"), Edit (manager). |
| Task detail | `/tasks/:id` (full page; a drawer is optional) | G3/G4/G5/G9 | Title, ref, project, editable fields, **StatusActions** (only legal moves), Assignees picker (project members only), "Waiting on" blockers picker (same project only) and "Blocking" list, **Timeline** with comment box at the bottom, Delete (manager, with confirmation). |
| Alerts | `/alerts` | G10 | List of overdue tasks with days overdue and assignees. "Dismiss" only on tasks I'm assigned to; others show "Assigned to X". Tabs: All / Assigned to me. |
| Users (P2) | `/users` | FR-008 | Manager-only list and create form. |

**Navigation** (left sidebar or top bar): Dashboard · My tasks · Tasks · Projects · **Alerts (badge)** · user menu (name, role chip, Sign out). Manager-only items are hidden for members. The server enforces the restrictions anyway.

### 11.2 Interaction patterns
- **Status moves** are buttons generated from `allowedTransitions` and labelled with the action ("Start", "Submit for review", "Complete", "Block", "Unblock", "Reopen"). A disabled "Complete" shows its reason ("Waiting on ACME-3, ACME-5"). Errors appear inline next to the buttons. Updates are not optimistic, because the server decides.
- **Bulk**: selecting rows reveals the BulkBar ("3 selected · Move to… · Assign… · Unassign… · Set due date… · Clear"). After a run, the **BulkResults panel** lists rejected rows with reasons, offers a "Select the 2 rejected tasks" shortcut for retrying, and refreshes the list.
- **Filters** write to the URL immediately. Search is debounced by 300 ms. Changing a filter resets to page 1.
- **Confirmations** for destructive or consequential actions: delete task, archive project, remove member (with the unassignment count).
- **Toasts** for successes. Inline field errors for validation errors (shared Zod schema on the client, server messages shown verbatim).

### 11.3 States
| State | Treatment |
|---|---|
| Loading | Skeleton rows in tables, a spinner on buttons in flight (prevents double submits) |
| Empty | Context-specific copy: "No tasks match these filters — clear filters", "You're not on any projects yet — ask a manager", "Nothing is overdue" |
| Error (network/500) | Banner with a retry button. Query data stays cached. |
| 401 | Redirect to login, preserving the return URL |
| 403/404 | A "Not found or no access" page |
| Archived | A banner on the project and task pages. Edit controls are disabled, with the reason. |
| Cold start | The first load may take up to about 60 s on the free tier. The login page shows "Waking up the server…" if `/health` takes more than 3 s. |

### 11.4 Accessibility and responsiveness
See §5. Additionally: status pill = text + colour; the timeline is a `<ol>`; the chart has a visually hidden table fallback; focus moves to the results panel after a bulk action.

---

## 12. Security and Privacy

| Threat | Safeguard |
|---|---|
| Broken access control (the biggest risk here) | A central policy layer (§8.1). Every task and project query is built from the scoped base. 404 for anything invisible. An outsider-member test runs for **every** endpoint (T-SEC). Manager checks are in services, not just routes. |
| Credential theft / weak storage | bcrypt cost 12. Generic login error. Session token is 32 random bytes, only its SHA-256 is stored. Cookie is `HttpOnly; Secure; SameSite=Lax; Path=/`. 7-day expiry. Logout deletes the row. |
| Brute force | In-memory login rate limit: 10 attempts per 15 min per (IP + email) → 429. Proportionate for a single instance. |
| CSRF | Same-origin deployment + `SameSite=Lax` + mutating routes require `Content-Type: application/json` (cross-site forms can't send it without a CORS preflight, which the server doesn't allow) + an `Origin` header check against `APP_ORIGIN` for mutating requests. |
| CORS | None configured (same origin). If the frontend is split onto another host, use a strict single-origin allowlist with credentials and `SameSite=None; Secure`, and document it (§16 R-4). |
| SQL injection | Parameterised queries only. Sort and filter fields come from a whitelist (Zod enums). LIKE wildcards are escaped. |
| XSS | React escaping. Comments and descriptions are rendered as plain text (no Markdown or HTML in v1). No `dangerouslySetInnerHTML`. |
| CSV/formula injection | Prefix any cell starting with `=`, `+`, `-`, `@`, tab or CR with `'`. |
| Secrets exposure | `DATABASE_URL` and similar only in env. `.env` is git-ignored (already covered). `.env.example` is committed. Demo passwords for *demo* accounts are recorded in SUBMISSION.md, as the brief requires. |
| Sensitive data in logs | Request body logging is disabled for `/auth/*`. Cookie and Authorization headers are redacted. |
| Abuse of bulk/export | Batch ≤ 100 ids. Export ≤ 10k rows. Authenticated only. |
| History tampering | No mutation endpoints + DB trigger (§9.3). |
| Security headers | `helmet` defaults (CSP allowing self, frame-ancestors none). |
| Error leakage | 500 → generic message. Stack traces only in server logs. |

**Data-handling rules:** collect only name, email and role. Seed data is fictional (`@example.com`). There's no analytics or third-party tracking.

---

## 13. Product Differentiation

### 13.1 What a basic implementation looks like
CRUD screens, a status dropdown with server checks, a list with filters, a dashboard with numbers, and a comments list. It works, but: the UI shows illegal options and only fails on submit; rejections are terse; numbers on the dashboard don't connect to anything; "who is overloaded" is a raw count table; and nothing explains *why* a task can't move.

### 13.2 Candidate enhancements (evaluation matrix)
| # | Feature | User benefit | Relevance to the brief | Complexity | Risk | Verdict |
|---|---|---|---|---|---|---|
| D1 | **Explainable transitions**: server-computed `allowedTransitions` with disabled-with-reason for the Done guard, and rejection messages that name blockers | Users know *why* and *what to do next* | G4 directly ("message explaining why", "only offer legal moves"); answers "why did this stall" | Low (shared module, already needed) | Low | **Recommended (core+)** |
| D2 | **Human-readable task refs** (`ACME-42`) | Easy to talk about, search, read in CSV and timelines | Uses the brief's required project key | Low (counter + display) | Low | **Recommended** |
| D3 | **URL-driven list state + dashboard drill-down** | Every number on the dashboard leads to the tasks behind it. Views can be bookmarked and shared, which covers ~80% of "saved views" for free | G6 + G8, the "straight answer to what is overdue" | Low–Med | Low | **Recommended** |
| D4 | **Workload view** in the by-assignee breakdown: open + overdue per person, people with zero shown, sorted by load | Directly answers "who is quietly buried / who has nothing this week" | Scenario's headline question, G8 | Low | Low | **Recommended** |
| D5 | **Full dependency-cycle detection** (recursive CTE + project lock) | Prevents deadlocked tasks that can never be completed | Brief's own stretch item; data integrity | Low (≈ 20 lines) | Low | **Recommended** |
| D6 | Bulk "complete together" ordering + "select rejected" retry | Bulk behaves the way users expect | G7 | Low | Low | Recommended (small) |
| S1 | Drag-and-drop board | Visual | Stretch | Med (DnD lib, illegal drop feedback) | Med | Stretch, only after D1–D6. Reuses the same transitions API. |
| S2 | Keyboard navigation (j/k, shortcuts) | Speed | Stretch | Med | Low | Stretch |
| S3 | @-mentions in comments | Notification of the right person | Stretch | Med (needs notifications to matter) | Med | Stretch |
| S4 | Saved filter views (named, stored) | Convenience | Stretch | Low–Med | Low | Stretch (D3 covers most of the value) |
| S5 | Optimistic-concurrency `expectedUpdatedAt` | Prevents silent overwrites | Data integrity | Low | Low | Stretch / P2 |
| X1 | Email digest of overdue work | Proactive | Stretch | High on free tiers (SMTP provider + scheduler on a sleeping host) | High | **Out of scope** |
| X2 | Real-time updates (WebSockets) | Liveness | Not asked | Med–High, fragile on sleeping hosts | Med | **Out of scope** |
| X3 | Time tracking, custom fields, cross-project activity feed | Breadth | Stretch | Med–High | Med | **Out of scope** for 12 h |
| X4 | AI summaries or "smart" prioritisation | Novelty | Off-purpose | High | High (and can't be explained or verified) | **Out of scope** |

### 13.3 The five strongest differentiators (D1–D5)
1. **D1 Explainable transitions.** *How:* `shared/stateMachine.js` exports `legalTargets()`. The task service adds the blocker guard and returns `allowedTransitions[{to, action, label, enabled, reason?}]`. The UI renders buttons from it. *Components:* none new. *Test:* unit tests for the table; an integration test that `allowedTransitions` for an In Review task with an unfinished blocker has `done.enabled=false` with the reason naming the blocker. *Worth it:* yes. It's the visible proof of G4's "the interface should only offer legal moves".
2. **D2 Task refs.** *How:* `projects.next_task_number` + `tasks.number`, with `ref` computed in the DTO and search matching refs (`q=ACME-42` → exact match shortcut). *Test:* concurrent creates get distinct numbers. *Worth it:* yes, about 30 minutes, and it improves every screen.
3. **D3 URL state + drill-down.** *How:* the client's `useListParams()` reads and writes `URLSearchParams`. The dashboard renders `<Link to="/tasks?overdue=true">`. *Test:* a dashboard count equals the `total` of the linked list query (an integration test with the same clock). *Worth it:* yes. It also gives a free consistency check between dashboard and list.
4. **D4 Workload view.** *How:* the §8.8 query plus a small horizontal bar per person, with an overdue segment. *Test:* seeded fixture with known counts. *Worth it:* yes. It's the scenario's stated pain.
5. **D5 Cycle detection.** *How:* §8.10. *Test:* A→B→C, then adding C blocks A → 409 with the chain. *Worth it:* yes, cheap and it protects the Done guard from deadlock.

**Scope justification:** D1–D5 add roughly 1.5 hours in total, woven into the sessions that already touch those areas (§15). None adds a dependency or infrastructure. If time is short, D3's dashboard links and D5's any-length check are the first to drop (keeping the direct 2-cycle check, which is P0).

---

## 14. Testing Strategy

### 14.1 Layers
| Layer | Tool | Focus | Target |
|---|---|---|---|
| Unit (pure) | Vitest | State machine (all 25 pairs), Clock/week bounds/overdue predicate across timezone edges, CSV escaping, Zod schemas | 100% of the transition table |
| Integration / API | Vitest + supertest + **real Postgres** (separate `DATABASE_URL_TEST`, migrations applied, tables reset per test file by recreating the schema) | Every rule in §8 through HTTP: auth, visibility, transitions + guard, assignment/membership, history, bulk, list filters, dashboard, alerts | Every P0 FR has ≥ 1 test |
| DB-level | Integration (raw SQL) | Append-only trigger, composite FKs, CHECKs | Each §9.4 DB row |
| Security | Integration | Outsider-member matrix across all endpoints; manager-only endpoints as a member; CSV injection; LIKE escaping | All endpoints |
| E2E smoke (P2) | Playwright | Login → dashboard → task detail → transition → comment → bulk → CSV download | 1 happy path |
| Manual pre-submit | Checklist | The live URL, both roles, cold start, all 10 goals | §15.7 |
| Regression | CI (GitHub Actions, optional P2) | `npm test` on push with a Postgres service container | — |

A **fixed clock** is injected in tests (e.g. Wednesday `2026-12-09`), so overdue and week logic is deterministic. Run the time tests under both `UTC` and a non-UTC `APP_TIMEZONE`, with instants near midnight and near Monday 00:00, to catch offset bugs.

### 14.2 Representative test scenarios
| Test ID | Req | Scenario | Expected result | Pri |
|---|---|---|---|---|
| T-001 | FR-001 | Login with correct credentials, mixed-case email | 200, cookie set, `/auth/me` returns the user | P0 |
| T-002 | FR-001 | Wrong password vs unknown email | Both 401 with identical body | P0 |
| T-003 | FR-002 | Use the cookie after logout | 401 | P0 |
| T-004 | FR-005 | Member calls POST /projects, archive, add member, DELETE task | 403 each, no DB change | P0 |
| T-005 | FR-006 | Member B (not on project P) GETs P, P's task, timeline, transitions it, comments, dismisses | 404 each | P0 |
| T-006 | FR-006 | Member B lists tasks / dashboard / alerts / CSV | No rows from P; counts exclude P | P0 |
| T-010 | FR-010 | Create project with key `acme` | Stored `ACME`; owner is a member | P0 |
| T-011 | FR-010 | Duplicate key (incl. archived project's key) | 409 `DUPLICATE_KEY` | P0 |
| T-012 | FR-012 | Archive, then default list/task/dashboard/alerts; then restore | Hidden; `includeArchived` shows; restore returns all tasks unchanged | P0 |
| T-013 | FR-013 | Edit or transition a task in an archived project | 409 `PROJECT_ARCHIVED` | P1 |
| T-014 | FR-015 | Remove the owner from membership | 409 `OWNER_MUST_REMAIN_MEMBER` | P1 |
| T-020 | FR-020 | Create task with assignees and blockers | 201; ref `KEY-n`; `created`, `assigned`, `blocker_added` events | P0 |
| T-021 | FR-021 | PATCH title only; PATCH with same values; PATCH with `status` | 1 event; 0 events and `updated_at` unchanged; 400 | P0 |
| T-022 | FR-022 | Manager deletes task X that blocks Y | X 404 everywhere; X's events still in DB; Y no longer blocked by X, Y has a `blocker_removed` event | P0 |
| T-023 | FR-023 | Self blocker; blocker from another project | 400 `SELF_DEPENDENCY`; 400 `CROSS_PROJECT_DEPENDENCY` | P0 |
| T-024 | FR-023 | A blocked by B, then B blocked by A; chain A←B←C then C blocked by A | 409 `DEPENDENCY_CYCLE` both | P0/P1 |
| T-025 | FR-024 | 10 concurrent creates in one project | Numbers 1..10, no duplicates | P1 |
| T-030 | FR-030 | Unit: all 25 (from, to) pairs × blocked_from variants | Exactly the legal set passes | P0 |
| T-031 | FR-034 | API: Backlog→Done | 409 `ILLEGAL_TRANSITION`, message names the allowed move | P0 |
| T-032 | FR-031 | In Review→Blocked→unblock to In Progress; then to In Review | First 409 (wrong target); second 200 | P0 |
| T-033 | FR-033 | In Review→Done with blocker In Progress; then finish blocker and retry | 409 `BLOCKERS_UNFINISHED` naming the blocker; then 200 with `completed_at` set | P0 |
| T-034 | FR-032 | Done→reopen | Status `in_progress`, `completed_at` null, excluded from completed-this-week | P0 |
| T-035 | FR-035 | GET task in In Review with unfinished blocker | `allowedTransitions` = block (enabled), done (disabled + reason) | P0 |
| T-036 | FR-030 | Transition to current status | 409 `NO_OP_TRANSITION` | P1 |
| T-040 | FR-041 | Assign a non-member (also: via raw SQL insert) | 409 via API; FK violation via SQL | P0 |
| T-041 | FR-042 | Remove member assigned to 3 tasks (one Done) | 0 assignments remain; 3 `unassigned` events with manager as actor; response count 3 | P0 |
| T-042 | FR-043 | `assignee=me` across 2 projects, one archived | Only the active project's tasks | P0 |
| T-050 | FR-051 | Search `"auth"` matches title "OAuth setup" and a description mention; search `"50%"` | Both found; `%` literal | P0 |
| T-051 | FR-052 | Combined filters status=in_progress,in_review & priority=high & overdue=true | Exactly the matching fixture rows | P0 |
| T-052 | FR-053 | Sort by dueDate asc and desc | NULL due dates last in both | P0 |
| T-053 | FR-054 | 57 matches, pageSize 25, page 3; page 9 | 7 items, total 57; empty items, total 57 | P0 |
| T-054 | FR-053 | `sort=title; DROP TABLE` | 400 | P0 |
| T-060 | FR-060/063 | Bulk Done on [legal, blocked-by-unfinished, already-done, invisible] | updated / rejected BLOCKERS_UNFINISHED / unchanged / rejected NOT_FOUND | P0 |
| T-061 | FR-063 | Bulk Done on A and its blocker B (both In Review), A listed first | Both updated (blocker-first ordering) | P1 |
| T-062 | FR-061 | Bulk assign user U to tasks in 2 projects, U a member of only one | updated / rejected `NOT_A_PROJECT_MEMBER` | P0 |
| T-063 | FR-062 | Bulk set due date where one task already has it | updated + `due_date_revision` bumped; unchanged | P0 |
| T-064 | FR-064 | Export with filters; title `=SUM(A1)` | Rows = list `total`; cell starts with `'` | P0 |
| T-070 | FR-070 | Fixture on fixed clock | Headline numbers equal expected; equal to list totals for the equivalent filters | P0 |
| T-071 | FR-073 | Completions spread across 9 weeks | 8 buckets, oldest dropped, zero-filled | P0 |
| T-072 | FR-072 | Task with 2 assignees; member with 0 open tasks | Counted for both; zero row present | P0 |
| T-080 | FR-080 | Edit priority, due date, assign, comment | Events in order with old/new and actor snapshots | P0 |
| T-081 | FR-082 | Raw SQL UPDATE / DELETE / TRUNCATE on task_events | Exception each time | P0 |
| T-082 | FR-082 | Look for any PATCH/DELETE route on comments or events | None exist (route table test) | P0 |
| T-090 | FR-090 | Overdue task visible to member; due-today task | Listed; not listed | P0 |
| T-091 | FR-092 | Dismiss as assignee; as non-assignee; on not-overdue task | 200 and count decreases; 403; 409 | P0 |
| T-092 | FR-093 | Dismiss, change due date D1→D2 (still past), dismiss again, change D2→D1 | Reappears after each change | P0 |
| T-093 | FR-092 | A dismisses; B (also assigned) still sees it | Per-user | P0 |
| T-100 | FR-100 | Run seed on an empty DB | All demo logins work; every dashboard widget non-empty | P0 |
| T-SEC | FR-006 | Outsider-member matrix: every route × project/task of another project | 404 (never 200, never 403 leaking existence) | P0 |

---

## 15. Implementation Roadmap

The total budget is about 12 hours: **6 sessions × about 2 h**. Each session ends with a deployable, committed vertical slice. Docs are updated at the end of **every** session (about 10 min), not at the end of the project.

### 15.1 Phases mapped to sessions

| Session | Phase | Objective | Tasks | Deliverable / acceptance | Risks |
|---|---|---|---|---|---|
| **S0** (≈ 20 min, start of S1) | A | Make history gradeable from minute one | `git init`; commit stubs + `docs/spec.md`; create the public GitHub repo; first `ai-prompts.md` entry (this spec prompt) | First commit pushed | — |
| **S1** (2 h) | A + B | **Walking skeleton, deployed** | npm workspaces; `shared/` with enums + state machine stub; full schema migration (§9.3); auth (login/logout/me, sessions, bcrypt, rate limit); seed demo users; Express serves the built SPA; login page + app shell; `.env.example`; **deploy to Render + Supabase now** | Live URL: log in as both roles and see an empty shell. `/health` green. | Hosting surprises (R-3, R-4). Solving them in S1 rather than S6 is the point. |
| **S2** (2 h) | C | Projects, membership, tasks CRUD, history foundation | Policy layer (`scopeTasks`); projects CRUD + archive/restore; membership add/remove (with unassign); task create/edit/delete (soft); `recordEvent`; timeline endpoint + comments; Projects, Project detail and Task detail pages; task refs (D2) | Manager creates a project, adds a member, creates a task; member sees only their project; timeline shows created/edits/comments | Visibility leaks. Write T-005/T-006 now. |
| **S3** (2 h) | C | Lifecycle, blockers, assignment | Full state machine + unit tests; transitions endpoint with guard + locks; `allowedTransitions` (D1); blockers with same-project + cycle check (D5); assign/unassign; StatusActions, AssigneePicker, BlockerPicker | T-030..T-036, T-023/024, T-040/041 pass | The most rule-dense session. Keep the UI plain. |
| **S4** (2 h) | C | Finding + bulk + CSV | List service (filters, search, sort, paginate, total); URL-state FilterBar (D3); My tasks; bulk endpoint reusing services + ordering (D6); BulkBar + BulkResults; CSV streaming | T-050..T-064 pass; list never fetches more than one page | Query builder complexity. Build the WHERE clause in one function shared by list, count and CSV. |
| **S5** (2 h) | C + D | Dashboard + alerts + real seed | Clock module; dashboard queries + page (tiles, status, workload D4, chart); drill-down links (D3); alerts list/count/dismiss + nav badge; **rich seed** (FR-100) with backdated events and completions | T-070..T-072, T-090..T-093 pass; seeded live site tells a story | Timezone off-by-one. Use the fixed-clock tests. |
| **S6** (2 h) | E + F | Harden and submit | Security matrix tests (T-SEC); fix bugs; empty/error/loading states; README run instructions; finalise all five docs; fill SUBMISSION.md (links, creds, stack, goal checklist, cold-start note); final deploy + manual checklist (§15.7) | Definition of done (§15.8) | Running out of time. Follow the cut list (§15.5). |

### 15.2 Dependency map

```mermaid
flowchart TD
    S0[git init + spec] --> SCHEMA[Schema migration]
    S0 --> SCAFFOLD[Workspace scaffold + shared/]
    SCAFFOLD --> AUTH[Auth + sessions]
    SCHEMA --> AUTH
    AUTH --> DEPLOY[First deploy]
    AUTH --> POLICY[Visibility policy layer]
    POLICY --> PROJ[Projects + membership]
    PROJ --> TASKS[Task CRUD + recordEvent]
    TASKS --> TIMELINE[Timeline + comments]
    TASKS --> SM[State machine + transitions]
    TASKS --> DEPS[Blockers + cycle check]
    DEPS --> SM
    PROJ --> ASSIGN[Assignment]
    TASKS --> ASSIGN
    TASKS --> LIST[List: search/filter/sort/paginate]
    ASSIGN --> LIST
    LIST --> CSV[CSV export]
    LIST --> BULK[Bulk actions]
    SM --> BULK
    ASSIGN --> BULK
    CLOCK[Clock / overdue module] --> LIST
    CLOCK --> DASH[Dashboard]
    CLOCK --> ALERTS[Alerts + badge]
    LIST --> DASH
    ASSIGN --> ALERTS
    TASKS --> SEED[Rich seed]
    SM --> SEED
    DASH --> FINAL[Hardening + docs + submit]
    ALERTS --> FINAL
    BULK --> FINAL
    CSV --> FINAL
    SEED --> FINAL
```

### 15.3 Must come first
1. `git init` + first commit (history is graded).
2. The schema migration, **including** `task_events` and its trigger. History must be written from the first mutation onward, not retrofitted.
3. Auth + the visibility policy layer. Everything else depends on "who is asking".
4. A first deploy, to flush out hosting problems early.

### 15.4 Can proceed independently
- `shared/stateMachine.js` + its unit tests (pure, no dependencies). This could even be done in S1 if there's slack.
- `domain/clock.js` + week/overdue tests.
- `domain/csv.js` escaping.
- UI shell, nav and layout components.
- Seed data generator (it can grow over sessions).

### 15.5 Cut list (if behind, cut in this order; never cut a P0 server rule)
1. Playwright E2E, CI workflow.
2. FR-008 user creation UI.
3. D3 dashboard drill-down links (keep URL state if already done).
4. D6 bulk blocker-first ordering (document the limitation).
5. D5 any-length cycles → keep only self + direct 2-cycle (P0).
6. Visual polish of the chart (a plain table of 8 numbers still satisfies "charts" only weakly. Keep a minimal bar chart.)

Record whatever is cut in `plan.md` ("what you cut").

### 15.6 Documentation cadence (binding deliverables)
| File | Update when | Content source in this spec |
|---|---|---|
| `docs/ai-prompts.md` | **After every AI-assisted step**, including this spec prompt as entry #1 | — (must be real prompts) |
| `docs/decisions.md` | When a decision is made. Candidates: soft delete vs hard delete (§8.6), single-origin hosting vs split (§7.1), app-level events vs DB triggers (§8.6), revision counter for alerts (§8.5), trigram ILIKE vs full-text (§4.6/§9.7), composite FKs for membership (§9.4), reopen target (§8.3), Done guard at transition time only (§8.3), `completed_at` vs event counting (§8.4), session cookies vs JWT (§7.1). **The "later reversed" entry must be genuine. Don't invent one.** | §7, §8, §9 |
| `docs/schema.md` | End of S1, revised when the schema changes | §9.1–9.7 |
| `docs/architecture.md` | End of S2, final in S6 | §7, §7.5 request path, §2.3/§7.2 "not built" |
| `docs/plan.md` | End of every session: planned vs actual time, order, cuts | §15 |
| `SUBMISSION.md` | S6 (stack table early) | §7.1, §15.7 |

### 15.7 Pre-submission checklist (manual, on the live URL)
- [ ] Cold-start the live URL. Note the wake time in SUBMISSION.md.
- [ ] Log in as manager and as member (credentials exactly as in SUBMISSION.md).
- [ ] Walk journeys J1–J9 (§3.2) with seeded data.
- [ ] As member, try a manager action via the browser devtools/API → 403.
- [ ] Try Backlog→Done via API → 409 with message.
- [ ] Bulk with a mixed selection → per-task results.
- [ ] Export CSV → opens in a spreadsheet, row count matches the list total.
- [ ] Dismiss an alert → badge decrements. Change the due date → it returns.
- [ ] `git log` shows incremental history. No secrets in the repo (`git grep -i password` reviewed).
- [ ] All five docs filled in. The SUBMISSION goal checklist is honest about anything partial.

### 15.8 Definition of done (whole project)
1. All P0 FRs are implemented, enforced on the server and covered by passing tests (§14 P0 rows).
2. A live URL on free tiers, seeded, with both roles' credentials in SUBMISSION.md and a cold-start note.
3. A public GitHub repo with incremental commits across sessions.
4. The five `docs/` files and SUBMISSION.md are complete and consistent with the code as built (including where it diverged from this spec).
5. The developer can explain every module, especially the state machine, the visibility layer, the transaction/event pattern and the alert revision logic, without looking anything up.

### 15.9 Critical milestones
| Milestone | End of | Evidence |
|---|---|---|
| M1 Deployed skeleton with auth | S1 | Live login for both roles |
| M2 Rules engine complete | S3 | Transition, guard and membership tests green |
| M3 All 10 goals functional locally | S5 | Journeys J1–J9 pass locally |
| M4 Submitted | S6 | §15.8 satisfied |

---

## 16. Risks and Mitigation

| ID | Risk | Type | Likelihood / impact | Mitigation |
|---|---|---|---|---|
| R-1 | 12 h isn't enough for 10 goals + docs | Product | High / High | Vertical slices; the cut list (§15.5); differentiators woven into existing work; "8 goals well > 10 badly" |
| R-2 | Visibility leak (a member sees another project's task through an edge route like CSV, bulk or alerts) | Technical/security | Med / High | One scoped base query; T-SEC matrix over every route |
| R-3 | Supabase connection quirks from Render. Direct DB hosts may be IPv6-only, and transaction-mode poolers break prepared statements. **Verify at deploy time.** | Operational | Med / High | Deploy in S1. Use the Supabase *session* pooler connection string (or Neon). Disable prepared statements if using a transaction pooler. |
| R-4 | Cross-site cookies if the SPA and API are on different hosts (e.g. Vercel + Render) | Technical | Med / High | Serve the SPA from the API service (same origin). If split anyway: `SameSite=None; Secure`, CORS allowlist, test in Safari. |
| R-5 | Free-tier sleep makes the reviewer think the app is broken. Free DB projects may also pause after inactivity. **Verify the current free-tier policies.** | Operational | High / Med | Note in SUBMISSION.md; "Waking up…" UI; visit the site the day you submit |
| R-6 | Timezone off-by-one in overdue and week counts | Technical | Med / Med | Single Clock module, dates passed as parameters, fixed-clock tests around midnight and Monday boundaries |
| R-7 | Soft-deleted tasks leaking into counts or blocking Done | Technical | Med / Med | `deleted_at IS NULL` in the scoped base query; delete removes dependency edges; T-022 |
| R-8 | History written inconsistently (a change without an event) | Technical | Med / High | `recordEvent` in the same transaction; every mutating service has an event assertion in tests |
| R-9 | Append-only trigger blocks reseeding the demo DB | Operational | High / Low | Reset = drop and recreate schema (documented in README) |
| R-10 | Generated code the developer can't explain (the brief's most common failure) | Product | Med / Critical | Small commits; read every generated diff; log real prompts and corrections; prefer simple SQL over clever abstractions |
| R-11 | A fabricated "reversed decision" or retrospective docs | Product | Med / High | Update docs every session; only log reversals that actually happened |
| R-12 | Bulk partially applied with confusing UX | Product | Low / Med | Per-task results panel; "select rejected" retry |
| R-13 | The brief's ambiguous points interpreted differently from the assessor's expectations (e.g. reopen target, alert scope) | Product | Med / Med | Pick, explain in `decisions.md`, and keep the code easy to change (transition table is data) |

---

## 17. Assumptions and Open Questions

### 17.1 Confirmed (from the brief)
All of §2.1, §2.2, §2.4 and the [C] rows in §4.

### 17.2 Inferred / assumed (reasonable, not stated)
| # | Assumption | Basis |
|---|---|---|
| A-1 | Managers see all projects, including ones they aren't a member of | "see the whole portfolio at a glance" |
| A-2 | Members can create, edit, transition and assign tasks in their own projects | "staff … move it forward". Only delete is listed as manager-only for tasks. |
| A-3 | Alert dismissal is per user | "A person can dismiss an alert" |
| A-4 | CSV exports all matching rows, not just the visible page | "the currently filtered list" |
| A-5 | Due dates are calendar dates, without a time component | "due date", "due this week" |
| A-6 | A Blocked task counts as open and can be overdue | "not finished" |
| A-7 | New tasks start in Backlog | The lifecycle starts at Backlog |
| A-8 | Removal unassigns from Done tasks too | "unassigns them from that project's tasks" (no exception stated) |
| A-9 | No public sign-up is needed | Internal tool; demo credentials are provided |

### 17.3 Open questions (defaults proposed; each should be settled and logged)
| ID | Question | Why it matters | Proposed default |
|---|---|---|---|
| **Q-1** | ~~Which stack is the developer genuinely fastest in?~~ | The brief explicitly says to use your fastest stack. A mismatch costs hours. | **Resolved 2026-12-08: JavaScript** (§7.1). |
| **Q-2** | Where does **reopen** go: In Progress or Backlog? | Changes the transition table and the "completed" semantics | **In Progress** (reopening implies someone is acting on it). It's one line in the table. |
| **Q-3** | Should In Review → In Progress ("changes requested") be allowed? | It's a very common need, but the brief says "any other jump must be rejected" | **Not allowed** (literal reading). There's no workaround inside the lifecycle, since Block → Unblock returns to In Review. Record it as a known limitation in decisions.md. Adding it later is one row in the transition table. |
| **Q-4** | Do members' alerts show all overdue tasks in their projects, or only ones assigned to them? | Badge count semantics | **All visible**, with an "Assigned to me" tab. The brief's "dismiss … for a task they are assigned to" implies non-assigned alerts are visible. |
| **Q-5** | How are users created beyond the seed? | Reviewers may want to create accounts | Seed only (P0). Manager "Add user" form as P2. |
| **Q-6** | Can members edit tasks they aren't assigned to? | Permission matrix | **Yes**, within their projects (team tool norm). History records who did it. |
| **Q-7** | Which timezone defines "today" and "this week"? | Overdue and week counts | `APP_TIMEZONE` env var. Set it to the company's zone in deployment. |
| **Q-8** | Are archived projects read-only? | Behaviour of all mutations | **Yes** (FR-013) |
| **Q-9** | What exactly is a bulk "assignee change": add, remove or replace? | API shape | **Add one or remove one.** "Replace all" is deferred. |

---

## 18. Requirement Traceability Matrix

Implementation areas use the proposed layout (§7.4). `S` = `server/src`, `C` = `client/src`, `Sh` = `shared/src`.

| Req | Source | Architectural component | Implementation area | Tests |
|---|---|---|---|---|
| FR-001–003 | G1 | Auth middleware, sessions | `S/auth/*`, `S/routes/auth.js`, `C/pages/Login` | T-001–T-003 |
| FR-004–005 | G1, G2 | Policies, services | `S/policies/access.js`, each manager-only service | T-004 |
| FR-006 | G1 | Policy layer (scoped base query) | `S/policies/access.js`, `S/services/listing.js` | T-005, T-006, T-SEC |
| FR-007, FR-100 | Hosting reqs | Seed | `server/seed/seed.js` | T-100 |
| FR-008 | R / Q-5 | Users service | `S/routes/users.js`, `C/pages/Users` | — (P2) |
| FR-010–012, 014 | G2 | Projects service | `S/services/projects.js`, `C/pages/Projects*` | T-010–T-012 |
| FR-013 | R / Q-8 | Services (archived guard) | `S/services/*` via `assertProjectActive` | T-013 |
| FR-015–016 | G1, G5 / R | Members service | `S/services/members.js` | T-014, T-041 |
| FR-020–022 | G3 | Tasks service, event writer | `S/services/tasks.js`, `S/services/timeline.js` | T-020–T-022 |
| FR-023 | G3 / stretch | Dependencies service, recursive CTE | `S/services/dependencies.js` | T-023, T-024 |
| FR-024 | R (D2) | Project counter | `S/services/tasks.js` | T-025 |
| FR-030–034 | G4 | Shared state machine + transitions service | `Sh/stateMachine.js`, `S/services/transitions.js` | T-030–T-034, T-036 |
| FR-035 | G4 (D1) | DTO builder + StatusActions | `S/services/tasks.js` (allowedTransitions), `C/components/StatusActions` | T-035 |
| FR-040–042 | G5 | Assignments + members services, composite FK | `S/services/assignments.js`, `members.js`, migration | T-040, T-041 |
| FR-043 | G5 | Listing service | `C/pages/MyTasks` | T-042 |
| FR-050–054 | G6 | Listing service (one WHERE builder) | `S/services/listing.js`, `C/components/FilterBar, TaskTable` | T-050–T-054 |
| FR-055 | R (D3) | Client URL state | `C/hooks/useListParams` | (covered by T-070 consistency) |
| FR-060–063 | G7 | Bulk service (reuses single-task services) | `S/services/bulk.js`, `C/components/BulkBar, BulkResults` | T-060–T-063 |
| FR-064 | G7 | Listing service + CSV domain | `S/services/listing.js`, `S/domain/csv.js` | T-064 |
| FR-070–073 | G8 | Dashboard service + Clock | `S/services/dashboard.js`, `S/domain/clock.js`, `C/pages/Dashboard` | T-070–T-072 |
| FR-074 | R (D3) | Dashboard links | `C/pages/Dashboard` | T-070 |
| FR-080–083 | G9 | Event writer, append-only trigger | `S/services/timeline.js`, migration trigger, `C/components/Timeline` | T-080–T-082 |
| FR-090–093 | G10 | Alerts service, `due_date_revision` | `S/services/alerts.js`, `C/components/AppShell (badge)`, `C/pages/Alerts` | T-090–T-093 |
| FR-101–103 | Hosting / R | Deployment config, health route | `S/routes/health.js`, Render config, `.env.example` | §15.7 checklist |
| FR-102 | "What you must commit" | — | `docs/*` | §15.6 cadence |

---

## Appendix A — Consistency check against existing documents

| Document | Status | Finding | Action after spec approval |
|---|---|---|---|
| `README.md` (brief) | Binding | Fully reflected. Interpretations of ambiguous points are tagged [I]/[R]/[Q], not silent. One internal tension: **task deletion vs "nothing in the timeline can be deleted"**, resolved by soft delete (§8.6). The brief suggests a three-host split (Supabase/Render/Vercel) and says explicitly that it's optional. §7.1 recommends same-origin hosting, with reasons. | Optionally add a "Running locally" section once code exists (README is the brief. Consider leaving it untouched and putting run instructions elsewhere, e.g. `docs/architecture.md` or a short `RUNNING.md`). |
| `SUBMISSION.md` | Template | Not contradicted. Its goal checklist rows are unnamed. Use the G1–G10 names from §2.1. The stack table maps to §7.1. Cold-start note: §16 R-5. | Fill in during S6 (stack table earlier). |
| `docs/architecture.md` | Empty template | Its four questions map to §7.2 (pieces), §7.1/§7.2 (where each runs), §7.5 (request path), §2.3 + §7.2 (not built). | Write in your own words at the end of S2 and S6. The template says "in your own words", so don't paste the spec. |
| `docs/schema.md` | Empty template | Its five questions map to §9.3 (columns/types), §9.2 (1-N vs N-M), §9.4 (DB vs app), §9.5 (denormalised), §9.7 (100×). | Write after S1, revise as the schema changes. |
| `docs/plan.md` | Empty template | Asks for estimate vs actual and cuts, which only exist once work happens. §15 is the *plan*, so record the actuals against it. | Update at the end of every session. |
| `docs/decisions.md` | Empty template | Needs ≥ 5 decisions and ≥ 1 genuinely reversed. §15.6 lists candidates. **Don't fabricate the reversal.** | Add entries as decisions are made. |
| `docs/ai-prompts.md` | Empty template | Must hold the real prompts in order, including failures. The prompt that produced this spec is entry #1. | Add the spec prompt now, then continuously. |
| `.gitignore` | Generic | Adequate (`node_modules`, `dist`, `.env*`). Could add `coverage/` and `playwright-report/` later. | Minor, in S1. |
| Git | **Missing** | The directory isn't a git repository, so history can't start until `git init`. | First action of S0. |

**No contradictions with the existing documents were introduced.** All decisions in this spec are proposals to be confirmed and then recorded in `docs/decisions.md`.
