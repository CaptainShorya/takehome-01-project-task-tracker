import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { createUser } from './helpers.js';

let app;
beforeAll(() => {
  app = createApp();
});
afterAll(() => pool.end());

function login(agentOrApp, body) {
  return agentOrApp.post('/api/auth/login').send(body);
}

describe('login', () => {
  test('T-001 correct credentials (email in any case) sign in and set a secure session cookie', async () => {
    const user = await createUser({ role: 'manager', name: 'Maya' });
    const agent = request.agent(app);

    const res = await login(agent, { email: `  ${user.email.toUpperCase()} `, password: user.password });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: user.id, email: user.email, name: 'Maya', role: 'manager' });
    expect(res.body.user).not.toHaveProperty('password_hash');
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^sid=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(user.id);
  });

  test('T-002 wrong password and unknown email get the identical 401 response', async () => {
    const user = await createUser();

    const wrongPassword = await login(request(app), { email: user.email, password: 'nope-nope-nope' });
    const unknownEmail = await login(request(app), { email: 'nobody@example.test', password: 'nope-nope-nope' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassword.headers['set-cookie']).toBeUndefined();
  });

  test('invalid input is rejected with field-level details', async () => {
    const res = await login(request(app), { email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    const paths = res.body.error.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password']));
  });

  test('after 10 failures the account+IP is locked out, even for the right password', async () => {
    const user = await createUser();
    const freshApp = createApp(); // own limiter, unaffected by other tests

    for (let i = 0; i < 10; i++) {
      const res = await login(request(freshApp), { email: user.email, password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
    const blocked = await login(request(freshApp), { email: user.email, password: user.password });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('session', () => {
  test('T-003 the cookie stops working after logout', async () => {
    const user = await createUser();
    const agent = request.agent(app);
    const signedIn = await login(agent, { email: user.email, password: user.password });
    const oldCookie = signedIn.headers['set-cookie'][0].split(';')[0]; // "sid=<token>"

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(204);

    // Replay the old token directly, as an attacker holding a copied cookie would.
    const reuse = await request(app).get('/api/auth/me').set('Cookie', oldCookie);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('requests without a cookie get 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('an expired session is rejected', async () => {
    const user = await createUser();
    const agent = request.agent(app);
    await login(agent, { email: user.email, password: user.password });
    await query(`UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE user_id = $1`, [user.id]);

    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('request guards', () => {
  test('a state-changing request from another origin is refused', async () => {
    const user = await createUser();
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: user.email, password: user.password });

    expect(res.status).toBe(403);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('a non-JSON body is refused (HTML forms cannot send JSON)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .type('form')
      .send('email=a@example.test&password=x');

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  test('malformed JSON gets a 400, not a 500', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
  });

  test('unknown API routes return a JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('health check reports the database as up', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: 'up' });
  });
});
