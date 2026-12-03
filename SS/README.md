# Revision 18 audit evidence

## Current update — 3 December 2026 (Asia/Manila)

Two fresh captures were added to `02_E5_Priority_Visibility`: an observed synthetic before screenshot and a current-source fixed screenshot. They compare the same eight synthetic visits. The current table assigns 18% width to Priority and keeps Status in its own column. No responsive capture was made after the browser session detected user input.

Fresh complete results: backend 1,176 passed / 0 failed in the PGlite-enabled run, with 28 additional nested scenarios explicitly skipped because they need independent PostgreSQL 17 connections; frontend 600 passed / 0 failed; frontend production build passed. PHPMailer offline checks passed 18 environment and 126 branding/MIME assertions. A local mailer route/token check did not send email. See [final-test-summary.md](10_Testing_Results/final-test-summary.md), [postgres-connection-gated-tests.md](10_Testing_Results/postgres-connection-gated-tests.md), and [mailer-verification.md](10_Testing_Results/mailer-verification.md).

The recovery resend error path is covered by a frontend regression test. The isolated PGlite rehearsal applied and verified the AR1/PM1/ER1 sequence and guarded ER1 rollback; password/recovery SQL and Doctor Analytics SQL tests also passed in disposable in-memory data. No production migration, staff credential change, production synthetic write, SMTP send, or deployment was made.

The deployed frontend URL was not available in the repository, and the configured Supabase endpoint was unreachable for a fresh read-only probe. Hosted functionality and database status remain unverified. See the current status section in [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md) and [migration-readiness.md](10_Testing_Results/migration-readiness.md).

The 2 December capture count and status below are historical. Existing evidence remains synthetic where stated; new captures are not proof of hosted or database-backed functionality.

Approved source follow-up on 2 December 2026 corrected the recovery challenge response, added the resend countdown and endpoint limits, fixed password verification for recovery-email enrollment, and aligned current-day serving classification between analytics reports. See the follow-up section in [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md). No production migration, live email, hosted request, synthetic record insertion, or screenshot capture was performed. Fresh automated results and remaining migration blockers are recorded in [test-summary.md](10_Testing_Results/test-summary.md).

Later approved work restored the SQL scripts required by automated checks and widened the Front Desk Priority column while preserving the existing table width. Current full-suite results and the restored-file provenance are in [test-summary.md](10_Testing_Results/test-summary.md) and [restored-sql-files-report.md](10_Testing_Results/restored-sql-files-report.md). Migration dependencies and readiness blockers are in [migration-readiness.md](10_Testing_Results/migration-readiness.md). Migration rehearsal, live email delivery, and fresh browser screenshots remain unavailable; no production database changes were made.

Created 2 December 2026 (Asia/Manila). This folder contains **22 actual selected PNG captures**, fresh test logs, read-only Supabase findings and the implementation audit. **18 requested figures could not be captured.** No production state, application behavior, manuscript or existing uncommitted work was changed.

Start with [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md), [SCREENSHOT_INVENTORY.md](SCREENSHOT_INVENTORY.md), and [test-summary.md](10_Testing_Results/test-summary.md). Per-test exceptions are in [TEST_EXCEPTIONS.md](10_Testing_Results/TEST_EXCEPTIONS.md). The prepared [catalog query](10_Testing_Results/migration-verification-readonly.sql) is read-only and was **not executed**.

Local browser evidence uses the pre-existing priority fixture with a current-source frontend snapshot. Its API/authentication are mocked. Captures cannot establish credential writes, stored email persistence, SMTP delivery, production deployment or pilot consultations. VERIFIED matrix rows are scoped to local serializer/UI and ticket presentation. Some images deliberately preserve alternative wording or an observed layout defect; read their inventory descriptions.

Folders 01–09 contain only selected real screenshots; missing files have no placeholders. `10_Testing_Results/render-diagnostics` preserves initial incomplete or unsuitable captures, excluded from the 22-figure count. `_audit-tools` retains reproducibility helpers, the frontend snapshot and official npm Playwright Core 1.57.0. No .env or real credential values were copied there. The pre-existing fixture on port 3100 was preserved.

Absolute folder: `C:\xampp\htdocs\queue-management-system-CITY_HEALTH\SS`.

No final manuscript figure numbers were assigned. No live email was sent or physical print submitted.
