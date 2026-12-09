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
