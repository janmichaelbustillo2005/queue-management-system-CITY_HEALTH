# PostgreSQL connection-gated tests — 3 December 2026

These 28 scenarios were emitted as explicit TAP `# SKIP` rows because `PHASE25_PG_URL` and `PHASE25_PG_MODULE` were not configured. They require a disposable PostgreSQL instance with independent connections; PGlite cannot certify their lock/concurrency behavior. The reported PGlite backend summary (1,176 passed, 0 failed) excludes these nested cases. Do not count them as passed.

## Follow-up attempt — 3 December 2026

An isolated PostgreSQL 17.11 instance had previously been verified on loopback. After fixture updates, targeted selections passed (40/40 workflow cases and 15/15 RR1); D1/I1 had two randomized-ranking failures, and R1 had a cancellation-confirmation failure. The full run stalled after OC1 timed out waiting on a lock; it was terminated without an overall TAP summary. At the later environment check, Docker Desktop's service was stopped, its named pipe was inaccessible, and port 55432 had no listener. Therefore this inventory remains incomplete. Do not mark the 28 scenarios as passed from the focused subset.

| Test | Source |
|---|---|
| Accept then Start when the backend clock differs from the database clock | `backend/test/accept-clock-skew-postgres.test.js` |
| C1 `call_patient_visit` on real PostgreSQL with independent connections | `backend/test/c1-atomic-call-concurrency.test.js` |
| A. C1, F5 and W1 installed: real backend workflow | `backend/test/c1-f5-w1-backend-workflow.test.js` |
| B. none installed (a database that never had C1/F5/W1): fallbacks fail closed | `backend/test/c1-f5-w1-backend-workflow.test.js` |
| C. partial states during installation | `backend/test/c1-f5-w1-backend-workflow.test.js` |
| C1 → F5 → W1 installation sequence on the development-known schema | `backend/test/c1-f5-w1-installation-sequence.test.js` |
| Per-migration rollback (exact signatures, no CASCADE) | `backend/test/c1-f5-w1-installation-sequence.test.js` |
| D1 installation on the C1 + F5 + W1 development state | `backend/test/d1-shared-dispatch-postgres.test.js` |
| D1-R Records draft on the Phase B.2 development state | `backend/test/d1-shared-dispatch-postgres.test.js` |
| D1 shared queue through the real backend | `backend/test/d1-shared-dispatch-postgres.test.js` |
| E2E-1 Test B: WPS priority selection | `backend/test/e2e1-test-b-wps.test.js` |
| E2E-1 Test C and Test D on the real backend | `backend/test/e2e1-test-c-d.test.js` |
| F5 `requeue_patient_visit` on real PostgreSQL with independent connections | `backend/test/f5-requeue-concurrency.test.js` |
| D1-A installation alongside C1, F5, W1, D1, D1-R and WPS-A | `backend/test/i1-shared-wps-a-postgres.test.js` |
| Shared WPS-A through the real backend | `backend/test/i1-shared-wps-a-postgres.test.js` |
| Shared dispatch with aging but without D1-A | `backend/test/i1-shared-wps-a-postgres.test.js` |
| I2 Finding 8: Call fails closed when C1 cannot be used | `backend/test/i2-c1-fail-closed-postgres.test.js` |
| OC1 one confirmation per doctor on PostgreSQL 17 (independent connections) | `backend/test/oc1-one-confirmation-concurrency.test.js` |
| R2.2 `cancel_patient_visit` on real PostgreSQL with independent connections | `backend/test/phase25-cancel-rpc-concurrency.test.js` |
| R1: Reset Queues never clears a later valid call's counter | `backend/test/r1-reset-queues-postgres.test.js` |
| RR1 round-robin dispatch on PostgreSQL 17 (independent connections) | `backend/test/rr1-round-robin-concurrency.test.js` |
| S2: no shared fallback password at login | `backend/test/s2-login-backdoor-postgres.test.js` |
| S3: registration priority flags | `backend/test/s3-priority-flags-postgres.test.js` |
| S4: Superadmin account safety | `backend/test/s4-superadmin-safety-postgres.test.js` |
| W1 `cancel_patient_visit` with C1 and F5 on real PostgreSQL (independent connections) | `backend/test/w1-atomic-cancel-concurrency.test.js` |
| W1 on the development project's known schema (queue_status without `no-show`, Phase B.2) | `backend/test/w1-atomic-cancel-concurrency.test.js` |
| WPS-A: backend and database rank waiting visits the same way | `backend/test/wps-a-postgres.test.js` |
| WPS-A enabled without its database function | `backend/test/wps-a-postgres.test.js` |

The exact isolated setup commands are in [final-test-summary.md](final-test-summary.md). A Windows account with permission to start Docker Desktop must start the service before the disposable PostgreSQL 17 container can be run.
