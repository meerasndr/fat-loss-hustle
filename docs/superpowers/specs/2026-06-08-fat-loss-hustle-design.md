# Design — 21-Day Fat Loss Hustle Tracker

**Date:** 2026-06-08
**Status:** Approved (design phase)
**Source spec:** `CLAUDE.md`

## Overview

A shared leaderboard app for a 21-day fat loss challenge. Participants log daily
habit scores across 9 metrics, pick a personal "hardest challenge" for a 2x point
bonus, and see each other's progress on a live leaderboard. No accounts — a single
shared password gates the whole app. Target: 5–15 people, shared by link.

## Tech Stack & Constraints

- **Frontend:** React + Vite. No router — two views toggled by local state.
- **Backend:** Node.js + Express, REST API under `/api/*`.
- **Database:** PostgreSQL via raw `pg` (no ORM).
- **Auth:** Single shared password (`CHALLENGE_PASSWORD`) compared against an
  `x-challenge-password` header. No sessions, tokens, bcrypt, or auth libraries.
- **Deployment:** Single Railway service serving built `dist/` + the API.
- **Local dev:** `docker-compose.yml` provides Postgres.

## Architecture

Single Railway service. Express serves the built React SPA (`dist/`) as static
files and exposes the REST API. SPA fallback routes all non-`/api` paths to
`dist/index.html`. The password gate wraps the frontend as a full-screen overlay
that renders before anything else.

```
fat-loss-hustle/
  server/
    index.js        — Express app, static serving, SPA fallback, password middleware
    db.js           — pg Pool + CREATE TABLE IF NOT EXISTS on startup
    scoring.js      — calculateScore() + day-counter helpers (pure, unit-tested)
    routes.js       — /api/participants, /api/logs, /api/leaderboard
  src/
    components/
      Leaderboard.jsx        — Today + Overall tabs, sorted participant cards
      DailyLog.jsx           — Checkbox form for the 9 metrics
      ParticipantPicker.jsx  — Dropdown to pick name + "Add new" flow
      NewParticipantModal.jsx— Name input + hardest challenge picker
      ScoreBar.jsx           — Reusable progress bar for scores
      PasswordGate.jsx       — Full-screen password overlay
    pages/
      Home.jsx               — Leaderboard view (default)
      LogEntry.jsx           — Daily log entry view
    api.js                   — Fetch wrapper (injects password header, handles 401)
    App.jsx                  — View toggle (home | log) via local state
    main.jsx
  test/
    scoring.test.js          — unit tests for calculateScore + day counter
    api.test.js              — upsert + leaderboard endpoint tests
  docker-compose.yml         — local Postgres
  railway.json
  package.json
  .env.example
```

## Data Model

### `participants`
```sql
CREATE TABLE IF NOT EXISTS participants (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  hardest_metric TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### `daily_logs`
```sql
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
```

Both tables are created on server startup so Railway deploys are self-initializing.

## Scoring Rubric

9 metrics, 1 point each by default. Each participant's single chosen "hardest
metric" scores 2 points. Max daily score = 10 (8 regular × 1 + hardest × 2).

```javascript
const METRICS = ['sleep','water','protein','veggies','carbs','sugar','oily','exercise','steps'];

function calculateScore(log, hardestMetric) {
  return METRICS.reduce((total, metric) => {
    if (!log[metric]) return total;
    return total + (metric === hardestMetric ? 2 : 1);
  }, 0);
}

const MAX_DAILY_SCORE = 10;
```

Scoring is computed **server-side** in `scoring.js` and exposed only through the
leaderboard endpoint — the frontend never re-implements the rubric.

## Day Counter

`dayNumber = floor((today − CHALLENGE_START_DATE) / 1 day) + 1`, clamped to the
1–21 range for display. Driven by the `CHALLENGE_START_DATE` env var. Pure helper
in `scoring.js`, unit-tested.

## API Endpoints

All under `/api/*`, all gated by the password middleware. All JSON.

```
POST   /api/participants   — Register (name + hardestMetric)
GET    /api/participants   — List all participants (alphabetical)
POST   /api/logs           — Upsert today's log
GET    /api/logs/today     — All participants' logs for today
GET    /api/logs/all       — All logs (for overall leaderboard)
GET    /api/leaderboard    — Pre-computed today + overall scores (preferred)
```

### `POST /api/participants`
Body: `{ "name": "Meera", "hardestMetric": "protein" }`
- `hardestMetric` must be one of the 9 valid keys → else `400`.
- Duplicate name → `409` (friendly message surfaced in the modal).

### `POST /api/logs`
Body: `{ participantId, logDate: "YYYY-MM-DD", sleep, water, ... steps }`
- `logDate` accepted verbatim from the client (no server-side UTC derivation).
- Upsert via `INSERT ... ON CONFLICT (participant_id, log_date) DO UPDATE`.
- Unknown participant or malformed date → `400`.

### `GET /api/leaderboard`
Returns, for each participant: today's score (out of 10) with the per-metric
breakdown, and cumulative overall score. Includes the current day number.

## Leaderboard Scoring Decisions

- **Overall denominator** = `(currentDayNumber × 10)` for every participant.
  Late joiners are measured against the same challenge-wide maximum (spec-literal).
- **Hardest metric** is chosen once at registration and is **immutable** — no
  edit endpoint, no PATCH.
- Participants sorted by score, highest first (per tab).

## Application Flow

The app has no memory of who you are between visits.

1. **Password gate** — on load, if `localStorage.challengePassword` is absent,
   show a full-screen prompt. Correct entry stores the value and dismisses the
   overlay; wrong entry shakes + shows "Incorrect password".
2. **Home (default)** — `GET /api/leaderboard`; Today / Overall tabs; sorted
   cards; per-metric breakdown; "✓ Logged" state; "Day X of 21" header; an
   encouraging empty state when no one has logged.
3. **Log entry** — pick a name in `ParticipantPicker` (or add a new one via
   `NewParticipantModal`, which also captures the hardest challenge). On select,
   `LogEntry` loads the participant's hardest metric + today's log (pre-filled if
   submitted). Hardest metric is highlighted (⭐ "2 pts"). Submit upserts and
   redirects to Home.

## Frontend Auth Wrapper

```javascript
function getPassword() { return localStorage.getItem('challengePassword'); }

async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-challenge-password': getPassword(),
      ...options.headers,
    },
  });
  if (res.status === 401) {
    localStorage.removeItem('challengePassword');
    window.location.reload();
  }
  return res.json();
}
```

## Backend Auth Middleware

```javascript
app.use('/api', (req, res, next) => {
  if (req.headers['x-challenge-password'] !== process.env.CHALLENGE_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});
```

## Error Handling Summary

| Condition | Response |
|---|---|
| Missing/wrong password | `401` → frontend clears storage + reloads |
| Duplicate participant name | `409` → message in modal |
| Invalid hardestMetric | `400` |
| Unknown participant / bad date on log | `400` |
| Empty leaderboard (Day 1, no logs) | encouraging empty state (UI) |

## Testing

- **`scoring.test.js`** (TDD): `calculateScore` across hit/miss combinations,
  the 2x bonus, max-score boundary, and the day-counter helper (start date,
  mid-challenge, clamping).
- **`api.test.js`**: log upsert (insert then update same `participant_id`/
  `log_date` collapses to one row) and leaderboard aggregation correctness.

## UX & Design Notes

- Warm, energetic aesthetic. Bold type. Green = hit, gray = missed.
- Mobile-first; no broken layouts at 375px.
- "Day X of 21 — <date>" shown prominently.
- Hardest challenge visually distinct (gold star / "⭐ 2 pts" badge).
- One emoji per metric label for fast scanning. Emoji used sparingly elsewhere.
- Re-editing today's log allowed until midnight (upsert).

## Deployment

- `railway.json` / build: `vite build` → Express serves `dist/` + `/api`.
- `package.json` scripts: `dev` (concurrently vite + node), `build`, `start`.
- Env vars (Railway dashboard): `DATABASE_URL` (auto), `PORT` (auto),
  `CHALLENGE_START_DATE` (manual), `CHALLENGE_PASSWORD` (manual).
- `.env.example` documents all four.

## Out of Scope

User accounts/sessions, email notifications/reminders, admin panel or data
export, charts/graphs, individual bodyweight/macro tracking, multi-challenge
support.

## Definition of Done (v1)

- [ ] Name picker on every visit; new names added inline with hardest challenge
- [ ] Log all 9 metrics for today via checkboxes
- [ ] Score correct with 2x bonus for hardest challenge
- [ ] Leaderboard: today's scores, sorted
- [ ] Leaderboard: overall cumulative scores across 21 days
- [ ] Day counter correct from `CHALLENGE_START_DATE`
- [ ] Deployed on Railway, public URL
- [ ] Mobile usable at 375px
- [ ] Password gate works — wrong/missing → 401, frontend re-prompts
- [ ] Unit tests pass for scoring + key API tests
