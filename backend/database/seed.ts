import bcrypt from 'bcrypt';
import '../src/config/env';
import { closeDatabasePool, pool } from '../src/config/db';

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
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim() || 'admin@darb-academy.com';
  const adminPhone = process.env.SEED_ADMIN_PHONE?.trim() || '01000000000';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim() || 'DarbAdmin@2026';
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || 'مدير النظام - أكاديمية درب القرآن';

  const existing = await pool.query<SeedUserRow>(
    `SELECT id, full_name, email, phone, role, status, is_verified
     FROM users
     WHERE email = $1 OR phone = $2
     LIMIT 1`,
    [adminEmail, adminPhone]
  );

  if (existing.rows.length > 0) {
    const user = existing.rows[0];
    console.info(
      `ℹ️ SuperAdmin already exists: ${user.email} (${user.phone}) | role=${user.role} | status=${user.status}`
    );
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const inserted = await pool.query<SeedUserRow>(
    `INSERT INTO users (
       full_name, email, phone, password_hash, role, gender, age, status, is_verified
     )
     VALUES ($1, $2, $3, $4, 'SuperAdmin', 'Male', 30, 'Approved', TRUE)
     RETURNING id, full_name, email, phone, role, status, is_verified`,
    [adminName, adminEmail, adminPhone, passwordHash]
  );

  const created = inserted.rows[0];
  console.info('✅ Seeded default SuperAdmin account:');
  console.info(`   - ID:       ${created.id}`);
  console.info(`   - Email:    ${created.email}`);
  console.info(`   - Phone:    ${created.phone}`);
  console.info(`   - Password: ${adminPassword}`);
  console.info(`   - Role:     ${created.role} | Status: ${created.status}`);
}

async function runSeed(): Promise<void> {
  console.info('🌱 Starting Darb Academy database seed & verification...');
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
