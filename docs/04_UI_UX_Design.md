# 04. Approved UI/UX Design System — Darb Academy (أكاديمية درب القرآن)

> **APPROVED BY PRODUCT OWNER:** Unified flat/solid aesthetic derived directly from the Darb Academy logo.

---

## 1. Strict Visual Rules
1. **ONE Unified Design** across the entire web application.
2. **Light Mode & Dark Mode Toggle ONLY** (persisted in `localStorage` and toggled via a clean button in the topbar).
3. **NO Gradients:** Do NOT use `linear-gradient`, `radial-gradient`, or gradient text/buttons/banners anywhere.
4. **NO Glassmorphism:** Do NOT use `backdrop-filter: blur()` or semi-transparent glassy cards.
5. **RTL First:** `<html lang="ar" dir="rtl">` with clean Arabic typography (`Cairo` from Google Fonts).

---

## 2. Color Tokens (Solid Flat Colors)

### Brand Accents (Shared)
- **Primary Deep Emerald:** `#0D3B22` (Hover: `#145231`) — Sidebar background, primary buttons, active role tabs.
- **Secondary Matte Gold:** `#C4A04C` (Hover: `#AD8A3B`) — Logo accent, complaint CTA, active sidebar indicator bar, progress ring stroke, counter badges.

### Light Mode (Default — Warm Parchment)
- **App Background:** `#F6F4EC`
- **Card / Modal / Topbar Surface:** `#FFFFFF`
- **Subtle Inner Surface (Cards inside cards / table headers):** `#EDEADE`
- **Borders:** `#DFDACA`
- **Primary Text:** `#16241B`
- **Secondary Text:** `#5C6960`
- **Status Badges:**
  - Approved / Completed: BG `#E3F3EA`, Text `#0E5A34`
  - Pending / Scheduled: BG `#FBF3DF`, Text `#8A6316`
  - Absent / Rejected / Alert: BG `#FBE8E8`, Text `#9E2A2B`

### Dark Mode (Deep Forest Slate)
- **App Background:** `#0B1510`
- **Sidebar Background:** `#08110C`
- **Card / Modal / Topbar Surface:** `#122119`
- **Subtle Inner Surface:** `#182B21`
- **Borders:** `#233A2E`
- **Primary Text:** `#F3F1E8`
- **Secondary Text:** `#9AAEA2`
- **Status Badges:**
  - Approved / Completed: BG `#133524`, Text `#6EE7B7`
  - Pending / Scheduled: BG `#332810`, Text `#FCD34D`
  - Absent / Rejected / Alert: BG `#3A1719`, Text `#FCA5A5`

---

## 3. Layout Architecture (Desktop & Mobile Responsive)
- **Right Sidebar (Fixed 264px on Desktop, collapsible drawer on Mobile):**
  - Top: Darb Academy Logo (arch + crescent + open Quran stand + "أكاديمية درب القرآن / DARB ACADEMY").
  - Middle: Role-specific navigation menu with active solid green pill (`#145231`) + gold right border accent (`#C4A04C`) + gold unread/pending count badge.
  - Bottom: Logout button & system status indicator.
- **Top Header Bar (Height 68px, solid surface):**
  - Global search input (for Admin) / quick welcome header.
  - Notification Bell button with red unread counter badge (opens slide-over Notification Drawer).
  - Light / Dark Mode toggle button.
- **Main Workspace:** Clean generous spacing (`24px`), crisp `1px solid` borders, `14px`–`16px` border-radius on cards, `10px` on inputs and buttons.

---

## 4. Key Screen Flows (Matching Approved Prototype)
1. **Auth Flow (`features/auth/`):**
   - Centered card with Darb Academy logo.
   - Login (Email/Phone + Password) & Signup (Role selector tabs: Student / Teacher / Supervisor; dynamic fields showing Guardian Phone + Circle System ONLY for Student).
   - 6-digit Email OTP verification screen -> "Pending Admin Approval" screen.
2. **Student Dashboard (`features/student/`):**
   - Hero summary card: Student name, Circle System badge, Account Approved badge, Teacher name, Current Level, "رفع شكوى للإدارة" gold CTA button, and circular SVG monthly progress ring (solid gold `#C4A04C`).
   - Tabs: Monthly Schedule table (Date, Time, Status badge) | Progress Reports cards (Memorized, Recited, Attendance/Absence badge, Teacher notes) | My Complaints & Admin Replies.
3. **Teacher Dashboard (`features/teacher/`):**
   - Header actions: "تقديم طلب إضافة / إزالة طالب" (solid green) + "رفع شكوى للإدارة".
   - Tabs: "طلابي حسب نظام الحلقات" (grouped by Circle System headers like 12-session / 6-session with student cards) | "الشكاوى المعتمدة من الإدارة" (clearly displaying notice that only Admin-reviewed complaints appear here).
   - Slide-over Student Drawer: Full student details + Attendance/Absence counters + Report creation/editing form + Previous reports history.
4. **Supervisor Dashboard (`features/supervisor/`):**
   - Teacher cards showing assigned student count, session completion progress bar, report compliance progress bar, last evaluation note, "فحص الجدول وتقارير الطلاب" modal (showing teacher's monthly schedule table + recent reports per student), and "تقرير تقييم معلمة" modal.
5. **SuperAdmin Dashboard (`features/admin/`):**
   - KPI summary row + Tabs for:
     - Pending Registrations (Approve / Reject buttons).
     - Users & Global Search + Full Student Editor modal (edit all data + change circle system + assign teacher) + Role promotion.
     - Teacher Add/Remove Requests (Approve / Reject).
     - Categorized Complaints (Tabs: Teachers / Supervisors / Students) with **Moderation Modal** allowing Admin to edit complaint text and click "اعتماد وتوجيه للطرف" plus Reply & Delete actions.
     - Targeted Announcements publisher.
     - Immutable Audit Log timeline table.

---

## 5. Micro-Animations Guidelines
- Keep animations crisp, smooth, and purposeful (NO bouncy gimmicks):
  - Tab/view transitions: `opacity` + `translateY(6px)` in `200ms ease-out`.
  - Modals & Notification Drawer: smooth scale/slide in `220ms cubic-bezier(0.16, 1, 0.3, 1)`.
  - Theme switch (Light <-> Dark): `180ms ease` on background/border/color.
  - Circular progress ring & compliance bars: smooth `stroke-dashoffset` / `width` transition (`500ms ease-out`).
