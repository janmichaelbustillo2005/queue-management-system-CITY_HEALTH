-- Guarded ER1 rollback preparation. NOT EXECUTED; requires separate explicit approval.
-- Keeps staff_recovery_audit and all AR1/PM1 columns. Refuses rollback after any verified/pending
-- email, recovery challenge, grant, or mail outbox record exists. Take and verify a database backup
-- before considering this script on a hosted target.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  v_has_rows BOOLEAN;
  v_email_columns INTEGER;
BEGIN
  IF pg_catalog.to_regclass('public.staff_recovery_challenges') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.staff_recovery_challenges)' INTO v_has_rows;
    IF v_has_rows THEN RAISE EXCEPTION 'ER1 rollback stopped: recovery challenges exist; preserve them and review manually.'; END IF;
  END IF;
  IF pg_catalog.to_regclass('public.staff_password_reset_grants') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.staff_password_reset_grants)' INTO v_has_rows;
    IF v_has_rows THEN RAISE EXCEPTION 'ER1 rollback stopped: password reset grants exist; preserve them and review manually.'; END IF;
  END IF;
  IF pg_catalog.to_regclass('public.staff_recovery_outbox') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.staff_recovery_outbox)' INTO v_has_rows;
    IF v_has_rows THEN RAISE EXCEPTION 'ER1 rollback stopped: recovery outbox records exist; preserve them and review manually.'; END IF;
  END IF;
  SELECT count(*) INTO v_email_columns FROM information_schema.columns WHERE table_schema='public'
    AND table_name='users' AND column_name IN ('email','email_verified_at');
  IF v_email_columns=1 THEN
    RAISE EXCEPTION 'ER1 rollback stopped: only one recovery email column exists; inspect the partial migration manually.';
  ELSIF v_email_columns=2 THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.users WHERE email IS NOT NULL OR email_verified_at IS NOT NULL)' INTO v_has_rows;
    IF v_has_rows THEN RAISE EXCEPTION 'ER1 rollback stopped: staff email data exists; preserve it and review manually.'; END IF;
  END IF;
END
$rollback$;

DROP FUNCTION IF EXISTS public.get_staff_recovery_email(VARCHAR);
DROP FUNCTION IF EXISTS public.complete_staff_email_verification(UUID,VARCHAR);
DROP FUNCTION IF EXISTS public.reset_staff_password_with_grant(UUID,TEXT,TEXT);
DROP FUNCTION IF EXISTS public.create_staff_password_reset_grant(UUID,TEXT);
DROP FUNCTION IF EXISTS public.verify_staff_recovery_code(UUID,TEXT,VARCHAR,TEXT);
DROP FUNCTION IF EXISTS public.resend_staff_recovery_code(UUID,TEXT,VARCHAR);
DROP FUNCTION IF EXISTS public.issue_staff_recovery_code(UUID,TEXT);
DROP FUNCTION IF EXISTS public.request_staff_email_verification(VARCHAR,TEXT,TEXT);
DROP FUNCTION IF EXISTS public.request_staff_recovery(TEXT);

DROP TABLE IF EXISTS public.staff_password_reset_grants;
DROP TABLE IF EXISTS public.staff_recovery_challenges;
DROP TABLE IF EXISTS public.staff_recovery_outbox;
-- Keep the recovery audit table as permanent evidence.
DROP INDEX IF EXISTS public.users_verified_recovery_email_unique;
ALTER TABLE public.users DROP COLUMN IF EXISTS email_verified_at;
ALTER TABLE public.users DROP COLUMN IF EXISTS email;

NOTIFY pgrst, 'reload schema';
COMMIT;
