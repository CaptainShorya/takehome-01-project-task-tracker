// Demo data. Safe to run repeatedly (the deploy runs it every time):
//   - users are matched by email and updated in place;
//   - projects, tasks and history are created once. If the first demo project (ATLAS) already
//     exists, they are left alone, so nobody's edits are overwritten.
// Dates are relative to the day the seed first runs, so the dashboard has overdue tasks, tasks due
// this week and completions spread over the last 8 weeks. A fixed random seed keeps the data the same each time.
//
// Usage: npm run db:seed
//
// These accounts are for the public demo only, and the brief requires their credentials to be
// published in SUBMISSION.md. They are not secrets, and must never be reused anywhere real.
import { hashPassword } from '../src/auth/password.js';
import { randomUUID } from 'node:crypto';
import { addDays, weekInfo } from '../src/clock.js';
import { pool } from '../src/db/pool.js';

export const DEMO_PASSWORD = 'TaskDemo#2026';

export const DEMO_USERS = [
  { email: 'manager@example.com', name: 'Maya Okafor', role: 'manager' },
  { email: 'leo@example.com', name: 'Leo Fernandes', role: 'manager' },
  { email: 'member@example.com', name: 'Priya Shah', role: 'member' },
  { email: 'daniel@example.com', name: 'Daniel Kim', role: 'member' },
  { email: 'amara@example.com', name: 'Amara Nwosu', role: 'member' },
  { email: 'tomas@example.com', name: 'Tomás Silva', role: 'member' },
  { email: 'hannah@example.com', name: 'Hannah Weber', role: 'member' },
];

async function seedUsers() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  for (const user of DEMO_USERS) {
    await pool.query(
      `INSERT INTO users (email, name, role, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, role = EXCLUDED.role, password_hash = EXCLUDED.password_hash`,
      [user.email, user.name, user.role, passwordHash],
    );
  }
  console.log(`seeded ${DEMO_USERS.length} demo users`);
}

// ---- Demo projects and tasks ----

// 15 task titles per project, separated by "|". The status pattern below decides how each one ends up.
const PROJECTS = [
  { key: 'ATLAS', name: 'Atlas Website Relaunch', owner: 'manager', members: ['manager', 'member', 'daniel', 'amara', 'hannah'],
    titles: 'Audit current site pages|Write new homepage copy|Design the pricing page|Set up the staging site|Migrate the blog posts|Add cookie consent banner|Fix mobile navigation|Compress hero images|Redirect old URLs|Add sitemap and robots.txt|Run accessibility review|Connect contact form to CRM|Load test the checkout page|Write launch announcement|Plan post-launch monitoring' },
  { key: 'MOBI', name: 'Mobile App v2', owner: 'leo', members: ['leo', 'member', 'tomas', 'daniel', 'amara'],
    titles: 'Redesign onboarding flow|Add dark mode|Fix crash on photo upload|Offline mode for task lists|Push notification settings|Upgrade to the latest SDK|Biometric login|Improve app start time|Add in-app feedback form|Localise into Spanish|Write app store listing|Beta test with 20 users|Fix tablet layout|Add widget for today view|Prepare release notes' },
  { key: 'PAY', name: 'Payments Migration', owner: 'manager', members: ['manager', 'leo', 'daniel', 'tomas', 'hannah'],
    titles: 'Map old payment fields|Choose the new provider|Build refund endpoint|Sandbox integration tests|Handle failed card retries|Write the data migration script|Reconcile test transactions|Update invoice templates|Add fraud rule checks|Document the webhook events|Train support on new flow|Set up payment alerts|Dry-run migration on a copy|Plan the cut-over weekend|Switch off the old provider' },
  { key: 'HIRE', name: 'Hiring Pipeline', owner: 'leo', members: ['leo', 'member', 'hannah', 'amara'],
    titles: 'Write the engineer job post|Screen 30 applications|Schedule first interviews|Prepare interview scorecard|Run two technical interviews|Check references|Draft offer letter|Update careers page|Send rejection emails|Plan onboarding week one|Order laptops|Set up accounts for new hires|Collect interviewer feedback|Review salary bands|Plan a referral bonus' },
  { key: 'DATA', name: 'Analytics Warehouse', owner: 'manager', members: ['manager', 'daniel', 'tomas', 'member'],
    titles: 'List the key business metrics|Create the warehouse schema|Load last year of orders|Build the daily sync job|Add data quality checks|Define customer lifetime value|Build the sales dashboard|Document table meanings|Set up access roles|Fix duplicate customers|Add cost tracking|Backfill missing regions|Schedule weekly report email|Review query costs|Archive old raw files' },
  { key: 'SUP', name: 'Support Playbook', owner: 'leo', members: ['leo', 'amara', 'hannah', 'member', 'tomas'],
    titles: 'Collect the top 20 questions|Write refund policy answers|Create the escalation guide|Set response time targets|Record training videos|Tag tickets by topic|Review last month of tickets|Write angry-customer guide|Set up the help centre|Add chat hours to website|Define priority levels|Create macro replies|Run a role-play session|Measure satisfaction scores|Update the playbook quarterly' },
  { key: 'BRAND', name: 'Brand Refresh', owner: 'manager', members: ['manager', 'hannah', 'amara'],
    titles: 'Interview five customers|Pick the colour palette|Choose new typefaces|Design the logo options|Write the brand voice guide|Update social media banners|Refresh email signatures|Design slide template|Update the favicon|Order new business cards|Review with leadership|Create brand asset folder|Update product screenshots|Announce the new look|Collect feedback after launch' },
  { key: 'LEGACY', name: 'Legacy CRM Sunset', owner: 'leo', archived: true, members: ['leo', 'manager', 'daniel', 'tomas'],
    titles: 'Export all contacts|Clean duplicate accounts|Map fields to the new CRM|Import contacts to the new CRM|Check notes were kept|Retrain the sales team|Turn off email sync|Archive the old database|Cancel the licence|Write the lessons learned|Redirect the old login page|Delete test records|Confirm backups restore|Close out the vendor contract|Hold project retrospective' },
];

// How the 15 tasks of every project end up (the first 11 are shuffled per project). Tasks 11 and 12
// are Blocked: 11 waits on 12, 12 waits on 13, and 11 also waits on 14, so there are real blocker chains.
const FIRST_ELEVEN = ['done', 'done', 'done', 'done', 'done', 'done', 'in_review', 'in_review', 'in_progress', 'backlog', 'backlog'];
const LAST_FOUR = ['blocked', 'blocked', 'in_progress', 'backlog'];

const COMMENTS = [
  'Started on this today.',
  'Waiting on feedback from the team, will pick it up again tomorrow.',
  'Done on my side, ready for review.',
  'Can we move the date? This is taking longer than planned.',
  'Added the details to the shared notes.',
  'Looks good to me.',
  'I found one more edge case, adding it to this task.',
  'Spoke to the customer, they are happy with this direction.',
];

/** A small repeatable random number generator, so the demo data is the same on every machine. */
function makeRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function insertMany(db, table, columns, rows) {
  for (let i = 0; i < rows.length; i += 300) {
    const params = [];
    const values = rows.slice(i, i + 300).map(
      (row) => `(${columns.map(([, cast = ''], c) => `$${params.push(row[c])}${cast}`).join(', ')})`,
    );
    await db.query(`INSERT INTO ${table} (${columns.map(([name]) => name).join(', ')}) VALUES ${values.join(', ')}`, params);
  }
}

async function seedProjects() {
  const { rows: existing } = await pool.query("SELECT 1 FROM projects WHERE key = 'ATLAS'");
  if (existing.length > 0) {
    console.log('demo projects already exist: leaving them alone');
    return;
  }

  const rnd = makeRandom(20260101);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const now = new Date();
  const { today, weekEnd } = weekInfo(now);
  const hoursAgo = (h) => new Date(now.getTime() - h * 3_600_000);
  const daysToSunday = Math.round((new Date(`${weekEnd}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86_400_000);

  const { rows: userRows } = await pool.query('SELECT id, email, name FROM users WHERE email = ANY($1)', [DEMO_USERS.map((u) => u.email)]);
  const idOf = (alias) => userRows.find((u) => u.email === `${alias}@example.com`).id;
  const nameOf = (id) => userRows.find((u) => u.id === id).name;
  const memberId = idOf('member'); // Priya, the demo member: make sure she has overdue work

  const projects = [], members = [], tasks = [], assignees = [], deps = [], events = [];
  let doneCount = 0;

  for (const def of PROJECTS) {
    const projectId = randomUUID();
    const ownerId = idOf(def.owner);
    const memberIds = def.members.map(idOf);
    const first = [...FIRST_ELEVEN].sort(() => rnd() - 0.5);
    const statuses = [...first, ...LAST_FOUR];
    const titles = def.titles.split('|');
    const createdProject = hoursAgo(24 * 62);
    projects.push([projectId, def.key, def.name, `Demo project: ${def.name}.`, ownerId, titles.length + 1, def.archived ? hoursAgo(24 * 3) : null, def.archived ? ownerId : null, createdProject]);
    for (const userId of memberIds) members.push([projectId, userId, userId === ownerId ? null : ownerId, createdProject]);

    const taskIds = titles.map(() => randomUUID());
    const createdAts = [];
    let gaveMemberOverdue = false;

    titles.forEach((title, i) => {
      const id = taskIds[i];
      const status = def.archived && statuses[i] !== 'done' && i < 13 ? 'done' : statuses[i];
      const creator = pick(memberIds);
      const priority = pick(['low', 'medium', 'medium', 'medium', 'high', 'high', 'urgent']);
      let createdAt, completedAt = null, dueDate = null, revision = 0;
      const dueChanges = [];

      if (status === 'done') {
        // Spread completions across the last 8 weeks (56 days); the archived project's are the oldest.
        const daysAgo = def.archived ? 25 + Math.floor(rnd() * 30) : (doneCount * 5 + Math.floor(rnd() * 4)) % 56;
        doneCount += 1;
        completedAt = new Date(hoursAgo(daysAgo * 24).getTime() - Math.floor(rnd() * 8) * 3_600_000);
        if (completedAt > now) completedAt = hoursAgo(1);
        createdAt = new Date(completedAt.getTime() - (2 + Math.floor(rnd() * 12)) * 86_400_000);
        if (rnd() < 0.6) dueDate = addDays(completedAt.toISOString().slice(0, 10), Math.floor(rnd() * 7) - 3);
      } else {
        createdAt = hoursAgo((3 + Math.floor(rnd() * 42)) * 24);
        const r = rnd();
        if (r < 0.25) dueDate = addDays(today, -(1 + Math.floor(rnd() * 14)));
        else if (r < 0.5) dueDate = addDays(today, Math.floor(rnd() * (daysToSunday + 1)));
        else if (r < 0.8) dueDate = addDays(weekEnd, 1 + Math.floor(rnd() * 28));
      }

      // Some overdue tasks had their date pushed back once or twice before they ran late.
      if (dueDate && status !== 'done' && dueDate < today && rnd() < 0.5) {
        dueChanges.push({ from: addDays(dueDate, -7), to: dueDate });
        revision = 1;
      }

      // Who works on it: nobody for some backlog items, two people for about one task in eight.
      const overdue = dueDate !== null && dueDate < today && status !== 'done';
      let owners = [];
      if (status !== 'backlog' || rnd() < 0.5) owners = [pick(memberIds)];
      if (rnd() < 0.12) owners = [...new Set([...owners, pick(memberIds)])];
      if (overdue && !gaveMemberOverdue && memberIds.includes(memberId)) {
        owners = [memberId];
        gaveMemberOverdue = true;
      }

      // The status history: backlog -> in progress -> (in review) -> done, or stopping part-way.
      const path = { backlog: [], in_progress: ['in_progress'], in_review: ['in_progress', 'in_review'], blocked: ['in_progress', 'blocked'], done: ['in_progress', 'in_review', 'done'] }[status];
      const end = completedAt ?? hoursAgo(2 + Math.floor(rnd() * 30));
      const span = Math.max(end - createdAt, 3_600_000);
      const stepTime = (n) => new Date(createdAt.getTime() + (span * (n + 1)) / (path.length + 1));

      createdAts.push(createdAt);
      const actorFor = (list) => (list.length ? pick(list) : creator);
      events.push([id, creator, 'created', null, null, JSON.stringify({ ref: `${def.key}-${i + 1}`, title, description: '', priority, dueDate }), null, createdAt]);
      owners.forEach((userId, n) =>
        events.push([id, ownerId, 'assigned', null, null, JSON.stringify({ userId, name: nameOf(userId) }), null, new Date(createdAt.getTime() + (n + 1) * 600_000)]),
      );
      let previous = 'backlog';
      path.forEach((to, n) => {
        events.push([id, actorFor(owners), 'status_changed', null, JSON.stringify(previous), JSON.stringify(to), null, stepTime(n)]);
        previous = to;
      });
      dueChanges.forEach((c) => events.push([id, actorFor(owners), 'field_changed', 'due_date', JSON.stringify(c.from), JSON.stringify(c.to), null, new Date(createdAt.getTime() + span / 3)]));
      if (rnd() < 0.3) {
        events.push([id, pick(memberIds), 'comment', null, null, null, pick(COMMENTS), new Date(createdAt.getTime() + span / 2)]);
      }

      tasks.push({ id, projectId, number: i + 1, title, priority, status, blockedFrom: status === 'blocked' ? 'in_progress' : null, dueDate, revision, completedAt, createdBy: creator, createdAt, deletedAt: null });
      for (const userId of owners) assignees.push([id, userId, projectId, ownerId, new Date(createdAt.getTime() + 600_000)]);
    });

    // Blocker chains (see FIRST_ELEVEN above): the blocked task waits on tasks that are not done.
    // (The archived project has none: its tasks were all finished.)
    if (!def.archived) {
      for (const [task, blocker] of [[11, 12], [12, 13], [11, 14]]) {
        const at = new Date(Math.max(createdAts[task], createdAts[blocker]) + 3_600_000);
        deps.push([taskIds[task], taskIds[blocker], projectId, ownerId, at]);
        events.push([taskIds[task], ownerId, 'blocker_added', null, null, JSON.stringify({ taskId: taskIds[blocker], ref: `${def.key}-${blocker + 1}`, title: titles[blocker] }), null, at]);
      }
    }
  }

  // "Last updated" is the time of the latest event (the app does the same on every change).
  const lastEvent = new Map();
  for (const e of events) if (!lastEvent.has(e[0]) || e[7] > lastEvent.get(e[0])) lastEvent.set(e[0], e[7]);
  events.sort((a, b) => a[7] - b[7]); // events get ids in time order, so every timeline reads in order

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await insertMany(client, 'projects', [['id'], ['key'], ['name'], ['description'], ['owner_id'], ['next_task_number'], ['archived_at'], ['archived_by'], ['created_at']], projects);
    await insertMany(client, 'project_members', [['project_id'], ['user_id'], ['added_by'], ['added_at']], members);
    await insertMany(
      client,
      'tasks',
      ['id', 'project_id', 'number', 'title', 'priority', 'status', 'blocked_from', 'due_date', 'due_date_revision', 'completed_at', 'created_by', 'created_at', 'updated_at'].map((n) => [n]),
      tasks.map((t) => [t.id, t.projectId, t.number, t.title, t.priority, t.status, t.blockedFrom, t.dueDate, t.revision, t.completedAt, t.createdBy, t.createdAt, lastEvent.get(t.id) ?? t.createdAt]),
    );
    await insertMany(client, 'task_assignees', [['task_id'], ['user_id'], ['project_id'], ['assigned_by'], ['assigned_at']], assignees);
    await insertMany(client, 'task_dependencies', [['task_id'], ['blocker_task_id'], ['project_id'], ['created_by'], ['created_at']], deps);
    await insertMany(
      client,
      'task_events',
      [['task_id'], ['actor_id'], ['type'], ['field'], ['old_value', '::jsonb'], ['new_value', '::jsonb'], ['body'], ['created_at']],
      events,
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  console.log(`seeded ${projects.length} projects, ${tasks.length} tasks and ${events.length} history events`);
}

try {
  await seedUsers();
  await seedProjects();
} catch (err) {
  console.error(`Seeding failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
