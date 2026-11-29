# Darb Academy (أكاديمية درب القرآن) — AI IDE Constitution & Strict Rules

> **MANDATORY FOR AI IDE (Antigravity / Cursor / Windsurf / VS Code Agent):**
> Read this file and all 5 documents inside `/docs` before generating, scaffolding, or editing ANY code.

---

## 1. Environment Context (Isolated Dev Container)
- You are operating inside an **isolated Docker Dev Container** (Debian Bookworm + Node.js 22 LTS) on top of the developer's Linux host.
- You have full `sudo` permissions inside this container (`node` user with `NOPASSWD:ALL`) to install packages/CLI tools safely without affecting the host OS.
- **PostgreSQL 16** is already running as a linked Docker service at host `db`, port `5432`:
  - `DATABASE_URL=postgresql://darb_admin:darb_secret_2026@db:5432/darb_academy`
  - All 11 tables in `/backend/database/schema.sql` are auto-initialized on first container start.

---

## 2. Project Identity & Strict Exclusions
- **Brand Name:** أكاديمية درب القرآن (Darb Academy).
- **Platform:** Full-Stack Web Application ONLY (Arabic `dir="rtl"` interface, clean English code & DB identifiers).
- **STRICT EXCLUSIONS (DO NOT BUILD):**
  - NO online payments, subscriptions, or billing gateways.
  - NO Zoom / Google Meet video integration.
  - NO mobile app / Flutter code.

---

## 3. Locked Tech Stack
- **Frontend (`/frontend`):** React.js + TypeScript + Vite + Tailwind CSS + Axios + React Router + Lucide Icons + Firebase Web SDK (Free FCM Web Push).
- **Backend (`/backend`):** Node.js + Express.js + TypeScript + `pg` (or Prisma matching `schema.sql`) + Zod + bcrypt + jsonwebtoken + Helmet + CORS + express-rate-limit + Nodemailer (Gmail SMTP) + Firebase Admin SDK (FCM).
- **Database:** PostgreSQL 16 (11 normalized tables in `/backend/database/schema.sql`).
- **Dual Deployment Ready:** Must run seamlessly on Free Tier (Vercel + Render + Neon) OR Linux VPS (Hostinger KVM + Nginx + SSL + PM2) using `.env` variables only — NEVER hardcode URLs, ports, or secrets.

---

## 4. Mandatory Modular Architecture
### Backend 4-File Pattern (Inside EVERY folder in `backend/src/modules/<name>/`):
1. `<name>.routes.ts` — Express routes + RBAC (`authorizeRoles`).
2. `<name>.validation.ts` — Zod schemas for `body`, `params`, `query`.
3. `<name>.controller.ts` — Thin HTTP handler (NO business logic or SQL).
4. `<name>.service.ts` — Business logic, parameterized SQL, `audit_logs`, Gmail SMTP alerts, and FCM push triggers.

### Backend 6-Layer Security Middleware Pipeline (`backend/src/middlewares/`):
1. Helmet + Strict CORS + Rate Limiter (5-10 req/15min on `/auth/*`, 100 req/15min general, 100kb JSON body limit).
2. `authenticateJWT` (Bearer token verification).
3. `requireApproved` (Blocks `Pending` / `Rejected` accounts).
4. `authorizeRoles([...])` (Server-side RBAC enforcement).
5. `auditLogger` (Writes every critical admin/workflow action to `audit_logs`).
6. `errorHandler` (Sanitized error responses, no stack trace leaks in prod).

---

## 5. Non-Negotiable Business Rules
1. **Onboarding & Approval Gate:**
   - Login via Email OR Phone + Password.
   - Register requires role selection (`Student`, `Teacher`, `Supervisor`) and 6-digit Email OTP verification (`is_verified = true`).
   - Students MUST provide `guardian_phone` and `circle_system_id` (6, 8, 12, 16 sessions/month). Teachers/Supervisors do NOT.
   - All newly registered users remain `status = 'Pending'` until `SuperAdmin` sets `Approved`.
2. **Teacher Circle Requests (No Direct Delete/Assign):**
   - Teachers NEVER delete or directly assign/remove students.
   - Teachers submit `Add_Student` / `Remove_Student` requests -> auto-sends Gmail alert to `ADMIN_ALERT_EMAIL` -> only when `SuperAdmin` approves does `student_profiles.teacher_id` update.
3. **Complaints Moderation Gate (CRITICAL):**
   - Students, Teachers, and Supervisors submit complaints targeting a specific user (`Student` / `Teacher` / `Supervisor`).
   - Every new complaint auto-sends a Gmail alert to `ADMIN_ALERT_EMAIL`.
   - **Complaints targeting a Teacher or Supervisor MUST remain hidden from them (`is_forwarded_to_target = FALSE`)** until `SuperAdmin` reviews, optionally edits the message (`edited_message`), and explicitly approves forwarding via `PATCH /api/v1/complaints/:id/forward`.
   - When forwarded, the target sees `COALESCE(edited_message, message)`.
   - When `SuperAdmin` replies, notify the complainant via in-app Bell + FCM Web Push.
4. **SuperAdmin Full Control:**
   - Full CRUD, Global Search (name/phone/email), role promotion for any email, full student editor (edit ALL fields + change circle system + assign/change teacher), targeted announcements (`All`/`Students`/`Teachers`/`Supervisors`), and Audit Log viewer.

---

## 6. Approved UI/UX Design Rules (STRICT — Read `docs/04_UI_UX_Design.md`)
- **ONE Unified Design** with **Light Mode & Dark Mode toggle ONLY**.
- **ZERO Gradients (`linear-gradient` / `radial-gradient` FORBIDDEN)** and **ZERO Glassmorphism (`backdrop-filter: blur` FORBIDDEN)**.
- **Solid Brand Palette (from Darb Academy Logo):**
  - Primary Emerald Green: `#0D3B22` (hover: `#145231`)
  - Accent Matte Gold: `#C4A04C` (hover: `#AD8A3B`)
  - Light Mode: Background `#F6F4EC`, Cards `#FFFFFF`, Subtle Surface `#EDEADE`, Text `#16241B`
  - Dark Mode: Background `#0B1510`, Cards `#122119`, Subtle Surface `#182B21`, Text `#F3F1E8`
- **Typography:** Arabic RTL (`dir="rtl"`), Google Font `Cairo` (weights 400–800).
- **Animations:** Crisp, subtle micro-transitions only (150–250ms ease-out for modals, drawers, tabs, progress rings).

---

## 7. Learning & Execution Mode
- Implement **ONE phase/module at a time** per `docs/05_Build_Roadmap.md`.
- Write clean, strictly typed TypeScript (avoid `any`).
- After finishing each phase, provide a concise Arabic explanation of each created file and exact commands to test it.
