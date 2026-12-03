-- AR1 catalog verification. READ ONLY; does not read account credentials or mutate data.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';

WITH checks(name, passed, observed) AS (
  SELECT 'users.archived_at is timestamptz',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
      AND column_name='archived_at' AND data_type='timestamp with time zone'),
    COALESCE((SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
      AND column_name='archived_at'), 'MISSING')
  UNION ALL
  SELECT 'users.archived_by is varchar(100)',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='users'
      AND column_name='archived_by' AND data_type='character varying' AND character_maximum_length=100),
    COALESCE((SELECT data_type || '(' || COALESCE(character_maximum_length::TEXT,'') || ')'
      FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='archived_by'), 'MISSING')
  UNION ALL
  SELECT 'archive state check constraint', EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid=pg_catalog.to_regclass('public.users') AND conname='users_archive_state_check'),
    COALESCE((SELECT pg_catalog.pg_get_constraintdef(oid) FROM pg_catalog.pg_constraint
      WHERE conrelid=pg_catalog.to_regclass('public.users') AND conname='users_archive_state_check'), 'MISSING')
  UNION ALL
  SELECT 'archive_staff_account(text,text)', pg_catalog.to_regprocedure('public.archive_staff_account(text,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.archive_staff_account(text,text)')::TEXT, 'MISSING')
  UNION ALL
  SELECT 'restore_staff_account(text,text)', pg_catalog.to_regprocedure('public.restore_staff_account(text,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.restore_staff_account(text,text)')::TEXT, 'MISSING')
  UNION ALL
  SELECT 'delete_archived_staff_account(text,text)', pg_catalog.to_regprocedure('public.delete_archived_staff_account(text,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.delete_archived_staff_account(text,text)')::TEXT, 'MISSING')
  UNION ALL
  SELECT 'approve_account_cancellation_request(bigint,text,text)', pg_catalog.to_regprocedure('public.approve_account_cancellation_request(bigint,text,text)') IS NOT NULL,
    COALESCE(pg_catalog.to_regprocedure('public.approve_account_cancellation_request(bigint,text,text)')::TEXT, 'MISSING')
  UNION ALL
  SELECT 'account cancellation prerequisite table', pg_catalog.to_regclass('public.account_cancellation_requests') IS NOT NULL,
    COALESCE(pg_catalog.to_regclass('public.account_cancellation_requests')::TEXT, 'MISSING')
)
SELECT name, passed, observed,
       count(*) FILTER (WHERE NOT passed) OVER () AS failed_count,
       bool_and(passed) OVER () AS all_pass
FROM checks ORDER BY name;

SELECT p.oid::regprocedure AS function_signature, r.rolname,
       pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE') AS can_execute
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN pg_catalog.pg_roles r
WHERE n.nspname='public'
  AND p.proname IN ('archive_staff_account','restore_staff_account','delete_archived_staff_account',
    'approve_account_cancellation_request','qms_ar1_lock_actor','qms_ar1_account_json','qms_ar1_archive_locked')
  AND r.rolname IN ('anon','authenticated','service_role')
ORDER BY function_signature,r.rolname;

ROLLBACK;
