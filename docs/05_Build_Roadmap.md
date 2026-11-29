# 05. خطة التنفيذ التدريجية مع Antigravity (8 مراحل جاهزة)

> **قاعدة ذهبية للتعلّم وبناء كود نظيف:** لا تطلب من الـ IDE بناء الموقع كله دفعة واحدة.
> انسخ له **مرحلة واحدة فقط**، راجع الكود والشرح العربي، واختبرها قبل الانتقال للمرحلة التالية.

---

### المرحلة 1: تأسيس Backend و Frontend وتفعيل قاعدة البيانات
**انسخ هذا البرومبت للـ IDE:**
> Read `AGENTS.md` and all files in `/docs`. We are inside the isolated Docker Dev Container with PostgreSQL 16 running at host `db:5432` and `backend/database/schema.sql` already loaded.
> 1. Initialize `backend/` (Node.js + Express + TypeScript + `pg` + Zod + Helmet + CORS + express-rate-limit + bcrypt + jsonwebtoken + Nodemailer + Firebase Admin) with `tsconfig.json`, `src/config/` (`env.ts`, `db.ts`, `mailer.ts`, `firebase.ts`), `src/app.ts`, `src/server.ts`, and a health endpoint `GET /api/v1/health` that verifies PostgreSQL connection.
> 2. Create `backend/database/seed.ts` to seed a default `SuperAdmin` account and verify the 4 `circle_systems`.
> 3. Initialize `frontend/` (React + Vite + TypeScript + Tailwind CSS configured with `darkMode: 'class'` and the exact solid color palette from `docs/04_UI_UX_Design.md`, plus Google Font `Cairo` and `<html lang="ar" dir="rtl">`).
> Do NOT build feature modules yet. After completing, explain in simple Arabic what was created and the exact commands to run both servers and verify the health endpoint.

---

### المرحلة 2: بوابة الحماية الـ 6 وموديول المصادقة (Auth + Email OTP)
**انسخ هذا البرومبت للـ IDE:**
> Read `AGENTS.md` and `docs/03_API_Security.md`.
> 1. Build all 6 middlewares in `backend/src/middlewares/`: `rateLimiter.ts`, `authenticateJWT.ts`, `requireApproved.ts`, `authorizeRoles.ts`, `auditLogger.ts`, and `errorHandler.ts`.
> 2. Build `backend/src/modules/auth/` using the strict 4-file pattern (`auth.routes.ts`, `auth.validation.ts`, `auth.controller.ts`, `auth.service.ts`) implementing: `/register` (supporting Student extra fields `guardian_phone` & `circle_system_id`, hashing password with bcrypt >= 12, sending 6-digit OTP via Gmail SMTP or console fallback in dev), `/verify-otp`, `/resend-otp`, `/login` (Email OR Phone + Password, blocking Pending/Rejected accounts), `/fcm-token`, and `/me`.
> Explain each file briefly in Arabic and show me how to test register -> verify-otp -> login.

---

### المرحلة 3: موديولات السوبر أدمن (المستخدمون، ملف الطالب الكامل، أنظمة الحلقات، وسجل التعديلات)
**انسخ هذا البرومبت للـ IDE:**
> Build `backend/src/modules/users/`, `backend/src/modules/students/`, and `backend/src/modules/audit-logs/` following the 4-file pattern and `docs/03_API_Security.md`.
> Include: Pending registration approval/rejection, Global Search (name/phone/email), role promotion for any email, circle systems CRUD, supervisor-to-teacher assignment, and the Full Student Editor (`GET/PUT /api/v1/admin/students/:studentId`) allowing SuperAdmin to edit all student fields, change circle system, and assign/change teacher. Every admin mutation must log to `audit_logs`. Explain briefly in Arabic and show test examples.

---

### المرحلة 4: الموديولات الأكاديمية (المواعيد والتقارير + صلاحيات المعلمة والمشرفة والطالب)
**انسخ هذا البرومبت للـ IDE:**
> Build `backend/src/modules/schedules/` and `backend/src/modules/reports/` following the 4-file pattern.
> Implement:
> - Teacher: list students grouped by `circle_system`, view student details, update schedule session status (`Completed`/`Absent`), create & edit `Student_Progress` reports.
> - Supervisor: list assigned teachers, inspect teacher schedules & student reports overview, upload `Teacher_Eval` reports.
> - Student: dashboard summary, monthly schedule, progress reports.
> Enforce strict IDOR ownership checks so Teachers only access their own students and Supervisors only access their assigned teachers. Explain briefly in Arabic.

---

### المرحلة 5: طلبات المعلمات ونظام الشكاوى المعتمد (مع تنبيهات Gmail التلقائية)
**انسخ هذا البرومبت للـ IDE:**
> Build `backend/src/modules/requests/` and `backend/src/modules/complaints/` following the 4-file pattern.
> Enforce these CRITICAL rules:
> 1. Submitting a teacher Add/Remove request or any complaint automatically sends an email alert to `ADMIN_ALERT_EMAIL` via `config/mailer.ts`.
> 2. Approving a teacher request automatically updates `student_profiles.teacher_id` and writes to `audit_logs`.
> 3. Complaints targeting Teachers or Supervisors remain hidden from them (`is_forwarded_to_target = false`) until SuperAdmin reviews, optionally edits `edited_message`, and approves forwarding via `PATCH /api/v1/complaints/:id/forward`.
> 4. SuperAdmin can view complaints categorized by `target_role`, reply to the complainant, or delete complaints. Explain briefly in Arabic.

---

### المرحلة 6: الإعلانات ونظام الإشعارات (أيقونة الجرس + إشعارات الهاتف المجانية FCM)
**انسخ هذا البرومبت للـ IDE:**
> Build `backend/src/modules/announcements/` and `backend/src/modules/notifications/` following the 4-file pattern.
> Connect them to `config/firebase.ts` (Firebase Admin SDK) with a safe dev fallback if Firebase keys are not yet set. Trigger in-app bell notifications + FCM Web Push automatically when: a report is uploaded, an announcement is published, a complaint is forwarded or replied to, or a registration/request is approved/rejected. Explain briefly in Arabic.

---

### المرحلة 7: بناء الواجهة الأمامية (React + Tailwind RTL — التصميم الموحد نهاري/ليلي)
**انسخ هذا البرومبت للـ IDE:**
> Read `docs/04_UI_UX_Design.md` carefully. Strict rule: ONE unified solid-color design with Light & Dark mode toggle ONLY — ZERO gradients and ZERO glassmorphism.
> 1. Build `frontend/src/api/`, `frontend/src/routes/` (with `ProtectedRoute` & `RoleGuard`), `frontend/src/layouts/` (RTL Sidebar with Darb Academy branding + Topbar with Bell Notification Drawer + Light/Dark toggle), and shared `components/`.
> 2. Build `frontend/src/features/auth/` (Login, Role Signup with dynamic student fields, OTP verification, Pending approval screen).
> 3. Then build the 4 dashboards step-by-step: `admin/`, `teacher/`, `supervisor/`, and `student/`, wired to the real `/api/v1` backend and FCM Web Push service worker.

---

### المرحلة 8: الاختبار الشامل وتجهيز النشر (مجاني أو VPS)
**انسخ هذا البرومبت للـ IDE:**
> Review all endpoints for RBAC/IDOR security, test the full end-to-end flow for all 4 roles, and generate deployment files for both:
> 1. Free Tier (Vercel `vercel.json` + Render `render.yaml` + Neon PostgreSQL).
> 2. Production VPS (production `Dockerfile`, `docker-compose.prod.yml`, and `nginx.conf` with Let's Encrypt SSL).
