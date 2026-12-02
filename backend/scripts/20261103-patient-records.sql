-- Permanent patient records for returning-patient queue registration.
-- STATUS: PREPARED. Apply first to an approved development project; production needs approval.
--
-- public.patients stores one row per queue VISIT (queue number, status, timestamps), with the
-- patient's details copied onto each visit. This adds the permanent patient record that visits
-- point to, so a returning patient is found by Front Desk search and registered for a new visit
-- under the same Patient ID instead of being typed in again.
--
-- Additive only: creates public.patient_records and a nullable patients.patient_record_id.
-- Existing visits are NOT linked or backfilled: legacy visits carry only a free-text name, and
-- two people with the same name must not be merged into one record. Writes no visit, counter,
-- user or session rows; queue numbering, statuses and every existing RPC are unchanged.
-- Records are never deleted by the application; a visit cannot be deleted out from under its
-- record's history either, because visits are never deleted (Reset Queues cancels them).
-- Safe to run more than once.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.patient_records (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- The Patient ID shown to staff, derived from the identity so it is unique without a
  -- separate counter: PAT-0001 ... PAT-9999, then PAT-10000 and up.
  patient_code text GENERATED ALWAYS AS (
    'PAT-' || CASE WHEN id < 10000 THEN lpad(id::text, 4, '0') ELSE id::text END
  ) STORED UNIQUE,
  first_name varchar(100) NOT NULL CHECK (btrim(first_name) <> ''),
  middle_initial varchar(2),
  last_name varchar(100) NOT NULL CHECK (btrim(last_name) <> ''),
  -- The display name copied onto each visit's id_num, e.g. "Juan D. Dela Cruz".
  full_name varchar(255) NOT NULL,
  -- Lower-case name words without punctuation, for case-insensitive partial-name search.
  search_name text NOT NULL,
  birthdate date,
  sex varchar(20),
  mobile_number varchar(20),
  residency text,
  philhealth_id varchar(100),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.patient_records IS
  'Permanent patient records. One record per person; each queue visit in public.patients references it through patient_record_id. Never deleted by the application.';

CREATE INDEX IF NOT EXISTS patient_records_name_idx
  ON public.patient_records (last_name, first_name, id);

ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS patient_record_id bigint
  REFERENCES public.patient_records(id) ON DELETE RESTRICT;
COMMENT ON COLUMN public.patients.patient_record_id IS
  'The permanent patient record this visit belongs to. NULL for visits registered before patient records existed, and for public self-registration.';
CREATE INDEX IF NOT EXISTS patients_patient_record_idx
  ON public.patients (patient_record_id, created_at DESC)
  WHERE patient_record_id IS NOT NULL;

ALTER TABLE public.patient_records ENABLE ROW LEVEL SECURITY;
-- The backend only reads and inserts records: no grant lets it overwrite or delete one.
-- A future authorized editing function would add its own narrowly scoped grant.
REVOKE ALL ON TABLE public.patient_records FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.patient_records TO service_role;
DROP POLICY IF EXISTS patient_records_service_role ON public.patient_records;
CREATE POLICY patient_records_service_role ON public.patient_records
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMIT;
NOTIFY pgrst, 'reload schema';
