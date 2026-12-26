-- ============================================================================
-- EduCRM Append-Only AuditLog Enforcement Trigger (PostgreSQL)
-- Apply after `prisma db push` or `prisma migrate deploy` in production:
--   psql "$DATABASE_URL" -f prisma/audit_triggers.sql
--
-- Physically blocks UPDATE and DELETE statements on "AuditLog" at the database
-- engine level, complementing the application-layer SHA-256 hash chain.
-- ============================================================================

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Security violation: AuditLog is strictly append-only. % operations are prohibited.', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_update ON "AuditLog";
CREATE TRIGGER audit_log_no_update
  BEFORE UPDATE ON "AuditLog"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS audit_log_no_delete ON "AuditLog";
CREATE TRIGGER audit_log_no_delete
  BEFORE DELETE ON "AuditLog"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

-- Optionally also revoke TRUNCATE from the application database role:
-- REVOKE TRUNCATE, UPDATE, DELETE ON "AuditLog" FROM educrm_app_role;
