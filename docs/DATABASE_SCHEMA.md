# InfraGuard — Database Schema Reference

InfraGuard uses SQLite (`instance/database/infraguard.db`) managed by Flask-SQLAlchemy and Flask-Migrate (Alembic) with **`PRAGMA foreign_keys=ON`** enforced on every connection.

## Normalized Tables (18 Total)

1. **`users`** — Accounts (`id`, `full_name`, `email` UNIQUE, `phone`, `password_hash`, `role` CHECK IN `citizen|admin|worker`, `is_active_account`, `is_demo_account`, timestamps).
2. **`worker_profiles`** — Field worker operational data (`user_id` UNIQUE FK, `employee_code` UNIQUE, `specialization`, `service_zone`, `is_available`, `availability_status`, `max_active_tasks`, `completed_tasks_count`).
3. **`password_reset_tokens`** — Single-use expiring recovery tokens (`user_id` FK, `token_hash` UNIQUE SHA-256, `expires_at`, `used_at`).
4. **`complaints`** — Core infrastructure issues (`reference_code` UNIQUE, `reporter_id` FK, `title`, `description`, `category`, `predicted_category`, `priority`, `status`, `requires_manual_image_review`, `is_demo_record`, `latitude`, `longitude`, `address_text`, `ward_or_zone`, timestamps, `resolved_at`). Indexed on `(latitude, longitude)` and `(status, priority)`.
5. **`complaint_photographs`** — Private citizen uploads (`complaint_id` FK nullable during draft, `uploaded_by_id` FK, `stored_filename` UNIQUE, `original_filename`, `mime_type`, `file_size_bytes`, `width_px`, `height_px`, `sha256_hash`, `is_primary`).
6. **`image_verification_results`** — Image verification outcomes (`photograph_id` UNIQUE FK, `model_version`, `decision`, `confidence_score`, `predicted_label`, `explanation`, `reviewed_by_admin_id` FK).
7. **`assignments`** — Worker task dispatches (`complaint_id` FK, `worker_profile_id` FK, `assigned_by_admin_id` FK, `instructions`, `due_date`, `is_active`, `assigned_at`, `accepted_at`, `started_at`, `completed_at`).
8. **`maintenance_progress_updates`** — Field progress & delay logs (`complaint_id` FK, `assignment_id` FK, `worker_user_id` FK, `update_summary`, `details`, `percent_complete` CHECK 0..100, `is_delay`, `estimated_completion_date`).
9. **`repair_evidence`** — Private before/after/progress worker photos (`complaint_id` FK, `assignment_id` FK, `uploaded_by_worker_id` FK, `stored_filename` UNIQUE, `evidence_type`, `caption`, `verified_by_admin_id` FK, `verification_status`, `verification_remarks`).
10. **`complaint_status_history`** — Immutable lifecycle audit trail (`complaint_id` FK, `previous_status`, `new_status`, `changed_by_id` FK, `actor_role`, `remarks`, `internal_note`, `created_at`).
11. **`notifications`** — Persistent role-targeted alerts (`recipient_id` FK, `complaint_id` FK, `title`, `message`, `notification_type`, `is_read`, `created_at`).
12. **`duplicate_complaint_matches`** — Potential/confirmed duplicate pairs (`source_complaint_id` FK, `matched_complaint_id` FK, UNIQUE pair, CHECK not self, `similarity_score`, `distance_meters`, `resolution_status`).
13. **`linked_complaint_reporters`** — Citizens subscribed to an existing complaint (`complaint_id` FK, `user_id` FK, UNIQUE pair, `note`).
14. **`related_infrastructure_issues`** — Cross-referenced nearby issues (`primary_complaint_id` FK, `related_complaint_id` FK, UNIQUE pair, `relationship_type`, `notes`).
15. **`citizen_feedback`** — Post-resolution citizen rating (`complaint_id` UNIQUE FK, `citizen_id` FK, `rating` CHECK 1..5, `comment`).
16. **`administrative_audit_logs`** — Governance audit trail (`actor_id` FK, `action`, `target_type`, `target_id`, `details`, `ip_address`, `created_at`).
17. **`application_settings`** — Configurable runtime key-value settings (`setting_key` UNIQUE, `setting_value`, `value_type`, `description`, `updated_by_id` FK).
18. **`support_inquiries`** — Persisted public contact/support inbox (`user_id` FK nullable, `sender_name`, `sender_email`, `topic`, `message`, `status`, `created_at`).
