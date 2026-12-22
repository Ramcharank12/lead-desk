import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('health check responds', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
  await t.close();
});

test('enquiry form creates a lead and sends a thank-you email', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'Test Person', email: 'test@mail.example', message: 'Hello' },
  });
  assert.equal(res.status, 201);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  await t.close();
});

test('enquiry form rejects a missing email', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/leads', { method: 'POST', body: { name: 'A', message: 'Hi' } });
  assert.equal(res.status, 400);
  await t.close();
});

test('admin can list leads', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
  await t.request('/api/leads', { method: 'POST', body: { name: 'A', email: 'a@mail.example', message: 'Hi' } });
  const res = await t.request('/api/leads', { userId: 1 });
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  await t.close();
});

test('manager can only list leads from their own team', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'manager', team: 'sales' });
  addUser(t.db, { id: 2, role: 'manager', team: 'accounts' });

  t.db.prepare(
    'INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)'
  ).run('Sales Lead', 'sales@test.com', 'Sales enquiry', 'sales');

  t.db.prepare(
    'INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)'
  ).run('Accounts Lead', 'accounts@test.com', 'Accounts enquiry', 'accounts');

  const res = await t.request('/api/leads', { userId: 1 });

assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].team, 'sales'  );

  await t.close();
});

test('manager cannot view a lead from another team', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'manager', team: 'sales' });

  const result = t.db.prepare(
    'INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)'
  ).run('Accounts Lead', 'accounts@test.com', 'Accounts enquiry', 'accounts');

  const res = await t.request(`/api/leads/${result.lastInsertRowid}`, {
    userId: 1,
  });

  assert.equal(res.status, 404);

  await t.close();
});

test('manager cannot add a note to a lead from another team', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'manager', team: 'sales' });

  const result = t.db.prepare(
    'INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)'
  ).run('Accounts Lead', 'accounts@test.com', 'Accounts enquiry', 'accounts');

  const res = await t.request(`/api/leads/${result.lastInsertRowid}/notes`, {
    method: 'POST',
    userId: 1,
    body: { text: 'This should not be allowed' },
  });

  assert.equal(res.status, 404);

  await t.close();
});

test('member cannot view a lead assigned to another member', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'member', team: 'sales' });
  addUser(t.db, { id: 2, role: 'member', team: 'sales' });

  const result = t.db.prepare(
    'INSERT INTO leads (name, email, message, team, owner_id) VALUES (?, ?, ?, ?, ?)'
  ).run(
    'Assigned Lead',
    'assigned@test.com',
    'Sales enquiry',
    'sales',
    2
  );

  const res = await t.request(`/api/leads/${result.lastInsertRowid}`, {
    userId: 1,
  });

  assert.equal(res.status, 404);

  await t.close();
});

test('member can view their own assigned lead', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'member', team: 'sales' });

  const result = t.db.prepare(
    'INSERT INTO leads (name, email, message, team, owner_id) VALUES (?, ?, ?, ?, ?)'
  ).run(
    'My Lead',
    'mylead@test.com',
    'Sales enquiry',
    'sales',
    1
  );

  const res = await t.request(`/api/leads/${result.lastInsertRowid}`, {
    userId: 1,
  });

  assert.equal(res.status, 200);

  await t.close();
});

test('member can view an unassigned lead in their team', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'member', team: 'sales' });

  const result = t.db.prepare(
    'INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)'
  ).run(
    'Unassigned Lead',
    'unassigned@test.com',
    'Sales enquiry',
    'sales'
  );

  const res = await t.request(`/api/leads/${result.lastInsertRowid}`, {
    userId: 1,
  });

  assert.equal(res.status, 200);

  await t.close();
});
test('dashboard stats counts only leads created today in IST', async () => {
  const t = await startTestServer({
    clock: () => new Date('2026-12-23T04:00:00+05:30'),
  });

  t.db.prepare(
    'INSERT INTO leads (name, email, message, team, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(
    'Today Lead',
    'today@test.com',
    'Today enquiry',
    'sales',
    '2026-12-22T18:30:00.000Z'
  );

  t.db.prepare(
    'INSERT INTO leads (name, email, message, team, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(
    'Yesterday Lead',
    'yesterday@test.com',
    'Yesterday enquiry',
    'sales',
    '2026-12-22T18:29:59.999Z'
  );

  const res = await t.request('/api/stats');

  assert.equal(res.status, 200);
  assert.equal(res.body.leadsToday, 1);

  await t.close();
});

test('lead list returns owner names and correct notes counts', async () => {
  const t = await startTestServer();

  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
  addUser(t.db, { id: 2, role: 'member', team: 'sales' });

  const lead = t.db.prepare(
    'INSERT INTO leads (name, email, message, team, owner_id) VALUES (?, ?, ?, ?, ?)'
  ).run('Test Lead', 'test@example.com', 'Test enquiry', 'sales', 2);

  t.db.prepare(
    'INSERT INTO notes (lead_id, author_id, body, content) VALUES (?, ?, ?, ?)'
  ).run(lead.lastInsertRowid, 1, 'First note', 'First note');

  t.db.prepare(
    'INSERT INTO notes (lead_id, author_id, body, content) VALUES (?, ?, ?, ?)'
  ).run(lead.lastInsertRowid, 1, 'Second note', 'Second note');

  const res = await t.request('/api/leads', { userId: 1 });

  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].owner_name, 'User 2');
  assert.equal(res.body[0].notes_count, 2);

  await t.close();
});

test('duplicate enquiry submissions create only one lead and send one email', async () => {
  const t = await startTestServer();

  const submission = {
    name: 'Duplicate Person',
    email: 'duplicate@mail.example',
    message: 'Hello',
    submission_id: 'same-submission-123',
  };

  const [first, second] = await Promise.all([
    t.request('/api/leads', { method: 'POST', body: submission }),
    t.request('/api/leads', { method: 'POST', body: submission }),
  ]);

  assert.ok([200, 201].includes(first.status));
  assert.ok([200, 201].includes(second.status));
  assert.equal(first.body.id, second.body.id);

  assert.equal(
    t.db.prepare(
      'SELECT COUNT(*) AS n FROM leads WHERE submission_id = ?'
    ).get(submission.submission_id).n,
    1
  );

  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);

  await t.close();
});