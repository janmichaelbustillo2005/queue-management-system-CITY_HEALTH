# Latest isolated rehearsal — 3 December 2026 (Asia/Manila)

## Targeted production inspection attempt — 3 December 2026

The user identified the intended project; its reference matches the project URL in local backend configuration. Read-only PostgREST OpenAPI and zero-row checks returned HTTP 200 for `users`, `patients`, `patient_records`, and `staff_auth_sessions`; HTTP 404 for `account_cancellation_requests`, `staff_password_reset_audit`, and the checked ER1 challenge, grant, outbox, and audit tables. The exposed `users` columns are `id_num`, `password`, `role`, `doctor_name`, `auth_revision`, and `display_name`; required AR1/PM1/ER1 fields are absent. Queue/session RPCs are exposed, but password-management and recovery RPCs are not listed. No patient/staff rows were selected. REST does not expose the migration ledger or full PostgreSQL catalog, so migration history and exact SQL signatures/grants remain unknown. Vercel and Supabase provider access are not connected to this session; backup availability and restoration evidence remain unchecked. **Production migration readiness remains unproven; AR1, PM1, and ER1 were not run.** The documented PGlite rehearsal remains isolated rehearsal evidence only. Local recovery is disabled and the mailer URL is loopback; no SMTP delivery occurred.


## Git and deployment update - 3 December 2026

The approved follow-on implementation/evidence commit 05906ca6305d97e985ea5aaad7720cbe310aeafe was pushed to origin/main. A fresh fetch confirmed HEAD and origin/main both resolve to this commit. The Render blueprint has autoDeployTrigger: commit, so pushing can trigger a backend rebuild. This commit changes no backend/frontend runtime application source and applies no SQL migration; it adds tests, documentation/evidence, and the read-only SQL preflight type fix. The actual hosting deployment status is not observable from repository configuration and remains unverified.

## Decision

The AR1/PM1/ER1 sequence now passes in isolated in-memory PGlite, including the prerequisite preflight and ER1 rollback guards. **Production execution is still not ready and no remote migration was run.** The current target project's identity/schema is unknown, no persistent PostgreSQL 17 rehearsal database is available, and no verified project-specific backup/restore was performed.

## Sequence exercised in PGlite

The test helper starts from the repository's documented synthetic known-schema model with Phase A/session and Phase 2 lifecycle prerequisites; it does not assert that today's remote Supabase project has that exact schema.

1. Installed the standalone `account_cancellation_requests` prerequisite extracted from the canonical baseline source. This table remains required: AR1 preflight checks it and AR1 archive/cancellation-request functions read and update it. The full `City_health--Queuing.sql` installer was not run because it truncates counters and seeds data.
2. Ran the read-only cancellation preflight.
3. Ran AR1 preflight, migration, and read-only verifier.
4. Applied EP1 staff display-name dependency in the sequence used by the isolated test helper.
5. Ran PM1 preflight, migration, and verifier.
6. Ran ER1 preflight, migration, and verifier.
7. Tested ER1 rollback guard with recovery email data present (refused); after clearing only isolated test data, rollback succeeded and preserved the recovery audit, Phase A sessions, and AR1/PM1 columns.

The verifier caught a `name[]` versus `text[]` comparison in the cancellation enum preflight. The enum labels are now cast to text, and the complete recovery SQL integration test passes. This is an isolated rehearsal only; no script was applied to Supabase.

## Runtime/configuration state

- No `supabase/config.toml`, Docker Compose database, schema-only backup, or persistent demo DB is present. `backend/.env` points to a remote Supabase endpoint; it was not used. Docker Desktop is installed but stopped. Starting `com.docker.service` from this session failed with an access error.
- PGlite was installed outside the repository under `%TEMP%\qms-pglite-isolated`. PGlite tests create disposable synthetic in-memory databases. It cannot validate independent connections/real row locks; 28 PostgreSQL-only scenarios remain not run.
- Backend/mailer local service token values match; secrets are not shown. Recovery is disabled. Local mailer URL points to loopback port 4187. A temporary PHP server accepted the correct local service token and rejected an empty payload with HTTP 400; it was stopped afterward. No email was sent.
- Local SMTP required variables are populated and sender display name is exactly `Smart Queuing System`. SMTP account authorization, provider acceptance, and inbox delivery remain unverified.
- `render.yaml` configures the Node backend only, with no PHP mailer or `RECOVERY_*`/`MAILER_SERVICE_*` hosted environment block. No exact deployed frontend/backend URL was found in source/docs/history. Provider settings remain unknown.

| Variable | Local presence/status | Required hosted configuration |
|---|---|---|
| `RECOVERY_ENABLED` | Present, `false`; recovery deliberately disabled | Set `true` only after ER1 and mailer dependencies are verified |
| `RECOVERY_OTP_HMAC_KEY` | Present; secret value not recorded | Secure backend secret, unique random value |
| `RECOVERY_MAIL_ENCRYPTION_KEY` | Absent; current source parses it but does not use it | Not currently required by the recovery code |
| `MAILER_SERVICE_URL` | Present, loopback PHP mailer URL | Reachable deployed mailer URL from the backend |
| `MAILER_SERVICE_TOKEN` | Present in backend and mailer; values match | Secure matching value on backend and PHP mailer service |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_ENCRYPTION`, `SMTP_FROM_EMAIL` | Present locally; credentials not sent or verified | Secure mailer environment values for an authorized sender/provider |
| `SMTP_FROM_NAME` | Set to `Smart Queuing System` | Keep this exact display name |
| `PORT` | PHP service listens on the configured local 4187 port | Expose/route a private reachable port for the deployed mailer |

The local frontend API URL is also loopback. None of these local settings proves hosted configuration.

## Remaining migration gates and backup plan

Before production: confirm the exact Supabase project/environment; obtain an isolated PostgreSQL 17 rehearsal and pass all 28 multi-connection cases; verify Phase A, Phase 2, and EP1 state; run the prepared preflight/migration/verifier sequence; and record an authorized backup/restore point. No project-specific backup was possible without target access. Once identified, create/download the supported Supabase backup (availability depends on plan) and verify its restoration to a separate clone before any DDL; never test restore over the live project. Supabase documents daily/PITR and logical CLI backup options, and warns that restoring a backup replaces current project state ([backup docs](https://supabase.com/docs/guides/platform/backups), [CLI backup/restore docs](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)).

Only after the readiness report is reviewed should a separate explicit approval be requested for the intended production project. Preserve all existing patient, staff, queue, password, privilege, and audit data. Do not use the full baseline installer.

---

# Current migration readiness — 3 December 2026

## Decision

**Not ready for production execution. No remote migrations were run.** Today’s sequence and rollback were exercised in disposable in-memory PGlite, but no persistent PostgreSQL 17 multi-connection rehearsal or verified project-specific backup/restore path is available. The configured Supabase endpoint could not be reached for today’s read-only probe. The 2 December remote schema findings below are historical evidence only and are not treated as today’s confirmed state. The target project’s production/development designation is not established.

## Confirmed prerequisite source and order

The original baseline `backend/supabase/City_health--Queuing.sql` defines the `cancellation_request_status` enum and `account_cancellation_requests` table. The same table definition appears in the standalone `backend/scripts/add-account-cancellation-requests.sql`, with supporting indexes. Git history shows the standalone file was introduced in HEAD `97a536d`; it is an extracted candidate, not a historical versioned migration. The canonical full baseline installer includes `TRUNCATE public.counters` and must never be run against an existing database. The extracted standalone prerequisite was source-compared and statically tested; it was not applied.

Proposed dependency order, subject to a database rehearsal:

1. Confirm Phase A session objects and EP1 `display_name` prerequisites. Inspect the cancellation-request catalog; apply the standalone prerequisite only if the exact type/table/columns are absent and the reviewed target is correct.
2. Run `20261110-ar1-preflight.sql`; apply AR1 only if it is absent and every prerequisite passes; run `20261110-ar1-verify.sql`.
3. Run `20261127-pm1-preflight.sql`; apply PM1 only after AR1/Phase A/EP1 verify; run `20261127-pm1-verify.sql`.
4. Run `20261201-er1-preflight.sql`; apply ER1 only after PM1/AR1/session dependencies verify; run `20261201-er1-verify.sql`.

The standalone cancellation prerequisite and AR1/PM1/ER1 migration sequence were parsed and exercised by PGlite using the test helper's synthetic known-schema model. Read-only verifiers passed. The guarded ER1 rollback refused to remove populated recovery data and, after isolated test data was cleared, retained the recovery audit table, Phase A sessions, and AR1/PM1 columns. This does not certify exact PostgreSQL 17 concurrency behavior, Supabase catalog/grant behavior, or the current remote schema.

Production execution still requires the exact Supabase project identity, passing the 28 independent-connection cases on disposable PostgreSQL 17, a protected backup/restore plan verified against a separate clone, fresh pre/post checks, and a separate explicit production-migration approval. Do not reset, truncate, or seed production records.

## Current environment evidence

- Presence-only checks show local recovery is disabled; the HMAC key, loopback mailer URL, matching backend/mailer token, and required SMTP keys are present. A temporary PHP service accepted the matching token on `127.0.0.1:4187` and returned HTTP 400 for an empty body; it was stopped without sending email. SMTP credential presence does not prove validity or sender authorization.
- `render.yaml` provisions the Node backend only; it does not provision a PHP mailer or recovery secrets. Hosted environment status is unknown.
- The code repository contains no deployed frontend URL. No hosted password, database, or recovery request was made.
- PHP offline environment checks passed 18/18; branded MIME checks passed 126/126. Neither contacted SMTP. A PGlite HTTP/SQL password-recovery test passed for the three staff roles and exercised the OTP lifecycle through an in-memory delivery callback; this is not SMTP or inbox evidence.

The detailed previous read-only report below is dated 2 December 2026 and must be read as historical, not freshly confirmed.

---

# Historical migration-readiness snapshot — 2 December 2026

## Current status

No migration was executed. Authenticated read-only PostgREST OpenAPI and zero-row schema requests were made to the remote Supabase project configured in local `backend/.env`; the endpoint is remote, and its production/development designation was not independently confirmed. No credentials or patient/account rows were selected.

The observed schema has `users.auth_revision`, `display_name`, and `staff_auth_sessions`. The following are absent from the exposed schema: `users.archived_at`, `archived_by`, `must_change_password`, `email`, and `email_verified_at`; `account_cancellation_requests`; PM1 `staff_password_reset_audit`; and ER1 challenge, grant, outbox, and audit tables. PM1/ER1 functions are not exposed. The catalog query has not run because a read-only SQL catalog connection was unavailable.

## Dependency findings and order

1. **Restore/verify prerequisites.** Phase A session objects exist through PostgREST, but trigger definition, signatures, ownership, grants, constraints, and indexes are not certified by the available metadata. The AR1 preflight requires `account_cancellation_requests`; a fresh zero-row request returned PGRST205 (table not exposed). Its original SQL exists in Git history as `add-account-cancellation-requests.sql`, but installing it is an additional database change requiring review and approval.
2. **AR1.** Review and rehearse the account-cancellation prerequisite and `20261110-ar1-staff-archive.sql` against an isolated clone. Execute `20261110-ar1-preflight.sql` on the selected target; every prerequisite must pass, including the account-cancellation table. Apply AR1 only if absent, then verify its catalog objects and preservation guarantees.
3. **PM1.** Run `20261127-pm1-preflight.sql`; verify AR1 archive fields and Phase A sessions. Inspect all existing account roles and function signatures without selecting credentials. Apply `20261127-pm1-password-management.sql` only if the exact objects are absent/compatible, then verify required flags, reset audit, RPC grants, and rollback guards.
4. **ER1.** ER1 adds email and recovery objects and also uses `must_change_password`, `archived_at`, `auth_revision`, and the existing session-revocation function. It therefore follows AR1 and PM1. The repository has no ER1 preflight, verifier, or rollback; prepare and rehearse those before scheduling ER1. Verify unique verified-email index, constraints, RLS/grants, functions, purposes, attempt/send limits, and session invalidation.

## Rehearsal and backup

The guarded local Supabase demo database at ports 55321/55322 is offline. Docker is not running. PGlite is absent from project modules and its offline npm install could not resolve cached registry metadata; no local PostgreSQL instance is configured. Therefore none of AR1/PM1/ER1 has been rehearsed on a disposable database. No backup was taken because there is no identified authorized production migration target or database backup access.

Migration execution is **not ready**. Required before production approval: identify/confirm the exact Supabase project; provide a disposable isolated rehearsal database with the correct baseline schema and verified migration dependencies; provide a protected backup/restore plan; resolve the missing account-cancellation prerequisite; review ER1 rollback and new read-only checks; and obtain a separate explicit approval after the readiness review. Stop if any preflight or migration check fails.

## Environment configuration matrix

| Variable | Purpose | Required by current source | Local status/location | Hosted status/location |
|---|---|---|---|---|
| `RECOVERY_ENABLED` | Enables recovery routes | Required to enable recovery | Backend `.env`; absent/disabled | Render service environment; not provisioned in `render.yaml` |
| `RECOVERY_OTP_HMAC_KEY` | Keyed OTP challenge hashing | Required for OTP issuance/verification | Backend `.env`; absent | Render secret environment; absent/unverified |
| `RECOVERY_MAIL_ENCRYPTION_KEY` | Parsed by backend configuration | Currently unused by recovery implementation | Backend `.env`; absent | Render secret environment; absent/unverified |
| `MAILER_SERVICE_URL` | Backend URL for PHP `/send` service | Required to deliver | Backend `.env`; absent | Must be a reachable hosted mailer URL; none provisioned |
| `MAILER_SERVICE_TOKEN` | Backend Bearer auth for mailer | Required; must match mailer token | Backend `.env`; absent | Render secret plus mailer environment; absent/unverified |
| `SMTP_HOST` | SMTP server | Required by PHPMailer | `mailer/.env`; present, Gmail host | Mailer secret environment; not deployed |
| `SMTP_PORT` | SMTP transport port | Required | `mailer/.env`; present | Mailer environment; not deployed |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | Authorized SMTP authentication | Required | Present locally; validity/authorization not verified | Mailer secret environment; not deployed |
| `SMTP_ENCRYPTION` | TLS transport (`starttls` or `smtps`) | Required | Present locally (`starttls`) | Mailer environment; not deployed |
| `SMTP_FROM_EMAIL` | Authorized sender address | Required | Present locally; authorization not verified | Mailer environment; not deployed |
| `SMTP_FROM_NAME` | Official display identity | Required exact value | Present locally (`Smart Queuing System`) | Mailer environment; not deployed |
| `PORT` | PHP built-in service port | Optional (default 4187) | Present locally | Mailer deployment must expose and route it |

No SMTP message was sent and no inbox receipt was verified. Keep secret values in their respective secure environment stores. For Gmail password authentication, confirm provider support and use an authorized App Password when required; no credentials are inferred here.
