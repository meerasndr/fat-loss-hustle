# 21-Day Fat Loss Hustle Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy a shared-password leaderboard app where 5–15 people log 9 daily habit metrics over a 21-day challenge, with a 2x bonus for each person's chosen hardest metric.

**Architecture:** Single Railway service. Express serves the built React SPA (`dist/`) plus a `/api/*` REST API backed by raw `pg` PostgreSQL. Scoring and the day counter live in a pure server-side module (`server/scoring.js`) that is the single source of truth for the rubric. Frontend is a two-view SPA (Home leaderboard / Log entry) toggled by local state, wrapped in a full-screen password gate.

**Tech Stack:** Node.js 22 + Express, `pg`, React + Vite, `node --test` (built-in runner), Docker Compose for local Postgres, Railway for deploy.

---

## File Structure

| File | Responsibility |
|---|---|
| `package.json` | deps + dev/build/start/test scripts |
| `.env.example` | documents the 4 env vars |
| `docker-compose.yml` | local Postgres |
| `vite.config.js` | React plugin + dev proxy to API |
| `railway.json` | Railway build/start config |
| `server/scoring.js` | pure: `calculateScore`, `dayNumber`, `METRICS`, `MAX_DAILY_SCORE` |
| `server/db.js` | `pg` Pool + `initSchema()` (CREATE TABLE IF NOT EXISTS) |
| `server/routes.js` | Express router: participants, logs, leaderboard |
| `server/index.js` | app wiring: password middleware, routes, static + SPA fallback |
| `src/api.js` | `apiFetch` wrapper (password header + 401 handling) |
| `src/main.jsx` | React entry |
| `src/App.jsx` | password gate + view toggle (home/log) |
| `src/components/PasswordGate.jsx` | full-screen password overlay |
| `src/components/ScoreBar.jsx` | reusable progress bar |
| `src/components/Leaderboard.jsx` | Today/Overall tabs, sorted cards |
| `src/components/ParticipantPicker.jsx` | name dropdown + add-new trigger |
| `src/components/NewParticipantModal.jsx` | name + hardest metric picker |
| `src/components/DailyLog.jsx` | 9-metric checkbox form |
| `src/pages/Home.jsx` | leaderboard view |
| `src/pages/LogEntry.jsx` | log-entry view |
| `src/constants.js` | shared METRIC list + questions/emoji (frontend) |
| `src/styles.css` | mobile-first styles |
| `test/scoring.test.js` | unit tests for scoring + day counter |
| `test/api.test.js` | upsert + leaderboard endpoint tests |

---

## Task 1: Project scaffolding & npm setup

**Files:**
- Create: `package.json`, `.env.example`, `.gitignore` (already exists — extend)

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "fat-loss-hustle",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "concurrently \"vite\" \"node --watch server/index.js\"",
    "build": "vite build",
    "start": "node server/index.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^4.19.2",
    "pg": "^8.12.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.1",
    "concurrently": "^8.2.2",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, no errors, lockfile written.

- [ ] **Step 3: Create `.env.example`**

```
# Postgres connection (auto-set by Railway plugin in prod).
DATABASE_URL=postgres://hustle:hustle@localhost:5432/hustle
# Server port (auto-set by Railway). Local default 3000.
PORT=3000
# Challenge start date, drives the "Day X of 21" counter.
CHALLENGE_START_DATE=2026-06-08
# Shared password gate.
CHALLENGE_PASSWORD=hustle21
```

- [ ] **Step 4: Create local `.env` for dev** (gitignored)

```
DATABASE_URL=postgres://hustle:hustle@localhost:5432/hustle
PORT=3000
CHALLENGE_START_DATE=2026-06-08
CHALLENGE_PASSWORD=hustle21
```

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json .env.example .gitignore
git commit -m "chore: scaffold npm project and env config"
```

---

## Task 2: Scoring module (TDD)

**Files:**
- Create: `server/scoring.js`
- Test: `test/scoring.test.js`

- [ ] **Step 1: Write the failing tests**

`test/scoring.test.js`:
```javascript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateScore, dayNumber, METRICS, MAX_DAILY_SCORE } from '../server/scoring.js';

test('METRICS has the 9 expected keys', () => {
  assert.deepEqual(METRICS, ['sleep','water','protein','veggies','carbs','sugar','oily','exercise','steps']);
});

test('MAX_DAILY_SCORE is 10', () => {
  assert.equal(MAX_DAILY_SCORE, 10);
});

test('all false scores 0', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, false]));
  assert.equal(calculateScore(log, 'protein'), 0);
});

test('all true with hardest=protein scores 10', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, true]));
  assert.equal(calculateScore(log, 'protein'), 10);
});

test('hardest metric counts double', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, false]));
  log.protein = true;
  assert.equal(calculateScore(log, 'protein'), 2);
});

test('non-hardest metric counts single', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, false]));
  log.water = true;
  assert.equal(calculateScore(log, 'protein'), 1);
});

test('hardest not hit means no bonus', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, true]));
  log.protein = false;
  assert.equal(calculateScore(log, 'protein'), 8); // 8 others × 1
});

test('dayNumber on start date is 1', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-08'), 1);
});

test('dayNumber mid-challenge', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-12'), 5);
});

test('dayNumber clamps to 21 max', () => {
  assert.equal(dayNumber('2026-06-08', '2026-08-01'), 21);
});

test('dayNumber clamps to 1 min before start', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-01'), 1);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — cannot import from `../server/scoring.js` (module not found).

- [ ] **Step 3: Write `server/scoring.js`**

```javascript
export const METRICS = ['sleep','water','protein','veggies','carbs','sugar','oily','exercise','steps'];
export const MAX_DAILY_SCORE = 10;

export function calculateScore(log, hardestMetric) {
  return METRICS.reduce((total, metric) => {
    if (!log[metric]) return total;
    return total + (metric === hardestMetric ? 2 : 1);
  }, 0);
}

// Both args are 'YYYY-MM-DD' strings. Returns the 1-based day number,
// clamped to the 1..21 range for display.
export function dayNumber(startDate, today) {
  const start = Date.parse(startDate + 'T00:00:00Z');
  const now = Date.parse(today + 'T00:00:00Z');
  const diffDays = Math.floor((now - start) / 86400000);
  const day = diffDays + 1;
  return Math.min(21, Math.max(1, day));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS — all scoring tests green.

- [ ] **Step 5: Commit**

```bash
git add server/scoring.js test/scoring.test.js
git commit -m "feat: scoring module with 2x bonus and day counter"
```

---

## Task 3: Local Postgres via Docker Compose

**Files:**
- Create: `docker-compose.yml`

- [ ] **Step 1: Create `docker-compose.yml`**

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: hustle
      POSTGRES_PASSWORD: hustle
      POSTGRES_DB: hustle
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
```

- [ ] **Step 2: Start the database**

Run: `docker compose up -d`
Expected: `Container fat-loss-hustle-db-1  Started`. Verify with `docker compose ps`.

- [ ] **Step 3: Verify connectivity**

Run: `docker compose exec db psql -U hustle -d hustle -c '\dt'`
Expected: "Did not find any relations." (no tables yet — connection works).

- [ ] **Step 4: Commit**

```bash
git add docker-compose.yml
git commit -m "chore: docker-compose for local postgres"
```

---

## Task 4: Database module + schema init

**Files:**
- Create: `server/db.js`

- [ ] **Step 1: Write `server/db.js`**

```javascript
import pg from 'pg';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false },
});

export async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS participants (
      id SERIAL PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      hardest_metric TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS daily_logs (
      id SERIAL PRIMARY KEY,
      participant_id INTEGER REFERENCES participants(id),
      log_date DATE NOT NULL,
      sleep BOOLEAN DEFAULT FALSE,
      water BOOLEAN DEFAULT FALSE,
      protein BOOLEAN DEFAULT FALSE,
      veggies BOOLEAN DEFAULT FALSE,
      carbs BOOLEAN DEFAULT FALSE,
      sugar BOOLEAN DEFAULT FALSE,
      oily BOOLEAN DEFAULT FALSE,
      exercise BOOLEAN DEFAULT FALSE,
      steps BOOLEAN DEFAULT FALSE,
      submitted_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(participant_id, log_date)
    );
  `);
}
```

- [ ] **Step 2: Smoke-test schema init**

Run: `node --env-file=.env -e "import('./server/db.js').then(async m => { await m.initSchema(); console.log('ok'); await m.pool.end(); })"`
Expected: prints `ok`. Then `docker compose exec db psql -U hustle -d hustle -c '\dt'` lists `participants` and `daily_logs`.

- [ ] **Step 3: Commit**

```bash
git add server/db.js
git commit -m "feat: pg pool and self-initializing schema"
```

---

## Task 5: API routes (TDD)

**Files:**
- Create: `server/routes.js`
- Test: `test/api.test.js`

This task builds the router and tests it against the live Docker Postgres. Tests
reset the tables before each run so they are deterministic.

- [ ] **Step 1: Write the failing tests**

`test/api.test.js`:
```javascript
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { pool, initSchema } from '../server/db.js';
import { makeRouter } from '../server/routes.js';

let baseUrl;

before(async () => {
  await initSchema();
  const app = express();
  app.use(express.json());
  app.use('/api', makeRouter());
  const server = app.listen(0);
  await new Promise(r => server.on('listening', r));
  baseUrl = `http://localhost:${server.address().port}`;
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- test/api.test.js`
Expected: FAIL — cannot import `makeRouter` from `../server/routes.js`.

> Note: `npm test` runs the whole `test/` dir. Ensure `.env` is loaded — these
> tests need `DATABASE_URL`. Run with: `node --env-file=.env --test test/api.test.js`.
> Update Step 1 mental model accordingly; the `test` script in package.json is
> updated in Step 4 below.

- [ ] **Step 3: Write `server/routes.js`**

```javascript
import express from 'express';
import { pool } from './db.js';
import { METRICS, calculateScore, dayNumber } from './scoring.js';

export function makeRouter() {
  const router = express.Router();

  router.post('/participants', async (req, res) => {
    const { name, hardestMetric } = req.body;
    if (!name || typeof name !== 'string' || !METRICS.includes(hardestMetric)) {
      return res.status(400).json({ error: 'Invalid name or hardestMetric' });
    }
    try {
      const { rows } = await pool.query(
        'INSERT INTO participants (name, hardest_metric) VALUES ($1, $2) RETURNING id, name, hardest_metric',
        [name.trim(), hardestMetric]
      );
      const p = rows[0];
      res.status(201).json({ id: p.id, name: p.name, hardestMetric: p.hardest_metric });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Name already taken' });
      throw err;
    }
  });

  router.get('/participants', async (_req, res) => {
    const { rows } = await pool.query(
      'SELECT id, name, hardest_metric FROM participants ORDER BY name ASC'
    );
    res.json(rows.map(p => ({ id: p.id, name: p.name, hardestMetric: p.hardest_metric })));
  });

  router.post('/logs', async (req, res) => {
    const { participantId, logDate } = req.body;
    if (!participantId || !/^\d{4}-\d{2}-\d{2}$/.test(logDate || '')) {
      return res.status(400).json({ error: 'Invalid participantId or logDate' });
    }
    const vals = METRICS.map(m => Boolean(req.body[m]));
    const cols = METRICS.join(', ');
    const placeholders = METRICS.map((_, i) => `$${i + 3}`).join(', ');
    const updates = METRICS.map(m => `${m} = EXCLUDED.${m}`).join(', ');
    try {
      const { rows } = await pool.query(
        `INSERT INTO daily_logs (participant_id, log_date, ${cols})
         VALUES ($1, $2, ${placeholders})
         ON CONFLICT (participant_id, log_date)
         DO UPDATE SET ${updates}, submitted_at = NOW()
         RETURNING *`,
        [participantId, logDate, ...vals]
      );
      res.status(200).json(rows[0]);
    } catch (err) {
      if (err.code === '23503') return res.status(400).json({ error: 'Unknown participant' });
      throw err;
    }
  });

  router.get('/logs/today', async (req, res) => {
    const today = req.query.today;
    const { rows } = await pool.query('SELECT * FROM daily_logs WHERE log_date = $1', [today]);
    res.json(rows);
  });

  router.get('/logs/all', async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM daily_logs');
    res.json(rows);
  });

  router.get('/leaderboard', async (req, res) => {
    const today = req.query.today;
    const startDate = process.env.CHALLENGE_START_DATE;
    const day = dayNumber(startDate, today);

    const { rows: participants } = await pool.query(
      'SELECT id, name, hardest_metric FROM participants ORDER BY name ASC'
    );
    const { rows: logs } = await pool.query('SELECT * FROM daily_logs');

    const result = participants.map(p => {
      const hardest = p.hardest_metric;
      const myLogs = logs.filter(l => l.participant_id === p.id);
      const todayLog = myLogs.find(l => toDateStr(l.log_date) === today);
      const todayScore = todayLog ? calculateScore(todayLog, hardest) : 0;
      const overallScore = myLogs.reduce((sum, l) => sum + calculateScore(l, hardest), 0);
      const breakdown = todayLog
        ? Object.fromEntries(METRICS.map(m => [m, Boolean(todayLog[m])]))
        : Object.fromEntries(METRICS.map(m => [m, false]));
      return {
        id: p.id, name: p.name, hardestMetric: hardest,
        todayScore, overallScore, logged: Boolean(todayLog), breakdown,
      };
    });

    res.json({
      dayNumber: day,
      maxDaily: 10,
      overallMax: day * 10,
      today,
      participants: result,
    });
  });

  return router;
}

// pg returns DATE columns as JS Date objects; normalize to 'YYYY-MM-DD'.
function toDateStr(d) {
  if (typeof d === 'string') return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}
```

- [ ] **Step 4: Update the `test` script to load env**

In `package.json`, change the test script:
```json
"test": "node --env-file=.env --test"
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test`
Expected: PASS — all scoring AND api tests green. (Requires `docker compose up -d` running.)

- [ ] **Step 6: Commit**

```bash
git add server/routes.js test/api.test.js package.json
git commit -m "feat: api routes for participants, logs, leaderboard"
```

---

## Task 6: Express app wiring + password gate

**Files:**
- Create: `server/index.js`

- [ ] **Step 1: Write `server/index.js`**

```javascript
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initSchema } from './db.js';
import { makeRouter } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

// Shared-password gate on all API routes.
app.use('/api', (req, res, next) => {
  if (req.headers['x-challenge-password'] !== process.env.CHALLENGE_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

app.use('/api', makeRouter());

// Serve the built SPA and fall back to index.html for client routing.
const dist = path.join(__dirname, '..', 'dist');
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

const port = process.env.PORT || 3000;
initSchema()
  .then(() => app.listen(port, () => console.log(`Listening on ${port}`)))
  .catch(err => { console.error('Schema init failed', err); process.exit(1); });
```

- [ ] **Step 2: Manual smoke test — 401 on missing password**

Run: `node --env-file=.env server/index.js` (in one terminal), then in another:
`curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/participants`
Expected: `401`.

- [ ] **Step 3: Manual smoke test — 200 with password**

Run: `curl -s -H "x-challenge-password: hustle21" http://localhost:3000/api/participants`
Expected: `[]` (empty list). Stop the server (Ctrl-C).

- [ ] **Step 4: Commit**

```bash
git add server/index.js
git commit -m "feat: express app wiring with password gate and SPA serving"
```

---

## Task 7: Vite config + React entry + shared constants

**Files:**
- Create: `vite.config.js`, `index.html`, `src/main.jsx`, `src/constants.js`

- [ ] **Step 1: Create `vite.config.js`**

```javascript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
});
```

- [ ] **Step 2: Create `index.html`** (Vite entry at repo root)

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>21-Day Fat Loss Hustle</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 3: Create `src/constants.js`**

```javascript
// Single source of truth for metric display on the frontend.
// Keys MUST match server/scoring.js METRICS.
export const METRIC_LIST = [
  { key: 'sleep',    emoji: '😴', label: 'Did you sleep 7+ hours?' },
  { key: 'water',    emoji: '💧', label: 'Did you drink 2+ liters of water?' },
  { key: 'protein',  emoji: '🍗', label: 'Did you hit 1–1.5g protein per kg bodyweight?' },
  { key: 'veggies',  emoji: '🥦', label: 'Did you hit your veggie/fruit quota?' },
  { key: 'carbs',    emoji: '🍞', label: 'Did you stay under your carb quota?' },
  { key: 'sugar',    emoji: '🍬', label: 'Did you stay below 100 cal from sugar?' },
  { key: 'oily',     emoji: '🍟', label: 'Did you stay below 100 cal from oily food?' },
  { key: 'exercise', emoji: '🏋️', label: 'Did you get some exercise (strength or cardio)?' },
  { key: 'steps',    emoji: '👟', label: 'Did you hit 10,000 steps today?' },
];
```

- [ ] **Step 4: Create `src/main.jsx`**

```javascript
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);
```

- [ ] **Step 5: Commit**

```bash
git add vite.config.js index.html src/main.jsx src/constants.js
git commit -m "feat: vite config, html entry, react bootstrap, metric constants"
```

---

## Task 8: API wrapper

**Files:**
- Create: `src/api.js`

- [ ] **Step 1: Write `src/api.js`**

```javascript
function getPassword() {
  return localStorage.getItem('challengePassword');
}

export function setPassword(value) {
  localStorage.setItem('challengePassword', value);
}

export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-challenge-password': getPassword() || '',
      ...options.headers,
    },
  });
  if (res.status === 401) {
    localStorage.removeItem('challengePassword');
    window.location.reload();
    return null;
  }
  return res.json();
}

export const getParticipants = () => apiFetch('/api/participants');
export const createParticipant = (name, hardestMetric) =>
  apiFetch('/api/participants', { method: 'POST', body: JSON.stringify({ name, hardestMetric }) });
export const getLeaderboard = (today) => apiFetch(`/api/leaderboard?today=${today}`);
export const getTodayLogs = (today) => apiFetch(`/api/logs/today?today=${today}`);
export const submitLog = (payload) =>
  apiFetch('/api/logs', { method: 'POST', body: JSON.stringify(payload) });

// Local date as 'YYYY-MM-DD' in the user's timezone (not UTC).
export function todayStr() {
  const d = new Date();
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d - tzOffset).toISOString().slice(0, 10);
}
```

- [ ] **Step 2: Commit**

```bash
git add src/api.js
git commit -m "feat: frontend api wrapper with password header and 401 handling"
```

---

## Task 9: PasswordGate + ScoreBar components

**Files:**
- Create: `src/components/PasswordGate.jsx`, `src/components/ScoreBar.jsx`

- [ ] **Step 1: Write `src/components/PasswordGate.jsx`**

```javascript
import React, { useState } from 'react';
import { apiFetch, setPassword } from '../api.js';

// Renders children only once a correct password is stored. Otherwise shows a
// full-screen prompt. Validates by hitting a gated endpoint.
export default function PasswordGate({ children }) {
  const [authed, setAuthed] = useState(Boolean(localStorage.getItem('challengePassword')));
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  if (authed) return children;

  async function submit(e) {
    e.preventDefault();
    localStorage.setItem('challengePassword', value);
    const res = await fetch('/api/participants', { headers: { 'x-challenge-password': value } });
    if (res.ok) {
      setPassword(value);
      setAuthed(true);
    } else {
      localStorage.removeItem('challengePassword');
      setError(true);
      setTimeout(() => setError(false), 600);
    }
  }

  return (
    <div className="gate">
      <form className={`gate-card ${error ? 'shake' : ''}`} onSubmit={submit}>
        <h1>💪 Fat Loss Hustle</h1>
        <p>Enter the challenge password to continue.</p>
        <input
          type="password"
          value={value}
          onChange={e => setValue(e.target.value)}
          placeholder="Password"
          autoFocus
        />
        {error && <div className="error">Incorrect password</div>}
        <button type="submit">Enter</button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Write `src/components/ScoreBar.jsx`**

```javascript
import React from 'react';

// Reusable progress bar. value/max drive the fill width.
export default function ScoreBar({ value, max }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="scorebar">
      <div className="scorebar-fill" style={{ width: `${pct}%` }} />
      <span className="scorebar-label">{value} / {max}</span>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/PasswordGate.jsx src/components/ScoreBar.jsx
git commit -m "feat: password gate and reusable score bar"
```

---

## Task 10: Leaderboard component

**Files:**
- Create: `src/components/Leaderboard.jsx`

- [ ] **Step 1: Write `src/components/Leaderboard.jsx`**

```javascript
import React, { useState } from 'react';
import ScoreBar from './ScoreBar.jsx';
import { METRIC_LIST } from '../constants.js';

// Shows Today / Overall tabs with sorted participant cards.
// `data` is the /api/leaderboard response.
export default function Leaderboard({ data }) {
  const [tab, setTab] = useState('today');
  if (!data) return null;

  const isToday = tab === 'today';
  const sorted = [...data.participants].sort((a, b) =>
    isToday ? b.todayScore - a.todayScore : b.overallScore - a.overallScore
  );
  const anyLogged = data.participants.some(p => p.logged || p.overallScore > 0);

  return (
    <div className="leaderboard">
      <div className="day-header">Day {data.dayNumber} of 21 — {data.today}</div>
      <div className="tabs">
        <button className={isToday ? 'active' : ''} onClick={() => setTab('today')}>Today</button>
        <button className={!isToday ? 'active' : ''} onClick={() => setTab('overall')}>Overall (21 days)</button>
      </div>

      {!anyLogged && (
        <div className="empty">🔥 Be the first to log today!</div>
      )}

      {sorted.map(p => {
        const value = isToday ? p.todayScore : p.overallScore;
        const max = isToday ? data.maxDaily : data.overallMax;
        return (
          <div className="card" key={p.id}>
            <div className="card-top">
              <span className="name">{p.name}</span>
              {isToday && p.logged && <span className="logged">✓ Logged</span>}
            </div>
            <ScoreBar value={value} max={max} />
            {isToday && (
              <div className="breakdown">
                {METRIC_LIST.map(m => (
                  <span
                    key={m.key}
                    className={`chip ${p.breakdown[m.key] ? 'hit' : 'miss'} ${m.key === p.hardestMetric ? 'hardest' : ''}`}
                    title={m.label}
                  >
                    {m.emoji}{m.key === p.hardestMetric ? '⭐' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/Leaderboard.jsx
git commit -m "feat: leaderboard with today/overall tabs and breakdown"
```

---

## Task 11: ParticipantPicker + NewParticipantModal

**Files:**
- Create: `src/components/ParticipantPicker.jsx`, `src/components/NewParticipantModal.jsx`

- [ ] **Step 1: Write `src/components/NewParticipantModal.jsx`**

```javascript
import React, { useState } from 'react';
import { METRIC_LIST } from '../constants.js';
import { createParticipant } from '../api.js';

// Captures a new name + their immutable hardest metric, then creates them.
// Calls onCreated(participant) on success.
export default function NewParticipantModal({ initialName = '', onCreated, onCancel }) {
  const [name, setName] = useState(initialName);
  const [hardest, setHardest] = useState('protein');
  const [error, setError] = useState('');

  async function save() {
    if (!name.trim()) { setError('Name required'); return; }
    const res = await createParticipant(name.trim(), hardest);
    if (res && res.id) {
      onCreated(res);
    } else {
      setError(res?.error || 'Could not create participant');
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h2>Add your name</h2>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoFocus />
        <label>Pick your hardest challenge (worth 2 pts ⭐):</label>
        <select value={hardest} onChange={e => setHardest(e.target.value)}>
          {METRIC_LIST.map(m => <option key={m.key} value={m.key}>{m.emoji} {m.label}</option>)}
        </select>
        {error && <div className="error">{error}</div>}
        <div className="modal-actions">
          <button onClick={onCancel} className="secondary">Cancel</button>
          <button onClick={save}>Save & continue</button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Write `src/components/ParticipantPicker.jsx`**

```javascript
import React, { useState } from 'react';
import NewParticipantModal from './NewParticipantModal.jsx';

// Dropdown of registered participants + an "Add my name" path.
// Calls onPick(participant) when a name is chosen or created.
export default function ParticipantPicker({ participants, onPick }) {
  const [adding, setAdding] = useState(false);

  function handleChange(e) {
    const val = e.target.value;
    if (val === '__add__') { setAdding(true); return; }
    const p = participants.find(x => String(x.id) === val);
    if (p) onPick(p);
  }

  return (
    <div className="picker">
      <label>Who are you?</label>
      <select defaultValue="" onChange={handleChange}>
        <option value="" disabled>Select your name…</option>
        {participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        <option value="__add__">➕ Add my name…</option>
      </select>

      {adding && (
        <NewParticipantModal
          onCreated={p => { setAdding(false); onPick(p); }}
          onCancel={() => setAdding(false)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/ParticipantPicker.jsx src/components/NewParticipantModal.jsx
git commit -m "feat: participant picker and new-participant modal"
```

---

## Task 12: DailyLog component

**Files:**
- Create: `src/components/DailyLog.jsx`

- [ ] **Step 1: Write `src/components/DailyLog.jsx`**

```javascript
import React, { useState, useEffect } from 'react';
import { METRIC_LIST } from '../constants.js';
import { getTodayLogs, submitLog, todayStr } from '../api.js';

// Checkbox form for the 9 metrics for `participant`. Pre-fills from today's
// existing log if present. Hardest metric highlighted. Upserts on submit.
export default function DailyLog({ participant, onSubmitted }) {
  const today = todayStr();
  const empty = Object.fromEntries(METRIC_LIST.map(m => [m.key, false]));
  const [values, setValues] = useState(empty);

  useEffect(() => {
    let active = true;
    getTodayLogs(today).then(logs => {
      if (!active || !logs) return;
      const mine = logs.find(l => l.participant_id === participant.id);
      if (mine) {
        setValues(Object.fromEntries(METRIC_LIST.map(m => [m.key, Boolean(mine[m.key])])));
      }
    });
    return () => { active = false; };
  }, [participant.id, today]);

  function toggle(key) {
    setValues(v => ({ ...v, [key]: !v[key] }));
  }

  async function submit() {
    await submitLog({ participantId: participant.id, logDate: today, ...values });
    onSubmitted();
  }

  return (
    <div className="dailylog">
      <h2>{participant.name} — today's log</h2>
      {METRIC_LIST.map(m => {
        const isHardest = m.key === participant.hardestMetric;
        return (
          <label key={m.key} className={`metric ${values[m.key] ? 'checked' : ''} ${isHardest ? 'hardest' : ''}`}>
            <input type="checkbox" checked={values[m.key]} onChange={() => toggle(m.key)} />
            <span className="metric-label">{m.emoji} {m.label}</span>
            {isHardest && <span className="badge">⭐ 2 pts</span>}
          </label>
        );
      })}
      <button className="submit" onClick={submit}>Save today's log</button>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/DailyLog.jsx
git commit -m "feat: daily log checkbox form with hardest-metric highlight"
```

---

## Task 13: Pages + App composition

**Files:**
- Create: `src/pages/Home.jsx`, `src/pages/LogEntry.jsx`, `src/App.jsx`

- [ ] **Step 1: Write `src/pages/Home.jsx`**

```javascript
import React, { useEffect, useState } from 'react';
import Leaderboard from '../components/Leaderboard.jsx';
import { getLeaderboard, todayStr } from '../api.js';

export default function Home({ onLogClick }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    getLeaderboard(todayStr()).then(setData);
  }, []);

  return (
    <div className="page">
      <Leaderboard data={data} />
      <button className="fab" onClick={onLogClick}>📝 Log my day</button>
    </div>
  );
}
```

- [ ] **Step 2: Write `src/pages/LogEntry.jsx`**

```javascript
import React, { useEffect, useState } from 'react';
import ParticipantPicker from '../components/ParticipantPicker.jsx';
import DailyLog from '../components/DailyLog.jsx';
import { getParticipants } from '../api.js';

export default function LogEntry({ onDone }) {
  const [participants, setParticipants] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    getParticipants().then(ps => setParticipants(ps || []));
  }, []);

  return (
    <div className="page">
      <button className="back" onClick={onDone}>← Leaderboard</button>
      {!selected ? (
        <ParticipantPicker participants={participants} onPick={setSelected} />
      ) : (
        <DailyLog participant={selected} onSubmitted={onDone} />
      )}
    </div>
  );
}
```

- [ ] **Step 3: Write `src/App.jsx`**

```javascript
import React, { useState } from 'react';
import PasswordGate from './components/PasswordGate.jsx';
import Home from './pages/Home.jsx';
import LogEntry from './pages/LogEntry.jsx';

export default function App() {
  const [view, setView] = useState('home');

  return (
    <PasswordGate>
      {view === 'home'
        ? <Home onLogClick={() => setView('log')} />
        : <LogEntry onDone={() => setView('home')} />}
    </PasswordGate>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/pages/Home.jsx src/pages/LogEntry.jsx src/App.jsx
git commit -m "feat: home and log-entry pages composed under password gate"
```

---

## Task 14: Styles (mobile-first)

**Files:**
- Create: `src/styles.css`

- [ ] **Step 1: Write `src/styles.css`**

```css
:root {
  --bg: #fff7ed; --card: #ffffff; --accent: #f97316; --accent-dark: #ea580c;
  --hit: #16a34a; --miss: #d1d5db; --text: #1f2937; --gold: #fbbf24;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
.page { max-width: 480px; margin: 0 auto; padding: 16px 16px 96px; }
button { cursor: pointer; border: none; border-radius: 10px; padding: 12px 16px; font-size: 16px; font-weight: 600; background: var(--accent); color: #fff; }
button.secondary { background: #e5e7eb; color: var(--text); }
input, select { width: 100%; padding: 12px; font-size: 16px; border: 2px solid #e5e7eb; border-radius: 10px; margin: 8px 0; }

/* Password gate */
.gate { position: fixed; inset: 0; background: var(--accent); display: flex; align-items: center; justify-content: center; padding: 24px; }
.gate-card { background: #fff; border-radius: 16px; padding: 24px; width: 100%; max-width: 360px; text-align: center; }
.shake { animation: shake 0.5s; }
@keyframes shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-8px)} 75%{transform:translateX(8px)} }
.error { color: #dc2626; font-size: 14px; margin: 4px 0; }

/* Day header + tabs */
.day-header { font-size: 20px; font-weight: 800; text-align: center; margin: 8px 0 16px; color: var(--accent-dark); }
.tabs { display: flex; gap: 8px; margin-bottom: 16px; }
.tabs button { flex: 1; background: #fff; color: var(--text); border: 2px solid #e5e7eb; }
.tabs button.active { background: var(--accent); color: #fff; border-color: var(--accent); }

/* Cards */
.card { background: var(--card); border-radius: 14px; padding: 14px; margin-bottom: 12px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.card-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.name { font-weight: 700; font-size: 17px; }
.logged { color: var(--hit); font-weight: 700; font-size: 13px; }
.empty { text-align: center; padding: 32px; font-size: 18px; color: var(--accent-dark); font-weight: 700; }

/* Score bar */
.scorebar { position: relative; background: #f3f4f6; border-radius: 999px; height: 22px; overflow: hidden; }
.scorebar-fill { background: var(--accent); height: 100%; transition: width .3s; }
.scorebar-label { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; }

/* Breakdown chips */
.breakdown { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.chip { font-size: 18px; padding: 4px 6px; border-radius: 8px; background: #f3f4f6; opacity: .35; }
.chip.hit { opacity: 1; background: #dcfce7; }
.chip.hardest { outline: 2px solid var(--gold); }

/* Daily log */
.metric { display: flex; align-items: center; gap: 10px; padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; margin-bottom: 8px; }
.metric.checked { border-color: var(--hit); background: #f0fdf4; }
.metric.hardest { border-color: var(--gold); }
.metric input { width: auto; margin: 0; }
.metric-label { flex: 1; font-size: 15px; }
.badge { background: var(--gold); color: #78350f; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
.submit { width: 100%; margin-top: 12px; }

/* Picker + modal */
.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.4); display: flex; align-items: center; justify-content: center; padding: 24px; }
.modal { background: #fff; border-radius: 16px; padding: 20px; width: 100%; max-width: 380px; }
.modal-actions { display: flex; gap: 8px; margin-top: 12px; }
.modal-actions button { flex: 1; }

/* Nav */
.fab { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); box-shadow: 0 4px 12px rgba(0,0,0,.2); }
.back { background: none; color: var(--accent-dark); padding-left: 0; }
```

- [ ] **Step 2: Verify build compiles**

Run: `npm run build`
Expected: `vite build` succeeds, `dist/` produced with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/styles.css
git commit -m "feat: mobile-first warm styling"
```

---

## Task 15: Railway deploy config + README

**Files:**
- Create: `railway.json`, `README.md`

- [ ] **Step 1: Create `railway.json`**

```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": { "builder": "NIXPACKS", "buildCommand": "npm install && npm run build" },
  "deploy": { "startCommand": "npm start", "restartPolicyType": "ON_FAILURE" }
}
```

- [ ] **Step 2: Create `README.md`**

```markdown
# 21-Day Fat Loss Hustle Tracker

Shared-password leaderboard for a 21-day habit challenge.

## Local development
1. `npm install`
2. `docker compose up -d`  (starts Postgres on :5432)
3. Copy env: `cp .env.example .env`
4. `npm run dev`  (Vite on :5173, API on :3000)
5. Open http://localhost:5173 — password is `hustle21` (from `.env`)

## Tests
`npm test`  (requires `docker compose up -d`)

## Deploy (Railway)
1. Create a Railway project, add the PostgreSQL plugin (`DATABASE_URL` auto-set).
2. Set env vars in the dashboard: `CHALLENGE_START_DATE`, `CHALLENGE_PASSWORD`.
3. Deploy — `npm run build` produces `dist/`, `npm start` serves it + the API.
```

- [ ] **Step 3: Full local end-to-end check**

Run: `npm run build && node --env-file=.env server/index.js`, then open
http://localhost:3000. Verify: password prompt → leaderboard empty state →
add a name + hardest metric → log metrics → return to leaderboard showing the
score with the 2x bonus reflected. Stop the server.

- [ ] **Step 4: Commit**

```bash
git add railway.json README.md
git commit -m "chore: railway deploy config and readme"
```

---

## Definition of Done Verification

After Task 15, confirm each spec requirement:

- [ ] Name picker on every visit; new names added inline with hardest challenge → Tasks 11, 13
- [ ] Log all 9 metrics via checkboxes → Task 12
- [ ] Score correct with 2x bonus → Task 2 (tested), reflected in Task 5 leaderboard
- [ ] Leaderboard today's scores, sorted → Task 10
- [ ] Leaderboard overall cumulative across 21 days → Tasks 5, 10
- [ ] Day counter from `CHALLENGE_START_DATE` → Task 2 (tested)
- [ ] Deployed on Railway, public URL → Task 15 (manual deploy step)
- [ ] Mobile usable at 375px → Task 14 (max-width 480, single column)
- [ ] Password gate: wrong/missing → 401, frontend re-prompts → Tasks 6, 9
- [ ] Unit tests pass for scoring + key API tests → Tasks 2, 5

Run final: `npm test && npm run build`. Both must pass clean.
