# Current migration readiness — 3 December 2026

## Decision

**Not ready for production execution. No migrations were run.** The configured Supabase endpoint could not be reached for today’s read-only probe, and no disposable PostgreSQL/PGlite database or verified backup/restore path is available. The 2 December remote schema findings below are historical evidence only and are not treated as today’s confirmed state. The target project’s production/development designation is not established.

## Confirmed prerequisite source and order

The original baseline `backend/supabase/City_health--Queuing.sql` defines the `cancellation_request_status` enum and `account_cancellation_requests` table. The same table definition appears in the standalone `backend/scripts/add-account-cancellation-requests.sql`, with supporting indexes. Git history shows the standalone file was introduced in HEAD `97a536d`; it is an extracted candidate, not a historical versioned migration. The canonical full baseline installer includes `TRUNCATE public.counters` and must never be run against an existing database. The extracted standalone prerequisite was source-compared and statically tested; it was not applied.

Proposed dependency order, subject to a database rehearsal:

1. Confirm Phase A session objects and EP1 `display_name` prerequisites. Inspect the cancellation-request catalog; apply the standalone prerequisite only if the exact type/table/columns are absent and the reviewed target is correct.
2. Run `20261110-ar1-preflight.sql`; apply AR1 only if it is absent and every prerequisite passes; run `20261110-ar1-verify.sql`.
3. Run `20261127-pm1-preflight.sql`; apply PM1 only after AR1/Phase A/EP1 verify; run `20261127-pm1-verify.sql`.
4. Run `20261201-er1-preflight.sql`; apply ER1 only after PM1/AR1/session dependencies verify; run `20261201-er1-verify.sql`.

New read-only prerequisite/AR1/PM1/ER1 verification scripts and a guarded ER1 rollback are prepared. Static contract tests pass, but no new SQL script has been parsed or exercised by a PostgreSQL engine. The rollback refuses to remove populated recovery data and retains the recovery audit table; it remains an unreviewed candidate and is not authorized to run.

Production execution still requires the exact Supabase project identity, a disposable baseline-compatible rehearsal database, a protected backup/restore plan, passing pre/post checks, and a separate explicit production-migration approval. Do not reset, truncate, or seed production records.

## Current environment evidence

- Local `.env` files have the expected recovery and SMTP key names. Local recovery is disabled. Backend/mailer service-token values match; values are not recorded. Local mailer URL points to `127.0.0.1:4187`, but no service was listening there. SMTP credential presence does not prove validity or sender authorization.
- `render.yaml` provisions the Node backend only; it does not provision a PHP mailer or recovery secrets. Hosted environment status is unknown.
- The code repository contains no deployed frontend URL. No hosted password, database, or recovery request was made.
- PHP offline environment checks passed 18/18; branded MIME checks passed 126/126. Neither contacted SMTP.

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
