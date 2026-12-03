-- PM1 catalog verification. READ ONLY; does not select password or account rows.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';

WITH checks(name, passed, observed) AS (
  SELECT 'users.must_change_password boolean default false not null',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
      AND column_name='must_change_password' AND data_type='boolean' AND is_nullable='NO'
      AND column_default IN ('false','false::boolean')),
    COALESCE((SELECT data_type || ' nullable=' || is_nullable || ' default=' || COALESCE(column_default,'<none>')
      FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
      AND column_name='must_change_password'), 'MISSING')
  UNION ALL
  SELECT 'staff_password_reset_audit has RLS',
    COALESCE((SELECT c.relrowsecurity FROM pg_catalog.pg_class c WHERE c.oid=pg_catalog.to_regclass('public.staff_password_reset_audit')),FALSE),
    COALESCE((SELECT 'RLS=' || c.relrowsecurity::TEXT FROM pg_catalog.pg_class c WHERE c.oid=pg_catalog.to_regclass('public.staff_password_reset_audit')),'MISSING')
  UNION ALL
  SELECT 'audit event index', EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname='public'
      AND tablename='staff_password_reset_audit' AND indexname='staff_password_reset_audit_event_at_idx'),
    COALESCE(pg_catalog.to_regclass('public.staff_password_reset_audit_event_at_idx')::TEXT,'MISSING')
  UNION ALL
  SELECT 'audit affected-account index', EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname='public'
      AND tablename='staff_password_reset_audit' AND indexname='staff_password_reset_audit_affected_idx'),
    COALESCE(pg_catalog.to_regclass('public.staff_password_reset_audit_affected_idx')::TEXT,'MISSING')
  UNION ALL
  SELECT 'change_staff_password(varchar,uuid,varchar)', pg_catalog.to_regprocedure('public.change_staff_password(character varying,uuid,character varying)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.change_staff_password(character varying,uuid,character varying)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'complete_staff_password_change(varchar,uuid,varchar)', pg_catalog.to_regprocedure('public.complete_staff_password_change(character varying,uuid,character varying)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.complete_staff_password_change(character varying,uuid,character varying)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'reset_staff_password(varchar,varchar,uuid,varchar)', pg_catalog.to_regprocedure('public.reset_staff_password(character varying,character varying,uuid,character varying)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.reset_staff_password(character varying,character varying,uuid,character varying)')::TEXT,'MISSING')
  UNION ALL
  SELECT 'Phase A session-revocation dependency', pg_catalog.to_regprocedure('public.revoke_staff_user_sessions(text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.revoke_staff_user_sessions(text)')::TEXT,'MISSING')
)
SELECT name, passed, observed,
       count(*) FILTER (WHERE NOT passed) OVER () AS failed_count,
       bool_and(passed) OVER () AS all_pass
FROM checks ORDER BY name;

SELECT p.oid::regprocedure AS function_signature, r.rolname,
       pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE') AS can_execute
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN pg_catalog.pg_roles r
WHERE n.nspname='public' AND p.proname IN
 ('change_staff_password','complete_staff_password_change','reset_staff_password')
 AND r.rolname IN ('anon','authenticated','service_role')
ORDER BY function_signature,r.rolname;

ROLLBACK;
