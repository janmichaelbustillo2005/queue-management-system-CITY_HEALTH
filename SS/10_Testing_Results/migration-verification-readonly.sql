-- Audit preparation only. NOT EXECUTED during the 2026-12-02 audit.
-- Catalog-only inspection: no account/patient values, mutation RPCs or migrations.
-- Run against the explicitly selected project with a suitable read-only catalog role.
-- Empty/missing rows identify checks requiring investigation; this is not write acceptance.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '20s';

SELECT current_database() AS selected_database,
       current_user AS inspection_role,
       current_setting('transaction_read_only') AS read_only;

WITH required(table_name,column_name) AS (VALUES
 ('users','id_num'),('users','password'),('users','role'),('users','doctor_name'),
 ('users','display_name'),('users','auth_revision'),('users','archived_at'),
 ('users','archived_by'),('users','must_change_password'),('users','email'),
 ('users','email_verified_at'),('staff_auth_sessions','session_id'),
 ('staff_auth_sessions','user_id_num'),('staff_auth_sessions','expires_at'),
 ('staff_auth_sessions','revoked_at'))
SELECT r.*, c.data_type,c.udt_name,c.character_maximum_length,c.is_nullable,
 c.column_default, CASE WHEN c.column_name IS NULL THEN 'MISSING' ELSE 'PRESENT' END AS result
FROM required r LEFT JOIN information_schema.columns c
 ON c.table_schema='public' AND c.table_name=r.table_name AND c.column_name=r.column_name
ORDER BY r.table_name,r.column_name;

WITH required(name) AS (VALUES ('users'),('staff_auth_sessions'),
 ('account_cancellation_requests'),('staff_password_reset_audit'),
 ('staff_recovery_challenges'),('staff_password_reset_grants'),
 ('staff_recovery_outbox'),('staff_recovery_audit'))
SELECT r.name, c.oid::regclass AS relation,c.relrowsecurity,c.relforcerowsecurity,
 pg_catalog.pg_get_userbyid(c.relowner) AS owner
FROM required r LEFT JOIN pg_catalog.pg_class c
 ON c.oid=pg_catalog.to_regclass('public.'||r.name)
ORDER BY r.name;

SELECT c.conrelid::regclass AS relation,c.conname,c.contype,
 pg_catalog.pg_get_constraintdef(c.oid) AS definition
FROM pg_catalog.pg_constraint c
JOIN pg_catalog.pg_class t ON t.oid=c.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
WHERE n.nspname='public' AND t.relname IN ('users','staff_auth_sessions',
 'staff_password_reset_audit','staff_recovery_challenges',
 'staff_password_reset_grants','staff_recovery_outbox','staff_recovery_audit')
ORDER BY relation,c.conname;

SELECT tablename,indexname,indexdef FROM pg_catalog.pg_indexes
WHERE schemaname='public' AND tablename IN ('users','staff_auth_sessions',
 'staff_password_reset_audit','staff_recovery_challenges',
 'staff_password_reset_grants','staff_recovery_outbox','staff_recovery_audit')
ORDER BY tablename,indexname;

WITH required(name) AS (VALUES
 ('revoke_staff_user_sessions'),('create_staff_auth_session'),('validate_staff_auth_session'),
 ('change_staff_password'),('complete_staff_password_change'),('reset_staff_password'),
 ('request_staff_recovery'),('request_staff_email_verification'),('issue_staff_recovery_code'),
 ('resend_staff_recovery_code'),('verify_staff_recovery_code'),
 ('create_staff_password_reset_grant'),('reset_staff_password_with_grant'),
 ('complete_staff_email_verification'),('get_staff_recovery_email'))
SELECT r.name,p.oid::regprocedure AS signature,
 pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments,
 pg_catalog.pg_get_function_result(p.oid) AS returns,
 pg_catalog.pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,
 md5(pg_catalog.pg_get_functiondef(p.oid)) AS definition_fingerprint
FROM required r LEFT JOIN (pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n
 ON n.oid=p.pronamespace AND n.nspname='public') ON p.proname=r.name
ORDER BY r.name,signature;

SELECT p.oid::regprocedure AS signature,role.rolname,
 pg_catalog.has_function_privilege(role.oid,p.oid,'EXECUTE') AS can_execute
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN pg_catalog.pg_roles role
WHERE n.nspname='public' AND role.rolname IN ('anon','authenticated','service_role')
AND p.proname IN ('change_staff_password','complete_staff_password_change',
 'reset_staff_password','request_staff_recovery','request_staff_email_verification',
 'issue_staff_recovery_code','resend_staff_recovery_code','verify_staff_recovery_code',
 'create_staff_password_reset_grant','reset_staff_password_with_grant',
 'complete_staff_email_verification','get_staff_recovery_email')
ORDER BY signature,role.rolname;

SELECT c.oid::regclass AS relation,role.rolname,
 pg_catalog.has_table_privilege(role.oid,c.oid,'SELECT') AS can_select,
 pg_catalog.has_table_privilege(role.oid,c.oid,'INSERT') AS can_insert,
 pg_catalog.has_table_privilege(role.oid,c.oid,'UPDATE') AS can_update,
 pg_catalog.has_table_privilege(role.oid,c.oid,'DELETE') AS can_delete
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN pg_catalog.pg_roles role
WHERE n.nspname='public' AND c.relname IN ('staff_password_reset_audit',
 'staff_recovery_challenges','staff_password_reset_grants',
 'staff_recovery_outbox','staff_recovery_audit')
AND role.rolname IN ('anon','authenticated','service_role')
ORDER BY relation,role.rolname;

SELECT c.oid::regclass AS sequence,role.rolname,
 pg_catalog.has_sequence_privilege(role.oid,c.oid,'USAGE') AS can_use,
 pg_catalog.has_sequence_privilege(role.oid,c.oid,'SELECT') AS can_select
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN pg_catalog.pg_roles role
WHERE n.nspname='public' AND c.relkind='S'
AND c.relname IN ('staff_password_reset_audit_id_seq',
 'staff_recovery_outbox_id_seq','staff_recovery_audit_id_seq')
AND role.rolname IN ('anon','authenticated','service_role')
ORDER BY sequence,role.rolname;

SELECT t.tgrelid::regclass AS relation,t.tgname,t.tgenabled,
 pg_catalog.pg_get_triggerdef(t.oid) AS definition,
 t.tgfoid::regprocedure AS trigger_function
FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('users','staff_auth_sessions')
AND NOT t.tgisinternal ORDER BY relation,t.tgname;

SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_catalog.pg_policies WHERE schemaname='public'
AND tablename IN ('users','staff_auth_sessions','staff_password_reset_audit',
 'staff_recovery_challenges','staff_password_reset_grants',
 'staff_recovery_outbox','staff_recovery_audit')
ORDER BY tablename,policyname;

ROLLBACK;
