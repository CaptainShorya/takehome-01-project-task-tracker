# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.

## Decision 1: JavaScript instead of TypeScript

- **Chose:** JavaScript (ES modules) on both the server (Node + Express) and the client (React + Vite), with `pg` and hand-written SQL for the database.
- **Rejected:** TypeScript, which the first draft of the spec recommended, and an ORM such as Drizzle or Prisma.
- **Why:** I know JavaScript and haven't used TypeScript. The brief says to use the stack I'm fastest in, and that time spent learning a new tool shows. More importantly, I have to be able to explain every line. TypeScript's main benefit is catching type mistakes at compile time. I'm getting most of that safety a different way: Zod validates every request at runtime, and the state-machine rules sit in one shared file that both the UI and the server import. Without TypeScript, an ORM loses its main benefit (typed queries), so I'm writing plain SQL. That also makes the locking and history queries easier to read and explain.

## Decision 2: Server-side sessions in a cookie instead of JWTs

- **Chose:** A random 256-bit token in an `httpOnly`, `SameSite=Lax` cookie, with only its SHA-256 hash stored in a `sessions` table. Every request looks the session up (`server/src/auth/sessions.js`).
- **Rejected:** JWTs, stored either in `localStorage` or in a cookie.
- **Why:** Logout has to really end a session. With a database row, deleting it makes the cookie useless immediately (test T-003 replays an old cookie after logout and gets 401). A JWT stays valid until it expires unless I build a blocklist, which is a session table again. Keeping the token out of JavaScript (`httpOnly`) means an XSS bug can't steal it, which `localStorage` can't offer. The cost is one indexed lookup per request, which doesn't matter at this scale. Because the browser app and the API are served from the same origin, the cookie works with no CORS setup.

## Decision 3: Case-insensitive emails with `citext`

- **Chose (originally):** PostgreSQL's `citext` type for `users.email`, so `Bob@x.com` and `bob@x.com` count as the same address. Also the `pg_trgm` extension, for indexes that speed up text search.
- **Rejected:** Plain `text` plus lowercasing in the app.
- **Why:** It's one column type and the database handles all comparisons. Nothing in the app has to remember to lowercase.
- **Later reversed:** The first migration failed on my machine with *"An Application Control policy has blocked this file"* for `citext.dll`, and `pg_trgm.dll` was blocked the same way. Windows Smart App Control blocks unsigned extension DLLs, and switching off a Windows security feature to make a dev database work isn't reasonable. So emails are now plain `text` with `CHECK (email = lower(btrim(email)))`. The login schema already trims and lowercases input, and the CHECK guarantees nothing else can insert a mixed-case email, so `UNIQUE` stays effectively case-insensitive. A test covers this. The search indexes moved to `002_optional_search_indexes.sql`, which creates them where `pg_trgm` loads (Supabase) and skips them with a notice where it doesn't. They only affect speed, never results. In hindsight the new design is better anyway: the schema no longer depends on any extension.

## Decision 4

- **Chose:**
- **Rejected:**
- **Why:**

## Decision 5

- **Chose:**
- **Rejected:**
- **Why:**
