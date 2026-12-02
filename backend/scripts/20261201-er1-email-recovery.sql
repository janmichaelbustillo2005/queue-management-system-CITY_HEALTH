-- ER1 recovery and verified account email. Draft until explicitly applied to a hosted database.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS users_verified_recovery_email_unique
  ON public.users (lower(btrim(email))) WHERE email_verified_at IS NOT NULL AND email IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.staff_recovery_challenges (
  challenge_id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id_num VARCHAR(100) NOT NULL REFERENCES public.users(id_num) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('password_recovery','email_verification')),
  recipient TEXT NOT NULL,
  pending_email TEXT,
  otp_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  sends SMALLINT NOT NULL DEFAULT 1 CHECK (sends BETWEEN 1 AND 5),
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  consumed_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((purpose = 'email_verification') = (pending_email IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS staff_recovery_challenges_user_idx ON public.staff_recovery_challenges(user_id_num, created_at DESC);
CREATE INDEX IF NOT EXISTS staff_recovery_challenges_recipient_idx ON public.staff_recovery_challenges(lower(recipient), created_at DESC);
CREATE TABLE IF NOT EXISTS public.staff_password_reset_grants (
  grant_hash TEXT PRIMARY KEY,
  challenge_id UUID NOT NULL REFERENCES public.staff_recovery_challenges(challenge_id) ON DELETE CASCADE,
  user_id_num VARCHAR(100) NOT NULL REFERENCES public.users(id_num) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS public.staff_recovery_outbox (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient TEXT NOT NULL,
  template TEXT NOT NULL CHECK(template IN('password-reset-code','email-verification','password-reset-success')),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ,
  attempts SMALLINT NOT NULL DEFAULT 0,
  delivered_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS public.staff_recovery_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id_num TEXT,
  event TEXT NOT NULL,
  result TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$
DECLARE t TEXT;
BEGIN
 FOREACH t IN ARRAY ARRAY['staff_recovery_challenges','staff_password_reset_grants','staff_recovery_outbox','staff_recovery_audit'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',t);
  EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role',t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.request_staff_recovery(p_email TEXT)
RETURNS TABLE(challenge_id UUID,recipient TEXT,expires_in INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user public.users%ROWTYPE; v_id UUID;
BEGIN
 SELECT u.* INTO v_user FROM public.users u WHERE lower(btrim(u.email))=lower(btrim(p_email)) AND u.email_verified_at IS NOT NULL AND u.must_change_password IS NOT TRUE AND u.archived_at IS NULL;
 IF NOT FOUND THEN RETURN; END IF;
 UPDATE public.staff_recovery_challenges SET invalidated_at=now() WHERE user_id_num=v_user.id_num AND consumed_at IS NULL AND invalidated_at IS NULL;
 INSERT INTO public.staff_recovery_challenges(user_id_num,purpose,recipient,expires_at)
 VALUES(v_user.id_num,'password_recovery',v_user.email,now()+interval '5 minutes') RETURNING staff_recovery_challenges.challenge_id INTO v_id;
 RETURN QUERY SELECT v_id,v_user.email,300;
END $$;

CREATE OR REPLACE FUNCTION public.request_staff_email_verification(p_user_id_num VARCHAR,p_email TEXT,p_current_password TEXT)
RETURNS TABLE(challenge_id UUID,recipient TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user public.users%ROWTYPE; v_id UUID;
BEGIN
 SELECT u.* INTO v_user FROM public.users u WHERE u.id_num=p_user_id_num AND u.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO public.staff_recovery_challenges(user_id_num,purpose,recipient,pending_email,expires_at)
 VALUES(v_user.id_num,'email_verification',lower(btrim(p_email)),lower(btrim(p_email)),now()+interval '5 minutes') RETURNING staff_recovery_challenges.challenge_id INTO v_id;
 RETURN QUERY SELECT v_id,lower(btrim(p_email));
END $$;

CREATE OR REPLACE FUNCTION public.issue_staff_recovery_code(p_challenge_id UUID,p_otp_hash TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.staff_recovery_challenges SET otp_hash=p_otp_hash,expires_at=now()+interval '5 minutes'
 WHERE challenge_id=p_challenge_id AND consumed_at IS NULL AND invalidated_at IS NULL AND sends<=5 AND attempts<5;
 RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.resend_staff_recovery_code(p_challenge_id UUID,p_purpose TEXT,p_user_id_num VARCHAR)
RETURNS TABLE(challenge_id UUID,recipient TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.staff_recovery_challenges c SET sends=c.sends+1,last_sent_at=now(),otp_hash=NULL
 WHERE c.challenge_id=p_challenge_id AND c.purpose=p_purpose AND c.expires_at>now()
   AND c.consumed_at IS NULL AND c.invalidated_at IS NULL AND c.sends<5 AND c.last_sent_at<=now()-interval '60 seconds'
   AND (p_user_id_num IS NULL OR c.user_id_num=p_user_id_num)
 RETURNING c.challenge_id,c.recipient INTO challenge_id,recipient;
 IF challenge_id IS NOT NULL THEN RETURN NEXT; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.verify_staff_recovery_code(p_challenge_id UUID,p_purpose TEXT,p_user_id_num VARCHAR,p_otp_hash TEXT)
RETURNS TABLE(user_id_num VARCHAR)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.staff_recovery_challenges%ROWTYPE;
BEGIN
 SELECT x.* INTO c FROM public.staff_recovery_challenges x WHERE x.challenge_id=p_challenge_id FOR UPDATE;
 IF NOT FOUND OR c.purpose<>p_purpose OR c.expires_at<=now() OR c.consumed_at IS NOT NULL OR c.invalidated_at IS NOT NULL OR c.attempts>=5 OR (p_user_id_num IS NOT NULL AND c.user_id_num<>p_user_id_num) THEN RETURN; END IF;
 IF c.otp_hash IS DISTINCT FROM p_otp_hash THEN
   UPDATE public.staff_recovery_challenges SET attempts=attempts+1,invalidated_at=CASE WHEN attempts>=4 THEN now() ELSE NULL END WHERE challenge_id=p_challenge_id;
   RETURN;
 END IF;
 UPDATE public.staff_recovery_challenges SET consumed_at=now(),otp_hash=NULL WHERE challenge_id=p_challenge_id;
 RETURN QUERY SELECT c.user_id_num;
END $$;

CREATE OR REPLACE FUNCTION public.create_staff_password_reset_grant(p_challenge_id UUID,p_grant_hash TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid VARCHAR;
BEGIN
 SELECT c.user_id_num INTO uid FROM public.staff_recovery_challenges c WHERE c.challenge_id=p_challenge_id AND c.purpose='password_recovery' AND c.consumed_at IS NOT NULL AND c.invalidated_at IS NULL;
 IF uid IS NULL THEN RAISE EXCEPTION 'Invalid challenge' USING ERRCODE='42501'; END IF;
 INSERT INTO public.staff_password_reset_grants(grant_hash,challenge_id,user_id_num,expires_at) VALUES(p_grant_hash,p_challenge_id,uid,now()+interval '5 minutes');
 RETURN TRUE;
END $$;

CREATE OR REPLACE FUNCTION public.reset_staff_password_with_grant(p_expected_challenge_id UUID,p_grant_hash TEXT,p_password_hash TEXT)
RETURNS TABLE(user_id_num VARCHAR) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g public.staff_password_reset_grants%ROWTYPE;
BEGIN
 SELECT x.* INTO g FROM public.staff_password_reset_grants x WHERE x.grant_hash=p_grant_hash AND x.challenge_id=p_expected_challenge_id FOR UPDATE;
 IF NOT FOUND OR g.consumed_at IS NOT NULL OR g.expires_at<=now() THEN RAISE EXCEPTION 'Invalid recovery grant' USING ERRCODE='42501'; END IF;
 UPDATE public.users SET password=p_password_hash,must_change_password=FALSE,auth_revision=gen_random_uuid() WHERE id_num=g.user_id_num AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account unavailable' USING ERRCODE='42501'; END IF;
 PERFORM public.revoke_staff_user_sessions(g.user_id_num);
 UPDATE public.staff_password_reset_grants SET consumed_at=now() WHERE grant_hash=p_grant_hash;
 UPDATE public.staff_recovery_challenges AS c SET invalidated_at=now() WHERE c.user_id_num=g.user_id_num AND c.invalidated_at IS NULL;
 INSERT INTO public.staff_recovery_audit(user_id_num,event,result) VALUES(g.user_id_num,'password_recovery','success');
 RETURN QUERY SELECT g.user_id_num;
END $$;

CREATE OR REPLACE FUNCTION public.complete_staff_email_verification(p_challenge_id UUID,p_user_id_num VARCHAR)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.staff_recovery_challenges%ROWTYPE;
BEGIN
 SELECT x.* INTO c FROM public.staff_recovery_challenges x WHERE x.challenge_id=p_challenge_id FOR UPDATE;
 IF NOT FOUND OR c.user_id_num<>p_user_id_num OR c.purpose<>'email_verification' OR c.consumed_at IS NULL OR c.invalidated_at IS NOT NULL THEN RAISE EXCEPTION 'Invalid challenge' USING ERRCODE='42501'; END IF;
 UPDATE public.users SET email=c.pending_email,email_verified_at=now() WHERE id_num=p_user_id_num;
 UPDATE public.staff_recovery_challenges SET invalidated_at=now() WHERE user_id_num=p_user_id_num AND purpose='password_recovery' AND invalidated_at IS NULL;
 INSERT INTO public.staff_recovery_audit(user_id_num,event,result) VALUES(p_user_id_num,'recovery_email_verified','success');
 RETURN TRUE;
END $$;

CREATE OR REPLACE FUNCTION public.get_staff_recovery_email(p_user_id_num VARCHAR)
RETURNS TABLE(email TEXT,email_verified_at TIMESTAMPTZ,pending_email TEXT)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT u.email,u.email_verified_at,(SELECT c.pending_email FROM public.staff_recovery_challenges c WHERE c.user_id_num=u.id_num AND c.purpose='email_verification' AND c.consumed_at IS NULL AND c.invalidated_at IS NULL ORDER BY created_at DESC LIMIT 1) FROM public.users u WHERE u.id_num=p_user_id_num
$$;

DO $$
DECLARE f RECORD;
BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('request_staff_recovery','request_staff_email_verification','issue_staff_recovery_code','resend_staff_recovery_code','verify_staff_recovery_code','create_staff_password_reset_grant','reset_staff_password_with_grant','complete_staff_email_verification','get_staff_recovery_email') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated',f.sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.sig);
 END LOOP;
END $$;
COMMIT;
NOTIFY pgrst,'reload schema';
