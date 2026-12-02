# Reproducibility helpers

These audit-owned helpers do not alter the original application's source. `fixture/frontend` contains a snapshot of the current working-tree source directories; hashes/byte comparisons were recorded. The existing eight-visit demonstration seed/API behavior came from `output/priority-visibility/browser-server.cjs`. Its API/authentication are mocked. Only paths, isolated port 3318 and build settings were adjusted.

Audit-only Node/Chrome processes were closed after collection. The pre-existing fixture on port 3100 was preserved. Generated caches and the temporary dependency junction were removed. To rerun the screenshot fixture, recreate a **junction** from `fixture/frontend/node_modules` to the original `frontend/node_modules`; the application dependencies themselves were never deleted. Then run `node SS/_audit-tools/fixture/browser-server.cjs` from the repository root. Review its mocked behavior before interpreting any result. Capture scripts refuse or preserve existing screenshots; do not overwrite them.

`deps/package` is Playwright Core 1.57.0 from the official npm registry. Chrome is the pre-existing installed browser. Initial npm/latest-tarball attempts timed out; the bounded official 1.57.0 download succeeded. No application package.json/package-lock was changed. No PGlite/PostgreSQL package was installed into the application.

`database-probe.cjs` and `database-zero-row.cjs` load credentials from the original private environment at execution, never embed them, and make only metadata/zero-row GET requests. Do not change these to invoke mutation RPCs. `migration-verification-readonly.sql` was prepared but not executed. No `.env` was copied into SS.

The reporting scripts regenerate audit-owned Markdown/inventories from their recorded JSON evidence. They do not rerun the application or turn blocked checks into successes. Native tooltip/print screenshots were captured through the documented Windows Computer Use API and encoded as PNG without retouching. Failed/incomplete captures are preserved only in render-diagnostics and excluded from manuscript figure counts.
