import bcrypt from 'bcrypt';
import '../src/config/env';
import { closeDatabasePool, ensureSchemaUpdates, pool } from '../src/config/db';
import { PROTECTED_OWNER_EMAIL } from '../src/config/owner';

interface CircleSystemRow {
  id: number;
  name: string;
  sessions_per_month: number;
  is_active: boolean;
}

interface SeedUserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  is_verified: boolean;
}

const DEFAULT_CIRCLE_SYSTEMS = [
  { name: 'نظام 6 حلقات شهرياً', sessions_per_month: 6, description: 'حلقتان كل أسبوع ونصف تقريباً' },
  { name: 'نظام 8 حلقات شهرياً', sessions_per_month: 8, description: 'حلقتان أسبوعياً' },
  { name: 'نظام 12 حلقة شهرياً', sessions_per_month: 12, description: 'ثلاث حلقات أسبوعياً' },
  { name: 'نظام 16 حلقة شهرياً', sessions_per_month: 16, description: 'أربع حلقات أسبوعياً' }
] as const;

async function verifyCircleSystems(): Promise<void> {
  for (const system of DEFAULT_CIRCLE_SYSTEMS) {
    await pool.query(
      `INSERT INTO circle_systems (name, sessions_per_month, description)
       VALUES ($1, $2, $3)
       ON CONFLICT (name) DO NOTHING`,
      [system.name, system.sessions_per_month, system.description]
    );
  }

  const result = await pool.query<CircleSystemRow>(
    'SELECT id, name, sessions_per_month, is_active FROM circle_systems ORDER BY sessions_per_month ASC'
  );

  if (result.rows.length < 4) {
    throw new Error(`Expected at least 4 circle_systems, found ${result.rows.length}`);
  }

  console.info(`✅ Verified ${result.rows.length} circle_systems:`);
  for (const row of result.rows) {
    console.info(`   - [${row.id}] ${row.name} (${row.sessions_per_month} sessions/month, active=${row.is_active})`);
  }
}

async function seedSuperAdmin(): Promise<void> {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim() || PROTECTED_OWNER_EMAIL;
  const adminPhone = process.env.SEED_ADMIN_PHONE?.trim() || '01000000000';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim() || 'Darbacademy3';
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || 'مدير النظام - أكاديمية درب القرآن';

  const existing = await pool.query<SeedUserRow>(
    `SELECT id, full_name, email, phone, role, status, is_verified
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [adminEmail]
  );

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  if (existing.rows.length > 0) {
    const user = existing.rows[0];
    await pool.query(
      `UPDATE users
       SET password_hash = $1,
           role = 'SuperAdmin',
           status = 'Approved',
           is_verified = TRUE,
           can_delete_users = TRUE,
           updated_at = NOW()
       WHERE id = $2`,
      [passwordHash, user.id]
    );
    console.info(
      `✅ Synced primary owner SuperAdmin account: ${user.email} (${user.phone}) | role=SuperAdmin | status=Approved`
    );
    return;
  }

  const legacyAdmin = await pool.query<SeedUserRow>(
    `SELECT id, full_name, email, phone, role, status, is_verified
     FROM users
     WHERE LOWER(email) = 'admin@darb-academy.com'
     LIMIT 1`
  );

  if (legacyAdmin.rows.length > 0) {
    const legacy = legacyAdmin.rows[0];
    const updated = await pool.query<SeedUserRow>(
      `UPDATE users
       SET email = $1,
           password_hash = $2,
           role = 'SuperAdmin',
           status = 'Approved',
           is_verified = TRUE,
           can_delete_users = TRUE,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, full_name, email, phone, role, status, is_verified`,
      [adminEmail, passwordHash, legacy.id]
    );
    const created = updated.rows[0];
    console.info('✅ Migrated seeded SuperAdmin account to primary owner:');
    console.info(`   - ID:       ${created.id}`);
    console.info(`   - Email:    ${created.email}`);
    console.info(`   - Phone:    ${created.phone}`);
    console.info(`   - Role:     ${created.role} | Status: ${created.status}`);
    return;
  }

  const inserted = await pool.query<SeedUserRow>(
    `INSERT INTO users (
       full_name, email, phone, password_hash, role, gender, age, status, is_verified, can_delete_users
     )
     VALUES ($1, $2, $3, $4, 'SuperAdmin', 'Male', 30, 'Approved', TRUE, TRUE)
     RETURNING id, full_name, email, phone, role, status, is_verified`,
    [adminName, adminEmail, adminPhone, passwordHash]
  );

  const created = inserted.rows[0];
  console.info('✅ Seeded default SuperAdmin primary owner account:');
  console.info(`   - ID:       ${created.id}`);
  console.info(`   - Email:    ${created.email}`);
  console.info(`   - Phone:    ${created.phone}`);
  console.info(`   - Role:     ${created.role} | Status: ${created.status}`);
}

async function runSeed(): Promise<void> {
  console.info('🌱 Starting Darb Academy database seed & verification...');
  await ensureSchemaUpdates();
  await verifyCircleSystems();
  await seedSuperAdmin();
  console.info('🎉 Database seed completed successfully.');
}

runSeed()
  .catch((error: unknown) => {
    console.error('❌ Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool();
  });
