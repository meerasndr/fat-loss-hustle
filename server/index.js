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
