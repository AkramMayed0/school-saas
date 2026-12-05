# Security and verification

Phase 3 reuses the Core + JSON model and the Phase 2 authorization and audit endpoints. The API change exposes preset field metadata through the existing administrator and vice principal schema response. That metadata contains template definitions and no student values. Preview inputs remain in the browser and are never written.

Directory and completeness operations use the authenticated API. Exports continue through the audited CSV endpoint. The confirmation wizard includes the chosen mode in both preview and commit. Selecting another mode, file, classroom, or row text invalidates the current preview. The server still checks the signature, duplicate handling, row validation, tenant, role and field permissions. Credentials are hidden until requested and are outside the screenshot captures.

## Dependencies

The unchanged dependency graph returned 11 advisories in `pnpm audit --json` with four high, seven moderate and zero critical. PostCSS findings affect CSS processing in the Admin Web build chain. The synthetic acceptance flows accept CSV and XLSX and do not route uploads into CSS processing. These findings still matter for builds that process untrusted styles. [PostCSS advisory](https://github.com/advisories/GHSA-6g55-p6wh-862q) · [PostCSS source map advisory](https://github.com/advisories/GHSA-r28c-9q8g-f849)

The deepmerge-ts and Effect paths were reported through Prisma configuration tooling. The student routes do not pass user-authored recursive configuration or template schemas to those libraries. Glob and minimatch are in the Nest CLI and Expo tooling paths. The Phase 2 fflate advisory remains tracked separately. Phase 3 preserves the workbook checks and does not change the lockfile. [deepmerge-ts advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) · [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)

## Checks

- API regression suite on isolated synthetic MariaDB data passed 29 of 29 tests. This includes tenant isolation, field and record scope, legacy migration, concurrent updates, export auditing, signature integrity, and import rollback.
- The API and Admin Web production builds passed.
- Final workspace typechecks passed. The non-interactive lint run reported zero errors and two warnings in unchanged classroom and overview components.

## Authenticated browser checks

Playwright drove Microsoft Edge against a separate local API and web server with synthetic administrator and teacher accounts. The browser verified keyboard entry into the builder, Escape, focus restoration, and confirmation before discarding an edited draft. It created a bilingual choice field, reordered its options, found it with registry search, opened role-filtered preset metadata, and archived and restored a field.

The browser also verified directory pagination controls and the completeness link to the missing-value filter. It previewed and confirmed a CSV in skip-invalid mode and an XLSX in all-or-nothing mode. Changing mode removed the existing confirmation until a fresh preview was signed. The XLSX test preserved a leading-zero identifier. The credential panel remained closed. A teacher session received no preset metadata and was denied import preview.

The responsive matrix checked Arabic RTL and English LTR at 1,440, 900, and 390 CSS pixels. Full assistive-technology walkthroughs and formal accessibility conformance certification were outside this test run.

Verification commands were `pnpm --filter @school-saas/api test`, `pnpm --filter @school-saas/api build`, `pnpm typecheck`, `pnpm --filter @school-saas/admin-web lint`, `pnpm --filter @school-saas/admin-web build`, `pnpm audit --json`, and the isolated Playwright scripts for baseline, workflow, and final responsive captures.
