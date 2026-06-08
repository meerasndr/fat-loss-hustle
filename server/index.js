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

// API error handler: a rejected handler (forwarded via wrap()) returns 500
// instead of crashing the single shared process.
app.use('/api', (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

// Serve the built SPA and fall back to index.html for client routing.
const dist = path.join(__dirname, '..', 'dist');
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

// Last-resort guard: log instead of letting an unexpected rejection take the
// process down for everyone.
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));

const port = process.env.PORT || 3000;
initSchema()
  .then(() => app.listen(port, () => console.log(`Listening on ${port}`)))
  .catch(err => { console.error('Schema init failed', err); process.exit(1); });
