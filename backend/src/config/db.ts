import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from './env';

const requiresSsl =
  env.DATABASE_URL.includes('sslmode=require') ||
  (env.NODE_ENV === 'production' && !env.DATABASE_URL.includes('@db:'));

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: requiresSsl ? { rejectUnauthorized: false } : false
});

pool.on('error', (error: Error) => {
  console.error('❌ Unexpected PostgreSQL pool error:', error.message);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: readonly unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params ? [...params] : undefined);
}

export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

export interface DatabaseHealthResult {
  ok: boolean;
  latencyMs: number;
  serverTime?: string;
  error?: string;
}

export async function checkDatabaseConnection(): Promise<DatabaseHealthResult> {
  const start = Date.now();
  try {
    const result = await pool.query<{ now: Date }>('SELECT NOW() AS now');
    const latencyMs = Date.now() - start;
    return {
      ok: true,
      latencyMs,
      serverTime: result.rows[0]?.now.toISOString()
    };
  } catch (error) {
    const latencyMs = Date.now() - start;
    return {
      ok: false,
      latencyMs,
      error: error instanceof Error ? error.message : 'Unknown database error'
    };
  }
}

export async function ensureSchemaUpdates(): Promise<void> {
  await pool.query(`
    ALTER TABLE circle_systems
      ADD COLUMN IF NOT EXISTS session_mode VARCHAR(20) NOT NULL DEFAULT 'Individual';
  `);

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_circle_systems_session_mode'
      ) THEN
        ALTER TABLE circle_systems
          ADD CONSTRAINT chk_circle_systems_session_mode
          CHECK (session_mode IN ('Individual', 'Group'));
      END IF;
    END $$;
  `);

  await pool.query(`
    ALTER TABLE announcements
      ADD COLUMN IF NOT EXISTS attachment_url TEXT,
      ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255),
      ADD COLUMN IF NOT EXISTS attachment_mime VARCHAR(120),
      ADD COLUMN IF NOT EXISTS attachment_size INT;
  `);
}

export async function closeDatabasePool(): Promise<void> {
  await pool.end();
}
