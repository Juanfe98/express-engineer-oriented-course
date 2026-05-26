// =============================================================================
// INTEGRATION TESTS — Auth endpoints
// =============================================================================
// Integration tests:
//   - Test the full HTTP stack (middleware → route → controller → service → repo)
//   - No mocking — real in-memory repos, real bcrypt, real JWT
//   - supertest(app) opens an ephemeral connection — no port binding needed
//   - Slower than unit tests (bcrypt runs at cost 10), but verify the actual contract
//
// WHAT INTEGRATION TESTS CATCH THAT UNIT TESTS MISS:
//   - Middleware wiring errors (missing app.use, wrong order)
//   - Request validation (Zod schemas rejecting invalid bodies)
//   - HTTP status codes (201 vs 200, 401 vs 403)
//   - Response shape (does the API actually return what the client expects?)
//   - Rate limiting (authLimiter on login)
//   - Auth middleware (missing token → 401, wrong token → 401)
// =============================================================================

import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';

// One app instance per describe block — fresh in-memory repos = test isolation
describe('POST /auth/register', () => {
  let app;
  beforeAll(() => { app = createApp(); });

  it('201 — creates user and returns tokens', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'New User', email: 'new@test.com', password: 'securepass', role: 'member' });

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
    expect(res.body.user.email).toBe('new@test.com');
  });

  it('does not expose password in response', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'User', email: 'nopw@test.com', password: 'pass1234', role: 'member' });

    expect(res.body.user.password).toBeUndefined();
  });

  it('409 — duplicate email', async () => {
    // Register once
    await request(app)
      .post('/auth/register')
      .send({ name: 'First', email: 'dupe@test.com', password: 'pass1234', role: 'member' });

    // Register again with same email
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Second', email: 'dupe@test.com', password: 'other1234', role: 'member' });

    expect(res.status).toBe(409);
    expect(res.body.error.type).toBe('ConflictError');
  });

  it('422 — missing required fields', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'no-name@test.com' }); // missing name and password

    expect(res.status).toBe(422);
  });

  it('400 — malformed JSON body', async () => {
    const res = await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{ bad json }');

    expect(res.status).toBe(400);
  });
});

describe('POST /auth/login', () => {
  let app;
  beforeAll(() => { app = createApp(); }); // seeded: alice/admin1234, bob/member1234

  it('200 — valid credentials return tokens', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'admin1234' });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.role).toBe('admin');
  });

  it('401 — wrong password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'WRONG' });

    expect(res.status).toBe(401);
  });

  it('401 — unknown email', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'pass' });

    expect(res.status).toBe(401);
  });

  it('same error message for wrong email vs wrong password (no user enumeration)', async () => {
    const wrongEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'anything' });

    const wrongPass = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'wrong' });

    expect(wrongEmail.body.error.message).toBe(wrongPass.body.error.message);
  });
});

describe('POST /auth/refresh', () => {
  let app, refreshToken;

  beforeAll(async () => {
    app = createApp();
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'admin1234' });
    refreshToken = loginRes.body.refreshToken;
  });

  it('200 — returns new token pair', async () => {
    const res = await request(app).post('/auth/refresh').send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
  });

  it('401 — used token cannot be reused (rotation)', async () => {
    // Get a fresh token
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: 'bob@example.com', password: 'member1234' });
    const token = loginRes.body.refreshToken;

    // Use it once
    await request(app).post('/auth/refresh').send({ refreshToken: token });

    // Second use fails — token was rotated
    const res = await request(app).post('/auth/refresh').send({ refreshToken: token });
    expect(res.status).toBe(401);
  });

  it('401 — invalid refresh token', async () => {
    const res = await request(app).post('/auth/refresh').send({ refreshToken: 'invalid.token.here' });
    expect(res.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  let app, accessToken, logoutRefreshToken;

  beforeAll(async () => {
    app = createApp();
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'admin1234' });
    accessToken = res.body.accessToken;
    logoutRefreshToken = res.body.refreshToken;
  });

  it('204 — logged out successfully', async () => {
    const res = await request(app)
      .post('/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ refreshToken: logoutRefreshToken });

    expect(res.status).toBe(204);
  });

  it('401 — cannot logout without access token', async () => {
    const res = await request(app)
      .post('/auth/logout')
      .send({ refreshToken: logoutRefreshToken });

    expect(res.status).toBe(401);
  });
});
