import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from './env';
import { PROTECTED_OWNER_EMAIL } from './owner';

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
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS can_delete_users BOOLEAN NOT NULL DEFAULT FALSE;
  `);

  await pool.query(
    `UPDATE users
     SET can_delete_users = TRUE
     WHERE LOWER(email) = LOWER($1) AND can_delete_users = FALSE`,
    [PROTECTED_OWNER_EMAIL]
  );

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

  await pool.query(`
    ALTER TABLE schedules
      ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'Approved',
      ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS student_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS student_confirmed_at TIMESTAMPTZ;
  `);

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_schedules_approval_status'
      ) THEN
        ALTER TABLE schedules
          ADD CONSTRAINT chk_schedules_approval_status
          CHECK (approval_status IN ('Pending', 'Approved', 'Rejected'));
      END IF;
    END $$;
  `);

  await pool.query(`
    ALTER TABLE complaints
      DROP CONSTRAINT IF EXISTS complaints_target_role_check;
  `);
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'complaints_target_role_check'
      ) THEN
        ALTER TABLE complaints
          ADD CONSTRAINT complaints_target_role_check
          CHECK (target_role IN ('SuperAdmin', 'Student', 'Teacher', 'Supervisor'));
      END IF;
    END $$;
  `);

  await pool.query(`ALTER TYPE request_type ADD VALUE IF NOT EXISTS 'Change_Circle';`);

  await pool.query(`
    ALTER TABLE requests
      ADD COLUMN IF NOT EXISTS requested_circle_system_id INT REFERENCES circle_systems(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS admin_notes TEXT;
  `);

  await pool.query(`
    ALTER TABLE schedules
      ADD COLUMN IF NOT EXISTS batch_id UUID,
      ADD COLUMN IF NOT EXISTS batch_title VARCHAR(150),
      ADD COLUMN IF NOT EXISTS is_overflow BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS batch_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  `);

  await pool.query(`
    ALTER TABLE schedules
      ALTER COLUMN batch_id SET DEFAULT gen_random_uuid();
  `);

  await pool.query(`
    WITH grouped AS (
      SELECT student_id,
             EXTRACT(YEAR FROM session_date)::int AS y,
             EXTRACT(MONTH FROM session_date)::int AS m,
             gen_random_uuid() AS generated_batch_id,
             MIN(created_at) AS min_created
      FROM schedules
      WHERE batch_id IS NULL
      GROUP BY student_id, y, m
    )
    UPDATE schedules s
    SET batch_id = g.generated_batch_id,
        batch_title = 'جدول شهر ' || g.m || '/' || g.y,
        batch_created_at = COALESCE(g.min_created, s.created_at, NOW())
    FROM grouped g
    WHERE s.batch_id IS NULL
      AND s.student_id = g.student_id
      AND EXTRACT(YEAR FROM s.session_date)::int = g.y
      AND EXTRACT(MONTH FROM s.session_date)::int = g.m;
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_schedules_batch ON schedules(batch_id, batch_created_at DESC);
  `);

  await pool.query(`
    ALTER TABLE reports
      ADD COLUMN IF NOT EXISTS is_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS student_seen_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS makeup_count INT NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS absences_covered BOOLEAN,
      ADD COLUMN IF NOT EXISTS performance_level VARCHAR(50),
      ADD COLUMN IF NOT EXISTS student_count_snapshot INT,
      ADD COLUMN IF NOT EXISTS circle_systems_summary TEXT;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS teacher_attendance_logs (
      id SERIAL PRIMARY KEY,
      teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      supervisor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_date DATE NOT NULL,
      status VARCHAR(20) NOT NULL CHECK (status IN ('Present', 'Absent')),
      makeup_provided BOOLEAN NOT NULL DEFAULT FALSE,
      makeup_date DATE,
      makeup_notes TEXT,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_teacher_attendance_teacher_date
      ON teacher_attendance_logs(teacher_id, session_date DESC);
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      billing_month INT NOT NULL CHECK (billing_month >= 1 AND billing_month <= 12),
      billing_year INT NOT NULL CHECK (billing_year >= 2020 AND billing_year <= 2100),
      amount DECIMAL(10, 2),
      transfer_reference VARCHAR(120),
      student_notes TEXT,
      receipt_url TEXT NOT NULL,
      receipt_name VARCHAR(255) NOT NULL,
      receipt_mime VARCHAR(120),
      receipt_size INT,
      status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
      reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
      reviewer_reply TEXT,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_payments_student_period UNIQUE (student_id, billing_month, billing_year)
    );
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_payments_period_status ON payments(billing_year, billing_month, status);
  `);
}

export async function closeDatabasePool(): Promise<void> {
  await pool.end();
}
