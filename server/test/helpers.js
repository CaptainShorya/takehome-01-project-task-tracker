// Test data builders. Every call uses unique values, so test files never collide and nothing
// needs deleting between tests.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { hashPassword } from '../src/auth/password.js';
import { query } from '../src/db/pool.js';

export const TEST_PASSWORD = 'correct-horse-battery';

export async function createUser({ role = 'member', name = 'Test User', password = TEST_PASSWORD } = {}) {
  const email = `user-${randomUUID()}@example.test`;
  const { rows } = await query(
    'INSERT INTO users (email, name, role, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, email, name, role',
    [email, name, role, await hashPassword(password)],
  );
  return { ...rows[0], password };
}

function randomProjectKey() {
  return `T${randomUUID().replace(/-/g, '').slice(0, 7).toUpperCase()}`;
}

export async function createProject({ ownerId, name = 'Test Project' }) {
  const { rows } = await query(
    'INSERT INTO projects (key, name, owner_id) VALUES ($1, $2, $3) RETURNING *',
    [randomProjectKey(), name, ownerId],
  );
  return rows[0];
}

export async function createTask({ projectId, createdBy, title = 'Test task', number }) {
  const { rows } = await query(
    `INSERT INTO tasks (project_id, number, title, created_by)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [projectId, number ?? Math.floor(Math.random() * 1e9), title, createdBy],
  );
  return rows[0];
}

/** A supertest agent that is signed in as `user` (it keeps the session cookie between calls). */
export async function signIn(app, user) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: user.email, password: user.password }).expect(200);
  return agent;
}

/** Adds a user to a project directly in the database (setup shortcut, bypasses the API). */
export async function addMember(projectId, userId) {
  await query('INSERT INTO project_members (project_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [projectId, userId]);
}
