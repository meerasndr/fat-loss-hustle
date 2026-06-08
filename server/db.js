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
