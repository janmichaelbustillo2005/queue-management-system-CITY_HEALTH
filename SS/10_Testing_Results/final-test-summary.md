# Final Test Summary — 3 December 2026 (Asia/Manila)

## Revision and environment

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
