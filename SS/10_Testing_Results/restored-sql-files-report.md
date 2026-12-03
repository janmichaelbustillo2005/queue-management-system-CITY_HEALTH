# Current SQL restoration status — 3 December 2026

The restored files described below remain present in the approved HEAD. The two files directly tied to the reported `ENOENT` failures are `20261010-phase2-consultation-lifecycle.sql` and `20261029-wps-a-call-aging.sql`; their byte-identical historical Git provenance and hashes are listed below. The fresh full backend suite now reports 848 passed, 0 failed, 7 skipped out of 855. All seven skips are database/runtime-dependent; see [final-test-summary.md](final-test-summary.md). No restored migration file was executed during this follow-up.

# Historical restoration report — 2 December 2026

The reported backend test failures referenced SQL files absent from `backend/scripts`. Git history confirmed the files were removed in commit `ffd845c3f34c2bf0ef2fdfb2292c262a590db1a3`, titled **“chore(scripts): move the applied database scripts out of the repository.”** That commit states the scripts were applied manually in Supabase and retained in Git history. Restoration copied the exact blobs from the parent of that commit; no SQL was reconstructed, substituted, or executed.

| Restored path | Reason needed | Provenance |
|---|---|---|
| `backend/scripts/20261010-phase2-consultation-lifecycle.sql` | Required by Phase 2, Phase 2.1/2.2, F5, W1, and Phase B.2 integration test setup | `ffd845c^:backend/scripts/20261010-phase2-consultation-lifecycle.sql`; byte-identical; SHA-256 `8009d4cd6e32656aabac320ff79a59cdcee83f27a461bbd3ef3e582b1ae66c90` |
| `backend/scripts/20261012-phase21-stale-recovery.sql` | Read by the installation verifier and dependent PostgreSQL test fixtures | Parent of `ffd845c`; exact historical Git blob |
| `backend/scripts/20261014-phase22-undo-waiting.sql` | Read by the Phase 2.2 installation verifier | Parent of `ffd845c`; exact historical Git blob |
| `backend/scripts/20261015-phase22-verify.sql` | Required by Phase 2.2 installation verification | Parent of `ffd845c`; exact historical Git blob |
| `backend/scripts/20261016-phase22-preflight.sql` | Required by Phase 2.2 installation verification | Parent of `ffd845c`; exact historical Git blob |
| `backend/scripts/20261022-f5-requeue-terminal-recovery.sql` | Required by dependent queue/PostgreSQL fixture setup | Parent of `ffd845c`; exact historical Git blob |
| `backend/scripts/20261029-wps-a-call-aging.sql` | WPS-A tests and SQL/JavaScript ranking check | `ffd845c^:backend/scripts/20261029-wps-a-call-aging.sql`; byte-identical; SHA-256 `836d1a995e5eac8f76d092e4f5dd4b9de214397e780e9da3225f0c9fce68ef27` |
| `backend/scripts/20261029-d1-shared-call.sql` | Shared-dispatch test fixtures | Parent of `ffd845c`; exact historical Git blob |
| `backend/scripts/20261029-d1a-shared-wps-a-call.sql` | WPS-A simulation check and D1-A fixture setup | `ffd845c^:backend/scripts/20261029-d1a-shared-wps-a-call.sql`; byte-identical; SHA-256 `023b18fc963360394482bd5f63a1de224b9a13069d116b2cfa3376320c4fe1a7` |

The first two files explain the two observed `ENOENT` failures, but inspection showed more SQL dependencies in the same tests and their fixtures. These additional historical files were restored so the full JavaScript suite could load and its PostgreSQL cases could report their actual skip status. The restored files contain no changes to production database state.

**Result:** after restoration, the full backend test command completed with 845 passed, 0 failed, and 6 skipped out of 851 test units. The skipped integration tests require PGlite or a disposable local PostgreSQL service. See `backend-test-results.txt` for the complete TAP output.
