-- Read-only checks for 20261103-patient-records.sql. Every row should report ok = true.
SELECT 'patient_records table exists' AS check, to_regclass('public.patient_records') IS NOT NULL AS ok
UNION ALL
SELECT 'patients.patient_record_id exists', EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'patients' AND column_name = 'patient_record_id')
UNION ALL
SELECT 'patient_code is generated and unique', EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'patient_records'
    AND column_name = 'patient_code' AND is_generated = 'ALWAYS')
  AND EXISTS (
  SELECT 1 FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
  WHERE i.indrelid = 'public.patient_records'::regclass AND i.indisunique AND a.attname = 'patient_code')
UNION ALL
SELECT 'RLS enabled on patient_records', (
  SELECT relrowsecurity FROM pg_class WHERE oid = 'public.patient_records'::regclass)
UNION ALL
SELECT 'service_role can read and insert records',
  has_table_privilege('service_role', 'public.patient_records', 'SELECT')
  AND has_table_privilege('service_role', 'public.patient_records', 'INSERT')
UNION ALL
SELECT 'service_role cannot update or delete records',
  NOT has_table_privilege('service_role', 'public.patient_records', 'UPDATE')
  AND NOT has_table_privilege('service_role', 'public.patient_records', 'DELETE')
UNION ALL
SELECT 'anon and authenticated have no access',
  NOT has_table_privilege('anon', 'public.patient_records', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.patient_records', 'SELECT')
UNION ALL
SELECT 'every linked visit points at an existing record', NOT EXISTS (
  SELECT 1 FROM public.patients p
  WHERE p.patient_record_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.patient_records r WHERE r.id = p.patient_record_id));
