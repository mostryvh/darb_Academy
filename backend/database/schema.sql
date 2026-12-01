-- ============================================================================
-- Darb Academy (أكاديمية درب القرآن) — PostgreSQL 16 Schema (11 Tables)
-- Auto-loaded by docker-compose.yml on first container boot
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE user_role AS ENUM ('SuperAdmin', 'Supervisor', 'Teacher', 'Student');
CREATE TYPE gender_type AS ENUM ('Male', 'Female');
CREATE TYPE account_status AS ENUM ('Pending', 'Approved', 'Rejected');
CREATE TYPE session_status AS ENUM ('Scheduled', 'Completed', 'Absent', 'Cancelled');
CREATE TYPE report_type AS ENUM ('Student_Progress', 'Teacher_Eval');
CREATE TYPE request_type AS ENUM ('Add_Student', 'Remove_Student', 'Change_Circle');
CREATE TYPE request_status AS ENUM ('Pending', 'Approved', 'Rejected');
CREATE TYPE complaint_status AS ENUM ('Open', 'Replied', 'Closed');
CREATE TYPE audience_type AS ENUM ('All', 'Students', 'Teachers', 'Supervisors');

-- 1. users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(25) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role user_role NOT NULL,
    gender gender_type NOT NULL,
    age INT CHECK (age > 0 AND age < 120),
    status account_status NOT NULL DEFAULT 'Pending',
    otp_code VARCHAR(6),
    otp_expires_at TIMESTAMPTZ,
    otp_attempts INT NOT NULL DEFAULT 0,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    can_delete_users BOOLEAN NOT NULL DEFAULT FALSE,
    fcm_token TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_role_status ON users(role, status);
CREATE INDEX idx_users_full_name ON users(full_name);

-- 2. circle_systems
CREATE TABLE circle_systems (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    session_mode VARCHAR(20) NOT NULL DEFAULT 'Individual' CHECK (session_mode IN ('Individual', 'Group')),
    sessions_per_month INT NOT NULL CHECK (sessions_per_month > 0),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. student_profiles
CREATE TABLE student_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    guardian_phone VARCHAR(25) NOT NULL,
    circle_system_id INT REFERENCES circle_systems(id) ON DELETE SET NULL,
    teacher_id UUID REFERENCES users(id) ON DELETE SET NULL,
    current_level VARCHAR(150) DEFAULT 'مبتدئ',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_student_profiles_teacher ON student_profiles(teacher_id);
CREATE INDEX idx_student_profiles_circle ON student_profiles(circle_system_id);

-- 4. supervisor_teachers
CREATE TABLE supervisor_teachers (
    id SERIAL PRIMARY KEY,
    supervisor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_supervisor_teacher UNIQUE (supervisor_id, teacher_id)
);

-- 5. schedules
CREATE TABLE schedules (
    id SERIAL PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    batch_id UUID NOT NULL DEFAULT gen_random_uuid(),
    batch_title VARCHAR(150),
    is_overflow BOOLEAN NOT NULL DEFAULT FALSE,
    batch_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    session_date DATE NOT NULL,
    start_time TIME NOT NULL,
    status session_status NOT NULL DEFAULT 'Scheduled',
    approval_status VARCHAR(20) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    student_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    student_confirmed_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_schedules_student_date ON schedules(student_id, session_date);
CREATE INDEX idx_schedules_teacher_date ON schedules(teacher_id, session_date);
CREATE INDEX idx_schedules_batch ON schedules(batch_id, batch_created_at DESC);

-- 6. reports
CREATE TABLE reports (
    id SERIAL PRIMARY KEY,
    type report_type NOT NULL,
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attendance_count INT NOT NULL DEFAULT 0 CHECK (attendance_count >= 0),
    absence_count INT NOT NULL DEFAULT 0 CHECK (absence_count >= 0),
    memorized_amount TEXT,
    recited_amount TEXT,
    notes TEXT,
    is_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    student_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reports_target_type ON reports(target_user_id, type);

-- 7. requests
CREATE TABLE requests (
    id SERIAL PRIMARY KEY,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_type request_type NOT NULL,
    requested_circle_system_id INT REFERENCES circle_systems(id) ON DELETE SET NULL,
    reason TEXT,
    status request_status NOT NULL DEFAULT 'Pending',
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX idx_requests_status ON requests(status);

-- 8. complaints (With Admin Moderation & Forwarding Gate)
CREATE TABLE complaints (
    id SERIAL PRIMARY KEY,
    complainant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_role user_role NOT NULL CHECK (target_role IN ('SuperAdmin', 'Student', 'Teacher', 'Supervisor')),
    message TEXT NOT NULL,
    edited_message TEXT,
    is_forwarded_to_target BOOLEAN NOT NULL DEFAULT FALSE,
    forwarded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    forwarded_at TIMESTAMPTZ,
    status complaint_status NOT NULL DEFAULT 'Open',
    admin_reply TEXT,
    replied_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    replied_at TIMESTAMPTZ
);

CREATE INDEX idx_complaints_target_role ON complaints(target_role, status);
CREATE INDEX idx_complaints_forwarded ON complaints(target_user_id, is_forwarded_to_target);

-- 9. announcements
CREATE TABLE announcements (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    target_audience audience_type NOT NULL DEFAULT 'All',
    attachment_url TEXT,
    attachment_name VARCHAR(255),
    attachment_mime VARCHAR(120),
    attachment_size INT,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. notifications
CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    reference_id VARCHAR(60),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);

-- 11. audit_logs
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    target_table VARCHAR(60) NOT NULL,
    target_id VARCHAR(60) NOT NULL,
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);

-- 12. payments (Monthly Subscription Transfer Screenshots)
CREATE TABLE payments (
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

CREATE INDEX idx_payments_period_status ON payments(billing_year, billing_month, status);

-- Default Circle Systems Seed
INSERT INTO circle_systems (name, sessions_per_month, description) VALUES
('نظام 6 حلقات شهرياً', 6, 'حلقتان كل أسبوع ونصف تقريباً'),
('نظام 8 حلقات شهرياً', 8, 'حلقتان أسبوعياً'),
('نظام 12 حلقة شهرياً', 12, 'ثلاث حلقات أسبوعياً'),
('نظام 16 حلقة شهرياً', 16, 'أربع حلقات أسبوعياً')
ON CONFLICT (name) DO NOTHING;
