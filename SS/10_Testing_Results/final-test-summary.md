# Follow-on verification — 3 December 2026 (Asia/Manila)

## Additional PostgreSQL verification attempt — 3 December 2026

The recorded complete baseline remains backend PGlite **1,176 passed / 0 failed** with 28 PostgreSQL-only cases skipped, frontend **600/600 passed**, and production build passed. The baseline predates current uncommitted test-fixture changes. A focused run after those changes passed **40/40** selected workflow tests and **15/15** RR1 tests. D1/I1 focused tests had **21 passed / 2 failed**; R1 retained a cancellation-confirmation failure. The subsequent full PostgreSQL 17 runner stalled after an OC1 lock-wait timeout and was stopped without a TAP summary. Treat the 28 PostgreSQL scenarios as incomplete; do not count targeted passes as completion of the inventory. Docker Desktop's service is currently stopped, the shell cannot open it, and 127.0.0.1:55432 has no listener. Ten test files remain modified and uncommitted. No current full-suite total is available.


## Git and deployment update - 3 December 2026

The approved follow-on implementation/evidence commit 05906ca6305d97e985ea5aaad7720cbe310aeafe was pushed to origin/main. A fresh fetch confirmed HEAD and origin/main both resolve to this commit. The Render blueprint has autoDeployTrigger: commit, so pushing can trigger a backend rebuild. This commit changes no backend/frontend runtime application source and applies no SQL migration; it adds tests, documentation/evidence, and the read-only SQL preflight type fix. The actual hosting deployment status is not observable from repository configuration and remains unverified.

## Current complete suites

| Suite | Reported total | Passed | Failed | Runner skipped | Additional explicit `# SKIP` cases | Result |
|---|---:|---:|---:|---:|---:|---|
| Backend with temporary PGlite enabled, `node --test --test-reporter=tap test/*.test.js` | 1,176 | 1,176 | 0 | 0 | 28 PostgreSQL-connection-gated scenarios | All executable PGlite/unit cases pass; 28 real-PostgreSQL scenarios were not run |
| Frontend `npm.cmd test -- --test-reporter=spec` | 600 | 600 | 0 | 0 | 0 | Pass |
| Frontend `npm.cmd run build` | 17 routes | — | 0 | — | 0 | Pass |

The TAP stream explicitly marks 28 tests `# SKIP` because `PHASE25_PG_URL` and `PHASE25_PG_MODULE` are unavailable. Node reports `# skipped 0` for the parent suite aggregate while printing those nested skip rows; this report counts them as not run. The prior seven top-level PGlite skips were removed by installing PGlite into `%TEMP%`, without adding a project dependency. The backend runner count does not include those 28 nested cases; do not report them as executed.

The 28 PostgreSQL-only scenarios span C1/F5/W1 concurrency and installation, D1/D1-R/D1-A shared dispatch, E2E-1, I2, OC1/R2.2/R1/RR1, S2/S3/S4, and WPS-A. The exact test names and source files are listed in [postgres-connection-gated-tests.md](postgres-connection-gated-tests.md).

## Isolated SQL rehearsal

Temporary test dependency: `@electric-sql/pglite` installed outside the repository under `%TEMP%\qms-pglite-isolated`. Set `PHASE2_PGLITE_MODULE` to `%TEMP%\qms-pglite-isolated\node_modules\@electric-sql\pglite` before running backend tests. The integration helper creates a fresh in-memory synthetic database and removes its temporary files; no persistent demonstration dataset was created.

The migration integration sequence passed: canonical account-cancellation prerequisite; AR1 preflight, migration, verifier; EP1 migration; PM1 preflight, migration, verifier; ER1 preflight, migration, verifier. The real backend/SQL password-recovery test passed for all three staff roles, forced password reset, and OTP lifecycle using a synthetic in-memory delivery callback. Doctor Analytics SQL scoping and the Phase B.2, RR1, and WPS-A PGlite suites also passed. ER1 rollback guard checks refused populated recovery data, then removed only empty ER1 structures while retaining audit/session/AR1/PM1 structures.

The account-cancellation read-only preflight exposed a PostgreSQL type mismatch (`name[]` compared with `text[]`); the enum labels now cast to text. The SQL fix and PGlite-backed rollback assertion pass. The PGlite-enabled complete backend run reports 1,176 passed and 0 failed. A previous PGlite run surfaced stale integration harnesses; their dependency/route/auth/residency fixtures were aligned with current source without weakening production assertions, then the full suite was rerun cleanly.

Focused PGlite results (overlap the full suite): password/recovery plus AR1 and Doctor Analytics **11/11**; migration verifier and guarded rollback **4/4**; Phase B.2 **28/28**; RR1 **36/36**; WPS-A **11/11**. Focused frontend recovery/layout tests **3/3**. PHP offline checks remain **18/18** environment and **126/126** MIME/branding assertions. A local PHP mailer HTTP check accepted the matching shared token and returned 400 for an empty request body; this avoided the send path and did not contact SMTP.

## Database and environment limitations

- Docker Desktop is installed but its service is stopped. Starting the Windows service from this session failed with an access error. No persistent local PostgreSQL service/database or Supabase CLI project config exists.
- PGlite cannot verify independent PostgreSQL connections, true row-lock behavior, or production Supabase grants/extensions. The 28 listed scenarios need a disposable PostgreSQL 17 service.
- The configured Supabase endpoint is remote and its intended environment is unknown; it was not used. No production migration or real staff/patient write occurred.
- Local recovery is intentionally `false`. HMAC key, loopback mailer URL, matching service token, SMTP fields, and `Smart Queuing System` sender name are present. No SMTP delivery or authorized inbox receipt was verified.
- No actual hosted app URLs were found in current configuration or documentation. `render.yaml` provisions only the backend; there is no hosted PHP mailer service or recovery environment block.
- No persistent analytics/Unserved demo dataset or fresh populated-interface screenshots were created. The SQL tests use temporary synthetic rows; the prior Priority screenshots remain the only current captures from this work.

## Required PostgreSQL 17 setup to clear the remaining cases

Run PowerShell as an account allowed to start Docker Desktop, then:

```powershell
$pgTestPassword = [guid]::NewGuid().ToString('N')
docker run --name qms-test-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=$pgTestPassword -e POSTGRES_DB=qms_test -p 127.0.0.1:55432:5432 -d postgres:17
npm.cmd install --prefix "$env:TEMP\qms-pg-isolated" --no-package-lock --no-save pg
$env:PHASE25_PG_MODULE = "$env:TEMP\qms-pg-isolated\node_modules\pg"
$env:PHASE25_PG_URL = "postgresql://postgres:$pgTestPassword@127.0.0.1:55432/qms_test"
```

The Docker daemon must be running before `docker run`. Keep the generated local password only in that PowerShell session; do not paste it into chat or commit it. Run `node --test --test-reporter=tap test/*.test.js` from `backend/` with both `PHASE2_PGLITE_MODULE` and the two PostgreSQL variables set. The test modules own their disposable schema/data; inspect their setup before reusing this database for any other task.

No production backup was taken because the target project and authorized database connection are not identified. Before considering production, use the intended Supabase project's supported backup/restore controls and verify recovery in a separate clone; Supabase notes backup availability/retention depends on project plan and warns that restoring over a project replaces its current state ([Supabase backup docs](https://supabase.com/docs/guides/platform/backups), [CLI backup/restore docs](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)). This checklist is preparation only, not production readiness or migration approval.

---

# Superseded Initial Test Summary — 3 December 2026 (Asia/Manila)

This initial summary predates the PGlite-enabled follow-on at the top of this file. Historical counts and limitations below are superseded; use the follow-on section above for current results.`r`n`r`n## Revision and environment

- Repository at audit start: branch `main`, HEAD `97a536dd38e258b254ec34f7d9c0fe2c3d185231` (`Complete recovery, reporting, and Objective 4 evidence`), one commit ahead of `origin/main`.
- The checkout was clean at audit start. This report records the current uncommitted, approved local changes; no commit, push, deployment, or production migration was made.
- Commands ran on Windows with Node.js 24.14.0, Next.js 16.4.6, PHP 8.2.12, and the project dependencies installed.
- Backend/frontend tests use mocks unless a test states it uses PostgreSQL/PGlite. No production database or live hosted app was reached.

## Fresh complete suites

| Suite | Total | Passed | Failed | Skipped | Not run | Result |
|---|---:|---:|---:|---:|---:|---|
| Backend `npm.cmd test -- --test-reporter=tap` | 855 | 848 | 0 | 7 | 0 | Pass with database integration skipped |
| Frontend `npm.cmd test -- --test-reporter=tap` | 600 | 600 | 0 | 0 | 0 | Pass |
| Frontend `npm.cmd run build` | 17 routes generated | — | 0 | — | 0 | Pass |

The seven backend skips require a disposable PostgreSQL or PGlite runtime. They include real SQL/password recovery acceptance, Doctor Analytics SQL scoping, migration installation checks, and database ranking/session checks. Docker is installed but its service is stopped; no local PostgreSQL service is available. PGlite is not installed. An offline install attempt could not read/write the user npm cache, so no database-backed result is claimed.

## Focused groups (overlap the complete suites)

| Group / command | Total | Passed | Failed | Skipped | Result |
|---|---:|---:|---:|---:|---|
| Password policy, password routes, mandatory-change middleware, and recovery SQL test | 9 | 8 | 0 | 1 | Unit/model checks pass; real HTTP/SQL flow skipped |
| Doctor Analytics backend SQL/routes | 15 | 14 | 0 | 1 | Auth/filter/report checks pass; real SQL case skipped |
| Unserved backend classifier/routes | 5 | 5 | 0 | 0 | Pass |
| Priority visibility and Front Desk queue backend | 10 | 10 | 0 | 0 | Pass |
| Recovery migration verifier contracts | 3 | 3 | 0 | 0 | Static/source checks only |
| Frontend Doctor Analytics, Records filters/tables, Priority badge | 36 | 36 | 0 | 0 | Pass |
| Front Desk Priority/Status column sizing | 1 | 1 | 0 | 0 | Pass |
| Frontend recovery challenge handoff and resend request failure | 2 | 2 | 0 | 0 | Pass; verifies challenge ID submission, cooldown label, error message, and busy-state release |
| PHPMailer environment parser | 18 assertions | 18 | 0 | 0 | Pass; offline |
| PHPMailer branding/MIME | 126 assertions | 126 | 0 | 0 | Pass; offline, no SMTP connection |

Focused group counts overlap the complete suite and must not be added to suite totals.

## Build and runtime evidence

The production frontend build completed and generated the configured Pages routes. A temporary local build pointed at the synthetic fixture solely for screenshot comparison; the production build was restored afterward using the normal local environment. The mocked fixture ran only with eight synthetic in-memory queue rows and no Supabase connection. Its before/fixed captures are identified in `SCREENSHOT_INVENTORY.md`.

## Remaining execution gaps

- No AR1, PM1, or ER1 SQL was executed against an isolated database. New read-only preflight/verification SQL and a guarded ER1 rollback are prepared but not database-rehearsed.
- No successful password-change, staff-reset, or forced-password-change transaction was exercised against SQL in this run; the existing real HTTP/SQL test was skipped.
- No actual OTP email was sent or received. SMTP/MIME offline checks do not establish delivery.
- Doctor Analytics and Unserved were not verified with stored report data in the running application.
- Live hosted frontend/backend/database status was not verified. The repository has no deployed frontend URL and network access to the configured Supabase endpoint failed.
- Responsive screenshot, the complete 05/07/08/09 screenshot set, and fresh successful password/recovery screenshots remain outstanding.

Logs: `backend-test-results.txt`, `frontend-test-results.txt`, `mailer-test-results.txt`, and `targeted-test-results.txt`.
