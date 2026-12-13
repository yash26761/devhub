# Changelog

All notable changes to **DEVHUB** are documented in this file.

## [1.1.0] — 2026-12-13

### Security & Reliability
- **Regex Web Worker Isolation:** Moved Regex Tester execution into a dedicated Web Worker (`src/workers/regexWorker.ts`) with a 150 ms input debounce, 350 ms hard execution timeout, and safe worker termination/respawn to prevent ReDoS UI freezes.
- **Content Security Policy:** Added a strict CSP `<meta>` tag in `index.html` (`default-src 'self'`, `worker-src 'self' blob:`, `connect-src 'self'`, `object-src 'none'`).
- **25 MB Backup Import Guard:** Enforced a 25 MB file-size limit before reading JSON backup files via `readJsonFileWithLimit` across Settings and all module-level import handlers.
- **Atomic Restore & Validation Hardening:**
  - Added in-transaction foreign-key validation inside `runAtomicUnifiedRestore` (`src/repositories/unifiedDb.ts`).
  - Added full rollback parity for Focus Workspace and Learning Hub in the in-memory repository fallback.
  - Eliminated double JSON serialization during unified backup validation.
  - Normalized imported records using allowlisted fields, validated `exportedAt` timestamps via `Date.parse`, and enforced finite min/max bounds on `FocusDailyGoal`.
- **Legacy DB Migration Safety:** Aborted `onupgradeneeded` (`oldVersion === 0`) in `readLegacyRecordsIfPresent` so non-existent legacy IndexedDB databases are never created as empty shells.
- **Safe Autosave Unmount Flush:** Handled potential promise rejections on Developer Notes unmount flush safely.

### Accessibility & UX
- **WCAG 2.1 AA Contrast:** Updated `--text-tertiary` to `#636368` (light theme: 5.97:1 on `#ffffff`, 5.49:1 on `#f5f5f7`) and `#8e8e93` (dark theme: 5.95:1 on `#0d0d0f`, 5.54:1 on `#161618`).
- **Mobile Navigation Drawer:** Added `role="dialog"`, `aria-modal="true"`, `aria-expanded`, `aria-controls`, `inert` when closed on mobile (`<= 960px`), `Tab`/`Shift+Tab` focus trapping, `Escape` dismissal, and focus restoration to the menu button.
- **WAI-ARIA Tabs & Progress Bars:** Added reusable `Tabs` (`ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation, `aria-controls`, `aria-labelledby`, `role="tabpanel"`), `ProgressBar` (`role="progressbar"`, `aria-valuenow`/`min`/`max`), and `StatusBanner` components.
- **Form & Control Polish:** Extended base font inheritance to `textarea` and `select`, added `aria-pressed` to mode toggles and item-specific `aria-label` on Focus task delete buttons, and added midnight `todayKey` refresh in Focus Workspace.

### Performance & Cleanup
- **Module Lazy Loading:** Converted the 9 secondary module views in `src/App.tsx` to `React.lazy()` + `<Suspense>`, reducing initial entry JS from `466.06 kB` (`123.80 kB` gzip) to `320.31 kB` (`94.41 kB` gzip) and initial entry CSS from `68.46 kB` (`8.64 kB` gzip) to `13.39 kB` (`3.19 kB` gzip).
- **Cleanup:** Removed dead `ModulePlaceholder` files and unused Vite template assets (`hero.png`, `react.svg`, `vite.svg`, `public/icons.svg`), and updated the Sidebar footer to `DEVHUB v1.1.0` / `Local-first`.

## [1.0.0-rc.1] — 2026-12-13

### Added
- **Phase 1 (Design Foundation):** Apple-inspired light/dark design system, responsive sidebar + mobile drawer, top bar navigation filter, and Dashboard shell.
- **Phase 2A (Developer Toolkit):** 7 browser-native tools (JSON Formatter/Validator, UUID v4 Generator, Base64, URL Encoder/Decoder, Unix Timestamp Converter, Regex Tester, HEX/RGB/HSL Color Converter).
- **Phase 2B (Code Vault):** IndexedDB snippet repository (`IndexedDbStore`), CRUD, search/filters, favorites, and versioned JSON backup.
- **Phase 2C (Command Center):** 15 built-in CLI commands across 7 categories + custom IndexedDB commands, search/filters, and JSON backup.
- **Phase 2D (Project Manager):** Projects and tasks in separate IndexedDB stores, cascade deletion, List & Kanban views, progress calculation, overdue detection, and referentially validated JSON backup.
- **Phase 2E / 3C / 4C / 5C (Live Dashboard Integration):** Real-time local aggregation across Project Manager, Code Vault, Command Center, Focus Workspace, Developer Notes, and Learning Hub with error isolation.
- **Phase 3B (Focus Workspace):** Timestamp-based Focus/Break timer with refresh persistence, duplicate-session prevention, focus tasks, daily goals, and session history.
- **Phase 4B (Developer Notes):** Zero-dependency safe Markdown parser/previewer (Edit/Split/Preview), ~500ms debounced autosave with stale-write protection, folders, tags, pinning, favorites, and JSON backup.
- **Phase 5B (Learning Hub):** Learning paths (unlink or cascade delete), courses, lessons, actual study logs, consecutive-day streaks, daily goals, safe HTTP/HTTPS bookmarks, Developer Notes shortcut, and JSON backup.
- **Phase 6B (AI Workspace):** Built-in & custom prompt library, `{{variable}}` prompt composer, local AI runbook notes, optional metadata-only provider profile, and JSON backup.
- **Phase 6C (Settings):** Appearance & density preferences, read-only Storage Inspector, Unified Workspace Export & Preflight Restore, two-step Preferences Reset, and Privacy summary.
- **Phase 7B / 7D (Packaging & Atomic Unified DB):** Configured relative `base: './'` in `vite.config.ts`, consolidated IndexedDB stores into `devhub-workspace-v1` with safe one-time legacy migration and single-transaction atomic restore, added release documentation, and packaged `DEVHUB-v1.0.0-Release.zip`.
