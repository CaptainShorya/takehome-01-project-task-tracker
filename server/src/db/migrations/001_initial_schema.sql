-- Initial schema. Design notes: docs/spec.md §9 (and docs/schema.md).
-- Rules that the database itself guarantees are commented inline; rules that need messages
-- or cross-row logic (legal transitions, cycles, visibility) live in application code.

-- No extensions are required here (some machines block PostgreSQL extension DLLs; see
-- docs/decisions.md). Optional search indexes that need pg_trgm live in 002.

CREATE TYPE user_role       AS ENUM ('manager', 'member');
CREATE TYPE task_status     AS ENUM ('backlog', 'in_progress', 'in_review', 'blocked', 'done');
CREATE TYPE task_priority   AS ENUM ('low', 'medium', 'high', 'urgent');  -- declaration order = sort order
CREATE TYPE task_event_type AS ENUM ('created', 'field_changed', 'status_changed', 'assigned', 'unassigned',
                                     'blocker_added', 'blocker_removed', 'comment', 'deleted');

-- ---------------------------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------------------------

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Stored lowercase (the app lowercases input), so UNIQUE is effectively case-insensitive.
  email         text   NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254),
  name          text   NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  role          user_role NOT NULL DEFAULT 'member',
  password_hash text   NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Server-side sessions. Only a SHA-256 hash of the token is stored; the raw token lives only in
-- the user's httpOnly cookie, so a database leak does not hand out working sessions.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- ---------------------------------------------------------------------------------------------
-- Projects and membership
-- ---------------------------------------------------------------------------------------------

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
  added_by   uuid REFERENCES users(id),  -- null for seed data and the owner's automatic membership
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX project_members_user_idx ON project_members (user_id);

-- ---------------------------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------------------------

CREATE TABLE tasks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        uuid NOT NULL REFERENCES projects(id),
  number            integer NOT NULL,                 -- shown as KEY-number, e.g. ACME-42
  title             text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  description       text NOT NULL DEFAULT '' CHECK (char_length(description) <= 10000),
  priority          task_priority NOT NULL DEFAULT 'medium',
  status            task_status   NOT NULL DEFAULT 'backlog',
  blocked_from      task_status,                      -- where "unblock" returns to
  due_date          date,
  due_date_revision integer NOT NULL DEFAULT 0,       -- +1 on every due date change (alerts)
  completed_at      timestamptz,
  created_by        uuid NOT NULL REFERENCES users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,                      -- soft delete keeps the history
  deleted_by        uuid REFERENCES users(id),
  UNIQUE (project_id, number),
  UNIQUE (project_id, id),                            -- target of the composite FKs below
  -- A task is Blocked exactly when it remembers where it was blocked from.
  CHECK ((status = 'blocked') = (blocked_from IS NOT NULL)),
  CHECK (blocked_from IS NULL OR blocked_from IN ('in_progress', 'in_review')),
  -- A task is Done exactly when it has a completion time.
  CHECK ((status = 'done') = (completed_at IS NOT NULL)),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE INDEX tasks_project_status_idx ON tasks (project_id, status)  WHERE deleted_at IS NULL;
CREATE INDEX tasks_open_due_idx       ON tasks (due_date)            WHERE deleted_at IS NULL AND status <> 'done';
CREATE INDEX tasks_updated_idx        ON tasks (updated_at DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX tasks_completed_idx      ON tasks (completed_at)        WHERE deleted_at IS NULL AND status = 'done';

-- Assignments. project_id is copied from the task so that the second foreign key can require
-- the assignee to be a member of that project: the database itself refuses a non-member.
CREATE TABLE task_assignees (
  task_id     uuid NOT NULL,
  user_id     uuid NOT NULL,
  project_id  uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  assigned_by uuid NOT NULL REFERENCES users(id),
  PRIMARY KEY (task_id, user_id),
  FOREIGN KEY (project_id, task_id) REFERENCES tasks (project_id, id),
  FOREIGN KEY (project_id, user_id) REFERENCES project_members (project_id, user_id)
);
CREATE INDEX task_assignees_user_idx      ON task_assignees (user_id);
CREATE INDEX task_assignees_proj_user_idx ON task_assignees (project_id, user_id);

-- "task_id is blocked by blocker_task_id". Both foreign keys use the same project_id, so a
-- blocker from another project is impossible.
CREATE TABLE task_dependencies (
  task_id         uuid NOT NULL,
  blocker_task_id uuid NOT NULL,
  project_id      uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  created_by      uuid NOT NULL REFERENCES users(id),
  PRIMARY KEY (task_id, blocker_task_id),
  FOREIGN KEY (project_id, task_id)         REFERENCES tasks (project_id, id),
  FOREIGN KEY (project_id, blocker_task_id) REFERENCES tasks (project_id, id),
  CHECK (task_id <> blocker_task_id)
);
CREATE INDEX task_dependencies_blocker_idx ON task_dependencies (blocker_task_id);

-- ---------------------------------------------------------------------------------------------
-- History (append-only) and alert dismissals
-- ---------------------------------------------------------------------------------------------

CREATE TABLE task_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- gives a total order per timeline
  task_id    uuid NOT NULL REFERENCES tasks(id),              -- no cascade: tasks are soft-deleted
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

-- Nothing in the timeline can be edited or deleted, by anyone, through any code path.
CREATE FUNCTION task_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'task_events is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END $$;

CREATE TRIGGER task_events_no_update_delete
  BEFORE UPDATE OR DELETE ON task_events
  FOR EACH ROW EXECUTE FUNCTION task_events_append_only();

-- Row triggers do not fire on TRUNCATE, so block it separately.
CREATE TRIGGER task_events_no_truncate
  BEFORE TRUNCATE ON task_events
  FOR EACH STATEMENT EXECUTE FUNCTION task_events_append_only();

-- A dismissal hides the alert only while the task's due_date_revision still matches.
CREATE TABLE alert_dismissals (
  user_id           uuid NOT NULL REFERENCES users(id),
  task_id           uuid NOT NULL REFERENCES tasks(id),
  due_date_revision integer NOT NULL,
  dismissed_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, task_id)
);
