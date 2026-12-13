# DEVHUB v1.1.0 — Release Notes

## Overview

DEVHUB `v1.1.0` is a production-hardening release built on the local-first 10-module developer workspace introduced in `v1.0.0`. It resolves all High, Medium, and applicable Low findings from the post-v1.0.0 security, accessibility, performance, and data-integrity audit without adding external dependencies or changing the `devhub-workspace-v1` IndexedDB schema.

## What's New in v1.1.0

- **ReDoS Protection via Web Worker:** The Regex Tester now executes patterns inside an isolated Web Worker with a 150 ms debounce and 350 ms hard timeout, terminating runaway backtracking safely without freezing the UI.
- **Stronger Backup & Restore Guarantees:** Enforces a 25 MB import file limit before reading, validates foreign keys inside the atomic `IDBTransaction`, normalizes imported records with allowlisted fields, validates `exportedAt` timestamps and Focus goal bounds, and provides full in-memory rollback parity for Focus Workspace and Learning Hub.
- **WCAG 2.1 AA Accessibility:** Improved `--text-tertiary` contrast in both Light (`#636368`, >= 5.49:1) and Dark (`#8e8e93`, >= 5.54:1) themes, hardened the mobile drawer (`role="dialog"`, `aria-modal="true"`, `inert`, focus trapping, and focus restoration), and introduced WAI-ARIA keyboard-navigable `Tabs` and accessible `ProgressBar` components.
- **Faster Initial Load:** Secondary modules now load lazily via `React.lazy()` + `<Suspense>`, cutting initial entry JavaScript by 31.3% (`466.06 kB` -> `320.31 kB`) and initial entry CSS by 80.4% (`68.46 kB` -> `13.39 kB`).
- **CSP & Template Cleanup:** Added a strict Content Security Policy `<meta>` tag in `index.html` and removed unused Vite template assets and dead placeholder components.

## Verification Summary

- **Automated Unit Tests (`node --test tests/*.test.ts`):** `51` passed, `0` failed, `0` skipped.
- **TypeScript (`npx tsc -b`):** Passed (`0` errors).
- **Lint (`npm run lint` / `oxlint`):** Passed (`0` errors, `0` warnings).
- **Dependency Audit (`npm audit --omit=dev`):** `0` vulnerabilities.
- **Production Build (`npm run build`):** Passed.
- **Extracted ZIP Production Browser Acceptance (Chromium CDP):** Verified extracted `DEVHUB-v1.1.0-Release.zip` served over a local static HTTP server (`0` console errors, `0` page errors, `0` failed network requests).
