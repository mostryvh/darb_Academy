# 03. REST API Specification (/api/v1), RBAC & Security

## Security Pipeline (Mandatory Order)
1. Helmet + Strict CORS + Rate Limiter (`5-10 req/15m` on `/auth/*`, `100 req/15m` general) + `express.json({ limit: '100kb' })`
2. `authenticateJWT`
3. `requireApproved`
4. `authorizeRoles([...])`
5. Zod Input Validation
6. `auditLogger`
7. Global `errorHandler`

## Endpoints Summary
- **Auth:** `POST /auth/register`, `POST /auth/verify-otp`, `POST /auth/resend-otp`, `POST /auth/login`, `POST /auth/fcm-token`, `GET /auth/me`
- **SuperAdmin:**
  - `GET /admin/registrations?status=Pending` | `PATCH /admin/registrations/:userId`
  - `GET /admin/users?role=&search=` | `POST /admin/users` | `PATCH /admin/users/:userId/role` | `DELETE /admin/users/:userId`
  - `GET /admin/students/:studentId` | `PUT /admin/students/:studentId` (edit all fields, circle system, assign teacher)
  - `POST/DELETE /admin/supervisors/:supervisorId/teachers`
  - `GET/POST/PUT /admin/circle-systems`
  - `GET /admin/requests?status=Pending` | `PATCH /admin/requests/:requestId`
  - `POST /admin/announcements` | `GET /admin/audit-logs`
- **Teacher:**
  - `GET /teacher/students?groupBy=circle_system` | `GET /teacher/students/:studentId`
  - `POST /teacher/requests` (auto-sends Gmail alert to Admin)
  - `GET/POST/PATCH /teacher/schedules` | `GET/POST/PUT /teacher/reports`
- **Supervisor:**
  - `GET /supervisor/teachers` | `GET /supervisor/teachers/:teacherId/overview` | `GET/POST/PUT /supervisor/reports`
- **Student:**
  - `GET /student/dashboard` | `GET /student/schedules?month=&year=` | `GET /student/reports`
- **Complaints (Shared with Moderation Gate):**
  - `POST /complaints` (auto-sends Gmail alert to Admin)
  - `GET /complaints?target_role=` (Teacher/Supervisor ONLY receive complaints against self where `is_forwarded_to_target = TRUE`, showing `COALESCE(edited_message, message)`)
  - `PATCH /complaints/:id/forward` (SuperAdmin: optionally edits `edited_message`, sets `is_forwarded_to_target = TRUE`, notifies target)
  - `PATCH /complaints/:id/reply` (SuperAdmin: replies & notifies complainant)
  - `DELETE /complaints/:id` (SuperAdmin)
- **Notifications (All Authenticated):**
  - `GET /notifications` | `PATCH /notifications/:id/read` | `PATCH /notifications/read-all`

## OWASP Checklist
- Parameterized SQL queries only (no string concatenation).
- Strict IDOR checks: Teachers only access assigned students; Supervisors only access assigned teachers.
- Password hashing with `bcrypt` (>= 12 rounds); never expose `password_hash` or `otp_code`.
- 6-digit OTP expires in 10 minutes with max 5 attempts.
