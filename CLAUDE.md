# CLAUDE.md — 21-Day Fat Loss Hustle Tracker

## Project Overview

A shared leaderboard app for a 21-day fat loss challenge. Participants log daily habit scores, choose their personal "hardest challenge" for a 2x point bonus, and see each other's progress in real time.

**Stack**: React (Vite) + Node.js/Express + PostgreSQL (Railway-managed) — all hosted on Railway.
**Auth**: Shared password (single env variable). No user accounts or sessions. Password is prompted once on first visit, stored in `localStorage`, and sent as a header on every API call. Backend rejects requests without it.
**Target users**: ~5–15 co-hustlers. Not public. Shared by link.

---

## Tech Stack & Constraints

- **Frontend**: React + Vite (served from Express in production, or via Vite dev server locally)
- **Backend**: Node.js + Express (REST API)
- **Database**: PostgreSQL on Railway (use `pg` npm package, no ORM — raw SQL is fine)
- **Deployment**: Railway — single service with both frontend (built) and backend
- **Auth**: Single shared password via `CHALLENGE_PASSWORD` env variable. No auth libraries, no sessions, no bcrypt. Header-based check only (`x-challenge-password`).
- **Environment variables**: `DATABASE_URL` (provided by Railway PostgreSQL plugin)

---

## Core Data Model

### `participants` table
```sql
CREATE TABLE participants (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  hardest_metric TEXT NOT NULL,  -- the metric they've chosen for 2x points
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### `daily_logs` table
```sql
CREATE TABLE daily_logs (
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

---

## Scoring Rubric

The 9 tracked metrics, each worth 1 point by default:

| Metric Key | Question |
|------------|----------|
| `sleep` | Did you sleep 7+ hours? |
| `water` | Did you drink 2+ liters of water? |
| `protein` | Did you hit 1–1.5g protein per kg of bodyweight? |
| `veggies` | Did you hit your veggie/fruit quota? |
| `carbs` | Did you stay under your carb quota? |
| `sugar` | Did you stay below 100 cal from sugar? |
| `oily` | Did you stay below 100 cal from oily food? |
| `exercise` | Did you get some exercise (strength or cardio)? |
| `steps` | Did you hit 10,000 steps today? |

**2x Bonus Rule**: Each participant picks their single "hardest challenge" when they first register. That metric scores 2 points instead of 1 for them. Max daily score = 10 (all 9 metrics + 1 bonus for the hardest).

### Score Calculation Logic
```javascript
function calculateScore(log, hardestMetric) {
  const metrics = ['sleep', 'water', 'protein', 'veggies', 'carbs', 'sugar', 'oily', 'exercise', 'steps'];
  return metrics.reduce((total, metric) => {
    if (!log[metric]) return total;
    return total + (metric === hardestMetric ? 2 : 1);
  }, 0);
}

const MAX_DAILY_SCORE = 10; // 8 regular metrics (1pt each) + hardest metric (2pt) = 10
```

---

## Application Flow

### Every Visit (no sessions, no auth)
The app has no memory of who you are between visits. Every time someone opens the app, they:
1. See the leaderboard (everyone's scores) — the default view
2. To log, they select their name from a dropdown of registered participants
3. If their name isn't in the list yet, they add it — and at that point also pick their **hardest challenge**
4. Once a name is selected, they see today's checkboxes (pre-filled if already submitted, empty if not)
5. Submit or update today's log

### New Name Registration
- Happens inline — no separate registration page
- Triggered when someone types a name not in the dropdown
- Prompts: name + hardest challenge picker
- On save, the participant is created and they proceed directly to the log form

### Name Dropdown Behavior
- Always visible at the top of the log entry flow
- Lists all registered participants alphabetically
- Has an "Add my name" / text input option for new participants
- Selecting a name loads their hardest challenge and today's log state from the server

### Daily Log Entry
- Each metric shown as a checkbox with the plain-English question
- Their hardest challenge is visually highlighted (e.g., ★ or badge "2pts")
- Submit button saves/upserts the day's log
- After submission, redirect to leaderboard view

### Leaderboard View
- **Two tabs or sections**: "Today" and "Overall (21 days)"
- Today: each participant's score for today out of 10, with a progress bar
- Overall: cumulative score across all logged days, out of (days elapsed × 10)
- Show a small breakdown: which metrics they hit today
- Participants sorted by score (highest first)
- Show the day number (Day X of 21) prominently

---

## Shared Password (Lightweight Auth)

### How it works
- `CHALLENGE_PASSWORD` is set as an env variable in Railway
- On first app load, if no password is found in `localStorage`, show a full-screen password prompt
- On correct entry, store it in `localStorage` as `challengePassword`
- Every API call sends it as a custom header: `x-challenge-password: <value>`
- Backend middleware checks this header on all `/api/*` routes and returns `401` if missing or wrong
- No sessions, no tokens, no expiry — just a plain string comparison

### Frontend (api.js)
```javascript
function getPassword() {
  return localStorage.getItem('challengePassword');
}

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
    window.location.reload(); // forces password prompt again
  }
  return res.json();
}
```

### Backend middleware (server/index.js)
```javascript
app.use('/api', (req, res, next) => {
  const provided = req.headers['x-challenge-password'];
  if (provided !== process.env.CHALLENGE_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});
```

### Password prompt UI
- Full-screen overlay, shown before anything else renders
- Simple input + submit, no username field
- Wrong password: shake animation + "Incorrect password" message
- Correct password: stored in `localStorage`, overlay dismissed, app loads normally

### Environment variables (add to Railway)
```
CHALLENGE_PASSWORD  — e.g. "hustle21" — set manually in Railway dashboard
```

---

## API Endpoints

```
POST   /api/participants          — Register a new participant (name + hardestMetric)
GET    /api/participants          — List all participants

POST   /api/logs                  — Submit or update today's log
GET    /api/logs/today            — All participants' logs for today
GET    /api/logs/all              — All logs for all participants (for overall leaderboard)
GET    /api/leaderboard           — Pre-computed leaderboard (today + overall) — preferred
```

All responses are JSON. No auth headers needed.

### `POST /api/participants` body
```json
{
  "name": "Meera",
  "hardestMetric": "protein"
}
```

### `POST /api/logs` body
```json
{
  "participantId": 1,
  "logDate": "2025-06-08",
  "sleep": true,
  "water": true,
  "protein": false,
  "veggies": true,
  "carbs": true,
  "sugar": false,
  "oily": true,
  "exercise": true,
  "steps": false
}
```

---

## Frontend Structure

```
src/
  components/
    Leaderboard.jsx       — Today + Overall tabs, sorted participant cards
    DailyLog.jsx          — Checkbox form for the 9 metrics
    ParticipantPicker.jsx — Dropdown to pick name + "Add new" flow
    NewParticipantModal.jsx — Name input + hardest challenge picker
    ScoreBar.jsx          — Reusable progress bar for scores
  pages/
    Home.jsx              — Leaderboard view (default)
    LogEntry.jsx          — Daily log entry view
  api.js                  — Fetch wrapper for all API calls
  App.jsx
  main.jsx
```

---

## UX & Design Notes

- **Warm, energetic aesthetic** — this is a fitness challenge, not a finance app. Use bold typography, clear color coding (green = hit, gray = missed)
- **Mobile-first** — participants will likely log on phones
- **No login friction** — name picker on every visit is the only gate; this is intentional
- **Today's date** is always shown prominently (e.g., "Day 4 of 21 — June 11")
- **Hardest challenge** should be visually distinct in the log form (e.g., gold star, "⭐ 2 pts" badge)
- **Already submitted today?** Show a "✓ Logged" state on their card in the leaderboard. Allow re-editing until midnight.
- **Empty state**: If it's Day 1 and no one has logged yet, show an encouraging empty state ("Be the first to log today!")
- Use **emoji sparingly** — maybe one per metric label to make scanning faster on mobile

---

## Backend Notes

- Use `upsert` (INSERT ... ON CONFLICT DO UPDATE) for log entries — so participants can correct today's entry
- The challenge start date should be stored in an env variable `CHALLENGE_START_DATE` (format: `YYYY-MM-DD`) — this drives the "Day X of 21" counter
- `log_date` should always be stored as the local date the user sees, not UTC. Either accept it from the client or use a fixed timezone. **Recommendation**: Accept `logDate` from the client (a plain `YYYY-MM-DD` string) — don't auto-derive it server-side
- Run `CREATE TABLE IF NOT EXISTS` on server startup so Railway deployments are self-initializing

---

## Railway Deployment Setup

### `railway.json` or `Procfile`
The server should:
1. Build the React app (`vite build`)
2. Serve the built `dist/` folder as static files from Express
3. Expose REST API under `/api/`

### Environment Variables (set in Railway dashboard)
```
DATABASE_URL        — auto-set by Railway PostgreSQL plugin
PORT                — auto-set by Railway (use process.env.PORT || 3000)
CHALLENGE_START_DATE — e.g. 2025-06-08 (set manually)
CHALLENGE_PASSWORD  — e.g. "hustle21" (set manually)
```

### `package.json` scripts
```json
{
  "scripts": {
    "dev": "concurrently \"vite\" \"node server/index.js\"",
    "build": "vite build",
    "start": "node server/index.js"
  }
}
```

In `server/index.js`, serve `dist/` statically and fall back to `dist/index.html` for all non-API routes (for client-side routing).

---

## Out of Scope (do not build)

- User authentication or passwords
- Email notifications or reminders
- Admin panel or data export
- Charts or graphs (nice to have later, skip for v1)
- Individual bodyweight or macro tracking (this is habit tracking only)
- Multi-challenge support (this is one 21-day run)

---

## Definition of Done (v1)

- [ ] Participant selects their name from a dropdown on every visit; new names can be added inline along with their hardest challenge
- [ ] Participant can log all 9 metrics for today via checkboxes
- [ ] Score is calculated correctly with 2x bonus for their hardest challenge
- [ ] Leaderboard shows today's scores for all participants, sorted
- [ ] Leaderboard shows overall (cumulative) scores for all 21 days
- [ ] Day counter works correctly from `CHALLENGE_START_DATE`
- [ ] Deployed on Railway, accessible via public URL
- [ ] Mobile usable (no broken layouts on 375px screens)
- [ ] Shared password gate works — wrong/missing password returns 401, frontend re-prompts