# Running locally

`README.md` is the assignment brief, so local setup lives here.

## Requirements

- Node.js 20.19 or newer
- PostgreSQL 14 or newer (no extensions required)

## First-time setup

```bash
npm install
cp server/.env.example server/.env   # then edit DATABASE_URL and DATABASE_URL_TEST
npm run db:create                    # creates the two databases if your DB user is allowed to
npm run db:migrate                   # applies server/src/db/migrations/*.sql
npm run db:seed                      # demo users (credentials: server/seed/seed.js)
```

## Develop

Run each of these in its own terminal:

```bash
npm run dev:server   # API on http://localhost:3000, restarts on file changes
npm run dev:client   # React app on http://localhost:5173 (forwards /api to :3000)
```

Open http://localhost:5173.

## Production-style run

```bash
npm run build        # builds the React app into client/dist
npm start            # Express serves the API and client/dist on http://localhost:3000
```

## Tests

```bash
npm test
```

The tests use the database in `DATABASE_URL_TEST`. **Its schema is dropped and recreated on every run**, so it must be a separate database whose name ends in `_test`. The test setup refuses to run otherwise.

## Resetting the demo database

History rows can't be deleted, not even with `TRUNCATE` (a trigger blocks it). To start the dev database from scratch, drop and recreate the schema:

```sql
DROP SCHEMA public CASCADE; CREATE SCHEMA public;
```

Then run `npm run db:migrate` and `npm run db:seed` again.

## Deployment (Render + Supabase)

Live: https://task-tracker-wv5q.onrender.com

- **Database:** Supabase project, connected with the **Session pooler** string (the direct string is IPv6-only and Render's free tier can't reach it). Set it as `DATABASE_URL` in Render, with `DATABASE_SSL=true`.
- **Web service:** Render free tier, connected to this repo.
  - Build: `npm install --include=dev && npm run build`
  - Start: `npm run db:migrate && npm run db:seed && npm run start`
  - Env: `NODE_ENV=production`, `NODE_VERSION=22`, `APP_TIMEZONE=UTC`
- Pushing to `main` redeploys automatically.
- The free instance sleeps when idle; the first request afterwards takes about 50 seconds.
