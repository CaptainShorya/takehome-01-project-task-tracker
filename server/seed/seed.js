// Demo data. Safe to run repeatedly: users are matched by email and updated in place.
// Session 1 seeds only the demo accounts; projects and tasks are added in session 5.
//
// Usage: npm run db:seed
//
// These accounts are for the public demo only, and the brief requires their credentials to be
// published in SUBMISSION.md. They are not secrets, and must never be reused anywhere real.
import { hashPassword } from '../src/auth/password.js';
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

try {
  await seedUsers();
} catch (err) {
  console.error(`Seeding failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
