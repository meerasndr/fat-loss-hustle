import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { pool, initSchema } from '../server/db.js';
import { makeRouter } from '../server/routes.js';

let baseUrl;
let server;

before(async () => {
  await initSchema();
  const app = express();
  app.use(express.json());
  app.use('/api', makeRouter());
  server = app.listen(0);
  await new Promise(r => server.on('listening', r));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(async () => {
  await new Promise(r => server.close(r));
  await pool.end();
});

beforeEach(async () => {
  await pool.query('TRUNCATE daily_logs, participants RESTART IDENTITY CASCADE');
});

async function post(path, body) {
  const res = await fetch(baseUrl + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
async function get(path) {
  const res = await fetch(baseUrl + path);
  return { status: res.status, body: await res.json() };
}

test('register participant', async () => {
  const { status, body } = await post('/api/participants', { name: 'Meera', hardestMetric: 'protein' });
  assert.equal(status, 201);
  assert.equal(body.name, 'Meera');
  assert.equal(body.hardestMetric, 'protein');
  assert.ok(body.id);
});

test('reject invalid hardestMetric', async () => {
  const { status } = await post('/api/participants', { name: 'Bad', hardestMetric: 'dancing' });
  assert.equal(status, 400);
});

test('reject duplicate name with 409', async () => {
  await post('/api/participants', { name: 'Meera', hardestMetric: 'protein' });
  const { status } = await post('/api/participants', { name: 'Meera', hardestMetric: 'water' });
  assert.equal(status, 409);
});

test('list participants alphabetically', async () => {
  await post('/api/participants', { name: 'Zara', hardestMetric: 'sleep' });
  await post('/api/participants', { name: 'Ana', hardestMetric: 'water' });
  const { body } = await get('/api/participants');
  assert.deepEqual(body.map(p => p.name), ['Ana', 'Zara']);
});

test('log upsert collapses to one row', async () => {
  const { body: p } = await post('/api/participants', { name: 'Meera', hardestMetric: 'protein' });
  await post('/api/logs', { participantId: p.id, logDate: '2026-06-08', water: true });
  await post('/api/logs', { participantId: p.id, logDate: '2026-06-08', water: false, protein: true });
  const { rows } = await pool.query('SELECT * FROM daily_logs WHERE participant_id=$1', [p.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].water, false);
  assert.equal(rows[0].protein, true);
});

test('log rejects unknown participant', async () => {
  const { status } = await post('/api/logs', { participantId: 999, logDate: '2026-06-08', water: true });
  assert.equal(status, 400);
});

test('leaderboard computes today score with 2x bonus', async () => {
  const { body: p } = await post('/api/participants', { name: 'Meera', hardestMetric: 'protein' });
  await post('/api/logs', { participantId: p.id, logDate: '2026-06-08', protein: true, water: true });
  const { body } = await get('/api/leaderboard?today=2026-06-08');
  const row = body.participants.find(x => x.id === p.id);
  assert.equal(row.todayScore, 3); // protein(2) + water(1)
  assert.equal(body.dayNumber, 1);
});

test('leaderboard rejects missing/invalid today date with 400', async () => {
  const { status } = await get('/api/leaderboard');
  assert.equal(status, 400);
  const { status: bad } = await get('/api/leaderboard?today=notadate');
  assert.equal(bad, 400);
});

test('logs/today rejects invalid date with 400', async () => {
  const { status } = await get('/api/logs/today?today=06-08-2026');
  assert.equal(status, 400);
});
