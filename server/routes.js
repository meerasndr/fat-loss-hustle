import express from 'express';
import { pool } from './db.js';
import { METRICS, MAX_DAILY_SCORE, calculateScore, dayNumber } from './scoring.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Wrap an async handler so a rejected promise is forwarded to Express's error
// middleware instead of becoming an unhandled rejection (which would crash the
// single shared process).
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

export function makeRouter() {
  const router = express.Router();

  router.post('/participants', wrap(async (req, res) => {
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
  }));

  router.get('/participants', wrap(async (_req, res) => {
    const { rows } = await pool.query(
      'SELECT id, name, hardest_metric FROM participants ORDER BY name ASC'
    );
    res.json(rows.map(p => ({ id: p.id, name: p.name, hardestMetric: p.hardest_metric })));
  }));

  router.post('/logs', wrap(async (req, res) => {
    const { participantId, logDate } = req.body;
    if (!participantId || !DATE_RE.test(logDate || '')) {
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
  }));

  router.get('/logs/today', wrap(async (req, res) => {
    const today = req.query.today;
    if (!DATE_RE.test(today || '')) {
      return res.status(400).json({ error: 'Invalid today date' });
    }
    const { rows } = await pool.query('SELECT * FROM daily_logs WHERE log_date = $1', [today]);
    res.json(rows);
  }));

  router.get('/leaderboard', wrap(async (req, res) => {
    const today = req.query.today;
    const startDate = process.env.CHALLENGE_START_DATE;
    if (!DATE_RE.test(today || '')) {
      return res.status(400).json({ error: 'Invalid today date' });
    }
    // Fall back to day 1 if CHALLENGE_START_DATE is unset, so a forgotten env
    // var degrades gracefully instead of rendering "Day NaN".
    const day = DATE_RE.test(startDate || '') ? dayNumber(startDate, today) : 1;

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
      maxDaily: MAX_DAILY_SCORE,
      overallMax: day * MAX_DAILY_SCORE,
      today,
      participants: result,
    });
  }));

  return router;
}

// pg returns DATE columns as JS Date objects at local midnight; format from
// local components so we don't shift the day via UTC conversion.
function toDateStr(d) {
  if (typeof d === 'string') return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
