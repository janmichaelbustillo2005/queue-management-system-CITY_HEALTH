-- Read-only inspection for the AR1 prerequisite extracted from the original installation SQL.
-- Source table definition: backend/supabase/City_health--Queuing.sql.
-- Do not run that full installation file on an existing database: it seeds accounts and truncates counters.
BEGIN READ ONLY;

SELECT current_database() AS selected_database,
       current_setting('transaction_read_only') AS transaction_read_only;

WITH expected(object_name, expected_state, actual_state, passed) AS (
  SELECT 'cancellation_request_status enum', 'present with pending/approved/rejected labels',
    COALESCE((SELECT string_agg(e.enumlabel::text, ',' ORDER BY e.enumsortorder)
      FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace
      JOIN pg_catalog.pg_enum e ON e.enumtypid=t.oid
      WHERE n.nspname='public' AND t.typname='cancellation_request_status'), 'MISSING'),
    (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder) = ARRAY['pending','approved','rejected']::TEXT[]
      FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace
      JOIN pg_catalog.pg_enum e ON e.enumtypid=t.oid
      WHERE n.nspname='public' AND t.typname='cancellation_request_status') IS TRUE
  UNION ALL
  SELECT 'account_cancellation_requests table', 'present',
    COALESCE(pg_catalog.to_regclass('public.account_cancellation_requests')::TEXT, 'MISSING'),
    pg_catalog.to_regclass('public.account_cancellation_requests') IS NOT NULL
  UNION ALL
  SELECT 'required columns', 'id,doctor_id_num,reason,status',
    COALESCE((SELECT string_agg(column_name, ',' ORDER BY column_name)
      FROM information_schema.columns WHERE table_schema='public'
        AND table_name='account_cancellation_requests'
        AND column_name IN ('id','doctor_id_num','reason','status')), 'MISSING'),
    (SELECT count(*)=4 FROM information_schema.columns WHERE table_schema='public'
      AND table_name='account_cancellation_requests'
      AND column_name IN ('id','doctor_id_num','reason','status'))
)
SELECT object_name, expected_state, actual_state, passed,
       count(*) FILTER (WHERE NOT passed) OVER () AS failed_count,
       bool_and(passed) OVER () AS all_pass
FROM expected ORDER BY object_name;

SELECT indexname, indexdef FROM pg_catalog.pg_indexes
WHERE schemaname='public' AND tablename='account_cancellation_requests'
ORDER BY indexname;

ROLLBACK;
