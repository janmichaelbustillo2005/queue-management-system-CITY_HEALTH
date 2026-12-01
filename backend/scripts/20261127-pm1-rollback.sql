-- PM1 rollback draft. Never run on a hosted database without separate approval.
-- Audit history is intentionally retained. Rollback stops while an account still requires its
-- temporary password to be replaced, so it cannot silently disable that security requirement.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.users WHERE must_change_password IS TRUE) THEN
    RAISE EXCEPTION 'PM1 rollback stopped: at least one staff account still requires a password change.';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.change_staff_password(VARCHAR, UUID, VARCHAR);
DROP FUNCTION IF EXISTS public.complete_staff_password_change(VARCHAR, UUID, VARCHAR);
DROP FUNCTION IF EXISTS public.reset_staff_password(VARCHAR, VARCHAR, UUID, VARCHAR);
ALTER TABLE public.users DROP COLUMN IF EXISTS must_change_password;
-- staff_password_reset_audit is kept as permanent audit evidence.

NOTIFY pgrst, 'reload schema';
COMMIT;
