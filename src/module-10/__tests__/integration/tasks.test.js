// =============================================================================
// INTEGRATION TESTS — Task endpoints
// =============================================================================
// Tests full request lifecycle: rate limiter → auth → validate → controller → service → repo
// Uses seeded data from makeInMemoryTasksRepository() (3 tasks) and users (alice, bob).
//
// Response shape from tasks controller: { data: Task | Task[], meta?: {...} }
// =============================================================================

import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const loginAs = async (app, email, password) => {
  const res = await request(app).post('/auth/login').send({ email, password });
  return res.body.accessToken;
};

// ─── GET /api/v1/tasks ────────────────────────────────────────────────────────
describe('GET /api/v1/tasks', () => {
  let app, token;

  beforeAll(async () => {
    app   = createApp();
    token = await loginAs(app, 'alice@example.com', 'admin1234');
  });

  it('401 — no token', async () => {
    const res = await request(app).get('/api/v1/tasks');
    expect(res.status).toBe(401);
  });

  it('401 — malformed token', async () => {
    const res = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });

  it('200 — returns task list with meta', async () => {
    const res = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toMatchObject({ page: 1 });
  });

  it('filters by status', async () => {
    const res = await request(app)
      .get('/api/v1/tasks?status=done')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.every((t) => t.status === 'done')).toBe(true);
  });

  it('422 — invalid status value', async () => {
    const res = await request(app)
      .get('/api/v1/tasks?status=invalid-status')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(422);
  });

  it('422 — non-numeric page', async () => {
    const res = await request(app)
      .get('/api/v1/tasks?page=abc')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(422);
  });
});

// ─── POST /api/v1/tasks ───────────────────────────────────────────────────────
describe('POST /api/v1/tasks', () => {
  let app, adminToken, memberToken;

  beforeAll(async () => {
    app         = createApp();
    adminToken  = await loginAs(app, 'alice@example.com', 'admin1234');
    memberToken = await loginAs(app, 'bob@example.com',   'member1234');
  });

  it('201 — creates task as admin', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'New integration task', priority: 'high', status: 'todo' });

    expect(res.status).toBe(201);
    expect(res.body.data.title).toBe('New integration task');
    expect(res.body.data.id).toBeDefined();
  });

  it('201 — member can also create tasks', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ title: 'Member task', priority: 'low', status: 'todo' });

    expect(res.status).toBe(201);
  });

  it('422 — missing title', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'high', status: 'todo' });

    expect(res.status).toBe(422);
  });

  it('422 — invalid priority value', async () => {
    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Task', priority: 'critical', status: 'todo' });

    expect(res.status).toBe(422);
  });
});

// ─── GET /api/v1/tasks/:taskId ────────────────────────────────────────────────
describe('GET /api/v1/tasks/:taskId', () => {
  let app, token, createdId;

  beforeAll(async () => {
    app   = createApp();
    token = await loginAs(app, 'alice@example.com', 'admin1234');

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Fetchable', priority: 'medium', status: 'todo' });
    createdId = res.body.data.id;
  });

  it('200 — returns task by id', async () => {
    const res = await request(app)
      .get(`/api/v1/tasks/${createdId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(createdId);
  });

  it('404 — unknown task id', async () => {
    const res = await request(app)
      .get('/api/v1/tasks/nonexistent-id')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });
});

// ─── PATCH /api/v1/tasks/:taskId ─────────────────────────────────────────────
describe('PATCH /api/v1/tasks/:taskId', () => {
  let app, token, taskId;

  beforeAll(async () => {
    app   = createApp();
    token = await loginAs(app, 'alice@example.com', 'admin1234');

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Patchable', priority: 'low', status: 'todo' });
    taskId = res.body.data.id;
  });

  it('200 — updates task', async () => {
    const res = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'in-progress' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('in-progress');
  });

  it('422 — empty body (at least one field required)', async () => {
    const res = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(422);
  });

  it('400 — business rule: cannot revert done → todo', async () => {
    // Mark as done first
    await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'done' });

    // Then try to revert
    const res = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'todo' });

    expect(res.status).toBe(400);
  });
});

// ─── DELETE /api/v1/tasks/:taskId ────────────────────────────────────────────
describe('DELETE /api/v1/tasks/:taskId', () => {
  let app, adminToken, memberToken, taskId;

  beforeAll(async () => {
    app         = createApp();
    adminToken  = await loginAs(app, 'alice@example.com', 'admin1234');
    memberToken = await loginAs(app, 'bob@example.com',   'member1234');

    const res = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Deletable', priority: 'low', status: 'todo' });
    taskId = res.body.data.id;
  });

  it('403 — member cannot delete (admin only)', async () => {
    const res = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${memberToken}`);

    expect(res.status).toBe(403);
  });

  it('204 — admin can delete', async () => {
    const res = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(204);
  });

  it('404 — deleted task is gone', async () => {
    const res = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
  });
});
