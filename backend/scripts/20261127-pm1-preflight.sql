-- PM1 read-only preflight. Run against the specifically approved database before applying the
-- draft migration; this performs catalog inspection only and never reads account credentials.
BEGIN READ ONLY;

SELECT 'users.must_change_password' AS item,
  COALESCE((SELECT c.data_type || ' default=' || COALESCE(c.column_default, '<none>')
    FROM information_schema.columns AS c WHERE c.table_schema='public' AND c.table_name='users'
      AND c.column_name='must_change_password'), 'MISSING') AS observed;

SELECT 'Phase A dependencies' AS item,
  pg_catalog.to_regclass('public.staff_auth_sessions') AS session_table,
  pg_catalog.to_regprocedure('public.revoke_staff_user_sessions(character varying)') AS revoke_function,
  pg_catalog.to_regprocedure('public.revoke_staff_user_sessions(text)') AS revoke_function_text,
  pg_catalog.to_regclass('public.users') AS users_table;

SELECT 'required user columns' AS item, c.column_name, c.data_type, c.is_nullable
FROM information_schema.columns AS c
WHERE c.table_schema='public' AND c.table_name='users'
  AND c.column_name IN ('password','role','doctor_name','display_name','archived_at','auth_revision')
ORDER BY c.ordinal_position;

SELECT 'new RPCs' AS item, p.proname,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments,
  pg_catalog.pg_get_userbyid(p.proowner) AS owner,
  p.prosecdef AS security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute
FROM pg_catalog.pg_proc AS p JOIN pg_catalog.pg_namespace AS n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN
  ('change_staff_password','complete_staff_password_change','reset_staff_password');

SELECT 'password reset audit privileges' AS item,
  pg_catalog.to_regclass('public.staff_password_reset_audit') AS audit_table,
  CASE WHEN pg_catalog.to_regclass('public.staff_password_reset_audit') IS NULL THEN NULL
    ELSE has_table_privilege('anon', 'public.staff_password_reset_audit', 'SELECT,INSERT') END AS anon_access,
  CASE WHEN pg_catalog.to_regclass('public.staff_password_reset_audit') IS NULL THEN NULL
    ELSE has_table_privilege('authenticated', 'public.staff_password_reset_audit', 'SELECT,INSERT') END AS authenticated_access,
  CASE WHEN pg_catalog.to_regclass('public.staff_password_reset_audit') IS NULL THEN NULL
    ELSE has_table_privilege('service_role', 'public.staff_password_reset_audit', 'SELECT,INSERT') END AS service_role_access;

ROLLBACK;
