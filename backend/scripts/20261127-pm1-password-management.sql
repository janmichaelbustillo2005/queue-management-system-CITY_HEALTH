-- PM1: secure staff password change, one-time reset passwords, forced password change and audit.
-- STATUS: DRAFT FOR REVIEW. Do not apply to a hosted database without separate approval.
-- Requires Phase A auth sessions (auth_revision, staff_auth_sessions and revoke_staff_user_sessions),
-- AR1 archive columns, and EP1 display_name. This migration changes no existing password and gives
-- every existing account must_change_password = false.

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.staff_password_reset_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action TEXT NOT NULL DEFAULT 'Password Reset' CHECK (action = 'Password Reset'),
  affected_account_id VARCHAR(100) NOT NULL,
  affected_username VARCHAR(100) NOT NULL,
  affected_position TEXT NOT NULL,
  superadmin_account_id VARCHAR(100) NOT NULL,
  superadmin_username VARCHAR(100) NOT NULL,
  event_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  operation_result TEXT NOT NULL CHECK (operation_result = 'Successful')
);
CREATE INDEX IF NOT EXISTS staff_password_reset_audit_event_at_idx
  ON public.staff_password_reset_audit (event_at DESC);
CREATE INDEX IF NOT EXISTS staff_password_reset_audit_affected_idx
  ON public.staff_password_reset_audit (affected_account_id, event_at DESC);

ALTER TABLE public.staff_password_reset_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.staff_password_reset_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.staff_password_reset_audit TO service_role;
REVOKE ALL ON SEQUENCE public.staff_password_reset_audit_id_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.staff_password_reset_audit_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.change_staff_password(
  p_user_id_num VARCHAR,
  p_session_id UUID,
  p_password_hash VARCHAR
) RETURNS TABLE(auth_revision UUID)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user public.users%ROWTYPE;
BEGIN
  IF p_password_hash !~ '^\$2[aby]\$10\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Password hash is invalid.' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_user FROM public.users AS u WHERE u.id_num = p_user_id_num FOR UPDATE;
  IF NOT FOUND OR v_user.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Account is not active.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.staff_auth_sessions AS s
    WHERE s.session_id = p_session_id AND s.user_id_num = p_user_id_num
      AND s.revoked_at IS NULL AND s.expires_at > pg_catalog.clock_timestamp()
  ) THEN
    RAISE EXCEPTION 'Authentication session expired or was revoked.' USING ERRCODE = '42501';
  END IF;
  IF v_user.must_change_password THEN
    RAISE EXCEPTION 'Complete the required password change first.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.users AS u
    SET password = p_password_hash, must_change_password = FALSE,
        auth_revision = pg_catalog.gen_random_uuid()
    WHERE u.id_num = p_user_id_num
    RETURNING u.auth_revision INTO auth_revision;
  PERFORM public.revoke_staff_user_sessions(p_user_id_num);
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_staff_password_change(
  p_user_id_num VARCHAR,
  p_session_id UUID,
  p_password_hash VARCHAR
) RETURNS TABLE(auth_revision UUID)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user public.users%ROWTYPE;
BEGIN
  IF p_password_hash !~ '^\$2[aby]\$10\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Password hash is invalid.' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_user FROM public.users AS u WHERE u.id_num = p_user_id_num FOR UPDATE;
  IF NOT FOUND OR v_user.archived_at IS NOT NULL OR NOT v_user.must_change_password THEN
    RAISE EXCEPTION 'Required password change is not pending.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.staff_auth_sessions AS s
    WHERE s.session_id = p_session_id AND s.user_id_num = p_user_id_num
      AND s.revoked_at IS NULL AND s.expires_at > pg_catalog.clock_timestamp()
  ) THEN
    RAISE EXCEPTION 'Temporary authentication session expired or was revoked.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.users AS u
    SET password = p_password_hash, must_change_password = FALSE,
        auth_revision = pg_catalog.gen_random_uuid()
    WHERE u.id_num = p_user_id_num
    RETURNING u.auth_revision INTO auth_revision;
  PERFORM public.revoke_staff_user_sessions(p_user_id_num);
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_staff_password(
  p_target_id_num VARCHAR,
  p_actor_id_num VARCHAR,
  p_actor_session_id UUID,
  p_password_hash VARCHAR
) RETURNS TABLE(id_num VARCHAR, role TEXT, doctor_name VARCHAR, display_name VARCHAR, reset_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor public.users%ROWTYPE;
  v_target public.users%ROWTYPE;
  v_now TIMESTAMPTZ := pg_catalog.clock_timestamp();
BEGIN
  IF p_password_hash !~ '^\$2[aby]\$10\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Password hash is invalid.' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_actor FROM public.users AS u WHERE u.id_num = p_actor_id_num FOR UPDATE;
  IF NOT FOUND OR v_actor.role::TEXT <> 'superadmin' OR v_actor.archived_at IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM public.staff_auth_sessions AS s
    WHERE s.session_id = p_actor_session_id AND s.user_id_num = p_actor_id_num
      AND s.role::TEXT = 'superadmin' AND s.revoked_at IS NULL AND s.expires_at > v_now
  ) THEN
    RAISE EXCEPTION 'Authorized active Super Admin session required.' USING ERRCODE = '42501';
  END IF;
  IF p_target_id_num = p_actor_id_num THEN
    RAISE EXCEPTION 'Use Change Password to update your own account.' USING ERRCODE = '42501';
  END IF;
  SELECT u.* INTO v_target FROM public.users AS u WHERE u.id_num = p_target_id_num FOR UPDATE;
  IF NOT FOUND OR v_target.archived_at IS NOT NULL OR v_target.role::TEXT NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'Eligible active staff account not found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_target.role::TEXT = 'superadmin' AND NOT EXISTS (
    SELECT 1 FROM public.users AS u
    WHERE u.role::TEXT = 'superadmin' AND u.archived_at IS NULL AND u.id_num <> p_target_id_num
  ) THEN
    RAISE EXCEPTION 'The last active Super Admin cannot be reset by another account.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.users AS u
    SET password = p_password_hash, must_change_password = TRUE,
        auth_revision = pg_catalog.gen_random_uuid()
    WHERE u.id_num = p_target_id_num
    RETURNING u.* INTO v_target;
  PERFORM public.revoke_staff_user_sessions(p_target_id_num);
  INSERT INTO public.staff_password_reset_audit (
    affected_account_id, affected_username, affected_position,
    superadmin_account_id, superadmin_username, event_at, operation_result
  ) VALUES (
    v_target.id_num, v_target.id_num,
    CASE WHEN v_target.doctor_name IS NOT NULL AND v_target.doctor_name <> '' THEN v_target.doctor_name
      WHEN v_target.role::TEXT = 'superadmin' THEN 'Super Admin' ELSE 'Front Desk' END,
    v_actor.id_num, v_actor.id_num, v_now, 'Successful'
  );
  RETURN QUERY SELECT v_target.id_num, v_target.role::TEXT, v_target.doctor_name,
    v_target.display_name, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.change_staff_password(VARCHAR, UUID, VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_staff_password_change(VARCHAR, UUID, VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_staff_password(VARCHAR, VARCHAR, UUID, VARCHAR) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_staff_password(VARCHAR, UUID, VARCHAR) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_staff_password_change(VARCHAR, UUID, VARCHAR) TO service_role;
GRANT EXECUTE ON FUNCTION public.reset_staff_password(VARCHAR, VARCHAR, UUID, VARCHAR) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
