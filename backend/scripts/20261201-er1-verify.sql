-- ER1 catalog verification. READ ONLY; only schema/security metadata and aggregate duplicate counts.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';

WITH checks(name, passed, observed) AS (
  SELECT 'users.email', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
      AND table_name='users' AND column_name='email' AND data_type='text'),
    COALESCE((SELECT data_type FROM information_schema.columns WHERE table_schema='public'
      AND table_name='users' AND column_name='email'),'MISSING')
  UNION ALL
  SELECT 'users.email_verified_at', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
      AND table_name='users' AND column_name='email_verified_at' AND data_type='timestamp with time zone'),
    COALESCE((SELECT data_type FROM information_schema.columns WHERE table_schema='public'
      AND table_name='users' AND column_name='email_verified_at'),'MISSING')
  UNION ALL
  SELECT 'unique verified recovery email index', pg_catalog.to_regclass('public.users_verified_recovery_email_unique') IS NOT NULL,
    COALESCE(pg_catalog.to_regclass('public.users_verified_recovery_email_unique')::TEXT,'MISSING')
  UNION ALL
  SELECT 'staff_recovery_challenges RLS', COALESCE((SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_recovery_challenges')),FALSE),
    COALESCE((SELECT 'RLS=' || relrowsecurity::TEXT FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_recovery_challenges')),'MISSING')
  UNION ALL
  SELECT 'staff_password_reset_grants RLS', COALESCE((SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_password_reset_grants')),FALSE),
    COALESCE((SELECT 'RLS=' || relrowsecurity::TEXT FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_password_reset_grants')),'MISSING')
  UNION ALL
  SELECT 'staff_recovery_outbox RLS', COALESCE((SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_recovery_outbox')),FALSE),
    COALESCE((SELECT 'RLS=' || relrowsecurity::TEXT FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_recovery_outbox')),'MISSING')
  UNION ALL
  SELECT 'staff_recovery_audit RLS', COALESCE((SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_recovery_audit')),FALSE),
    COALESCE((SELECT 'RLS=' || relrowsecurity::TEXT FROM pg_catalog.pg_class WHERE oid=pg_catalog.to_regclass('public.staff_recovery_audit')),'MISSING')
  UNION ALL
  SELECT 'request_staff_recovery(text)', pg_catalog.to_regprocedure('public.request_staff_recovery(text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.request_staff_recovery(text)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'request_staff_email_verification(varchar,text,text)', pg_catalog.to_regprocedure('public.request_staff_email_verification(character varying,text,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.request_staff_email_verification(character varying,text,text)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'issue_staff_recovery_code(uuid,text)', pg_catalog.to_regprocedure('public.issue_staff_recovery_code(uuid,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.issue_staff_recovery_code(uuid,text)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'resend_staff_recovery_code(uuid,text,varchar)', pg_catalog.to_regprocedure('public.resend_staff_recovery_code(uuid,text,character varying)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.resend_staff_recovery_code(uuid,text,character varying)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'verify_staff_recovery_code(uuid,text,varchar,text)', pg_catalog.to_regprocedure('public.verify_staff_recovery_code(uuid,text,character varying,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.verify_staff_recovery_code(uuid,text,character varying,text)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'create_staff_password_reset_grant(uuid,text)', pg_catalog.to_regprocedure('public.create_staff_password_reset_grant(uuid,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.create_staff_password_reset_grant(uuid,text)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'reset_staff_password_with_grant(uuid,text,text)', pg_catalog.to_regprocedure('public.reset_staff_password_with_grant(uuid,text,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.reset_staff_password_with_grant(uuid,text,text)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'complete_staff_email_verification(uuid,varchar)', pg_catalog.to_regprocedure('public.complete_staff_email_verification(uuid,character varying)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.complete_staff_email_verification(uuid,character varying)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'get_staff_recovery_email(varchar)', pg_catalog.to_regprocedure('public.get_staff_recovery_email(character varying)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.get_staff_recovery_email(character varying)')::TEXT,'MISSING')
)
SELECT name, passed, observed,
       count(*) FILTER (WHERE NOT passed) OVER () AS failed_count,
       bool_and(passed) OVER () AS all_pass
FROM checks ORDER BY name;

SELECT tablename,indexname,indexdef FROM pg_catalog.pg_indexes
WHERE schemaname='public' AND tablename IN ('users','staff_recovery_challenges')
ORDER BY tablename,indexname;

SELECT p.oid::regprocedure AS function_signature, r.rolname,
       pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE') AS can_execute
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN pg_catalog.pg_roles r
WHERE n.nspname='public' AND p.proname IN ('request_staff_recovery','request_staff_email_verification',
  'issue_staff_recovery_code','resend_staff_recovery_code','verify_staff_recovery_code',
  'create_staff_password_reset_grant','reset_staff_password_with_grant',
  'complete_staff_email_verification','get_staff_recovery_email')
  AND r.rolname IN ('anon','authenticated','service_role')
ORDER BY function_signature,r.rolname;

SELECT role_name, table_name, can_select, can_insert, can_update, can_delete
FROM (SELECT r.rolname AS role_name, c.relname AS table_name,
      pg_catalog.has_table_privilege(r.oid,c.oid,'SELECT') AS can_select,
      pg_catalog.has_table_privilege(r.oid,c.oid,'INSERT') AS can_insert,
      pg_catalog.has_table_privilege(r.oid,c.oid,'UPDATE') AS can_update,
      pg_catalog.has_table_privilege(r.oid,c.oid,'DELETE') AS can_delete
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN pg_catalog.pg_roles r
    WHERE n.nspname='public' AND c.relname IN ('staff_recovery_challenges','staff_password_reset_grants',
      'staff_recovery_outbox','staff_recovery_audit')
      AND r.rolname IN ('anon','authenticated','service_role')) privileges
ORDER BY table_name,role_name;

ROLLBACK;
