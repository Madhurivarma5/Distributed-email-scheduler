import { Pool } from 'pg';
import { config } from './config';

export const db = new Pool({ connectionString: config.databaseUrl });

// Creates tables on startup if they don't exist yet
export async function initDb() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS emails (
      id           UUID PRIMARY KEY,
      user_email   TEXT NOT NULL,
      recipient    TEXT NOT NULL,
      subject      TEXT NOT NULL,
      body         TEXT NOT NULL,
      sender       TEXT NOT NULL,
      scheduled_at TIMESTAMPTZ NOT NULL,
      sent_at      TIMESTAMPTZ,
      status       TEXT NOT NULL DEFAULT 'scheduled',
      error        TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS slack_connections (
      user_email  TEXT PRIMARY KEY,
      webhook_url TEXT NOT NULL,
      channel     TEXT
    );
  `);
}