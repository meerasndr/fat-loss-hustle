# 21-Day Fat Loss Hustle Tracker

Shared-password leaderboard for a 21-day habit challenge. Participants log 9 daily
habit metrics, pick one "hardest challenge" worth double points, and see each
other's scores on a live leaderboard.

## Local development
1. `npm install`
2. `docker compose up -d`  (starts Postgres on :5432)
3. Copy env: `cp .env.example .env`
4. `npm run dev`  (Vite on :5173, API on :3000)
5. Open http://localhost:5173 — password is `hustle21` (from `.env`)

## Tests
`npm test`  (requires `docker compose up -d`)

## Production build (single Express service)
`npm run build && npm start` — Vite builds the SPA into `dist/`, which Express
serves alongside the `/api` routes on `PORT` (default 3000).

## Deploy (Railway)
1. Create a Railway project, add the PostgreSQL plugin (`DATABASE_URL` auto-set).
2. Set env vars in the dashboard: `CHALLENGE_START_DATE` (e.g. `2026-06-08`) and
   `CHALLENGE_PASSWORD` (e.g. `hustle21`).
3. Deploy — `npm run build` produces `dist/`, `npm start` serves it + the API.

## Environment variables
| Var | Source | Purpose |
|-----|--------|---------|
| `DATABASE_URL` | Railway plugin (auto) | Postgres connection |
| `PORT` | Railway (auto) | Server port (default 3000) |
| `CHALLENGE_START_DATE` | manual | Drives the "Day X of 21" counter |
| `CHALLENGE_PASSWORD` | manual | Shared password gate |
