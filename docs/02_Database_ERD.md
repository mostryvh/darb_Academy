# 02. Database Schema & ERD Reference (PostgreSQL 16)
Executable DDL is located at `/backend/database/schema.sql` and auto-loaded by `docker-compose.yml`.

## 11 Normalized Tables
1. `users`: Core accounts for all 4 roles (`id` UUID, `full_name`, `email`, `phone`, `password_hash`, `role`, `gender`, `age`, `status`, `otp_code`, `otp_expires_at`, `otp_attempts`, `is_verified`, `fcm_token`).
2. `circle_systems`: Monthly session systems (`id`, `name`, `sessions_per_month`, `description`, `is_active`). Seeded with 6, 8, 12, 16 sessions/month.
3. `student_profiles`: 1:1 with student users (`user_id` PFK, `guardian_phone`, `circle_system_id` FK, `teacher_id` FK nullable, `current_level`).
4. `supervisor_teachers`: Maps supervisors to assigned teachers (`supervisor_id`, `teacher_id`).
5. `schedules`: Monthly session timetable (`student_id`, `teacher_id`, `session_date`, `start_time`, `status`).
6. `reports`: Unified reports (`type`: `Student_Progress` | `Teacher_Eval`, `author_id`, `target_user_id`, `attendance_count`, `absence_count`, `memorized_amount`, `recited_amount`, `notes`).
7. `requests`: Teacher add/remove student requests (`teacher_id`, `student_id`, `request_type`, `reason`, `status`, `reviewed_by`).
8. `complaints`: Categorized complaints with moderation gate (`complainant_id`, `target_user_id`, `target_role`, `message`, `edited_message`, `is_forwarded_to_target`, `forwarded_by`, `status`, `admin_reply`, `replied_by`).
9. `announcements`: Targeted broadcasts (`title`, `content`, `target_audience`, `created_by`).
10. `notifications`: In-app bell alerts (`user_id`, `title`, `body`, `type`, `reference_id`, `is_read`).
11. `audit_logs`: Immutable audit log (`actor_id`, `action`, `target_table`, `target_id`, `details` JSONB).
