# 01. Software Requirements Specification (SRS) & Use Cases
**Project:** أكاديمية درب القرآن (Darb Academy) — Web Platform

## 1. Roles (4 Primary Actors)
1. **SuperAdmin (السوبر أدمن):** Full system authority, approvals, user/role CRUD, full student editor, teacher request approvals, complaint moderation & editing before forwarding, targeted announcements, global search, audit log, circle systems management.
2. **Supervisor (المشرفة):** Monitors assigned teachers, reviews monthly schedules (completed vs missed) and student progress reports, uploads teacher evaluation reports (`Teacher_Eval`), submits complaints.
3. **Teacher (المعلمة):** Views assigned students grouped by circle system (6, 8, 12, 16 sessions/month), opens student profiles to track attendance/absence/memorization/recitation, uploads/edits student progress reports (`Student_Progress`), submits Add/Remove student requests to Admin, views ONLY Admin-approved forwarded complaints against self, submits complaints.
4. **Student (الطالب):** Views profile, circle system, assigned teacher, monthly schedule, progress reports uploaded by teacher, submits complaints and views Admin replies.

## 2. Core Workflows
- **Auth & Onboarding:** Login via Email or Phone + Password -> Registration with role selection -> 6-digit Email OTP -> Account enters `Pending` state -> Blocked until SuperAdmin approves.
- **Notifications:** In-app Bell Icon (unread counter + notification drawer) + Free Firebase FCM Web Push to mobile/desktop browsers + Automated Gmail SMTP alerts to Admin for every new complaint and teacher request.
- **Audit Trail:** Every critical administrative action is logged in `audit_logs` with actor, action, target, timestamp, and JSONB before/after details.
