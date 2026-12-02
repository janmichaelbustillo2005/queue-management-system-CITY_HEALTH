-- Rollback for 20261103-patient-records.sql. STATUS: PREPARED, NOT EXECUTED.
-- Run only with separate approval, and only on the project it was installed on.
--
-- Deploy the previous backend first or together. Without the table, the current backend keeps
-- registering Front Desk patients as unlinked visits and answers 503 to patient search.
--
-- Removes only the link column from visits. The patient_records table and its rows are KEPT:
-- deleting permanent patient records needs its own approval. Visit rows themselves (queue
-- numbers, statuses, history) are unchanged. Safe to run more than once.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP INDEX IF EXISTS public.patients_patient_record_idx;
ALTER TABLE public.patients DROP COLUMN IF EXISTS patient_record_id;

COMMIT;
NOTIFY pgrst, 'reload schema';
