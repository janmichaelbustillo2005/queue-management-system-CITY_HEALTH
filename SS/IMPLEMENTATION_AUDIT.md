# Follow-on status update — 3 December 2026 (Asia/Manila)

## Additional verification attempt — 3 December 2026

The user confirmed the target Supabase project and supplied the Vercel frontend URL and a controlled OTP inbox. The local `backend/.env` URL matches that project. A read-only PostgREST/OpenAPI inspection and zero-row table checks exposed `users`, `patients`, `patient_records`, and `staff_auth_sessions`. `users` exposes only `id_num`, `password`, `role`, `doctor_name`, `auth_revision`, and `display_name`; the AR1 archive and PM1 password-change/email fields are absent. `account_cancellation_requests`, `staff_password_reset_audit`, and all checked ER1 recovery tables are absent from the exposed API. The API exposes queue/session RPCs but no PM1 password-reset or ER1 recovery RPCs. No patient/staff rows were read, and no write was made. The SQL migration ledger and full PostgreSQL catalog are not exposed through REST. A read-only GET to the supplied frontend URL returned HTTP 200 but redirected to Vercel Login/SSO; the application and deployed revision were not accessible. Vercel CLI/project metadata and provider connection are unavailable locally; environment variable names/values and current hosted backend behavior remain unverified.

The prior approved test environment was PostgreSQL 17.11 with host networking, but Docker Desktop's Windows service is now stopped and inaccessible to this shell, and port 55432 has no listener. A post-fixture-change PostgreSQL full run did not produce a summary: focused suites passed 40/40 plus RR1 15/15, while D1/I1 had two remaining randomized-ranking failures, R1 had a reset-cancellation failure, and the full runner stalled after an OC1 lock-wait timeout. No complete 28-scenario result can be claimed. Ten local PostgreSQL test files are currently modified and uncommitted; application source and production configuration were not changed.

Prior complete non-PostgreSQL results remain the recorded baseline: backend PGlite run 1,176 passed / 0 failed with 28 real-PostgreSQL cases skipped, frontend 600/600, and production build passed. These were not rerun after the current uncommitted test-fixture edits. No fresh screenshots, production backup/restore rehearsal, production migrations, account password changes, OTP message, or hosted functional tests were completed. Recovery remains disabled in local backend config, with the mailer configured at loopback. The working tree therefore remains dirty; no commit, push, or deploy was performed.


## Git and deployment update - 3 December 2026

The approved follow-on implementation/evidence commit 05906ca6305d97e985ea5aaad7720cbe310aeafe was pushed to origin/main. A fresh fetch confirmed HEAD and origin/main both resolve to this commit. The Render blueprint has autoDeployTrigger: commit, so pushing can trigger a backend rebuild. This commit changes no backend/frontend runtime application source and applies no SQL migration; it adds tests, documentation/evidence, and the read-only SQL preflight type fix. The actual hosting deployment status is not observable from repository configuration and remains unverified.

This section supersedes the prior 3 December status block where they differ. Starting revision was `f4684c6` on `main`/`origin/main`; no pre-existing local changes were present. The reviewed SQL preflight, test, and evidence follow-on was committed as `05906ca6305d97e985ea5aaad7720cbe310aeafe` and pushed to `origin/main`, confirmed by a fresh fetch. No production migration or credential change was made; deployment status remains unverified.

| Area | New evidence | Status |
|---|---|---|
| Cancellation prerequisite and AR1/PM1/ER1 | The source-defined `account_cancellation_requests` prerequisite remains required by AR1. PGlite rehearsal installed the extracted prerequisite, ran AR1 preflight/migration/verification, EP1, PM1 preflight/migration/verification, and ER1 preflight/migration/verification in order. All checks passed in the synthetic known-schema model. | Rehearsed in isolated PGlite; remote state remains unknown; production migrations not applied |
| Migration rollback | Guarded ER1 rollback refused while synthetic recovery email data existed. After clearing only that isolated test data, rollback removed ER1 fields/objects while retaining the recovery audit, Phase A sessions, and AR1/PM1 fields. | Verified in isolated PGlite |
| Password management and recovery SQL | The real HTTP/SQL integration test passed across Front Desk, Doctor, and Superadmin; it covers wrong/current password validation, hashing, old-password rejection, new-password login, session invalidation, Superadmin staff reset, forced password change, and OTP lifecycle using an injected in-memory mail sink. | Backend SQL behavior verified in PGlite; SMTP and actual inbox receipt unverified |
| Doctor Analytics SQL | PGlite SQL scoping, auth/session checks, filters, exports, and read-only behavior passed against synthetic rows. | Backend data contract verified; running browser interface with persistent demo data not verified |
| Previously skipped backend coverage | With `@electric-sql/pglite` installed in a temporary directory, the complete backend run reports 1,176 passed and 0 failed. Its TAP stream also has 28 explicit `# SKIP` entries for tests requiring independent PostgreSQL connections. The service summary reports those nested skips as 0; the 28 entries are documented as not run. | PGlite-gated tests now run; independent PostgreSQL cases still need Docker/PostgreSQL 17 |
| Test fixture corrections | Updated isolated integration fixtures to mock the new Unserved service dependency, dispatch only the requested Records route, honor current staff-only website registration, provide current required residency fields, install OC1 for the confirmation test, and respect its one-active-confirmation rule. No application scheduling or priority logic changed. | PGlite integration suites pass |
| Database runtime | PGlite was installed under the Windows temp directory and used in-memory databases only. Docker Desktop service is stopped; an elevated local start attempt failed because this process cannot open the service. No persistent demo database, backup, or hosted DB was available. | Local PostgreSQL 17 pending user-started Docker/service |
| Email configuration | Presence-only check: local recovery is disabled; HMAC key, loopback mailer URL, and matching service tokens are set. SMTP required keys and official sender name are set. Local PHP `/send` accepted the matching token and returned 400 for an empty body; no email was sent. | Local HTTP/token path verified; SMTP and receipt unverified |
| Frontend and build | Frontend 600/600 passed; production build passed. | Verified locally |
| Screenshots and hosting | No new browser screenshots were taken. Repository/history identify Render backend and Vercel frontend by provider, but no hosted frontend/backend URL or hosted environment access was found. | Live UI, responsive captures, and hosted functionality remain unverified |

The cancellation preflight now casts PostgreSQL enum labels to `text` before comparing arrays; PGlite exposed the prior `name[]`/`text[]` mismatch. See [final-test-summary.md](10_Testing_Results/final-test-summary.md), [migration-readiness.md](10_Testing_Results/migration-readiness.md), and [SCREENSHOT_INVENTORY.md](SCREENSHOT_INVENTORY.md) for details.

---

# Superseded status snapshot — 3 December 2026 (Asia/Manila)

This earlier 3 December snapshot is superseded by the follow-on status update above. It records the pre-PGlite test state; use the newer status and linked reports for current results.

| Checklist item | Current finding | Status |
|---|---|---|
| Resolve missing database prerequisites | Canonical `account_cancellation_requests` definition found in `backend/supabase/City_health--Queuing.sql`; the full baseline installer truncates counters. Its standalone extracted prerequisite is present but unapplied. Fresh remote schema probe was blocked. | Blocked on target access and isolated rehearsal |
| Apply and verify AR1 | AR1 preflight and new read-only verifier prepared. No database available; no migration run. | Not applied |
| Apply and verify PM1 | PM1 preflight and new read-only verifier prepared. Real SQL password acceptance test skipped for missing PGlite. | Not applied |
| Apply and verify ER1 | New ER1 preflight/verifier and guarded rollback prepared. No DB rehearsal or live apply. | Not applied |
| Successful Change Password | Route/model tests pass; real HTTP/SQL persistence and old-session invalidation test is skipped. | Partial; live/SQL verification pending |
| Successful Reset Staff Password | Unit/model checks pass; real temporary sign-in, forced change, DB hash, and audit check is skipped. | Partial; live/SQL verification pending |
| Forced password change | Middleware tests pass; real database flow is part of the skipped integration case. | Partial |
| Recovery challenge ID | Current backend returns `challenge_id`; frontend retains/submits it. A page test verifies the returned ID is passed to OTP verification. Full SQL acceptance was not run. | Source/UI contract verified; integration pending |
| Resend OTP button | Current UI has a 60-second countdown. Fixed a rejected-request path that left the UI busy; two regression tests cover cooldown label and failure recovery. Backend cooldown/replacement SQL remains unrun. | Source/UI contract verified; integration pending |
| Recovery environment variables | Local keys are present and token values match, but recovery is deliberately disabled until ER1 and mail dependencies are ready. Hosted values are unknown. | Partial |
| PHPMailer/SMTP | Offline PHP checks pass 18/18 and 126/126. Local mailer is not listening; no live SMTP or hosted mailer. | Partial |
| Actual OTP email receipt | No message sent and no authorized test inbox supplied. | Not verified |
| Complete Forgot Password flow | Source and SQL integration test exist; PGlite flow skipped; no actual mail receipt or reset/login acceptance. | Not verified end to end |
| Priority/Status separation | Current source reserves 18% for Priority, maintains 100% total width, has a separate Status column, and includes a regression test. Before/fixed screenshots were visually compared using synthetic fixture data. | Verified locally with synthetic fixture |
| Restore two missing SQL files | `20261010-phase2-consultation-lifecycle.sql` and `20261029-wps-a-call-aging.sql` restored from historical Git blobs in the existing commit; additional historical dependencies are listed in the restoration report. | Restored; full backend suite passes with database skips |
| Populated Doctor Analytics | Backend/frontend analytics checks pass, but no actual populated live view was available. | Not verified with populated app data |
| Populated Unserved view | Classifier checks pass, but no actual populated live view was available. | Not verified with populated app data |
| Backend/frontend tests | Backend 848 passed, 0 failed, 7 skipped; frontend 600 passed, 0 failed; production build passed. | Pass with database integration skipped |
| Fresh screenshots | Two new synthetic Priority comparison screenshots saved. Responsive and successful password/recovery/analytics/unserved/live-email figures remain outstanding. | Partial |
| Actual hosted functionality | Repository has no deployed frontend URL; configured Supabase endpoint could not be reached today. No hosted read/write or deployment. | Not verified |

The approved local changes in this follow-up are the resend error-state fix, focused frontend regression tests, migration preflight/verification/rollback preparation, and updated evidence reports. No production migration, SMTP send, user credential change, patient write, commit, push, or deployment was performed. Production migration and deployment approvals remain separate.

Fresh run details and limitations are in [final-test-summary.md](10_Testing_Results/final-test-summary.md). Migration readiness is in [migration-readiness.md](10_Testing_Results/migration-readiness.md). The two new captures are listed in [SCREENSHOT_INVENTORY.md](SCREENSHOT_INVENTORY.md).

---

# Implementation audit — manuscript revision 18

## Approved follow-up — 2 December 2026

After the read-only pre-implementation audit, the user approved source, targeted test, and documentation changes. Production migrations, synthetic inserts, and hosted writes remain unapproved and were not executed. The root working copy was clean before these edits.

Source changes return the existing `challenge_id` contract with an opaque UUID for eligible and ineligible recovery requests, add resend cooldown UI, and add per-IP limits to recovery request, verify, and resend endpoints. ER1 issuance preserves prior verification attempts and refuses code issuance once the five-attempt ceiling is reached. Email enrollment now verifies the signed-in account's password regardless of staff role; the separate Superadmin reset-password check remains role restricted. Current-day serving records now have a distinct `currently_serving` outcome in the Unserved report, matching Doctor Analytics, and are not counted as finalized unserved visits.

Verification: frontend suite **597/597 passed**. Backend suite: first run **842 passed, 3 failed, 1 skipped of 846 tests**; two failures are pre-existing missing canonical SQL dependencies, and one was the intentionally changed classifier expectation, corrected afterward. PHP mailer checks: **18/18 environment assertions** and **126/126 offline MIME/branding assertions**; neither contacted SMTP. A clean backend rerun after correcting the classifier expectation remains required. The local demo database was offline, PGlite and local PostgreSQL runtimes were unavailable, and production migrations and end-to-end email recovery were not tested. Existing screenshot evidence was not replaced or augmented.

## Approved completion work — 2 December 2026

The two test-blocking migration files were restored byte-for-byte from the parent of `ffd845c` (SHA-256 recorded in `10_Testing_Results/restored-sql-files-report.md`). Five additional historical SQL files are restored because the installation-verification test reads them, and two shared-dispatch scripts plus F5 are restored because other test/source dependencies require them. No migration was executed by restoring these source files.

Front Desk Priority now receives 18% of the existing fixed table width, allocated from neighboring columns, and remains within the existing 100% colgroup. The signed-in recovery-email enrollment form now has a resend control with the backend's existing 60-second cooldown and keeps its Cancel action. The forgot-password resend/countdown and reporting alignment from the previously approved work remain in place.

Fresh verification on 2 December 2026: frontend **597 passed / 597**, backend **845 passed, 0 failed, 6 skipped / 851**, and the frontend webpack production build completed successfully. The six skipped tests require local PostgreSQL or PGlite. No SMTP send/receipt, hosted verification, fresh browser screenshot, isolated migration rehearsal, or database transaction acceptance was possible in this environment. The isolated demo's local Supabase and Docker/PostgreSQL were unavailable. Production AR1, PM1, and ER1 remain unapplied. AR1 preflight still depends on Phase A and `account_cancellation_requests`; the configured Supabase lacks AR1/PM1/ER1 objects. Full migration readiness and rollback compatibility need a working isolated rehearsal before production approval; see [migration readiness](10_Testing_Results/migration-readiness.md).

Audit date: **2 December 2026, Asia/Manila**. Repository: `C:\xampp\htdocs\queue-management-system-CITY_HEALTH`. Branch `main`; HEAD `076fd93f4423db6daebe5344152a5837bbb63179`; existing uncommitted changes present. Scope: the **13 major requirements** in the requested implementation matrix, with subrequirements reviewed below.

No application functionality, scheduling weights, test expectations, production configuration, database migration, staff credential, patient record or manuscript was changed. No commit, push, merge or deployment was performed. Only SS audit artifacts and temporary isolated test state were created.

## Status interpretation and totals

VERIFIED means functionally observed in the existing local synthetic fixture with applicable source/test evidence. It does **not** imply hosted deployment, real authentication/database transactions, physical printing or pilot activity. IMPLEMENTED means source and some tests exist but acceptance verification is incomplete. PARTIAL means requested behavior/wording/control or visibility remains incomplete. BLOCKED means a dependency/configuration prevents complete verification.

**13 major requirements: VERIFIED 3; IMPLEMENTED 2; PARTIAL 3; BLOCKED 5; NOT IMPLEMENTED 0; NOT TESTED 0.** These are mutually exclusive major-row statuses. Some subrequirements are absent even though no entire major feature is absent.

## Implementation matrix

| Requirement | Source Code | Local Verification | Hosted Verification | Database Status | Test Result | Screenshot | Final Status |
|---|---|---|---|---|---|---|---|
| Waiting Time terminology | queueView.js; PatientQueueTable.js; DoctorAdmin.js; index.js | Alternative current label and native +1 tooltip observed; exact required strings differ | Not verified; current wording is uncommitted | N/A; ordinary local backend has WPS_AGING off | +0/+1/+2 helper checks pass; current tests expect alternative wording | 01_E5_Waiting_Time, 3 images | PARTIAL |
| Staff priority visibility | QueuePriorityBadge.js; queueTicket.js; three staff queue consumers | Five flags, combination and regular cases tested; badge is in a separate column; Front Desk crowding observed | Not verified; changes uncommitted | Existing flags/scores; no live patient rows read | Badge/classification/UI checks pass | 02_E5_Priority_Visibility, 01–04 | PARTIAL |
| Public priority indicator | queue-display.js; queueService.js public serializer | Correct Doctor 1/regular Doctor 2 display; real serializer with synthetic storage; refresh cases tested | Not verified; changes uncommitted | No new schema needed | Public privacy and panel-update tests pass | 02_E5_Priority_Visibility/05 | VERIFIED |
| Printed ticket priority | queueTicket.js; QueueTicketActions.js | Actual native thermal print preview; no physical print | Not tested | N/A | Ticket checks pass | 02_E5_Priority_Visibility/06 | VERIFIED |
| Digital pass priority | DigitalQueuePass.js; QueueTicketDialog.js; queueTicket.js | Real dialog with red PRIORITY | Not tested | N/A | Ticket checks pass | 02_E5_Priority_Visibility/07 | VERIFIED |
| Change Password | change-password.js; routes/index.js; queueService.js; PM1 | All role forms and blank validation observed; no real credential write | Not tested | Required PM1/archive columns missing | PM1 6/6 with service/session doubles; no database transaction acceptance | 03_Password_Management, 4 images | BLOCKED |
| Superadmin password reset | StaffPasswordResetDialog.js; routes/index.js; PM1 | Action and real confirmation opened; not submitted | Not tested | PM1 audit/columns/RPCs unavailable | Role/confirmation/temporary bcrypt checks pass with doubles | 04_Superadmin_Password_Reset, 2 images | BLOCKED |
| Mandatory password change | AuthContext.js; change-password.js; middleware/auth.js; PM1 | Middleware/temporary-token models pass; no existing forced-change fixture account | Not tested | PM1 missing; trigger catalog unverified | Middleware 2/2; temporary completion route modeled | Unavailable | BLOCKED |
| Forgot Password | login.js; forgot-password.js; routes/recovery.js; ER1 | Login link/email form observed; missing challenge-ID response and resend UI | Not tested | ER1 objects/config absent | No dedicated ER1 suite discovered; no accepted recovery flow | 05_Forgot_Password, 2 images | PARTIAL |
| Profile Email Address | AccountMenu.js ProfileDialog; routes/recovery.js; ER1 | Editable fields for all roles; initial status only; not saved/verified | Not tested | email/email_verified_at absent; recovery config absent | Source/UI evidence only; persistence unverified | 06_Profile_Email, 4 images | BLOCKED |
| PHPMailer OTP delivery | mailer/src; mailer/public/index.php; recoveryMailService.js; PHPMAILER | PHP/OpenSSL and branded MIME verified offline; no send/receipt | Mailer not provisioned in blueprint; actual hosting unknown | ER1 absent; backend recovery/shared token absent | 18 environment + 126 MIME assertions pass | Received-email image unavailable | BLOCKED |
| Doctor Analytics | DoctorAnalytics.js; doctor-analytics.js; doctorAnalyticsService.js; routes/index.js | Sidebar/page accessible; existing fixture report unavailable | Not tested | Visit/history fields exposed; real SQL acceptance unavailable | 20 passed, 1 SQL case skipped across frontend/backend | Five requested result figures unavailable | IMPLEMENTED |
| Unserved Patient Records | records.js; routes/records.js; unservedPatientsService.js | Controls accessible; fixture report response invalid; classifier tested | Not tested | Visit/assignment/outcome tables exposed; no running persisted test fixture | 5/5 classifier tests pass; joins/export acceptance unverified | Four requested figures unavailable | IMPLEMENTED |

## Initial system analysis

The project contains a Next.js/React frontend, Express backend, Supabase/PostgREST integration, Python voice service and separate PHP/PHPMailer HTTP mailer. Backend startup seeds counters and starts dispatch sweeps. It was deliberately not started against the configured Supabase. The stock isolated backend refuses a checkout containing backend/.env and requires PGlite and older SQL absent from backend/scripts; its guard was not removed.

The latest commit, dated 1 December 2026, added password recovery, doctor analytics and queue updates. E5 wording/priority patches and related tests are currently uncommitted. They cannot be described as deployed without hosted verification. Existing uncommitted changes were preserved; `10_Testing_Results/git-status-at-audit.txt` records them.

The Render blueprint describes a Node backend, persistent disk, round-robin dispatch and WPS_AGING=1. It describes a Vercel frontend but provisions no mailer/recovery settings. The frontend's local API target is localhost. No authenticated hosting connection or identified hosted frontend URL was available, so deployed page parity was not established. No revision 18 manuscript was located in the inspected repository docs/output; the supplied audit specification was used. No manuscript was edited or historical test log reused as current evidence.

Browser work reused the existing eight-patient/five-account priority demonstration fixture with a byte-identical current frontend snapshot on port 3318. Only harness path/port/build settings changed. API/authentication are mocked. The fixture's queue clock is fixed at startup. The user selected **existing demonstration fixtures only**, so no additional demonstration patients/accounts or consultation outcomes were inserted. Ports 4000/4100/55321 refused connections; the pre-existing mocked fixture on 3100 was preserved.

## E5 Waiting Time terminology

| Check | Actual implementation | Assessment |
|---|---|---|
| WPS_AGING_HEADER_LABEL | Waiting Time Adjustment Active | Exact Waiting Time on requirement not met |
| WPS_AGING_HEADER_TITLE | Waiting Time Adjustment Active: a waiting patient gains 1 priority point for every full 10 minutes since registration, up to 2 points. | Meaning matches JavaScript rule; differs from required wording |
| queueAgingTitle | Dynamic Waiting Time Bonus +N, then original + bonus = effective | Dynamic +0/+1/+2 supported; capitalized Bonus differs from supplied format |
| Bonus display source | effective_priority minus priority_score for waiting visits; maximum 2 | Uses the existing backend rank instead of independently scheduling in the UI |
| Algorithm | wpsPriority.js uses 600000 ms steps, maximum 2; effective/base/registration/ID tie breakers | Available JavaScript tests pass; SQL equivalence check blocked by missing SQL |
| Front Desk/Doctor 1–3/Superadmin | Shared constants imported by the three queue consumers | Doctor 1/browser and shared component tests verified; separate Doctor 2/3 account sessions not exercised |
| Outdated labels | No relevant user-facing Aging on / Aging bonus matches found in frontend pages/components/lib | Internal aging identifiers and official WPS-A name retained |
| Ordinary local environment | WPS_AGING absent, interpreted as false | Active label is enabled by the explicit demonstration fixture; hosted actual setting unknown |

The actual +1 tooltip reads “Ranked as 7 + 1 = 8.” The +0/+1/+2 helper cases were executed. There is no +2 demonstration visit because the approved fixture fixes waits at 15 minutes; no timestamp was altered for a screenshot. Current tests expect the alternative wording and thus passing them does not prove the exact requested strings.

## Priority visibility, public privacy and tickets

queueView.js and queueTicket.js detect the same five flags: senior, pwd, pregnant, indigenous and solo_parent. Multiple flags are supported. A regular patient remains unclassified even when effective score rises from base 1 to 3 through waiting. Unknown flags do not classify a patient. The displayed number is the original stored score; its tooltip separately explains the bonus/effective score. All five classifications, combinations, regular aging, unknown flags and zero score have automated coverage.

The shared badge is bold 14px with red priority and blue regular styling, improving the prior small star. However, it appears in a separate Priority column rather than beside the ticket number. At 1920 × 1080 the actual Patient Management layout crowds the badge into the Status area, obscures its numerical suffix, and heavily wraps the long Waiting Time header. Doctor 1 and Superadmin badges remain readable in the captures. These are actual observed requirement/visual defects; the source was not adjusted for the screenshots.

The public serializer publishes classification presence as a Boolean is_priority rather than flags or score. Available tests exclude names/id_num, vulnerability_flags, priority_score, effective_priority, birthdate, sex, residency, mobile and PhilHealth. Actual display showed PRIORITY for Doctor 1 and no indicator for regular Doctor 2. Refresh/panel tests cover serving changes and terminal clearing. No flip feature/waiting list was restored. The indicator is below the number within the doctor panel. Existing service labels remain publicly visible; the audit does not certify elimination of every possible health-service inference.

Printed and digital tickets already include PRIORITY using the same flag logic. The real digital pass shows red text. The source thermal indicator is #991b1b, while the actual existing monochrome printer preview shows grayscale. No physical ticket was printed and no ticket implementation changed.

## Password change, administrative reset and mandatory change

The shared Change Password page provides current/new/confirmation fields for Front Desk, Doctor and Superadmin. It validates eight characters, a 72-byte bcrypt maximum and matching confirmation. Backend changeOwnPassword verifies the current credential and calls bcrypt.hash with cost 10 before PM1. Successful routes create a new authenticated session. PM1 SQL rotates auth_revision and revokes existing sessions. These writes were not executed against a real database. Captured validation demonstrates blank required fields, not a successful password change.

Administrative reset has Superadmin authorization, self-reset prevention and actor password confirmation. It generates a cryptographic temporary password and bcrypt-hashes it before the reset RPC. PM1 marks must_change_password and records affected/actor identity, position, time and successful result without storing the temporary password in audit. The actual confirmation was opened but not submitted. No temporary password was shown/photographed. No database audit insert or old-session rejection was verified, and no reset-audit viewer/endpoint was found.

Mandatory change has a restricted temporary-login token and a page that omits the current-password field. The available middleware tests block staff queue/settings routes and model required completion. The actual allowlist also permits recovery-email request/verify/resend besides auth status/logout/required completion. The test titled “can only reach status, logout and required password change” does not exercise these additional recovery-email exceptions. Its passing result is narrower than that title; review the intended policy before making a broad manuscript claim.

The real-database password management path depends on missing must_change_password and archived_at columns and PM1 RPCs. Service/session-double successes are not proof of database hashing persistence, session revocation or transactional audit behavior.

## Forgot Password and profile email

The login link, email input, code step, password/confirmation and completion states exist. However, /auth/recovery/request calls request_staff_recovery/sendCode and returns generic success/message **without challenge_id**. The frontend stores result.challenge_id or an empty string, and its next verify request fails the required UUID check even if a valid code was delivered. forgot-password.js also has no resend control despite a backend resend endpoint. ProfileDialog likewise has no resend control. These are source-confirmed incomplete subrequirements.

ER1 SQL uses verified users.email, excludes archived/mandatory-change accounts, stores HMAC OTP hashes, expires codes after five minutes, limits attempts to five, bounds sends and enforces a 60-second resend cooldown. It consumes codes, creates a short-lived hashed reset grant, rotates auth_revision, revokes sessions and writes audit. Overall expiry/attempt/resend/reuse/concurrency and accepted reset behavior has no dedicated ER1 executable suite here and was not functionally verified. Backend recovery is disabled by absent settings. Reset-success and email-update notification templates exist but backend delivery calls are not wired.

Shared My Profile in **AccountMenu.js**, not the separate Superadmin StaffProfileDialog, provides editable email for all three role categories. It checks syntax, requests current password before a changed address, displays pending/verification controls, and saves after verification. StaffProfileDialog remains display-name-only. The ER1 unique index prevents duplicate normalized **verified** email on save; persistence, relogin, refresh and actual conflict handling remain unverified. “No Email Registered” in the screenshot is initial presentation under the mock API, not a verified stored status. No email address/code/password was entered for these images.

## Actual database findings and rollout readiness

**PM1 and ER1 are not fully installed in configured Supabase.** Authenticated metadata requests succeeded. Zero-row selects returned SQLSTATE 42703 for missing users.must_change_password, archived_at, archived_by, email and email_verified_at. display_name and auth_revision zero-row selects succeeded. PM1 audit and ER1 challenge/grant/outbox/audit tables returned PGRST205, and related RPCs were absent in service-role OpenAPI. This conclusion relies on missing required columns, not DRAFT comments. Tables absent from API cache are described as unavailable through REST, not definitively absent from every hidden catalog.

| Required group | Actual evidence / remaining verification |
|---|---|
| PM1 must_change_password, default false, not null | Column does not exist |
| AR1 archive dependency | archived_at and archived_by do not exist |
| EP1 and account revision | display_name and auth_revision exist; zero-row selects succeed |
| Phase A sessions/revoke function | staff_auth_sessions and revoke_staff_user_sessions exposed; trigger/function-body catalog still unverified |
| PM1 reset audit, PK/action/result checks, two indexes, RLS/sequence grants | Table unavailable through API; definitions/privileges not catalog-certified |
| change_staff_password, complete_staff_password_change, reset_staff_password | Not exposed in service-role OpenAPI |
| ER1 email/email_verified_at and verified-email unique index | Both columns missing; index catalog unavailable |
| ER1 challenge, reset grant, outbox and audit tables | All four unavailable through API metadata/zero-row probes |
| ER1 purpose/pending-email/attempt/send constraints; account/challenge FKs; indexes/RLS | Defined in draft SQL; actual catalog verification incomplete |
| Nine ER1 RPCs | Not exposed in service-role OpenAPI |
| Password/reset session invalidation | Rotation/revocation present in draft functions; no real transaction tested |

REST does not certify full constraints, indexes, ownership, RLS policies, hidden functions or trigger definitions. A direct read-only SQL catalog connection was not configured. No migration or DRAFT marking was changed.

Recommended order, with **explicit separate approval before any hosted migration**:

1. Run existing `20261127-pm1-preflight.sql` read-only against the selected project. Check Phase A functions/account-change trigger, roles, base types and EP1. Resolve missing AR1 dependency through its own preflight/review and separately approved migration; AR1 also requires account_cancellation_requests.
2. Apply PM1 only after dependency checks, backup and explicit approval. Review varchar/session signatures, privileges, partial existing-object conflicts and administrative reset lock ordering. IF NOT EXISTS does not repair incompatible existing definitions. No database concurrency acceptance was run.
3. Verify PM1 columns/defaults, audit constraints/indexes/RLS/grants, all three RPC signatures and real session invalidation. No dedicated PM1 verify script exists in backend/scripts. The audit supplies a catalog-only read-only query; credential-write acceptance still requires a suitable isolated fixture.
4. Perform ER1 read-only preflight for dependencies, roles, users PK/FK types, existing definitions and duplicate normalized verified emails. No dedicated ER1 preflight exists. Email columns are currently absent; any partially installed alternative schema still needs conflict review.
5. Apply ER1 only after explicit approval. It has a five-second lock timeout. IF NOT EXISTS does not reconcile conflicting tables/indexes. Adding archived_at does not replace full AR1 rollout or establish session invalidation.
6. Verify ER1 columns, constraints, indexes, nine functions/privileges, email binding/persistence, OTP expiry/attempt/resend/reuse and old-session rejection; then conduct authorized inbox acceptance after code/configuration fixes.

Available PM1 rollback: `20261127-pm1-rollback.sql`, DRAFT. It retains audit history and refuses rollback while any account requires a password change. **No ER1 rollback, dedicated ER1 verifier/preflight or PM1 verifier exists in the checkout.** Full rollout is **not ready for unconditional approval**: dependencies, catalog review, missing recovery rollout/rollback acceptance and frontend/backend recovery mismatch remain. Prepared query: `10_Testing_Results/migration-verification-readonly.sql`; it was not run.

## PHPMailer, SMTP and branding

PHPMailer 7.1.1 is bundled in PHPMAILER and directly required by Mailer.php; no Composer manifest/install workflow was found. PHP 8.2.12/OpenSSL is available. Nonempty local SMTP host/port/username/password/encryption/from-email/from-name settings exist; the TLS mode is supported and port numeric. Actual secret values were not printed. Presence does not establish provider authentication or authorization. Sender name is exactly **Smart Queuing System**, and a different name is rejected.

Both OTP templates include inline CHO logo, system title, organization, purpose-specific subject, six-digit code, five-minute/one-use notice, security reminder and automated footer. Offline MIME tests check logo bytes/content. Environment tests passed 18 assertions and branding/MIME passed 126. No real OTP was exposed.

The PHP /send endpoint requires MAILER_SERVICE_TOKEN, currently empty locally. Effective backend RECOVERY_ENABLED, RECOVERY_OTP_HMAC_KEY, RECOVERY_MAIL_ENCRYPTION_KEY, MAILER_SERVICE_URL and MAILER_SERVICE_TOKEN are absent. The encryption setting/outbox table alone does not establish a working encrypted-outbox delivery path; the backend currently calls PHP directly. Render provisions no mailer, and no hosted mailer URL was supplied. No authorized inbox was supplied, and **no live email was sent or received**. SMTP submission, provider authorization, inbox placement and a branded received-email screenshot remain unverified.

## Analytics and unserved records

Doctor Analytics is linked from the Doctor sidebar. Source implements the six requested summary cards and six graphs: consultation trend, visit outcomes, completed consultations by service, waiting/consultation trend, priority distribution and arrivals by Manila hour. It provides preset/custom dates, service/priority filters, record outcome/classification/search/pagination, CSV export, request race guards and honest error/empty states.

Backend derives doctor identity from the authenticated account, rejects identity filter parameters, scopes reads to that counter, checks assignment history and revalidates the account after reads. Twenty available backend/frontend cases passed; the real SQL/JWT/session case was skipped. Actual doctor-specific stored records were not queried. Doctor 2/3 use the same queue component, but independent real account sessions were not exercised.

Superadmin records routes are authenticated and Superadmin-only. Unserved view includes date/search/doctor/service/status/outcome filters, summaries, rows and CSV export. Its classifier uses recorded timestamps and exclusive Manila midnight; valid completed consultations are excluded from unserved, today's waiting visits remain currently_waiting, and incomplete/undetermined cases stay separate. Retrospective waiting rows may be classified from the selected day's retained evidence without changing visits. Five classifier cases pass; this does not certify persisted reporting joins, export or every authorization path.

Browser navigation reached both interfaces. The approved fixture cannot supply their real report payloads: Doctor Analytics shows unavailable data and Unserved shows an unexpected report response/Results unavailable. These are fixture limitations, not proof that deployed analytics is absent or broken. No synthetic statistics, consultations or historical outcomes were invented. Exact observed messages are saved in `10_Testing_Results/reporting-ui-limitations.json`.

## Testing and manuscript claims

Complete frontend: **597 passed, zero failed/skipped**. Complete backend: **843 passed, two failed, one skipped test**, plus **53 skipped suite containers** whose child tests were not registered. Six named tests were blocked by the Phase 2.2 module-load failure. Both failures concern SQL files already missing in HEAD. Detailed counts, commands, failure names, skip reasons and known unexecuted declarations appear in [test-summary.md](10_Testing_Results/test-summary.md) and [TEST_EXCEPTIONS.md](10_Testing_Results/TEST_EXCEPTIONS.md). Do not add overlapping feature subsets or repeated runs.

The manuscript can accurately describe the observed local UI states with existing synthetic records and the measured automated results. It cannot state that all requirements passed, PM1/ER1 were installed, hosted parity was confirmed, real credentials/email were changed, OTP email was received or these analytics/screenshots represent pilot consultations. There are 22 selected screenshots and 18 unavailable requested figures, each explained in the inventory.

## Remaining actions requiring approval or supplied access

- Approve E5 exact-string changes and review badge placement/Patient Management column sizing. No UI/test was changed during this audit.
- Approve restoring/reviewing missing versioned SQL and providing an isolated PGlite/PostgreSQL environment before rerunning failed/skipped integration checks. No backup SQL was silently promoted into backend/scripts.
- Supply read-only catalog access, or execute the prepared read-only catalog query and return sanitized metadata. Review AR1/PM1/ER1 dependencies, backup, verification and rollback before separately approving any hosted migration.
- Approve fixing the challenge-ID contract, recovery resend controls and dedicated ER1/real-database password acceptance tests. Review mandatory-session recovery-email exceptions and notification delivery hooks.
- Supply/configure authorized recovery/shared mailer settings in an approved environment and designate an authorized inbox before live delivery testing. No production setting changed.
- For complete password/analytics result screenshots, approve additional isolated synthetic states or provide a suitable existing persisted fixture. The user limited this audit to existing demonstration fixtures.
- Supply hosted deployment targets and authorized test access for deployment parity verification. No hosted login/reset was attempted.
