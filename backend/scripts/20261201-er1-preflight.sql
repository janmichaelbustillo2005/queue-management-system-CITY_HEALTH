-- ER1 read-only preflight. Run only after prerequisite, AR1, and PM1 review.
-- This report must be reviewed manually; do not rerun over a partial or incompatible installation.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';

SELECT current_database() AS selected_database,
       current_setting('transaction_read_only') AS transaction_read_only;

WITH prerequisites(name, passed, observed) AS (
  SELECT 'users.id_num/password/role', count(*)=3,
    string_agg(column_name || ':' || data_type, ', ' ORDER BY column_name)
  FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
    AND column_name IN ('id_num','password','role')
  UNION ALL
  SELECT 'AR1 archive columns', count(*)=2,
    COALESCE(string_agg(column_name, ',' ORDER BY column_name),'MISSING')
  FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
    AND column_name IN ('archived_at','archived_by')
  UNION ALL
  SELECT 'PM1 forced-password column', count(*)=1,
    COALESCE(string_agg(column_name, ','),'MISSING')
  FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
    AND column_name='must_change_password'
  UNION ALL
  SELECT 'Phase A session table and revocation function',
    pg_catalog.to_regclass('public.staff_auth_sessions') IS NOT NULL
      AND pg_catalog.to_regprocedure('public.revoke_staff_user_sessions(text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regclass('public.staff_auth_sessions')::TEXT,'MISSING TABLE') || '; ' ||
      COALESCE(pg_catalog.to_regprocedure('public.revoke_staff_user_sessions(text)')::TEXT,'MISSING FUNCTION')
  UNION ALL
  SELECT 'ER1 target columns not already present', count(*)=0,
    COALESCE(string_agg(column_name, ',' ORDER BY column_name),'absent')
  FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
    AND column_name IN ('email','email_verified_at')
  UNION ALL
  SELECT 'ER1 tables not already present', count(*)=0,
    COALESCE(string_agg(name, ',' ORDER BY name),'absent')
  FROM (VALUES ('staff_recovery_challenges'),('staff_password_reset_grants'),
               ('staff_recovery_outbox'),('staff_recovery_audit')) AS t(name)
  WHERE pg_catalog.to_regclass('public.' || name) IS NOT NULL
  UNION ALL
  SELECT 'ER1 RPCs not already present', count(*)=0,
    COALESCE(string_agg(proname, ',' ORDER BY proname),'absent')
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN ('request_staff_recovery','request_staff_email_verification',
    'issue_staff_recovery_code','resend_staff_recovery_code','verify_staff_recovery_code',
    'create_staff_password_reset_grant','reset_staff_password_with_grant',
    'complete_staff_email_verification','get_staff_recovery_email')
)
SELECT name, passed, observed,
       count(*) FILTER (WHERE NOT passed) OVER () AS failed_count,
       bool_and(passed) OVER () AS all_pass
FROM prerequisites ORDER BY name;

ROLLBACK;
