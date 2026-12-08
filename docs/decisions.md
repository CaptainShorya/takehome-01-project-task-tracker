# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.

## Decision 1: JavaScript instead of TypeScript

- **Chose:** JavaScript (ES modules) on both the server (Node + Express) and the client (React + Vite), with `pg` and hand-written SQL for the database.
- **Rejected:** TypeScript, which the first draft of the spec recommended, and an ORM such as Drizzle or Prisma.
- **Why:** I know JavaScript and haven't used TypeScript. The brief says to use the stack I'm fastest in, and that time spent learning a new tool shows. More importantly, I have to be able to explain every line. TypeScript's main benefit is catching type mistakes at compile time. I'm getting most of that safety a different way: Zod validates every request at runtime, and the state-machine rules sit in one shared file that both the UI and the server import. Without TypeScript, an ORM loses its main benefit (typed queries), so I'm writing plain SQL. That also makes the locking and history queries easier to read and explain.

## Decision 2

- **Chose:**
- **Rejected:**
- **Why:**

## Decision 3

- **Chose:**
- **Rejected:**
- **Why:**

## Decision 4

- **Chose:**
- **Rejected:**
- **Why:**

## Decision 5

- **Chose:**
- **Rejected:**
- **Why:**
