import pg from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  // Fail loudly: without this, pg silently defaults to localhost:5432, which on
  // Railway surfaces as a confusing ECONNREFUSED ::1:5432 far from the cause.
  throw new Error(
    'DATABASE_URL is not set. On Railway, reference the Postgres plugin in the ' +
    'app service Variables (e.g. DATABASE_URL=${{Postgres.DATABASE_URL}}).'
  );
}

// Use SSL only for external/public connections. Local Postgres and Railway's
// private network (*.railway.internal) don't use SSL.
const isLocal = /localhost|127\.0\.0\.1|::1|\.railway\.internal/.test(connectionString);

export const pool = new pg.Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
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
