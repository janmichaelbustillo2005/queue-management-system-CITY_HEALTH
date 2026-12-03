# Test summary for manuscript revision 18

## Current verification — 3 December 2026

See [final-test-summary.md](final-test-summary.md) for the fresh commands, counts, skips, focused overlapping groups, and execution limits. Current full runs: backend 1,176 passed / 0 failed, with 28 additional nested PostgreSQL-only scenarios explicitly skipped because they need independent PostgreSQL 17 connections; frontend 600 passed / 0 failed / 0 skipped; frontend production build passed. PGlite SQL integration/rehearsal ran in memory. The 2 December results below are historical.

## Approved follow-up — 2 December 2026

This was the first-run snapshot after the initial audit. It is superseded by **Latest approved verification** below: the classifier expectation was updated, historical SQL dependencies restored, and the full backend suite rerun successfully. It is retained as an execution history; do not treat its “rerun is pending” statement as current status.

## Latest approved verification — 2 December 2026

After restoring the original SQL files and adding the Priority column and profile-email resend updates, the full frontend suite passed **597/597**, the full backend suite passed **845/851** with **0 failures and 6 skipped**, and the frontend webpack production build completed successfully. All six skips require a disposable local PostgreSQL service or optional PGlite; those database integration cases did not execute. Commands: `npm.cmd test` in `frontend/` and `backend/`; `npm.cmd run build -- --webpack` in `frontend/`. Full TAP output is preserved in `frontend-test-results.txt` and `backend-test-results.txt`. PHPMailer checks passed 18 environment and 126 offline MIME/branding assertions; no email was delivered. Production SQL migrations and synthetic data insertion were not executed. No hosted app or production credential was verified. Existing screenshots were not freshly captured for these changes. Migration dependencies, environment gaps and rehearsal blockers are in [migration-readiness.md](migration-readiness.md); the only confirmed database state remains the read-only remote schema result recorded in `database-verification.txt`.

## Version and method

Testing took place on **2 December 2026, Asia/Manila**. The audited branch was `main`, HEAD `076fd93f4423db6daebe5344152a5837bbb63179`, package version 1.0.0. At initial inspection there were 18 modified tracked files and four untracked priority-interface files. The tested working tree therefore includes uncommitted changes and is not identical to HEAD. See `git-status-at-audit.txt` and `audited-source-hashes.json`.

Windows, Node.js 24.14.0, PHP 8.2.12 and PHP OpenSSL were available. The npm tests use repository storage/service doubles, silent voice processes, and optional disposable PostgreSQL/PGlite suites. The optional PGlite package and disposable PostgreSQL connection were unavailable. No state-changing test was pointed at Supabase. Supabase was inspected only through authenticated OpenAPI and zero-row SELECT GET requests. No mutation RPC or migration was executed.

The browser used a byte-identical snapshot of the current frontend, running on `http://127.0.0.1:3318`, with the existing `output/priority-visibility/browser-server.cjs` fixture. Only harness paths, isolated port and build settings were adjusted. Its pre-existing eight synthetic visits and five synthetic staff identities were reused. **The fixture mocks API/authentication behavior.** It cannot establish real password writes, email persistence or database session invalidation. When asked about additional synthetic data, the user selected **existing fixtures only**. No new demonstration dataset was inserted. Application ports 4000/4100 and existing demo database API 55321 refused connections. The pre-existing mocked fixture on 3100 was preserved.

## Commands and fresh execution logs

```powershell
npm.cmd --prefix frontend test -- --test-reporter=tap
npm.cmd --prefix backend test -- --test-reporter=tap
```

The package scripts append reporter arguments after the test-file glob, and this runtime emitted the default spec report. A supplementary full backend run put reporter options before the files:

```text
node --test --test-reporter=tap <all backend/test/*.test.js>  [cwd: backend]
node --test --test-reporter=tap <selected test files>        [cwd: backend/frontend]
C:/xampp/php/php.exe mailer/test/environment-test.php
C:/xampp/php/php.exe mailer/test/branding-test.php
.venv-voice/Scripts/python.exe -B -m unittest -v test_tts_service.py [cwd: backend/voice]
```

Exact targeted filenames and commands are in `targeted-test-results.txt` and `targeted-counts.json`. The supplementary backend run reproduced the same 843/2/1 test outcome. It resolved per-file failure and skipped-suite details; it is not an additional independent body of results. No source or test expectation was changed. No historical results were reused as fresh evidence.

## Results

| Suite / group | Total tests | Passed | Failed | Skipped tests | Not run | Result |
|---|---:|---:|---:|---:|---|---|
| Complete frontend npm suite | 597 | 597 | 0 | 0 | 0 runner cancellations/load failures | PASS |
| Complete backend npm suite | 846 | 843 | 2 | 1 | Six named tests blocked by a load failure; children of 53 skipped suites unenumerated | FAIL / incomplete integration coverage |
| Password Management | 6 | 6 | 0 | 0 | 0 in selected files | PASS, service/session doubles |
| Mandatory Password Middleware | 2 | 2 | 0 | 0 | 0 | PASS |
| Email Recovery | 0 dedicated tests discovered | 0 | 0 | 0 | Required OTP/recovery acceptance cases lack a dedicated executable suite | NOT TESTED end to end |
| Doctor Analytics, backend + frontend | 21 | 20 | 0 | 1 | Real SQL case skipped | Available checks pass |
| Unserved Patients | 5 | 5 | 0 | 0 | Persisted report/browser acceptance blocked | Classifier checks pass |
| Queue View and E5, selected frontend + backend | 98 | 98 | 0 | 0 | Full SQL integration unavailable | Available checks pass |
| PHPMailer environment | 18 assertions | 18 | 0 | 0 | Live SMTP not run | PASS offline |
| PHPMailer branding/MIME | 126 assertions | 126 | 0 | 0 | Receipt not run | PASS offline |
| Python voice regression | 27 | 27 | 0 | 0 | Physical audibility not tested | PASS silent doubles |

**Do not add overlapping targeted groups to complete suites or add repeated executions.** PHP assertion totals are not Node test cases.

The backend runner counted **846 test units and 53 suite containers; all 53 containers were skipped**. Its summary of one skipped test does not mean only one integration check was unavailable. Children of skipped callbacks were not registered, so their exact runtime count is unknown. Six tests in the failed Phase 2.2 module were also never reached. `TEST_EXCEPTIONS.md` lists every emitted skip and known unexecuted declaration. Its static declaration inventory is expressly not a measured runtime count. Unknown coverage is not reported as zero.

## Failures and skipped/unexecuted work

1. `backend/test/phase22-install-verification.test.js` fails during module loading at its read of `backend/scripts/20261010-phase2-consultation-lifecycle.sql`: `ENOENT`. The runner records one failed file unit; none of its six declared tests ran. Other referenced Phase A/2.1/2.2 SQL is also absent from this checkout. Restore/review the intended scripts before rerunning; do not silently substitute backup SQL.
2. `backend/test/simulation-experiments.test.js`, **the experiments rank with the production WPS-A function, which matches the PostgreSQL call functions**, fails with `ENOENT` for `backend/scripts/20261029-wps-a-call-aging.sql`. Its next referenced shared-call SQL is absent too. The test cannot establish SQL/JavaScript scheduling equivalence.
3. Both failures predate the audit: the test references exist in HEAD, the SQL files are absent in HEAD, and the audit changed neither. Optional PGlite and independent-connection PostgreSQL suites were skipped because their runtimes/configuration were already unavailable. Per-file reasons and corrective actions are in `TEST_EXCEPTIONS.md`.
4. No dedicated ER1 OTP/recovery test suite was found. Queue “recovery” tests concern requeue/undo, not account recovery. OTP issuance, expiry, attempt/resend/reuse limits, verified-email persistence and real recovery-reset/session acceptance remain unexecuted. Offline PHP MIME composition does not exercise these flows.

## Functional and E5 findings

Classification tests cover Senior Citizen, PWD, Pregnant, Indigenous Person, Solo Parent, combinations, unknown flags and regular patients with waiting bonuses. Badges display the original stored score and explain effective score separately. The synthetic multiple-classification patient has original score 7. Doctor/Superadmin badges are readable; at 1920 × 1080 the Front Desk Patient Management Priority column crowds/obscures the score and the long waiting label wraps heavily. The badge is in a separate Priority column rather than next to the ticket. These are observed requirement/layout issues despite passing current tests.

The exact requested header **Waiting Time on** is absent. Current wording is **Waiting Time Adjustment Active**, including its tooltip. Bonus titles use capitalized **Waiting Time Bonus**. Current tests expect these alternative strings; passing them does not establish the requested wording. Available +0/+1/+2 logic checks pass and match the 10-minute/+2 JavaScript rule. A real native +1 tooltip was captured. The fixture fixes waiting visits at 15 minutes; no +2 visit was inserted for a screenshot.

Public serializer/privacy and doctor-panel update tests passed. The real localhost display showed Doctor 1 PRIORITY and Doctor 2 regular without patient names, classification flags or scores. Existing service labels remain visible; this audit does not establish that all health-service inference is eliminated. Printed/digital tickets showed PRIORITY. The existing monochrome printer preview rendered the red source indicator in grayscale. No physical print was submitted.

Blank Change Password forms and required-field validation were captured for the role categories. A real administrative reset confirmation was opened without submission. Shared My Profile email controls appeared for Front Desk, Doctor and Superadmin. No email verification request, password write or reset was submitted. Profile “No Email Registered” is the initial presentation under a mocked response, not a verified stored database status.

Doctor Analytics opens from its sidebar. Its fixture cannot supply the required report payload and shows “Doctor Analytics data is unavailable.” Unserved records similarly report an unexpected response. This identifies a fixture limitation; it does not establish that production analytics is absent or broken. Calculations/filters/authorization have available automated evidence, but real SQL acceptance is skipped. No graphs/statistics were fabricated.

## Database and email findings

Authenticated Supabase metadata requests succeeded. Zero-row selects returned SQLSTATE **42703** for missing `users.must_change_password`, `archived_at`, `archived_by`, `email` and `email_verified_at`. `display_name` and `auth_revision` zero-row selects succeeded. PM1 audit and ER1 challenge/grant/outbox/audit tables returned **PGRST205**, and their RPCs were not exposed in service-role OpenAPI. **PM1 and ER1 are not fully installed in the configured database.** This conclusion depends on actual missing required columns, not DRAFT comments. Hidden objects, full constraints, indexes, RLS, ownership and trigger definitions still need SQL catalog inspection.

Order: PM1 preflight/dependency resolution → PM1 migration → PM1 verification → ER1 preflight → ER1 migration → ER1 verification. Missing AR1 archive columns must be resolved first. No dedicated PM1 verifier or ER1 preflight/verifier/rollback exists in backend/scripts. This audit provides a catalog-only read-only verifier; it was not executed. Full rollout is not ready for unconditional approval. No migration was run.

PHPMailer 7.1.1 is bundled directly in `PHPMAILER/`; no Composer manifest/install workflow was found. PHP/OpenSSL and all 144 offline assertions passed. Local SMTP fields are populated, the TLS mode is supported, and the sender name exactly matches **Smart Queuing System**. Presence does not prove credential validity or authorization. The mailer shared token is empty; backend recovery enabled/HMAC/encryption/mailer URL/token settings are absent. The Render blueprint provisions only the Node backend. No authorized inbox was supplied and no email was sent. SMTP submission, inbox receipt and branded received OTPs are **unverified**.

## Manuscript-use limits

The **22 selected screenshots** demonstrate current local UI states with existing synthetic records; **18 requested figures were unavailable**. They are not evidence of actual patient consultations, historical pilot testing, hosted parity or successful recovery. See the screenshot inventory for exact limitations and captions. The implementation matrix covers 13 major requirements: three VERIFIED locally, two IMPLEMENTED with incomplete verification, three PARTIAL and five BLOCKED. No entire major requirement is absent, although individual controls/tests are missing. No manuscript was edited.
